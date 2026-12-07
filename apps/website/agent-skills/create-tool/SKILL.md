---
name: create-tool
description: Create a new xmcp tool with schema, metadata, and handler. Use when the user wants to add a new tool to their xmcp project.
metadata:
  argument-hint: "[tool-name]"
---

# Create xmcp Tool

You are helping the user create a new xmcp tool. Follow this interactive workflow.

## Step 1: Gather Information

Before generating any code, ask the user:

1. **Tool name** (if not provided as argument): What should the tool be named? (Use kebab-case)

2. **Handler type**: Ask which handler type they need:
   - **Standard** - For data queries, calculations, API calls (returns string/JSON)
   - **Template Literal (HTML)** - For HTML widgets with external scripts
   - **React Component** - For interactive stateful widgets (.tsx file)

3. **Schema fields**: What parameters should the tool accept? Ask for:
   - Parameter name
   - Type (string, number, boolean, enum, array, object)
   - Description
   - Whether it's optional
   - Any validation rules

4. **Annotations**: Ask about behavior hints:
   - Is it read-only? (doesn't modify environment)
   - Is it destructive? (may delete or modify data)
   - Is it idempotent? (repeated calls have same effect)
   - Does it interact with external world? (openWorldHint)

5. **Widget support** (if Template Literal or React): Ask if they need:
   - External origins the widget loads from or fetches (CSP via `_meta.ui.csp`)
   - Rendering hints (`_meta.ui.prefersBorder`, `_meta.ui.domain`)
   - Widget-to-tool communication (`useMcpApp().callTool` from `@xmcp-dev/ui`)

6. **Output shape** (Standard only): Should it return structured data? If so, declare an `outputSchema`.

## Step 2: Generate the Tool

Create the tool file in `src/tools/` with the appropriate extension:

- `.ts` for Standard and Template Literal handlers
- `.tsx` for React Component handlers

### File Location

```
src/tools/{tool-name}.ts   # or .tsx for React
```

You can also scaffold a starter file with `npx xmcp create tool <name>` (or `npx xmcp create widget <name>` for a React `.tsx` widget).

## Tool Structure Reference

An xmcp tool file has these exports:

```typescript
// 1. Schema (optional) - Define parameters with Zod
export const schema = {/* ... */};

// 2. Metadata (optional) - Tool configuration
export const metadata: ToolMetadata = {/* ... */};

// 3. Output schema (optional) - Validates structuredContent
export const outputSchema = {/* ... */};

// 4. Handler (required) - Default export function
export default function handler(params, extra) {
  /* ... */
}
```

Without `metadata`, the tool name comes from the file name and the description is a placeholder, so set both for real tools. `schema` can also be a complete `z.object(...)` when you need cross-field refinements. Projects that enable `experimental.inferToolSchemas` in `xmcp.config.ts` can omit `schema` and let xmcp generate it from the handler's TypeScript parameter type and JSDoc; an explicit `schema` still wins.

## Quick Reference

### Essential Imports

```typescript
import { z } from "zod";
import { type InferSchema, type ToolMetadata } from "xmcp";
```

### Handler Types Summary

| Type              | Use Case                       | File Extension |
| ----------------- | ------------------------------ | -------------- |
| Standard (string) | Simple queries, calculations   | `.ts`          |
| Standard (async)  | API calls, database queries    | `.ts`          |
| Template Literal  | HTML widgets, iframes, scripts | `.ts`          |
| React Component   | Interactive stateful UIs       | `.tsx`         |
| Structured Output | Typed data with `outputSchema` | `.ts`          |
| No Parameters     | Tools that don't need input    | `.ts`          |
| With Extra Args   | Auth/context-dependent tools   | `.ts`          |

### Annotations Quick Reference

| Annotation              | Use When                           |
| ----------------------- | ---------------------------------- |
| `readOnlyHint: true`    | Tool doesn't modify environment    |
| `destructiveHint: true` | Tool may delete/modify data        |
| `idempotentHint: true`  | Repeated calls have same effect    |
| `openWorldHint: true`   | Tool interacts with external world |

### Other Metadata Fields

| Field                        | Use When                                                                |
| ---------------------------- | ----------------------------------------------------------------------- |
| `tags: ["internal"]`         | Group tools; include/exclude them with `components` in `xmcp.config.ts` |
| `enabled: false`             | Skip registering the tool                                               |
| `icons: [{ src, mimeType }]` | Show an icon in clients                                                 |
| `_meta: { ui: { ... } }`     | MCP Apps widget settings (CSP, border, domain)                          |

To restrict who can see or call a tool, export an `authorize` policy from `src/middleware.ts` rather than checking permissions inside each handler.

## Detailed Templates

For complete code templates including:

- Schema patterns (simple, validation, enum, optional, object)
- Metadata patterns (basic, annotations, MCP Apps UI)
- All handler type templates (A through G)
- Return value patterns
- Type imports reference

**Read: `references/templates.md`**

---

## Checklist After Generation

1. File created in `src/tools/{tool-name}.ts` (or `.tsx`)
2. Schema uses `.describe()` for all parameters
3. If using metadata, ensure it has descriptive `name` and `description`
4. Appropriate annotations set based on tool behavior
5. Handler matches the chosen type
6. All imports are correct
7. If `outputSchema` is declared, returned `structuredContent` matches it

Suggest running the project's build script (usually `xmcp build`) to verify the tool compiles correctly.
