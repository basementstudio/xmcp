# xmcp Resource Templates Reference

This file contains detailed code templates for creating xmcp resources. Use these patterns when generating resource code.

---

## Static Resource Templates

### Template A: Simple Static Resource

Best for: Configuration, fixed content, documentation

**File: `src/resources/(config)/app.ts`**
**URI: `config://app`**

```typescript
import { type ResourceMetadata } from "xmcp";

export const metadata: ResourceMetadata = {
  name: "app-config",
  title: "Application Configuration",
  description: "Application configuration and settings",
  mimeType: "application/json",
};

export default function handler() {
  return JSON.stringify(
    {
      appName: "My Application",
      version: "1.0.0",
      features: {
        darkMode: true,
        notifications: true,
      },
    },
    null,
    2
  );
}
```

### Minimal Resource (No Metadata)

Best for: Quick prototyping, simple resources

**File: `src/resources/(config)/settings.ts`**
**URI: `config://settings`**

```typescript
// Metadata is optional - resource name defaults to filename
export default function handler() {
  return JSON.stringify({ theme: "dark", language: "en" });
}
```

**Note:** When metadata is omitted, xmcp uses the filename as the resource name.

---

### Template B: Static Text Resource

Best for: Documentation, README content, static text

**File: `src/resources/(docs)/readme.ts`**
**URI: `docs://readme`**

```typescript
import { type ResourceMetadata } from "xmcp";

export const metadata: ResourceMetadata = {
  name: "readme",
  title: "README",
  description: "Project documentation and getting started guide",
  mimeType: "text/markdown",
};

export default function handler() {
  return `# Project Documentation

## Getting Started

This is the project documentation...

## Features

- Feature 1
- Feature 2
- Feature 3
`;
}
```

---

## Dynamic Resource Templates

### Template C: Dynamic Resource with Single Parameter

Best for: User profiles, single-item lookups

**File: `src/resources/(users)/[userId]/profile.ts`**
**URI: `users://{userId}/profile`**

```typescript
import { z } from "zod";
import { type InferSchema, type ResourceMetadata } from "xmcp";

export const schema = {
  userId: z.string().describe("The unique identifier of the user"),
};

export const metadata: ResourceMetadata = {
  name: "user-profile",
  title: "User Profile",
  description: "User profile information and preferences",
  mimeType: "application/json",
};

export default async function handler({ userId }: InferSchema<typeof schema>) {
  // Fetch user data from database or API
  const user = await fetchUser(userId);

  return JSON.stringify(
    {
      id: userId,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    },
    null,
    2
  );
}
```

### Template D: Dynamic Resource with Multiple Parameters

Best for: Nested lookups, time-scoped data

**File: `src/resources/(reports)/[year]/[month]/summary.ts`**
**URI: `reports://{year}/{month}/summary`**

```typescript
import { z } from "zod";
import { type InferSchema, type ResourceMetadata } from "xmcp";

export const schema = {
  year: z
    .string()
    .regex(/^\d{4}$/)
    .describe("The year (YYYY format)"),
  month: z
    .string()
    .regex(/^\d{2}$/)
    .describe("The month (MM format)"),
};

export const metadata: ResourceMetadata = {
  name: "monthly-report",
  title: "Monthly Report",
  description: "Monthly summary report with key metrics",
  mimeType: "application/json",
};

export default async function handler({
  year,
  month,
}: InferSchema<typeof schema>) {
  const report = await generateReport(year, month);

  return JSON.stringify(
    {
      period: `${year}-${month}`,
      metrics: report.metrics,
      summary: report.summary,
      generatedAt: new Date().toISOString(),
    },
    null,
    2
  );
}
```

---

## File-Based Resource Templates

### Template E: File Content Resource

Best for: Log files, data files, uploaded content

**File: `src/resources/(files)/[filename]/content.ts`**
**URI: `files://{filename}/content`**

```typescript
import { z } from "zod";
import { readFile } from "fs/promises";
import { basename } from "path";
import { type InferSchema, type ResourceMetadata } from "xmcp";

export const schema = {
  filename: z.string().describe("The name of the file to read"),
};

export const metadata: ResourceMetadata = {
  name: "file-content",
  title: "File Content",
  description: "Read content from a file",
  mimeType: "text/plain",
};

export default async function handler({
  filename,
}: InferSchema<typeof schema>) {
  // basename() keeps the read inside /data/files
  const filepath = `/data/files/${basename(filename)}`;
  const content = await readFile(filepath, "utf-8");
  return content;
}
```

### Template F: Binary File Resource

Best for: Images, PDFs, binary data

**File: `src/resources/(assets)/[assetId]/download.ts`**
**URI: `assets://{assetId}/download`**

```typescript
import { z } from "zod";
import { readFile } from "fs/promises";
import { type InferSchema, type ResourceMetadata } from "xmcp";

export const schema = {
  assetId: z.string().describe("The asset identifier"),
};

export const metadata: ResourceMetadata = {
  name: "asset-download",
  title: "Asset Download",
  description: "Download binary asset content",
  mimeType: "application/octet-stream",
};

export default async function handler({ assetId }: InferSchema<typeof schema>) {
  const asset = await getAsset(assetId);
  const content = await readFile(asset.path);

  return {
    contents: [
      {
        uri: `assets://${assetId}/download`,
        mimeType: asset.mimeType,
        blob: content.toString("base64"),
      },
    ],
  };
}
```

---

## Nested Routing Examples

### Template G: Deeply Nested Resource

**File: `src/resources/(api)/v1/[service]/[resource]/[id]/details.ts`**
**URI: `api://v1/{service}/{resource}/{id}/details`**

```typescript
import { z } from "zod";
import { type InferSchema, type ResourceMetadata } from "xmcp";

export const schema = {
  service: z.enum(["users", "orders", "products"]).describe("The service name"),
  resource: z.string().describe("The resource type"),
  id: z.string().describe("The resource identifier"),
};

export const metadata: ResourceMetadata = {
  name: "api-resource-details",
  title: "API Resource Details",
  description: "Detailed information about an API resource",
  mimeType: "application/json",
};

export default async function handler({
  service,
  resource,
  id,
}: InferSchema<typeof schema>) {
  const data = await fetchResourceDetails(service, resource, id);
  return JSON.stringify(data, null, 2);
}
```

---

## Return Value Patterns

### Text Content (Default)

```typescript
return "Plain text content";
```

### JSON Content

```typescript
// Formatted JSON
return JSON.stringify(data, null, 2);

// Compact JSON
return JSON.stringify(data);
```

### Explicit Contents

```typescript
return {
  contents: [{ uri: "config://app", mimeType: "application/json", text: json }],
};
```

### Binary Content

```typescript
return {
  contents: [{ uri, mimeType: "image/png", blob: buffer.toString("base64") }],
};
```

A handler must return a string or a `{ contents: [...] }` result. Other object shapes throw.

---

## Scheme Folder Patterns

The first `(folder)` in the path is the URI scheme. Folders before it are ignored, and folders after it are literal path segments:

```
src/resources/
├── (docs)/
│   ├── api.ts              # → docs://api
│   └── guides/
│       └── setup.ts        # → docs://guides/setup
├── (users)/
│   ├── me/
│   │   └── profile.ts      # → users://me/profile
│   └── [userId]/
│       └── index.ts        # → users://{userId}
└── (admin)/
    └── config.ts           # → admin://config
```

To restrict who can read a resource, export an `authorize` policy from `src/middleware.ts` instead of nesting folders.

---

## Parameter Completion

### Template H: Completable URI Parameters

Export `complete` from a dynamic resource. Keys match the bracketed parameters.

**File: `src/resources/(teams)/[team]/[member]/index.ts`**
**URI: `teams://{team}/{member}`**

```typescript
import { type ResourceCompletions } from "xmcp";

export const complete: ResourceCompletions = {
  team: (value) =>
    ["engineering", "sales"].filter((team) => team.startsWith(value)),
  member: async (value, context) => {
    const names =
      context?.arguments?.team === "engineering" ? ["ada", "alan"] : ["sam"];
    return names.filter((name) => name.startsWith(value));
  },
};

export default function member({
  team,
  member,
}: {
  team: string;
  member: string;
}) {
  return `Profile for ${member} on ${team}`;
}
```

Completion only suggests values; keep validation in `schema` or the handler.

---

## Type Imports Reference

```typescript
// Core types
import {
  type ResourceMetadata,
  type ResourceCompletions,
  type InferSchema,
} from "xmcp";

// Zod for schemas
import { z } from "zod";
```

---

## Best Practices

### 1. Use Descriptive Names

```typescript
// Good
name: "user-preferences";
description: "User preference settings including theme and notification options";

// Avoid
name: "prefs";
description: "Preferences";
```

### 2. Validate Parameters with Zod

URI parameters arrive as strings, so use string-based schemas (or `z.coerce`):

```typescript
export const schema = {
  id: z.string().uuid().describe("UUID of the resource"),
  page: z.coerce.number().int().min(1).describe("Page number"),
  format: z.enum(["json", "csv", "xml"]).describe("Output format"),
};
```

### 3. Handle Errors Gracefully

```typescript
export default async function handler({ id }: InferSchema<typeof schema>) {
  try {
    const data = await fetchData(id);
    return JSON.stringify(data, null, 2);
  } catch (error) {
    return JSON.stringify({
      error: "Failed to fetch resource",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
```
