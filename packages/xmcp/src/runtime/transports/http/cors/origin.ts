import type { CorsConfig } from "@/config";

export function isOriginAllowed(
  origin: string | null | undefined,
  allowed: CorsConfig["origin"]
): boolean {
  if (origin == null) return true;
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  if (url.origin !== origin || !["http:", "https:"].includes(url.protocol)) {
    return false;
  }
  if (Array.isArray(allowed)) return allowed.includes(origin);
  return allowed === origin || allowed === "*" || allowed === true;
}

export function isWebOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || isOriginAllowed(origin, HTTP_CORS_CONFIG.origin);
}
