---
name: resource-design
description: Design MCP resources to expose content for LLM consumption. Use when creating static or dynamic resources in xmcp.
---

# Create xmcp Resource

You are helping the user create a new xmcp resource. Follow this interactive workflow.

## Step 1: Gather Information

Before generating any code, ask the user:

1. **Resource name** (if not provided): What should the resource be named? (Use kebab-case)

2. **Resource type**: Ask which type of resource they need:
   - **Static** - Fixed content that doesn't change (configuration, documentation)
   - **Dynamic** - Content that depends on parameters (user profiles, reports)
   - **File-based** - Content read from files (logs, data files)

3. **URI pattern**: How should the resource be accessed?
   - Simple: `config://app` or `docs://readme`
   - With parameters: `users://{userId}/profile`
   - Nested: `reports://{year}/{month}/summary`

4. **Content details**:
   - What is the content about?

5. **Parameter suggestions** (dynamic only): Should clients get autocomplete for URI parameters? If so, export `complete`.

For UI widgets, use a tool instead: xmcp generates the MCP Apps `ui://` resource for React tools and tools with `_meta.ui`.

## Step 2: Generate the Resource

Create the resource file in `src/resources/` following the routing conventions:

### File Location & Routing

Resources use file-based routing. The file path composes the URI:

```
src/resources/
├── (config)/              # URI scheme
│   └── app.ts            # → config://app
├── (users)/
│   └── [userId]/         # Dynamic segment
│       └── profile.ts    # → users://{userId}/profile
└── (docs)/
    └── readme.ts         # → docs://readme
```

**Routing conventions:**

- `(folder)` - Sets the URI scheme. Required: files without a `(scheme)` folder are skipped
- Plain folders - Literal path segments
- `[param]` folder - Dynamic parameter, becomes `{param}` in the URI template
- Filename becomes the final URI segment; `index.ts` adds no segment
- Use `[param]/index.ts`, not `[param].ts` (files named `[param].ts` are skipped)
- Schemes use lowercase letters, digits, and hyphens

Scaffold a starter file with `npx xmcp create resource "(config)/app"`. Without a `(scheme)` folder in the name, the file goes under `(app)`.

## Resource Structure Reference

An xmcp resource file has these exports:

```typescript
// 1. Metadata (optional) - Resource configuration
export const metadata: ResourceMetadata = {/* ... */};

// 2. Handler (required) - Default export function
export default function handler(params?) {
  /* ... */
}

// 3. Schema (optional) - For dynamic resources with parameters
export const schema = {/* ... */};

// 4. Complete (optional) - Suggestions for URI parameters
export const complete: ResourceCompletions = {/* ... */};
```

## Quick Reference

### Essential Imports

```typescript
import { type ResourceMetadata } from "xmcp";

// For dynamic resources
import { z } from "zod";
import { type InferSchema, type ResourceMetadata } from "xmcp";

// For parameter completion
import { type ResourceCompletions } from "xmcp";
```

### Metadata Fields

| Field         | Type     | Required | Description                                          |
| ------------- | -------- | -------- | ---------------------------------------------------- |
| `name`        | string   | No*      | Unique resource identifier                           |
| `title`       | string   | No       | Human-readable title                                 |
| `description` | string   | No       | What this resource provides                          |
| `mimeType`    | string   | No       | Content type (default: text/plain)                   |
| `size`        | number   | No       | Content size in bytes                                |
| `cacheHint`   | object   | No       | `{ ttlMs, cacheScope }` for `resources/read` caching |
| `tags`        | string[] | No       | Labels for `components` include/exclude rules        |
| `enabled`     | boolean  | No       | Set `false` to skip registration                     |
| `icons`       | Icon[]   | No       | Icons clients may display                            |
| `_meta`       | object   | No       | Extra metadata passed to clients                     |

*When metadata is omitted, xmcp uses the filename as the resource name. A `mimeType` containing `html` appends `.html` to the URI.

### Handler Return Types

| Return Type                                       | Use Case              |
| ------------------------------------------------- | --------------------- |
| `string`                                          | Simple text content   |
| `JSON.stringify(data)`                            | JSON content          |
| `{ contents: [{ uri, mimeType?, text }] }`        | Explicit text content |
| `{ contents: [{ uri, mimeType, blob: base64 }] }` | Binary content        |

xmcp fills in a missing `uri` on each `contents` item with the requested URI.

## Detailed Templates

For complete code templates including:

- Static resource patterns
- Dynamic resource with parameters
- File-based resources
- Nested routing examples
- Parameter completion

**Read: `references/patterns.md`**

---

## Checklist After Generation

1. File created in correct `src/resources/` location
2. If using metadata, ensure it has descriptive `name` and `description`
3. Schema uses `.describe()` for all parameters (if dynamic)
4. Handler returns appropriate content type
5. File path matches intended URI pattern

Suggest running the project's build script (usually `xmcp build`) to verify the resource compiles correctly.
