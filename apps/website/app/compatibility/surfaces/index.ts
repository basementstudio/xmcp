import type { Surface } from "../types";
import { CLAUDE_SURFACES } from "./claude";
import { EDITOR_SURFACES } from "./editors";
import { OPENAI_SURFACES } from "./openai";

export const SURFACES: readonly Surface[] = [
  ...CLAUDE_SURFACES,
  ...OPENAI_SURFACES,
  ...EDITOR_SURFACES,
];
