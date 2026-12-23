// Run against `next start`, or set SEO_BASE_URL to a deployed preview.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

const base = process.env.SEO_BASE_URL ?? "http://localhost:3100";
const canonicalOrigin = "https://xmcp.dev";
const normalize = (url) => {
  const parsed = new URL(url, canonicalOrigin);
  return parsed.pathname.replace(/\/$/, "") || "/";
};
const attrs = (tag) =>
  Object.fromEntries(
    [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((match) => [
      match[1],
      match[2],
    ])
  );
const get = (path, headers) => fetch(`${base}${path}`, { headers });
const sitemapResponse = await get("/sitemap.xml");
assert.equal(sitemapResponse.status, 200);
const xml = await sitemapResponse.text();
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
assert.equal(new Set(urls).size, urls.length, "duplicate sitemap URLs");
assert(urls.every((url) => url.startsWith(`${canonicalOrigin}/`)));
const paths = new Set(urls.map(normalize));
assert(paths.has("/guides"));
assert(paths.has("/compare"));
assert(paths.has("/integrations"));
assert(!paths.has("/docs/integrations"));
assert(!paths.has("/terminal"));
for (const entry of xml.matchAll(/<url>(.*?)<\/url>/gs)) {
  const path = normalize(entry[1].match(/<loc>(.*?)<\/loc>/)[1]);
  if (
    [
      "/",
      "/docs",
      "/guides",
      "/compare",
      "/integrations",
      "/blog",
      "/templates",
      "/faq",
      "/showcase",
      "/telemetry",
      "/changelog",
    ].includes(path)
  ) {
    assert(
      !entry[1].includes("<lastmod>"),
      `invented collection date: ${path}`
    );
  }
}

async function contentFiles(directory, suffix) {
  const entries = await readdir(new URL(directory, import.meta.url), {
    recursive: true,
    withFileTypes: true,
  });
  return entries.filter(
    (entry) => entry.isFile() && entry.name.endsWith(suffix)
  );
}
const docs = await contentFiles("../content/docs/", ".mdx");
for (const file of docs) {
  const root = new URL("../content/docs/", import.meta.url).pathname;
  const slug = `${file.parentPath}/${file.name}`
    .slice(root.length)
    .replace(/\.mdx$/, "")
    .replace(/(^|\/)index$/, "");
  assert(paths.has(normalize(`/docs/${slug}`)), `missing doc: ${slug}`);
}
const guides = [];
const hiddenArticles = new Set();
for (const file of await contentFiles("../content/blog/", ".mdx")) {
  const content = await readFile(`${file.parentPath}/${file.name}`, "utf8");
  const path = `/blog/${file.name.slice(0, -4)}`;
  assert(paths.has(path), `missing article: ${path}`);
  if (/^hidden: true$/m.test(content)) {
    hiddenArticles.add(path);
    continue;
  }
  const category = content.match(/^category: ["']?([^"'\n]+)["']?$/m)?.[1];
  if (category !== "engineering" && category !== "changelog") guides.push(path);
}
const graph = new Map();
const faqAnswers = new Map();
const mirrors = new Map();
const machineLinks = new Set();
const titles = new Set();
const descriptions = new Set();
const broken = [];
const breadcrumbTargets = new Set();
for (const path of paths) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  assert(!/noindex/i.test(response.headers.get("x-robots-tag") ?? ""), path);
  const html = await response.text();
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
  assert(title && !titles.has(title), `missing or duplicate title: ${path}`);
  titles.add(title);
  const tags = [...html.matchAll(/<(?:link|meta)\s[^>]*>/g)].map((match) =>
    attrs(match[0])
  );
  const canonical = tags.find((tag) => tag.rel === "canonical")?.href;
  assert.equal(
    canonical?.replace(/\/$/, ""),
    `${canonicalOrigin}${path}`.replace(/\/$/, ""),
    path
  );
  const description = tags.find((tag) => tag.name === "description")?.content;
  assert(
    description && !descriptions.has(description),
    `missing or duplicate description: ${path}`
  );
  descriptions.add(description);
  assert(
    !tags.some(
      (tag) =>
        ["robots", "googlebot"].includes(tag.name) &&
        /noindex/i.test(tag.content)
    ),
    path
  );
  assert(/<h1[\s>]/.test(html), `missing heading: ${path}`);
  const links = [...html.matchAll(/<a\s[^>]*>/g)]
    .map((match) => attrs(match[0]).href)
    .filter(Boolean);
  if (links.includes("#main-content")) {
    assert(html.includes('id="main-content"'), `missing skip target: ${path}`);
  }
  if (["/compare", "/guides", "/integrations"].includes(path)) {
    for (const key of ["og:image", "twitter:image"]) {
      assert(
        tags.some(
          (tag) =>
            (tag.property ?? tag.name) === key &&
            tag.content?.startsWith("https://")
        ),
        `missing ${key}: ${path}`
      );
    }
  }
  if (path === "/templates") {
    for (const target of paths) {
      if (/^\/templates\/[^/]+$/.test(target))
        assert(
          links.includes(target),
          `template missing from initial HTML: ${target}`
        );
    }
  }
  const mirror = path === "/" ? "/ai/home" : `/ai${path}`;
  assert(links.includes(mirror), `missing Machine link on ${path}`);
  const machineResponse = await get(mirror);
  assert.equal(machineResponse.status, 200, mirror);
  const machine = await machineResponse.text();
  const machineTags = [...machine.matchAll(/<(?:link|meta)\s[^>]*>/g)].map(
    (match) => attrs(match[0])
  );
  assert.equal(
    normalize(machineTags.find((tag) => tag.rel === "canonical")?.href),
    path,
    mirror
  );
  assert.match(
    machineTags.find((tag) => tag.name === "robots")?.content ?? "",
    /noindex/,
    mirror
  );
  assert.deepEqual(
    machineTags
      .filter((tag) => tag.name === "theme-color")
      .map((tag) => tag.content),
    ["#050505"],
    mirror
  );
  if (path === "/") {
    const keys = new Set();
    for (const [tag] of machine.matchAll(
      /<a\s[^>]*aria-keyshortcuts="[^"]+"[^>]*>/g
    )) {
      const shortcut = attrs(tag);
      const key = shortcut["aria-keyshortcuts"];
      assert.match(key, /^[a-z]$/, tag);
      assert(shortcut["aria-label"].toLowerCase().includes(key), tag);
      assert(!keys.has(key), `duplicate Machine shortcut: ${key}`);
      keys.add(key);
    }
    assert(keys.size > 0, "missing Machine shortcuts");
  }
  assert(machine.includes(`href="${path}">Human</a>`), mirror);
  assert(
    machine.includes("<article>") && !machine.includes("data-persistent-hero"),
    mirror
  );
  const markdownPath = path === "/" ? "/index.md" : `${path}.md`;
  for (const [url, metadata] of [
    [path, tags],
    [mirror, machineTags],
  ]) {
    const alternate = metadata.find(
      (tag) => tag.rel === "alternate" && tag.type === "text/markdown"
    );
    assert.equal(alternate?.href, `${canonicalOrigin}${markdownPath}`, url);
  }
  assert(machine.includes(`href="${markdownPath}">Raw .md</a>`), mirror);
  const [direct, negotiated] = await Promise.all([
    get(markdownPath),
    get(path, { Accept: "text/markdown" }),
  ]);
  for (const result of [direct, negotiated]) {
    assert.equal(result.status, 200, result.url);
    assert.match(
      result.headers.get("content-type") ?? "",
      /^text\/markdown\b/,
      result.url
    );
  }
  // The negotiated response already lives at the canonical URL.
  assert.equal(
    direct.headers.get("link"),
    `<${canonicalOrigin}${path}>; rel="canonical"`,
    markdownPath
  );
  const markdown = await direct.text();
  assert(markdown.startsWith("# "), markdownPath);
  assert(markdown === (await negotiated.text()), `Markdown mismatch: ${path}`);
  if (path === "/integrations") {
    for (const integration of paths)
      if (integration.startsWith("/docs/integrations/"))
        assert(markdown.includes(integration), integration);
  }
  if (path.startsWith("/templates/category/")) {
    const listed = [
      ...markdown.matchAll(
        /\]\(https:\/\/xmcp\.dev(\/templates\/[^/\s]+)\.md\)/g
      ),
    ].map((match) => match[1]);
    const cards = links.filter((link) => /^\/templates\/[^/]+$/.test(link));
    assert(cards.length, path);
    const machineCards = [
      ...machine.matchAll(/<a\s[^>]*href="\/ai(\/templates\/[^/"]+)"/g),
    ].map((match) => match[1]);
    assert.deepEqual(new Set(listed), new Set(cards), path);
    assert.deepEqual(new Set(machineCards), new Set(cards), mirror);
  }
  if (path === "/telemetry") {
    assert(markdown.includes("npx xmcp telemetry disable"), path);
    assert(markdown.includes("XMCP_TELEMETRY_DISABLED=true"), path);
  }
  if (path === "/showcase") {
    const servers = await contentFiles("../content/showcase/", ".md");
    for (const file of servers) {
      const entry = await readFile(`${file.parentPath}/${file.name}`, "utf8");
      const connection = entry.match(
        /^connection: ["']?([^"'\n]+)["']?$/m
      )?.[1];
      assert(connection && markdown.includes(connection), file.name);
    }
  }
  mirrors.set(
    mirror,
    new Set([...machine.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))
  );
  for (const match of machine.matchAll(/<a\s[^>]*>/g)) {
    const href = attrs(match[0]).href;
    if (href?.startsWith("/ai/")) machineLinks.add(href);
  }
  graph.set(
    path,
    new Set(
      links
        .filter(
          (link) =>
            (link.startsWith("/") && !link.startsWith("//")) ||
            link.startsWith(`${canonicalOrigin}/`)
        )
        .map(normalize)
    )
  );
  for (const script of html.matchAll(
    /<script type="application\/ld\+json">(.*?)<\/script>/gs
  )) {
    const parsed = JSON.parse(script[1]);
    for (const schema of Array.isArray(parsed) ? parsed : [parsed]) {
      if (path === "/faq" && schema["@type"] === "FAQPage") {
        for (const item of schema.mainEntity) {
          faqAnswers.set(new URL(item.url).hash, item.acceptedAnswer.text);
        }
      }
      if (schema["@type"] === "BreadcrumbList") {
        for (const item of schema.itemListElement)
          breadcrumbTargets.add(normalize(item.item));
      }
    }
  }
}
for (const href of machineLinks) {
  const { pathname, hash } = new URL(href, canonicalOrigin);
  const ids = mirrors.get(pathname);
  assert(ids, `missing Machine page: ${href}`);
  if (hash) assert(ids.has(hash.slice(1)), `missing Machine anchor: ${href}`);
}
const depths = new Map([["/", 0]]);
for (const [path, depth] of depths) {
  for (const link of graph.get(path) ?? []) {
    if (paths.has(link) && !depths.has(link)) depths.set(link, depth + 1);
  }
}
for (const path of paths) {
  if (hiddenArticles.has(path)) {
    assert(
      ![...graph.values()].some((links) => links.has(path)),
      `hidden article linked on-site: ${path}`
    );
    continue;
  }
  assert(depths.has(path), `unreachable from homepage: ${path}`);
}
for (const path of guides) {
  assert(graph.get("/guides").has(path), `missing guide hub link: ${path}`);
  assert(depths.get(path) <= 2, `guide deeper than two links: ${path}`);
}
for (const path of paths) {
  if (path.startsWith("/docs/integrations/"))
    assert(
      graph.get("/integrations").has(path),
      `missing integration link: ${path}`
    );
}
// Include stale section links, not just sitemap URLs, in the crawl.
for (const path of new Set(
  [...graph.values()]
    .flatMap((links) => [...links])
    .concat([...breadcrumbTargets])
)) {
  if (
    !paths.has(path) &&
    !mirrors.has(path) &&
    !path.includes(".") &&
    !path.startsWith("/api/") &&
    path !== "/mcp"
  ) {
    const response = await get(path);
    if (response.status >= 400) broken.push(`${path}: ${response.status}`);
  }
}
assert.deepEqual(broken, [], "broken internal links or breadcrumbs");
assert.equal(
  (await get("/templates/category/unknown-seo-check.md")).status,
  404
);
const missing = await get("/this-page-does-not-exist-seo-check");
assert.equal(missing.status, 404);
const notFoundHtml = await missing.text();
assert.match(notFoundHtml, /<header\b/);
assert.match(notFoundHtml, /<footer\b/);
assert.match(notFoundHtml, /aria-label="Site mode"/);
assert.match(notFoundHtml, /id="not-found-title"/);
assert.equal(
  (await get("/docs/this-page-does-not-exist-seo-check")).status,
  404
);
assert(/noindex/.test(await (await get("/terminal")).text()));

// The integrations hub left the docs; old links redirect to it.
assert.equal((await get("/docs/integrations/index")).status, 404);
const hub = await get("/docs/integrations");
assert.equal(new URL(hub.url).pathname, "/integrations");
assert(
  (await hub.text()).includes(
    "<title>MCP Server Integrations for TypeScript | xmcp</title>"
  )
);
const hubMarkdown = await get("/docs/integrations.md");
assert.equal(new URL(hubMarkdown.url).pathname, "/integrations.md");
const oldComparison = await get("/blog/xmcp-vs-fastmcp-vs-mcp-sdk");
assert.equal(
  new URL(oldComparison.url).pathname,
  "/blog/best-mcp-server-frameworks"
);

// Search and AI retrieval share the same public content and discovery indexes.
const robots = await (await get("/robots.txt")).text();
assert(/User-Agent: \*/i.test(robots));
assert(/^Allow: \/$/m.test(robots));
assert(!/^Disallow:\s*\S/m.test(robots));
assert(robots.includes(`${canonicalOrigin}/sitemap.xml`));
const discovery = await (await get("/llms.txt")).text();
const fullText = await (await get("/llms-full.txt")).text();
const faqMarkdown = await (await get("/faq.md")).text();
const adapters = faqAnswers.get("#framework-integrations");
assert(adapters, "missing framework FAQ structured data");
for (const [, title] of discovery.matchAll(
  /^- \[(.+?)\]\(\/docs\/adapters\//gm
)) {
  assert(adapters.includes(title), `FAQ missing adapter: ${title}`);
}
assert.match(faqAnswers.get("#discoverability"), /Next\.js.*serverCardHandler/);
for (const [hash, answer] of faqAnswers) {
  assert(faqMarkdown.includes(answer), `FAQ Markdown mismatch: ${hash}`);
}
// Check actual exports so JSX examples inside code fences stay legal.
const prose = fullText.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, "");
const rawComponent = prose.match(
  /<(?:Callout|TerminalTabs|TerminalPrompt|ConceptBox(?:es)?|McpConnect|Video|OAuthPlugins|MonetizationPlugins)\b/
);
assert(!rawComponent, `unrendered Markdown component: ${rawComponent?.[0]}`);
const installation = await (
  await get("/docs/getting-started/installation.md")
).text();
const gettingStarted = await (
  await get("/llms-full/getting-started.txt")
).text();
assert(gettingStarted.includes(installation));
assert(fullText.includes(installation));
for (const manager of ["pnpm", "npm", "yarn", "bun"]) {
  assert(
    installation.includes(`**${manager}**\n\n\`\`\`bash\n${manager} `),
    manager
  );
}
assert(installation.includes("@xmcp-dev/compiler"));
const setup = await (await get("/docs/guides/xmcp-mcp-server.md")).text();
assert(
  setup.includes(
    'claude mcp add --transport http "xmcp-docs" "https://xmcp.dev/mcp"'
  )
);
assert(setup.includes("[mcp_servers.xmcp-docs]"));
assert(fullText.includes(setup));
for (const path of paths) {
  if (
    path === "/guides" ||
    path === "/compare" ||
    path === "/integrations" ||
    path.startsWith("/docs") ||
    path.startsWith("/blog/")
  )
    assert(
      discovery.includes(`](${path})`),
      `missing text discovery link: ${path}`
    );
  if (path.startsWith("/docs") || path.startsWith("/blog/"))
    assert(
      fullText.includes(`(${path})`),
      `missing full-text content: ${path}`
    );
}
for (const agent of [
  "Googlebot",
  "bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "xmcp-public-retrieval-check",
]) {
  const response = await get("/guides", { "User-Agent": agent });
  assert.equal(response.status, 200, agent);
  assert((await response.text()).includes("MCP guides"), agent);
}

console.log(
  `SEO crawl passed: ${paths.size} pages, ${guides.length} guides within two links, complete integrations and Markdown mirrors.`
);
