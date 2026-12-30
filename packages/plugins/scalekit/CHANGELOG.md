# @xmcp-dev/scalekit

## 1.0.2

### Patch Changes

- 2f3222d: Send the full protected resource metadata URL in 401 responses so MCP clients can follow it.

## 1.0.1

### Patch Changes

- f48c55e: Update dependencies to their latest versions.

## 1.0.0

### Patch Changes

- Updated dependencies [10bdd57]
  - xmcp@1.0.0

## 0.0.2

### Patch Changes

- 836b9b3: Widen the `xmcp` peer range to `>=0.7.0 <1.0.0`. The published range was a
  caret pinned to whichever core version happened to be current at the time, so it
  went stale and rejected newer 0.x releases of xmcp that the plugin works with.
