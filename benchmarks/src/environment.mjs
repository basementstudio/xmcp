import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import os from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function sha256(paths) {
  const hash = createHash("sha256");
  for (const path of paths) hash.update(await readFile(path));
  return hash.digest("hex");
}

async function gitState(root) {
  try {
    const [{ stdout: commit }, { stdout: status }] = await Promise.all([
      execFileAsync("git", ["rev-parse", "HEAD"], { cwd: root }),
      execFileAsync("git", ["status", "--porcelain", "--", "."], { cwd: root }),
    ]);
    return { commit: commit.trim(), dirty: status.trim().length > 0 };
  } catch {
    return { commit: process.env.BENCHMARK_SOURCE_COMMIT ?? null, dirty: null };
  }
}

async function isContainer() {
  if (existsSync("/.dockerenv") || existsSync("/run/.containerenv"))
    return true;
  try {
    return /docker|containerd|kubepods|podman/.test(
      await readFile("/proc/1/cgroup", "utf8")
    );
  } catch {
    return false;
  }
}

export async function pinnedNodeVersion(root) {
  try {
    return (await readFile(join(root, "..", ".nvmrc"), "utf8"))
      .trim()
      .replace(/^v/, "");
  } catch {
    return null;
  }
}

export async function describeEnvironment(root) {
  const manifest = JSON.parse(
    await readFile(join(root, "package.json"), "utf8")
  );
  const packages = {};
  for (const name of Object.keys(manifest.dependencies)) {
    const installed = JSON.parse(
      await readFile(join(root, "node_modules", name, "package.json"), "utf8")
    );
    packages[name] = installed.version;
  }
  const sources = (await readdir(join(root, "src"), { recursive: true }))
    .filter((file) => file.endsWith(".mjs") && !basename(file).startsWith("."))
    .sort()
    .map((file) => join(root, "src", file));
  const cpus = os.cpus();
  const pinnedNode = await pinnedNodeVersion(root);
  return {
    machine: {
      os: os.platform(),
      osRelease: os.release(),
      arch: os.arch(),
      cpuModel: cpus[0]?.model?.trim() ?? null,
      logicalCpus: cpus.length,
      memoryGb: Math.round(os.totalmem() / 1024 ** 3),
      container: await isContainer(),
    },
    runtime: {
      node: process.versions.node,
      pinnedNode,
      nodeMatchesPin: pinnedNode === process.versions.node,
    },
    packages,
    inputs: {
      lockfileSha256: await sha256([join(root, "pnpm-lock.yaml")]),
      harnessSha256: await sha256(sources),
      git: await gitState(root),
    },
  };
}
