# Benchmarks

Standalone harness behind [xmcp.dev/benchmarks](https://xmcp.dev/benchmarks). It is its own pnpm workspace, so the repository install, CI and published packages never pull it in.

## Run

With the Node.js version in `../.nvmrc` (`nvm use`), from the repository root:

```sh
pnpm --dir benchmarks install --frozen-lockfile && pnpm --dir benchmarks bench
```

The full profile took under 3 minutes on an Apple M3 Pro and between 15 and 45 in a 2-vCPU Linux container. It prints a summary table and writes `benchmarks/results/<date>-<label>-full.json`.

| Command                                  | What it does                                                         |
| ---------------------------------------- | -------------------------------------------------------------------- |
| `pnpm bench`                             | Full profile: 5 rounds, both protocol revisions                      |
| `pnpm bench:quick`                       | Smoke check: 2 rounds, fewer calls, 2026-07-28 only. Not publishable |
| `pnpm bench:container`                   | Full profile in a `node:<.nvmrc>-bookworm-slim` Docker container     |
| `pnpm report [file]`                     | Print the summary of the latest or given result                      |
| `pnpm publish-results <file>`            | Copy a result into `apps/website/app/benchmarks/data/`               |
| `pnpm bench --label <name> --seed <int>` | Name the environment or change the run order seed                    |

A run refuses to start when Node.js does not match `.nvmrc` unless you pass `--allow-node-mismatch`; the mismatch is then recorded and the result cannot be published.

## What is compared

- xmcp 1.17.0 with generated tool files built by `xmcp build`, against `@modelcontextprotocol/server` 2.6.0 registering the same tools (`src/servers/`).
- Both serve STDIO through `serveStdio` and stateless Streamable HTTP through `createMcpHandler`, and are driven by `@modelcontextprotocol/client` 2.6.0 on protocol revisions 2026-07-28 and 2025-11-25.
- 10, 100 and 1,000 tools that add two integers. Every response is checked.

Cold starts (spawn to the first complete `tools/list`) are measured on a fresh process per run, and warm traffic only after discarded warmup calls. Rounds run every combination in a seeded shuffled order. A run with any startup failure, wrong tool list, negotiated revision mismatch, call error or wrong result is kept in the raw data, marked invalid and left out of the summary.

## Publishing

`publish-results` only accepts full-profile results whose harness and lockfile hashes match the current tree, whose Node.js version matched `.nvmrc`, and where every combination has enough valid runs. Results contain no hostnames, usernames or local paths. The page shows framework differences only when the run ranges do not overlap in every published environment.
