import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  mixin,
  Type,
} from "@nestjs/common";
import { Request, Response } from "express";
import { buildResourceMetadataUrl } from "./xmcp.utils";

export interface AuthInfo {
  token: string;
  clientId: string;
  scopes: string[];
  expiresAt?: number;
  extra?: Record<string, unknown>;
}

export interface McpAuthConfig {
  /** Verify token and return auth info. Throw an error if invalid. */
  verifyToken: (
    token: string
  ) => Promise<Omit<AuthInfo, "token">> | Omit<AuthInfo, "token">;
  /** If true, requests without tokens will be rejected. Default: true when requiredScopes is set, otherwise false */
  required?: boolean;
  /** Scopes required for access. If not provided, any valid token is accepted. */
  requiredScopes?: string[];
}

export function createMcpAuthGuard(config: McpAuthConfig): Type<CanActivate> {
  @Injectable()
  class McpAuthGuardMixin implements CanActivate {
    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();
      const response = context.switchToHttp().getResponse<Response>();
      const authHeader = request.headers.authorization;

      const resourceMetadataUrl = buildResourceMetadataUrl(request);
      const token = authHeader?.match(/^bearer\s+(\S+)\s*$/i)?.[1];
      const required =
        config.required ?? Boolean(config.requiredScopes?.length);

      // No token provided
      if (!token) {
        if (required) {
          const scopeParam = config.requiredScopes?.length
            ? `, scope="${config.requiredScopes.join(" ")}"`
            : "";
          response.setHeader(
            "WWW-Authenticate",
            `Bearer resource_metadata="${resourceMetadataUrl}"${scopeParam}`
          );
          throw new HttpException(
            "Authentication required",
            HttpStatus.UNAUTHORIZED
          );
        }
        return true; // Allow without auth
      }

      try {
        const authResult = await config.verifyToken(token);

        if (
          authResult.expiresAt !== undefined &&
          authResult.expiresAt < Date.now() / 1000
        ) {
          throw new Error("Token has expired");
        }

        // Check required scopes
        if (config.requiredScopes?.length) {
          const hasAllScopes = config.requiredScopes.every((scope) =>
            authResult.scopes.includes(scope)
          );
          if (!hasAllScopes) {
            response.setHeader(
              "WWW-Authenticate",
              `Bearer error="insufficient_scope", scope="${config.requiredScopes.join(" ")}", resource_metadata="${resourceMetadataUrl}"`
            );
            throw new HttpException("Insufficient scope", HttpStatus.FORBIDDEN);
          }
        }

        // Attach auth info to request
        (request as any).auth = {
          token,
          ...authResult,
        } satisfies AuthInfo;

        return true;
      } catch (error) {
        if (error instanceof HttpException) throw error;
        response.setHeader(
          "WWW-Authenticate",
          `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`
        );
        throw new HttpException(
          error instanceof Error ? error.message : "Invalid token",
          HttpStatus.UNAUTHORIZED
        );
      }
    }
  }

  return mixin(McpAuthGuardMixin);
}
