import { agentSkillsUrl } from "@/lib/agent-skills-url";

interface SkillIndexEntry {
  name: string;
  description: string;
}

export const metadata = {
  name: "list-skills",
  description:
    "List the xmcp Agent Skills for building MCP servers, with the name and description of each. Read one with get-skill.",
  annotations: {
    title: "List xmcp Agent Skills",
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function listSkills() {
  const response = await fetch(agentSkillsUrl("index.json"));
  if (!response.ok) {
    return `Skills index error: ${response.status}`;
  }

  const { skills } = (await response.json()) as { skills: SkillIndexEntry[] };
  return skills
    .map((skill) => `- ${skill.name}: ${skill.description}`)
    .join("\n");
}
