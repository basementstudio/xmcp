import { z } from "zod";
import { type InferSchema } from "xmcp";
import { agentSkillsUrl } from "@/lib/agent-skills-url";

const SKILL_ENTRY_FILE = "SKILL.md";
const SKILL_NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKILL_FILE_PATTERN = /^[\w-]+(\/[\w-]+)*\.md$/;

export const schema = {
  name: z
    .string()
    .regex(SKILL_NAME_PATTERN)
    .describe("Skill name from list-skills, for example 'create-tool'"),
  file: z
    .string()
    .regex(SKILL_FILE_PATTERN)
    .describe(
      "A file the skill links to, for example 'references/templates.md'. Defaults to SKILL.md"
    )
    .optional(),
};

export const metadata = {
  name: "get-skill",
  description:
    "Read an xmcp Agent Skill as markdown: its SKILL.md instructions, or a reference file it links to. Follow the instructions to build the MCP server.",
  annotations: {
    title: "Read an xmcp Agent Skill",
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function getSkill({
  name,
  file = SKILL_ENTRY_FILE,
}: InferSchema<typeof schema>) {
  const response = await fetch(agentSkillsUrl(name, ...file.split("/")));
  if (response.status === 404) {
    return `Not found: ${name}/${file}. Call list-skills for the available skills.`;
  }
  if (!response.ok) {
    return `Skill read error: ${response.status}`;
  }
  return response.text();
}
