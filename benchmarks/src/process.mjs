import { execFile, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function serverEnvironment() {
  return {
    PATH: process.env.PATH ?? "",
    NODE_ENV: "production",
    XMCP_TELEMETRY_DISABLED: "true",
  };
}

export function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
}

export function spawnServer({ args, cwd }) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: serverEnvironment(),
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderrTail = "";
  child.stderr.on("data", (chunk) => {
    stderrTail = (stderrTail + chunk).slice(-2000);
  });
  const exited = new Promise((resolve) =>
    child.once("exit", (code, signal) => resolve({ code, signal }))
  );
  return { child, exited, stderrTail: () => stderrTail };
}

export async function stopProcess(pid, { graceMs, pollIntervalMs }) {
  if (!isAlive(pid)) return;
  process.kill(pid, "SIGTERM");
  const deadline = performance.now() + graceMs;
  while (isAlive(pid) && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  if (isAlive(pid)) process.kill(pid, "SIGKILL");
}

export function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const LINUX_CLOCK_TICKS_PER_SECOND = 100;

async function sampleLinux(pid) {
  const [status, stat] = await Promise.all([
    readFile(`/proc/${pid}/status`, "utf8"),
    readFile(`/proc/${pid}/stat`, "utf8"),
  ]);
  const rssKb = Number(/VmRSS:\s+(\d+)/.exec(status)?.[1]);
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  const ticks = Number(fields[11]) + Number(fields[12]);
  return { rssKb, cpuMs: (ticks / LINUX_CLOCK_TICKS_PER_SECOND) * 1000 };
}

function parsePsTime(value) {
  const [clock, days] = value.includes("-")
    ? [value.split("-")[1], Number(value.split("-")[0])]
    : [value, 0];
  const parts = clock.split(":").map(Number);
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return (days * 86400 + seconds) * 1000;
}

async function samplePs(pid) {
  const { stdout } = await execFileAsync("ps", [
    "-o",
    "rss=,time=",
    "-p",
    String(pid),
  ]);
  const [rss, time] = stdout.trim().split(/\s+/);
  return { rssKb: Number(rss), cpuMs: parsePsTime(time) };
}

export async function sampleProcess(pid) {
  try {
    return process.platform === "linux"
      ? await sampleLinux(pid)
      : await samplePs(pid);
  } catch {
    return null;
  }
}

export function startMemorySampler(pid, intervalMs) {
  let peakRssKb = 0;
  let pending = Promise.resolve();
  const timer = setInterval(() => {
    pending = sampleProcess(pid).then((sample) => {
      if (sample) peakRssKb = Math.max(peakRssKb, sample.rssKb);
    });
  }, intervalMs);
  return async () => {
    clearInterval(timer);
    await pending;
    return peakRssKb;
  };
}
