import {
  buildOpenApiTools,
  inspectOpenApi,
  supportsOpenApiMethod,
} from "../../../../../packages/cli/src/utils/openapi";
import { projectFiles } from "./project";

export const maxBytes = 1024 * 1024;
export const sizeError =
  "Choose a JSON document up to 1 MiB. Split larger APIs by resource.";

export function message(error: unknown) {
  if (error instanceof URIError)
    return "Check percent encoding in parameter names and local references.";
  if (!(error instanceof Error) || error instanceof RangeError)
    return "Simplify deeply nested schemas and references.";
  if (error.message.includes("--auth-env"))
    return "Enter the name of the variable that holds the full Authorization header. Use letters, digits and underscores, starting with a letter or underscore.";
  if (error.message.includes("--base-url"))
    return "Set servers[0].url to an absolute HTTP(S) URL without server variables.";
  if (
    error.message.includes("same tool name") ||
    error.message.startsWith("Duplicate operation selector")
  )
    return (
      error.message +
      " Give each operation a distinct operationId after lowercasing and replacing punctuation with hyphens."
    );
  return error.message;
}

export function parseSpec(source: string) {
  if (
    source.length > maxBytes ||
    new TextEncoder().encode(source).length > maxBytes
  )
    throw new Error(sizeError);
  let input: unknown;
  try {
    input = JSON.parse(source.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(
      "Invalid JSON. Check quotes, commas and brackets, or convert YAML to JSON."
    );
  }
  const spec = inspectOpenApi(input);
  if (!spec.candidates.length)
    throw new Error("Add an HTTP operation under paths.");
  if (spec.candidates.length > 500)
    throw new Error("Split the document into groups of up to 500 operations.");
  const candidates = spec.candidates.filter(({ method }) =>
    supportsOpenApiMethod(method)
  );
  if (!candidates.length)
    throw new Error(
      "Add a GET, POST, PUT, PATCH or DELETE operation. HEAD, OPTIONS and TRACE cannot generate tools."
    );
  return { document: spec.document, candidates };
}

export function generate(
  spec: ReturnType<typeof parseSpec>,
  operations: string[],
  authEnv: string
) {
  if (!operations.length) throw new Error("Select at least one operation.");
  return projectFiles(
    buildOpenApiTools(spec.document, {
      operations,
      authEnv: authEnv.trim() || undefined,
    })
  );
}
