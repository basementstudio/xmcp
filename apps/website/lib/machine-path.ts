export const machineSections = [
  "home",
  "docs",
  "templates",
  "integrations",
  "showcase",
  "guides",
  "compare",
  "blog",
  "changelog",
  "faq",
  "telemetry",
];

export function machinePath(path: string) {
  if (path === "/") return "/ai/home";
  if (path.endsWith(".md") || path.endsWith(".mdx")) return;
  const section = path.split("/")[1];
  if (machineSections.includes(section)) return `/ai${path}`;
}
