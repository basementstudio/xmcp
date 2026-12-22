import { readFileSync } from "node:fs";
import { join } from "node:path";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { remark } from "remark";
import remarkRehype from "remark-rehype";

export const telemetryIntro =
  "xmcp traces a handful of anonymous build events so we can keep product decisions grounded in real-world usage. You stay in control and can switch it off at any moment.";

export const telemetryBody = readFileSync(
  join(process.cwd(), "content", "telemetry-body.md"),
  "utf8"
);

export function TelemetryContent() {
  const processor = remark().use(remarkRehype);
  return telemetryBody.split(/\n(?=## )/).map((section) => (
    <section key={section.split("\n", 1)[0]}>
      {toJsxRuntime(processor.runSync(processor.parse(section)), {
        Fragment,
        jsx,
        jsxs,
        development: false,
      })}
    </section>
  ));
}
