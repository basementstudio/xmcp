import type { StandardSchemaWithJSON } from "@modelcontextprotocol/server";
import { toJSONSchema as zodV4ToJsonSchema } from "zod/v4";
import { zodToJsonSchema } from "zod-to-json-schema";

/**
 * A single field schema from either zod major. zod v3 (>= 3.24) and zod v4
 * both expose `~standard.validate`; zod v4.2+ additionally exposes
 * `~standard.jsonSchema`. xmcp operates on fields structurally so user
 * schemas keep working regardless of which zod instance created them.
 */
export interface StandardFieldSchema {
  "~standard": {
    version: number;
    vendor: string;
    validate: (value: unknown) =>
      | { value: unknown; issues?: undefined }
      | {
          issues: ReadonlyArray<{
            message: string;
            path?: ReadonlyArray<unknown>;
          }>;
        }
      | Promise<
          | { value: unknown; issues?: undefined }
          | {
              issues: ReadonlyArray<{
                message: string;
                path?: ReadonlyArray<unknown>;
              }>;
            }
        >;
    jsonSchema?: {
      input: (options: { target: string }) => Record<string, unknown>;
      output: (options: { target: string }) => Record<string, unknown>;
    };
  };
  safeParse?: (
    value: unknown
  ) => { success: false } | { success: true; data: unknown };
}

export function isStandardFieldSchema(
  value: unknown
): value is StandardFieldSchema {
  if (typeof value !== "object" || value === null) return false;
  const standard = (value as StandardFieldSchema)["~standard"];
  return (
    typeof standard === "object" &&
    standard !== null &&
    typeof standard.validate === "function"
  );
}

/** True when the field is a zod v3 schema (no `_zod` marker, v3 `_def`). */
function isZodV3Field(field: StandardFieldSchema): boolean {
  return (
    field["~standard"].vendor === "zod" && !("_zod" in field) && "_def" in field
  );
}

function fieldToJsonSchema(
  field: StandardFieldSchema,
  target: string,
  direction: "input" | "output"
): Record<string, unknown> {
  const standard = field["~standard"];

  if (standard.jsonSchema) {
    return standard.jsonSchema[direction]({ target });
  }

  if (isZodV3Field(field)) {
    const converted = zodToJsonSchema(field as never, {
      $refStrategy: "none",
      target: target === "openapi-3.0" ? "openApi3" : "jsonSchema7",
    }) as Record<string, unknown>;
    delete converted.$schema;
    return converted;
  }

  // zod v4 below 4.2 has no `~standard.jsonSchema`; convert through the
  // module-level API (works across zod v4 instances, like the SDK's own
  // fallback).
  if (standard.vendor === "zod" && "_zod" in field) {
    try {
      const converted = zodV4ToJsonSchema(field as never) as Record<
        string,
        unknown
      >;
      delete converted.$schema;
      return converted;
    } catch (error) {
      throw new Error(
        `Failed to convert a zod schema to JSON Schema (zod v4 without ` +
          `"~standard.jsonSchema"). Upgrade to zod >= 4.2.0. ` +
          `Original error: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  throw new Error(
    `Schema library "${standard.vendor}" cannot be converted to JSON Schema. ` +
      `Use zod v3 (>= 3.25.76), zod >= 4.2.0, or a Standard Schema library ` +
      `implementing "~standard.jsonSchema".`
  );
}

function isOptionalField(
  field: StandardFieldSchema,
  direction: "input" | "output"
): boolean {
  if (typeof field.safeParse !== "function") return false;
  try {
    const result = field.safeParse(undefined);
    return (
      result.success && (direction === "input" || result.data === undefined)
    );
  } catch {
    return false;
  }
}

export type RawShape = Record<string, StandardFieldSchema>;

/**
 * Assembles a Standard Schema object from a raw `{ field: zodSchema }` shape,
 * validating and converting per field. This is what lets xmcp keep its
 * `zod ^3 || ^4` peer contract with SDK v2, which registers schemas through
 * the Standard Schema interface instead of zod instances: no `z.object()`
 * composition happens, so fields never cross zod-instance boundaries.
 *
 * The returned schema exposes the raw fields as `shape` so the SDK can find
 * `completable()` fields for `completion/complete`.
 */
export function rawShapeToStandardSchema(
  shape: RawShape,
  options: { strict?: boolean } = {}
): StandardSchemaWithJSON<Record<string, unknown>, Record<string, unknown>> & {
  shape: RawShape;
} {
  const { strict = false } = options;
  // Snapshot the fields at registration without allocating a tuple per field.
  const keys = Object.keys(shape);
  const fields = keys.map((key) => shape[key]);

  const toJsonSchema =
    (direction: "input" | "output") =>
    ({ target }: { target: string }) => {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (let i = 0; i < fields.length; i++) {
        const key = keys[i];
        const field = fields[i];
        properties[key] = fieldToJsonSchema(field, target, direction);
        if (!isOptionalField(field, direction)) required.push(key);
      }
      const jsonSchema: Record<string, unknown> = {
        type: "object",
        properties,
      };
      if (required.length > 0) jsonSchema.required = required;
      if (strict) jsonSchema.additionalProperties = false;
      return jsonSchema;
    };

  const validate = async (value: unknown) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return { issues: [{ message: "Expected an object." }] };
    }
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    const issues: Array<{ message: string; path: unknown[] }> = [];

    for (let i = 0; i < fields.length; i++) {
      const key = keys[i];
      const field = fields[i];
      const validation = field["~standard"].validate(input[key]);
      // Synchronous fields need no microtask. Async validators still run in order.
      const result = "then" in validation ? await validation : validation;
      if (result.issues) {
        for (const issue of result.issues) {
          issues.push({
            message: issue.message,
            path: [key, ...(issue.path ?? [])],
          });
        }
      } else if (key in input || result.value !== undefined) {
        output[key] = result.value;
      }
    }

    if (strict) {
      for (const key of Object.keys(input)) {
        if (!(key in shape)) {
          issues.push({ message: `Unrecognized key: "${key}"`, path: [key] });
        }
      }
    }

    return issues.length > 0 ? { issues } : { value: output };
  };

  return {
    shape,
    "~standard": {
      version: 1,
      vendor: "xmcp",
      validate,
      jsonSchema: {
        input: toJsonSchema("input"),
        output: toJsonSchema("output"),
      },
    },
  } as StandardSchemaWithJSON<
    Record<string, unknown>,
    Record<string, unknown>
  > & { shape: RawShape };
}

/** A tool schema: a `{ field: schema }` map or a complete schema. */
export type ToolSchemaInput = RawShape | StandardFieldSchema;

function isRawShape(value: unknown): value is RawShape {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every(isStandardFieldSchema)
  );
}

/**
 * Wraps a complete schema (`z.object(...)`, `z.array(...)`, a union, ...) as a
 * Standard Schema. Validation stays with the user's schema; JSON Schema
 * conversion reuses the per-field converter so zod v3 and zod v4 < 4.2 keep
 * working. Object schemas expose their fields as `shape` so the SDK can still
 * find `completable()` fields.
 */
export function completeSchemaToStandardSchema(
  schema: StandardFieldSchema
): StandardSchemaWithJSON<unknown, unknown> & { shape?: RawShape } {
  const shape = (schema as { shape?: unknown }).shape;
  return {
    ...(isRawShape(shape) ? { shape } : {}),
    "~standard": {
      version: 1,
      vendor: "xmcp",
      validate: (value: unknown) => schema["~standard"].validate(value),
      jsonSchema: {
        input: ({ target }: { target: string }) =>
          fieldToJsonSchema(schema, target, "input"),
        output: ({ target }: { target: string }) =>
          fieldToJsonSchema(schema, target, "output"),
      },
    },
  } as StandardSchemaWithJSON<unknown, unknown> & { shape?: RawShape };
}

/**
 * Converts either tool schema form for `registerTool`. `strict` only applies
 * to field maps; complete schemas keep the strictness their author chose.
 */
export function toolSchemaToStandardSchema(
  schema: ToolSchemaInput,
  options: { strict?: boolean } = {}
) {
  return isStandardFieldSchema(schema)
    ? completeSchemaToStandardSchema(schema)
    : rawShapeToStandardSchema(schema, options);
}

// Stateless HTTP registers the same exported Zod schemas on each fresh server.
// Remember only the root check, never the JSON returned to listing middleware.
const checkedObjectSchemas = new WeakSet<StandardFieldSchema>();

function canReuseObjectCheck(schema: StandardFieldSchema): boolean {
  // Only concrete Zod objects have a stable root. Lazy schemas and arbitrary
  // Standard Schema converters can change their result between registrations.
  if (schema["~standard"].vendor !== "zod" || !("shape" in schema)) {
    return false;
  }
  // Zod 4 allows metadata to override the JSON Schema type after registration.
  return (
    isZodV3Field(schema) ||
    ("meta" in schema &&
      typeof schema.meta === "function" &&
      schema.meta()?.type === undefined)
  );
}

/**
 * MCP requires tool input schemas to describe objects. Reject other roots at
 * registration so the error names the tool instead of surfacing on tools/list.
 */
export function assertObjectInputSchema(
  schema: StandardFieldSchema,
  toolName: string
): void {
  const reusable = canReuseObjectCheck(schema);
  if (reusable && checkedObjectSchemas.has(schema)) return;
  const { type } = fieldToJsonSchema(schema, "draft-2020-12", "input");
  if (type !== undefined && type !== "object") {
    throw new Error(
      `Invalid schema for tool "${toolName}": tool input schemas must describe ` +
        `an object, got JSON Schema type ${JSON.stringify(type)}.`
    );
  }
  if (reusable && type === "object") checkedObjectSchemas.add(schema);
}
