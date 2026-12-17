import type { CorsConfig } from "@/config";

export function isOriginAllowed(
  origin: string | null | undefined,
  allowed: CorsConfig["origin"]
): boolean {
  if (origin == null) return true;
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  if (allowed === "*" || allowed === true) {
    return url.origin === origin && ["http:", "https:"].includes(url.protocol);
  }
  if (!url.host || origin !== `${url.protocol}//${url.host}`) return false;
  return Array.isArray(allowed) ? allowed.includes(origin) : allowed === origin;
}

export function isWebOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || isOriginAllowed(origin, HTTP_CORS_CONFIG.origin);
}
