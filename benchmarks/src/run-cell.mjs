import { loadavg } from "node:os";
import { join } from "node:path";
import {
  callValidated,
  connectHttp,
  connectStdio,
  listAllTools,
  listMatches,
  negotiatedProtocol,
  runRequests,
} from "./client.mjs";
import {
  isAlive,
  isPortFree,
  sampleProcess,
  spawnServer,
  startMemorySampler,
  stopProcess,
} from "./process.mjs";
import { shuffle } from "./random.mjs";
import { round, summarizeLatencies } from "./stats.mjs";

function serverCommand({ framework, transport, toolCount }, paths, port) {
  if (framework === "sdk") {
    const args = [paths.sdkServers[transport], String(toolCount)];
    return {
      args: transport === "http" ? [...args, String(port)] : args,
      cwd: paths.root,
    };
  }
  const project = paths.xmcpProjects[toolCount];
  return { args: [join(project, "dist", `${transport}.js`)], cwd: project };
}

function withTimeout(promise, timeoutMs, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

const shutdownOptions = (limits) => ({
  graceMs: limits.shutdownGraceMs,
  pollIntervalMs: limits.processExitPollIntervalMs,
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function startStdio(cell, command, limits) {
  const started = performance.now();
  const { client, pid } = await withTimeout(
    connectStdio({ protocol: cell.protocol, ...command }),
    limits.readinessTimeoutMs,
    "startup-timeout"
  );
  const listing = await withTimeout(
    listAllTools(client),
    limits.readinessTimeoutMs,
    "startup-timeout"
  );
  return {
    client,
    pid,
    readyMs: performance.now() - started,
    listing,
    exited: new Promise((resolve) => (client.onclose = resolve)),
    stop: async () => {
      await client.close().catch(() => {});
      if (pid) await stopProcess(pid, shutdownOptions(limits));
    },
  };
}

async function startHttp(cell, command, limits) {
  const url = `http://127.0.0.1:${limits.httpPort}/mcp`;
  const started = performance.now();
  const server = spawnServer(command);
  let exitInfo = null;
  server.exited.then((info) => (exitInfo = info));
  const stop = () => stopProcess(server.child.pid, shutdownOptions(limits));
  let lastError = "";
  while (true) {
    if (exitInfo) {
      await stop();
      throw new Error(`server-exited: ${server.stderrTail().trim()}`);
    }
    if (performance.now() - started > limits.readinessTimeoutMs) {
      await stop();
      throw new Error(`startup-timeout: ${lastError}`);
    }
    let client;
    try {
      client = await connectHttp({ protocol: cell.protocol, url });
      const listing = await listAllTools(client);
      return {
        client,
        pid: server.child.pid,
        readyMs: performance.now() - started,
        listing,
        exited: server.exited,
        stop: async () => {
          await client.close().catch(() => {});
          await stop();
        },
      };
    } catch (error) {
      lastError = String(error?.message ?? error).slice(0, 200);
      await client?.close().catch(() => {});
      await wait(limits.readinessPollIntervalMs);
    }
  }
}

async function measurePhase({
  server,
  cell,
  profile,
  limits,
  concurrency,
  offset,
}) {
  const warmup = await runRequests({
    client: server.client,
    toolCount: cell.toolCount,
    total: profile.warmupRequests,
    concurrency,
    offset,
  });
  const before = await sampleProcess(server.pid);
  const stopSampler = startMemorySampler(
    server.pid,
    limits.memorySampleIntervalMs
  );
  const measured = await runRequests({
    client: server.client,
    toolCount: cell.toolCount,
    total: profile.measuredRequests,
    concurrency,
    offset: offset + profile.warmupRequests,
  });
  const peakRssKb = await stopSampler();
  const after = await sampleProcess(server.pid);
  const ok = measured.latencies.length - measured.validationFailures;
  return {
    concurrency,
    warmup: {
      requests: profile.warmupRequests,
      errors: warmup.errors + warmup.validationFailures,
    },
    measured: {
      requests: profile.measuredRequests,
      ok,
      errors: measured.errors,
      validationFailures: measured.validationFailures,
      errorMessages: measured.errorMessages,
      wallMs: round(measured.wallMs),
      throughputRps: round((ok / measured.wallMs) * 1000, 1),
      latencyMs: summarizeLatencies(measured.latencies),
      peakRssKb: Math.max(peakRssKb, after?.rssKb ?? 0) || null,
      rssAfterKb: after?.rssKb ?? null,
      serverCpuMsPerRequest:
        before && after
          ? round((after.cpuMs - before.cpuMs) / profile.measuredRequests)
          : null,
    },
  };
}

async function measureListing(server, cell, total) {
  const latencies = [];
  let mismatches = 0;
  for (let index = 0; index < total; index++) {
    const started = performance.now();
    const listing = await listAllTools(server.client);
    latencies.push(performance.now() - started);
    if (!listMatches(listing.names, cell.toolCount)) mismatches++;
  }
  return {
    requests: total,
    mismatches,
    latencyMs: summarizeLatencies(latencies),
  };
}

export async function runCell({
  cell,
  profile,
  limits,
  paths,
  random,
  round: roundIndex,
  position,
}) {
  const record = {
    round: roundIndex,
    position,
    ...cell,
    valid: false,
    invalidReasons: [],
    loadAverage1m: null,
    negotiatedProtocol: null,
    cold: null,
    phases: [],
    toolsList: null,
  };
  const command = serverCommand(cell, paths, limits.httpPort);
  if (cell.transport === "http" && !(await isPortFree(limits.httpPort))) {
    record.invalidReasons.push("port-in-use");
    return record;
  }
  record.loadAverage1m = round(loadavg()[0], 2);

  let server;
  try {
    server =
      cell.transport === "stdio"
        ? await startStdio(cell, command, limits)
        : await startHttp(cell, command, limits);
  } catch (error) {
    record.invalidReasons.push(String(error?.message ?? error).slice(0, 300));
    return record;
  }

  let exited = false;
  server.exited.then(() => (exited = true));
  try {
    const idle = await sampleProcess(server.pid);
    record.negotiatedProtocol = negotiatedProtocol(server.client);
    record.cold = {
      readyMs: round(server.readyMs),
      rssKb: idle?.rssKb ?? null,
      toolsListed: server.listing.names.length,
      listPages: server.listing.pages,
    };
    if (!listMatches(server.listing.names, cell.toolCount)) {
      record.invalidReasons.push("tool-list-mismatch");
    }
    if (record.negotiatedProtocol !== cell.protocol) {
      record.invalidReasons.push("protocol-mismatch");
    }
    if (!(await callValidated(server.client, 0, cell.toolCount))) {
      record.invalidReasons.push("first-call-invalid");
    }
    let offset = 1;
    for (const concurrency of shuffle(profile.concurrency, random)) {
      const phase = await measurePhase({
        server,
        cell,
        profile,
        limits,
        concurrency,
        offset,
      });
      offset += profile.warmupRequests + profile.measuredRequests;
      record.phases.push(phase);
      if (phase.warmup.errors || phase.measured.errors) {
        record.invalidReasons.push(`call-errors@c${concurrency}`);
      }
      if (phase.measured.validationFailures) {
        record.invalidReasons.push(`validation-failures@c${concurrency}`);
      }
    }
    record.phases.sort((left, right) => left.concurrency - right.concurrency);
    record.toolsList = await measureListing(server, cell, profile.listRequests);
    if (record.toolsList.mismatches) {
      record.invalidReasons.push("tool-list-mismatch");
    }
    if (exited || !isAlive(server.pid))
      record.invalidReasons.push("server-exited");
  } catch (error) {
    record.invalidReasons.push(String(error?.message ?? error).slice(0, 300));
  } finally {
    await server.stop();
  }
  record.valid = record.invalidReasons.length === 0;
  return record;
}
