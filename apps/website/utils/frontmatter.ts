import matter from "gray-matter";
import { load } from "js-yaml";

function parseYaml(input: string): object {
  return (load(input) ?? {}) as object;
}

export function parseFrontmatter(input: string) {
  return matter(input, {
    engines: {
      yaml: parseYaml,
    },
  });
}
