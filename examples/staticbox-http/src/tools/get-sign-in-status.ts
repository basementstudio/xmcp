import type { ToolMetadata } from "xmcp";
import {
  signInStatusResponse,
  staticboxRequest,
  toolError,
} from "../staticbox";

// The plain object returned below becomes structuredContent.
export const outputSchema = signInStatusResponse.shape;

export const metadata: ToolMetadata = {
  name: "get-sign-in-status",
  description:
    "Check whether the user pressed Done after request-sign-in. Call it once the user says they have finished, then use read-page to confirm the page is signed in. active is false when no request is open.",
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
};
export default async function getSignInStatus() {
  const status = await staticboxRequest("handoff", signInStatusResponse);
  return status.ok ? status.data : toolError(status.error);
}
