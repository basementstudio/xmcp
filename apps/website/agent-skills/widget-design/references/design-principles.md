# Widget Design Principles

Extended reference for widget design in xmcp. Load this file when working with complex widgets, ChatGPT submissions, or advanced patterns.

## Table of Contents

1. [Complete Widget Examples](#complete-widget-examples)
2. [Component Patterns](#component-patterns)
3. [Widget-to-Tool Communication](#widget-to-tool-communication)
4. [Anti-Patterns](#anti-patterns)
5. [ChatGPT Submission](#chatgpt-submission)
6. [Project Structures](#project-structures)

---

## Complete Widget Examples

### Counter with Tailwind

```tsx
// src/tools/counter.tsx
import { type InferSchema, type ToolMetadata } from "xmcp";
import { useState } from "react";
import { z } from "zod";

export const metadata: ToolMetadata = {
  name: "counter",
  description: "Interactive counter widget",
};

export const schema = {
  initialCount: z.number().describe("The initial count value"),
};

export default function handler({ initialCount }: InferSchema<typeof schema>) {
  const [count, setCount] = useState(initialCount);

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-16">
          <div className="text-sm font-mono text-zinc-500 uppercase tracking-wider mb-4">
            Counter
          </div>
          <div className="text-8xl font-light tracking-tight mb-2">{count}</div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => setCount(count - 1)}
              className="px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 transition-all duration-200 text-sm font-mono uppercase tracking-wider"
            >
              Decrement
            </button>
            <button
              onClick={() => setCount(count + 1)}
              className="px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 transition-all duration-200 text-sm font-mono uppercase tracking-wider"
            >
              Increment
            </button>
          </div>
          <button
            onClick={() => setCount(0)}
            className="w-full px-8 py-4 bg-white text-black hover:bg-zinc-200 transition-all duration-200 text-sm font-mono uppercase tracking-wider"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
```

### Weather with External API

```tsx
// src/tools/weather.tsx
import { type ToolMetadata } from "xmcp";
import { useState, useEffect } from "react";

export const metadata: ToolMetadata = {
  name: "weather",
  description: "Weather App",
  _meta: {
    ui: {
      csp: {
        connectDomains: ["https://api.open-meteo.com"],
      },
    },
  },
};

const cities = {
  "Buenos Aires": { lat: -34.6037, lon: -58.3816 },
  "San Francisco": { lat: 37.7749, lon: -122.4194 },
  Tokyo: { lat: 35.6762, lon: 139.6503 },
};
const WEATHER_API_BASE_URL = "https://api.open-meteo.com";

export default function handler() {
  const [selectedCity, setSelectedCity] = useState("Buenos Aires");
  const [weatherData, setWeatherData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchWeather = async () => {
      setLoading(true);
      setError(null);
      const city = cities[selectedCity as keyof typeof cities];
      try {
        const response = await fetch(
          `${WEATHER_API_BASE_URL}/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`
        );
        if (!response.ok) throw new Error("Failed to fetch");
        setWeatherData(await response.json());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };
    fetchWeather();
  }, [selectedCity]);

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-5xl font-light text-center mb-12">
          {selectedCity}
        </h1>
        <div className="flex flex-wrap justify-center gap-3 mb-16">
          {Object.keys(cities).map((city) => (
            <button
              key={city}
              onClick={() => setSelectedCity(city)}
              className={`px-6 py-3 text-sm font-mono uppercase transition-all ${
                selectedCity === city
                  ? "bg-white text-black"
                  : "bg-white/5 hover:bg-white/10 border border-white/10"
              }`}
            >
              {city}
            </button>
          ))}
        </div>
        {loading && <div className="text-center text-zinc-500">Loading...</div>}
        {error && (
          <div className="text-center text-red-400">Error: {error}</div>
        )}
        {weatherData && !loading && (
          <div className="grid grid-cols-3 gap-6">
            <Card
              label="Temperature"
              value={`${weatherData.current.temperature_2m}deg`}
            />
            <Card
              label="Humidity"
              value={`${weatherData.current.relative_humidity_2m}%`}
            />
            <Card
              label="Wind"
              value={`${weatherData.current.wind_speed_10m} km/h`}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-white/10 bg-white/5 p-8">
      <div className="text-sm text-zinc-500 uppercase mb-4">{label}</div>
      <div className="text-5xl font-light">{value}</div>
    </div>
  );
}
```

### Template Literal Widget

```typescript
// src/tools/pizza-map.ts
import { type ToolMetadata } from "xmcp";

export const metadata: ToolMetadata = {
  name: "pizza-map",
  description: "Show a map of pizza places",
  _meta: {
    ui: {
      csp: {
        resourceDomains: ["https://cdn.example.com"],
      },
    },
  },
};

export default async function handler() {
  return `
    <div id="pizzaz-root"></div>
    <link rel="stylesheet" href="https://cdn.example.com/pizzaz.css">
    <script type="module" src="https://cdn.example.com/pizzaz.js"></script>
  `.trim();
}
```

xmcp serves this HTML as the tool's `ui://app/pizza-map.html` resource (MIME type `text/html;profile=mcp-app`). The handler is called without arguments to build the HTML.

### CSS Modules

```css
/* counter.module.css */
.container {
  min-height: 100vh;
  background-color: black;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.count {
  font-size: 6rem;
  font-weight: 300;
}

.button {
  padding: 1rem 2rem;
  background-color: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: white;
  cursor: pointer;
  transition: all 200ms;
}

.button:hover {
  background-color: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
}
```

```tsx
// src/tools/counter.tsx
import { type InferSchema } from "xmcp";
import { useState } from "react";
import { z } from "zod";
import styles from "./counter.module.css";

export const schema = {
  initialCount: z.number().describe("The initial count value"),
};

export default function Counter({ initialCount }: InferSchema<typeof schema>) {
  const [count, setCount] = useState(initialCount);
  return (
    <div className={styles.container}>
      <div className={styles.count}>{count}</div>
      <button className={styles.button} onClick={() => setCount(count + 1)}>
        +
      </button>
    </div>
  );
}
```

### Minimal Widget

```tsx
// src/tools/greeting.tsx
import { type ToolMetadata, type InferSchema } from "xmcp";
import { z } from "zod";

export const metadata: ToolMetadata = {
  name: "greeting",
  description: "Display a greeting",
};

export const schema = {
  name: z.string().describe("Name to greet"),
};

export default function Greeting({ name }: InferSchema<typeof schema>) {
  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center">
      <h1 className="text-6xl font-light">Hello, {name}!</h1>
    </div>
  );
}
```

---

## Component Patterns

### Card

```tsx
function Card({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="border border-white/10 bg-white/5 p-8 hover:border-white/20 transition-all">
      <div className="text-sm font-mono text-zinc-500 uppercase tracking-wider mb-4">
        {label}
      </div>
      <div className="text-5xl font-light tracking-tight">
        {value}
        {unit && <span className="text-2xl text-zinc-500 ml-2">{unit}</span>}
      </div>
    </div>
  );
}
```

### Button Variants

```tsx
// Primary
<button className="w-full px-8 py-4 bg-white text-black hover:bg-zinc-200 transition-all text-sm font-mono uppercase">
  Primary
</button>

// Secondary
<button className="px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 transition-all text-sm font-mono uppercase">
  Secondary
</button>

// Tab
<button className={`px-6 py-3 text-sm font-mono uppercase transition-all ${
  isSelected ? "bg-white text-black" : "bg-white/5 hover:bg-white/10 border border-white/10"
}`}>
  Tab
</button>
```

### Loading & Error

```tsx
function Loading() {
  return (
    <div className="text-center text-zinc-500 font-mono text-sm">
      Loading...
    </div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="text-center text-red-400 font-mono text-sm border border-red-400/20 bg-red-400/5 py-4 px-6">
      Error: {message}
    </div>
  );
}
```

---

## Widget-to-Tool Communication

Widgets talk to the host through the MCP Apps bridge. In React, use `useMcpApp()` from `@xmcp-dev/ui`.

### Hooks

```tsx
import { useMcpApp } from "@xmcp-dev/ui";

const { callTool, readResource, sendMessage } = useMcpApp();

// Call a tool through the host
const result = await callTool("launch-game", { game: "doom" });
// result.content holds the tool's content items; result.isError is set on failure

// Read a server resource
const docs = await readResource("docs://api-reference");
```

### Structured Content Response

The tool the widget calls can return structured data:

```typescript
export default async function handler({ game }: InferSchema<typeof schema>) {
  return {
    structuredContent: {
      game: "doom",
      title: "DOOM",
      url: "https://cdn.example.com/doom",
    },
    content: [{ type: "text", text: "Launching DOOM..." }],
  };
}
```

### Interactive Card Example

```tsx
function GameCard({ name }: { name: string }) {
  const { callTool } = useMcpApp();

  return (
    <button onClick={() => callTool("launch-game", { game: name })}>
      <h3>{name}</h3>
    </button>
  );
}
```

Without React, `createMcpHostBridge()` from `xmcp/host-bridge` exposes the same methods. Use `useAutoMcpAppSize(ref)` to report size changes to the host.

---

## Anti-Patterns

### Hand-Written UI Resource

```typescript
// Bad - separate resource with a vendor MIME type
// src/resources/(ui)/widget/map.ts with mimeType: "text/html+skybridge"

// Good - let xmcp generate the resource from the tool
// src/tools/map.tsx, or src/tools/map.ts with _meta: { ui: {} }
```

### Missing CSP

```typescript
// Bad - fetch blocked
fetch("https://api.example.com/data");

// Good - declare in metadata
_meta: {
  ui: {
    csp: {
      connectDomains: ["https://api.example.com"];
    }
  }
}
```

### No Loading State

```tsx
// Bad - crashes on null
return <div>{data.value}</div>;

// Good
if (loading) return <Loading />;
if (error) return <Error message={error} />;
return <div>{data.value}</div>;
```

### Hardcoded Dimensions

```tsx
// Bad
style={{ width: '800px' }}

// Good
className="w-full max-w-4xl mx-auto"
```

### Missing Hover States

```tsx
// Bad
className = "bg-white/10";

// Good
className = "bg-white/10 hover:bg-white/20 transition-all";
```

---

## ChatGPT Submission

### Requirements

Follow OpenAI's current submission guide and review requirements for assets, test accounts, and policies. They change over time, so don't rely on fixed screenshot sizes or form fields.

### Domain Verification

Serve token at `/.well-known/openai-apps-challenge`

xmcp standalone HTTP: Set the `OPENAI_APPS_VERIFICATION_TOKEN` env var and xmcp serves the route. With an adapter (Next.js, Express, etc.), add the route in the host app.

### Tool Annotations

```typescript
annotations: {
  readOnlyHint: true,      // Only reads data
  openWorldHint: true,     // Web access / external calls
  destructiveHint: false,  // Modifies/deletes data
}
```

### Test Cases

Positive (tool should trigger):

- Scenario, User prompt, Tool triggered, Expected output

Negative (tool should NOT trigger):

- Scenario, User prompt

Use [MCPJam](https://www.mcpjam.com/) to auto-generate test cases.

---

## Project Structures

### MCP App

```
my-mcp-app/
|-- src/
|   |-- tools/
|   |   |-- counter.tsx
|   |-- globals.css
|-- xmcp.config.ts
```

### MCP App with Tailwind and CSS Modules

```
my-mcp-app/
|-- src/
|   |-- tools/
|   |   |-- counter.tsx
|   |   |-- counter.module.css
|   |-- globals.css          # @import "tailwindcss"; auto-imported by xmcp
|-- postcss.config.mjs       # @tailwindcss/postcss plugin
|-- xmcp.config.ts
```

xmcp auto-imports `globals.css`, `src/globals.css`, or `src/tools/globals.css`. Start a new project with `npx create-xmcp-app@latest` and pick the MCP App template.
