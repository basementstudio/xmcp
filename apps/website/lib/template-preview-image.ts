type PreviewFallbackInput = {
  previewUrl?: string;
  category?: string;
  tags?: string[];
};

const GLOBAL_FALLBACK_SRC = "/templates/fallback.svg";
const NEXTJS_FALLBACK_SRC = "/templates/nextjs.svg";

const PROVIDER_FALLBACKS: Record<string, string> = {
  x: "/templates/x.svg",
  grok: "/templates/grok.svg",
  browserbase: "/templates/browserbase.svg",
  staticbox: "/templates/staticbox.svg",
  firecrawl: "/templates/firecrawl.svg",
  github: "/templates/github.svg",
  linear: "/templates/linear.svg",
  resend: "/templates/resend.svg",
  paper: "/templates/paper.svg",

  auth0: "/templates/auth0.svg",
  betterauth: "/templates/betterauth.svg",
  clerk: "/templates/clerk.svg",
  cloudflare: "/templates/cloudflare.svg",
  express: "/templates/express.svg",
  fastify: "/templates/fastify.svg",
  nestjs: "/templates/nestjs.svg",
  nextjs: NEXTJS_FALLBACK_SRC,
  polar: "/templates/polar.svg",
  react: "/templates/react.svg",
  scalekit: "/templates/scalekit.svg",
  tailwind: "/templates/tailwind.svg",
  typescript: "/templates/typescript.svg",
  workos: "/templates/workos.svg",
};

const PROVIDER_ALIASES: Record<string, keyof typeof PROVIDER_FALLBACKS> = {
  betterauthjs: "betterauth",
  cloudflareworkers: "cloudflare",
  nest: "nestjs",
  next: "nextjs",
  nextj: "nextjs",
};

function normalizeProviderLabel(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function resolveProviderFallback(
  category?: string,
  tags?: string[]
): string | undefined {
  const candidates = [category, ...(tags ?? [])];

  for (const rawCandidate of candidates) {
    if (!rawCandidate || rawCandidate.trim().length === 0) continue;

    const normalized = normalizeProviderLabel(rawCandidate);
    const mappedProvider =
      PROVIDER_ALIASES[normalized] ??
      (normalized as keyof typeof PROVIDER_FALLBACKS);
    const fallback = PROVIDER_FALLBACKS[mappedProvider];

    if (fallback) {
      return fallback;
    }
  }

  return undefined;
}

export function resolveTemplatePreviewImage({
  previewUrl,
  category,
  tags,
}: PreviewFallbackInput) {
  if (previewUrl) {
    return {
      src: previewUrl,
      isFallback: false,
      isNextJsFallback: false,
    };
  }

  const fallbackSrc =
    resolveProviderFallback(category, tags) ?? GLOBAL_FALLBACK_SRC;

  return {
    src: fallbackSrc,
    isFallback: true,
    isNextJsFallback: fallbackSrc === NEXTJS_FALLBACK_SRC,
  };
}

/** Keep arbitrary template-hosted images working without broadening the optimizer allowlist. */
export function shouldBypassImageOptimization(src: string): boolean {
  if (/\.svg(?:[?#]|$)/i.test(src)) return true;
  if (src.startsWith("/") && !src.startsWith("//")) return false;
  try {
    const url = new URL(src);
    return ![
      "raw.githubusercontent.com",
      "avatars.githubusercontent.com",
    ].includes(url.hostname);
  } catch {
    return true;
  }
}
