import type { InferSchema, ToolMetadata } from "xmcp";
import { z } from "zod";
import {
  navigationResponse,
  pageUrl,
  signInResponse,
  staticboxRequest,
  toolError,
} from "../staticbox";

export const schema = {
  url: pageUrl,
  note: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .default("Please sign in, then press Done.")
    .describe("Short instruction shown to the person in the live browser"),
};
// The plain object returned below becomes structuredContent.
export const outputSchema = {
  pageUrl: z.string(),
  viewUrl: z.url(),
  expiresAt: z.string(),
};

export const metadata: ToolMetadata = {
  name: "request-sign-in",
  description:
    "Open a page and create a private link to the live browser so the user can sign in themselves. Give viewUrl only to the user, then stop and wait for them. Never ask for a password in chat.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  },
};
export default async function requestSignIn({
  url,
  note,
}: InferSchema<typeof schema>) {
  const opened = await staticboxRequest("navigate", navigationResponse, {
    url,
  });
  if (!opened.ok) return toolError(opened.error);
  const link = await staticboxRequest("handoff", signInResponse, { note });
  if (!link.ok) return toolError(link.error);
  return {
    pageUrl: opened.data.url,
    viewUrl: link.data.view_url,
    expiresAt: link.data.expires,
  };
}
