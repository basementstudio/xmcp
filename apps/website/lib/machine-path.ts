// Each shortcut is a unique letter in its section label.
export const machineSections = {
  home: "h",
  docs: "d",
  templates: "t",
  integrations: "i",
  showcase: "s",
  guides: "g",
  compare: "c",
  blog: "b",
  changelog: "l",
  faq: "f",
  telemetry: "e",
};

export function machinePath(path: string) {
  if (path === "/") return "/ai/home";
  if (path.endsWith(".md") || path.endsWith(".mdx")) return;
  const section = path.split("/")[1];
  if (Object.hasOwn(machineSections, section)) return `/ai${path}`;
}
