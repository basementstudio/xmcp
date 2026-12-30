#!/usr/bin/env bash
set -euo pipefail

bench_dir="$(cd "$(dirname "$0")/.." && pwd)"
repo_dir="$(cd "$bench_dir/.." && pwd)"
node_version="$(sed 's/^v//' "$repo_dir/.nvmrc")"
pnpm_version="$(node -p "require('$bench_dir/package.json').packageManager.split('@')[1]")"
source_commit="$(git -C "$repo_dir" rev-parse HEAD 2>/dev/null || true)"
mkdir -p "$bench_dir/results"

COPYFILE_DISABLE=1 tar -C "$repo_dir" -c .nvmrc benchmarks/package.json benchmarks/pnpm-lock.yaml \
  benchmarks/pnpm-workspace.yaml benchmarks/src |
  docker run --rm -i \
    -e BENCHMARK_SOURCE_COMMIT="$source_commit" \
    -v "$bench_dir/results:/out" \
    "node:${node_version}-bookworm-slim" \
    bash -c 'set -euo pipefail
      mkdir /repo && tar -x -C /repo && cd /repo/benchmarks
      npm install --global --silent "pnpm@$0"
      pnpm install --frozen-lockfile --silent
      node src/cli.mjs run "$@"
      cp results/*.json /out/' "$pnpm_version" "$@"
