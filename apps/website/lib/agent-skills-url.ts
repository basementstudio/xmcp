import { getBaseUrl } from "@/lib/base-url";

export function agentSkillsUrl(...segments: string[]): string {
  const path = segments.map(encodeURIComponent).join("/");
  return `${getBaseUrl()}/.well-known/agent-skills/${path}`;
}
