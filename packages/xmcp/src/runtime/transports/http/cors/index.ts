import type { CorsConfig } from "@/config";
import { ServerResponse } from "http";
import { Request, Response, NextFunction, RequestHandler } from "express";
import { buildCorsHeaders } from "./headers";
import { isOriginAllowed } from "./origin";

/**
 * Sets CORS headers on the response based on the provided configuration.
 * Accepts any Node ServerResponse (or Express Response, which extends it).
 */
export function setHeaders(
  res: ServerResponse,
  config: CorsConfig,
  origin?: string
): void {
  const headers = buildCorsHeaders(config, origin);
  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value);
  }
}

export function applyMcpCors(
  res: ServerResponse,
  config: CorsConfig,
  origin?: string
): boolean {
  if (!isOriginAllowed(origin, config.origin)) {
    res.statusCode = 403;
    res.end();
    return false;
  }
  setHeaders(res, config, origin);
  return true;
}

export function cors(config: CorsConfig): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = req.headers.origin;

    setHeaders(res, config, requestOrigin);

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
}
