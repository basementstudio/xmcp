---
name: prompt-design
description: Design MCP prompts to expose reusable prompt templates. Use when creating parameterized prompts in xmcp.
---

# Create xmcp Prompt

You are helping the user create a new xmcp prompt. Follow this interactive workflow.

## Step 1: Gather Information

Before generating any code, ask the user:

1. **Prompt name** (if not provided): What should the prompt be named? (Use kebab-case)

2. **Prompt type**: Ask which type of prompt they need:
   - **Simple** - Static prompt text without parameters
   - **Parameterized** - Prompt with user-provided parameters (most common)
   - **Multi-message** - Returns a conversation (`PromptMessage[]`), such as few-shot examples

3. **Parameters** (if parameterized): What inputs should the prompt accept?
   - Parameter name
   - Type (string or enum; MCP sends prompt arguments as strings)
   - Description
   - Whether it's optional
   - Any validation or default values

4. **Role** (single-message prompts): What role should the message have?
   - **user** - Prompt from user perspective (most common; set it explicitly)
   - **assistant** - Prompt as assistant response template (the default)

5. **Use case**: What is the prompt designed for?
   - Code review
   - Documentation generation
   - Data analysis
   - Content creation
   - Other specific task

## Step 2: Generate the Prompt

Create the prompt file in `src/prompts/`:

### File Location

```
src/prompts/{prompt-name}.ts
```

You can also scaffold a starter file with `npx xmcp create prompt <name>`.

## Prompt Structure Reference

An xmcp prompt file has three exports:

```typescript
// 1. Schema (optional) - Define parameters with Zod
export const schema = {/* ... */};

// 2. Metadata (optional) - Prompt configuration
export const metadata: PromptMetadata = {/* ... */};

// 3. Handler (required) - Default export function
export default function handler(params?) {
  /* ... */
}
```

## Quick Reference

### Essential Imports

```typescript
import { type PromptMetadata } from "xmcp";

// For parameterized prompts
import { z } from "zod";
import { type InferSchema, type PromptMetadata } from "xmcp";

// For multi-message prompts
import { type PromptMessage } from "xmcp";
```

### Metadata Fields

| Field         | Type     | Required | Description                                                           |
| ------------- | -------- | -------- | --------------------------------------------------------------------- |
| `name`        | string   | No*      | Unique prompt identifier                                              |
| `title`       | string   | No       | Human-readable title                                                  |
| `description` | string   | No       | What this prompt does                                                 |
| `role`        | string   | No       | "user" or "assistant" for single-message returns (default: assistant) |
| `tags`        | string[] | No       | Labels for `components` include/exclude rules                         |
| `enabled`     | boolean  | No       | Set `false` to skip registration                                      |
| `icons`       | Icon[]   | No       | Icons clients may display                                             |
| `_meta`       | object   | No       | Extra metadata exposed in `prompts/list`                              |

*When metadata is omitted, xmcp uses the filename as the prompt name and title. If you export `metadata` typed as `PromptMetadata`, `name`, `title`, and `description` are required.

### Handler Return Types

| Return Type                                         | Use Case                                              |
| --------------------------------------------------- | ----------------------------------------------------- |
| `string` or `number`                                | Simple text prompt (one message with `metadata.role`) |
| `{ type: "text", text: string }`                    | Explicit text content                                 |
| `{ type: "image", data: base64, mimeType: string }` | Image content                                         |
| `PromptMessage[]`                                   | Multiple messages, each `{ role, content }`           |
| `GetPromptResult`                                   | `{ description?, messages, _meta? }`                  |

## Use Cases for Server-Exposed Prompts

MCP prompts are useful for:

1. **Standardized workflows** - Consistent code review, documentation patterns
2. **Complex templates** - Multi-step analysis prompts with structure
3. **Domain expertise** - Specialized prompts for specific domains
4. **Reusable patterns** - Common tasks that benefit from parameterization
5. **Client integration** - Prompts that MCP clients can discover and use

## Detailed Templates

For complete code templates including:

- Simple prompt patterns
- Parameterized prompts with Zod schemas
- Multi-message conversation prompts
- Autocompletion support
- Code review and documentation examples

**Read: `references/patterns.md`**

---

## Checklist After Generation

1. File created in `src/prompts/{prompt-name}.ts`
2. If using metadata, ensure it has `name`, `title`, and `description`
3. Schema uses `.describe()` for all parameters (if parameterized)
4. Handler returns appropriate content format
5. Role is set appropriately for the use case

Suggest running the project's build script (usually `xmcp build`) to verify the prompt compiles correctly.
