export const MODERN_REVISION = "2026-07-28";
export const LEGACY_REVISION = "2025-11-25";

export const PROFILES = {
  full: {
    rounds: 5,
    minValidRuns: 4,
    frameworks: ["xmcp", "sdk"],
    transports: ["stdio", "http"],
    protocols: [MODERN_REVISION, LEGACY_REVISION],
    toolCounts: [10, 100, 1000],
    concurrency: [1, 16],
    warmupRequests: 200,
    measuredRequests: 1000,
    listRequests: 20,
  },
  quick: {
    rounds: 2,
    minValidRuns: 2,
    frameworks: ["xmcp", "sdk"],
    transports: ["stdio", "http"],
    protocols: [MODERN_REVISION],
    toolCounts: [10, 100, 1000],
    concurrency: [1, 16],
    warmupRequests: 50,
    measuredRequests: 300,
    listRequests: 5,
  },
};

export const RUNTIME_LIMITS = {
  readinessTimeoutMs: 30_000,
  readinessPollIntervalMs: 5,
  memorySampleIntervalMs: 250,
  shutdownGraceMs: 5_000,
  processExitPollIntervalMs: 10,
  httpPort: 3901,
};
