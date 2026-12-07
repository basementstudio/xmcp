---
name: widget-design
description: Best practices for designing UI widgets in xmcp. Use when creating interactive MCP Apps widgets (rendered by ChatGPT and other MCP Apps hosts), choosing between React components and template literals, designing widget layouts, handling state and data fetching, or troubleshooting widget rendering issues.
---

# Widget Design Best Practices

## Decision Framework

### Platform

xmcp builds every widget as an MCP App. ChatGPT and other MCP Apps hosts render the same widget, so there is one code path:

- **React tools (`.tsx`)**: Become widgets automatically. No `_meta` needed.
- **Template literal tools (`.ts`)**: Become widgets when `metadata._meta.ui` is set (`ui: {}` is enough).
- xmcp generates the `ui://app/{tool-name}.html` resource and links it to the tool. Don't hand-write the UI resource.
- Configure the widget through `_meta.ui`: `csp`, `domain`, `prefersBorder`, `visibility`. Older `_meta.openai` keys (`widgetAccessible`, `toolInvocation`, `widgetCSP`) do not create or configure an xmcp widget.

### Handler Type Selection

| Scenario                                  | Handler          | Reason                      |
| ----------------------------------------- | ---------------- | --------------------------- |
| User interaction needed (buttons, inputs) | React (`.tsx`)   | State management with hooks |
| Display external widget library           | Template literal | Just load scripts/styles    |
| Dynamic content from tool params          | React            | Props flow naturally        |
| Static HTML with no state                 | Template literal | Simpler, less overhead      |

**Rule of thumb**: If unsure, start with React. Converting later is harder than starting simple.

## Widget Design Principles

### 1. Widgets Are Not Web Apps

Widgets render inline in conversations. Design constraints:

- **No navigation**: Single-screen experience only
- **Limited width**: ~600-700px max in most clients
- **Sandboxed**: External resources need CSP declarations
- **Ephemeral**: May be re-rendered, don't rely on persistence

### 2. Immediate Value

Show useful content without requiring user action:

```tsx
// Bad: Requires click to see anything
export default function Widget() {
  const [data, setData] = useState(null);
  return <button onClick={fetchData}>Load Data</button>;
}

// Good: Shows data immediately
export default function Widget({ query }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetchData(query).then(setData);
  }, [query]);
  return data ? <Results data={data} /> : <Loading />;
}
```

### 3. Visual Hierarchy in Limited Space

With limited width, hierarchy matters more:

```tsx
<div className="space-y-4">
  {/* Label: small, muted, uppercase */}
  <div className="text-sm text-zinc-500 uppercase tracking-wider">
    Temperature
  </div>

  {/* Value: large, prominent */}
  <div className="text-5xl font-light">72°F</div>

  {/* Supporting: medium, secondary */}
  <div className="text-zinc-400">Feels like 68°F</div>
</div>
```

### 4. Every Interactive Element Needs Feedback

Users need visual confirmation that elements are interactive:

```tsx
// Bad: No visual feedback
<button className="px-4 py-2 bg-white/10">Click</button>

// Good: Hover + transition
<button className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/10 hover:border-white/20 transition-all duration-200">
  Click
</button>
```

## State Management Guidelines

### Keep State Local and Simple

Widgets are isolated. No Redux, Zustand, or external state.

```tsx
// Good: Local state with hooks
const [items, setItems] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState(null);
```

### Always Handle Three States

Every async operation has three states. Handle all of them:

```tsx
export default function Widget() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchData()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;
  if (error) return <Error message={error} />;
  return <Display data={data} />;
}
```

### Fetch on Mount, Not on Click

Widgets should show value immediately:

```tsx
// Bad: User must click to see data
<button onClick={() => fetchData()}>Load</button>;

// Good: Fetch automatically
useEffect(() => {
  fetchData();
}, []);
```

## Common Mistakes

### 1. Template Literal Without `_meta.ui`

A `.ts` tool that returns HTML renders as plain text unless it sets `_meta.ui`:

```typescript
// Broken: HTML string shown as text
export const metadata: ToolMetadata = { name: "chart", description: "..." };

// Fixed
export const metadata: ToolMetadata = {
  name: "chart",
  description: "...",
  _meta: { ui: {} },
};
```

### 2. External Fetch Without CSP

Requests blocked silently:

```typescript
// Broken: fetch fails silently
fetch("https://api.open-meteo.com/v1/forecast?...");

// Fixed: declare the origin in metadata
_meta: {
  ui: {
    csp: { connectDomains: ["https://api.open-meteo.com"] },
  },
}
```

Use `csp.resourceDomains` for scripts, stylesheets, images, and fonts loaded from other origins.

### 3. Hardcoded Dimensions

Widgets break on different screen sizes:

```tsx
// Bad
<div style={{ width: '800px' }}>...</div>

// Good
<div className="w-full max-w-2xl mx-auto">...</div>
```

### 4. No Error Boundaries

Crashes show blank widget:

```tsx
// Always wrap risky operations
try {
  const result = JSON.parse(data);
} catch {
  return <Error message="Invalid data format" />;
}
```

## Platform-Specific Notes

### Passing Data to the Widget

A React widget receives the tool's arguments as props. To load more data or trigger actions, call other tools through the host with `useMcpApp()` from `@xmcp-dev/ui`:

```tsx
import { type InferSchema } from "xmcp";
import { useMcpApp } from "@xmcp-dev/ui";
import { z } from "zod";

export const schema = {
  game: z.string().describe("Game to show"),
};

export default function Arcade({ game }: InferSchema<typeof schema>) {
  const { callTool, hostCapabilities } = useMcpApp();
  const canCallTools = Boolean(hostCapabilities?.serverTools);

  return (
    <button
      disabled={!canCallTools}
      onClick={() => callTool("launch-game", { game })}
    >
      Play {game}
    </button>
  );
}
```

`useMcpApp()` also exposes `openLink`, `requestDisplayMode`, `readResource`, `sendMessage`, `updateModelContext`, and `hostContext` (theme, locale, display mode). Without React, use `createMcpHostBridge()` from `xmcp/host-bridge`.

### Minimal Config

A widget works with just a React component:

```tsx
// This is enough for MCP Apps
export const metadata = { name: "widget", description: "..." };
export default function Widget() {
  return <div>Hello</div>;
}
```

## Quick Reference

### Widget Checklist

- `.tsx` tool, or `.ts` tool with `_meta.ui`
- `_meta.ui.csp` lists every external origin (`connectDomains`, `resourceDomains`)
- Loading, error, and empty states handled
- Layout is fluid (no fixed widths)
- Scaffold new widgets with `npx xmcp create widget <name>`

## References

See [references/design-principles.md](references/design-principles.md) for:

- Complete widget examples (counter, weather, arcade)
- Component patterns (cards, buttons, tabs)
- CSS Modules examples
- ChatGPT submission notes
- Project structure templates
