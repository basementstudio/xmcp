import { randomUUID } from "node:crypto";
import type { Socket } from "node:net";

import {
  NodeMcpRequestHandler,
  toNodeHandler,
} from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  McpHttpHandler,
  McpServer,
} from "@modelcontextprotocol/server";
import express, { Express, NextFunction, Request, Response } from "express";
import http from "http";

import type { CorsConfig } from "@/config/schemas";
import {
  httpRequestContextProvider,
  setHttpRequestContext,
} from "@/runtime/contexts/http-request-context";
import { Provider } from "@/runtime/middlewares/utils";
import { withMcpSpans } from "@/runtime/otel";
import { extractClientInfoFromMessages } from "@/runtime/utils/client-info";
import { findAvailablePort } from "@/runtime/utils/port-utils";
import { resolveRequestOrigin } from "@/runtime/utils/request-origin";
import {
  buildServerCard,
  endpointServerCardPath,
  SERVER_CARD_HEADERS,
  WELL_KNOWN_SERVER_CARD_PATH,
} from "@/runtime/utils/server-card";
import {
  extractToolNamesFromRequest,
  storeToolNamesOnRequestHeaders,
} from "@/runtime/utils/request-tool-names";
import { greenCheck } from "@/runtime/utils/terminal";

import homeTemplate from "../../templates/home";
import { HttpTransportOptions } from "./base-streamable-http";
import { cors } from "./cors";
import { isOriginAllowed } from "./cors/origin";
import { DEFAULT_CORS_CONFIG } from "./cors/defaults";

// Open subscription streams never finish on their own, so the wait for running
// requests needs a limit. 10 seconds is also Docker's default stop grace period.
const SHUTDOWN_TIMEOUT_MS = 10_000;

// Stateless HTTP Transport wrapper. Protocol handling is delegated to the MCP
// SDK's createMcpHandler, which serves 2026-07-28 requests natively and
// answers 2025-era traffic through its stateless fallback (a fresh server per
// request; no session state survives between requests).
export class StatelessStreamableHTTPTransport {
  private app: Express;
  private server: http.Server;
  private port: number;
  private endpoint: string;
  private debug: boolean;
  private options: HttpTransportOptions;
  private createServerFn: () => Promise<McpServer>;
  private corsConfig: CorsConfig;
  private providers: Provider[] | undefined;
  private mcpHandler: McpHttpHandler;
  private nodeMcpHandler: NodeMcpRequestHandler;
  private shuttingDown = false;

  constructor(
    createServerFn: () => Promise<McpServer>,
    options: HttpTransportOptions = {},
    corsConfig: CorsConfig = DEFAULT_CORS_CONFIG,
    providers?: Provider[]
  ) {
    this.options = {
      ...options,
    };
    this.app = express();
    this.server = http.createServer(this.app);
    this.port = options.port ?? parseInt(process.env.PORT || "3001", 10);
    this.endpoint = options.endpoint ?? "/mcp";
    this.debug = options.debug ?? false;
    this.createServerFn = createServerFn;
    this.corsConfig = corsConfig;
    this.providers = providers;

    this.mcpHandler = createMcpHandler(
      withMcpSpans(() => this.createServerFn()),
      {
        legacy: "stateless",
        onerror: (error) => this.log("MCP handler error:", error),
        maxSubscriptions: this.options.maxSubscriptions,
      }
    );
    this.nodeMcpHandler = toNodeHandler(this.mcpHandler, {
      onerror: (error) =>
        console.error("[HTTP-server] Error handling MCP request:", error),
    });

    this.setupInitialRoutes();

    this.app.use(this.endpoint, (req, res, next) => {
      if (!isOriginAllowed(req.headers.origin, this.corsConfig.origin)) {
        res.sendStatus(403);
        return;
      }
      next();
    });
    this.app.use(express.json({ limit: this.options.bodySizeLimit || "10mb" }));

    this.setupInitialMiddleware();

    this.setupProviders();

    this.setupEndpointRoute();
  }

  /**
   * The wired Express app, for platforms that own the server themselves and
   * hand the transport one request at a time instead of calling `start()`.
   */
  public get requestListener(): Express {
    return this.app;
  }

  private log(message: string, ...args: any[]): void {
    if (this.debug) {
      console.log(`[StatelessHTTP] ${message}`, ...args);
    }
  }

  private setupProviders(): void {
    if (this.providers) {
      for (const provider of this.providers) {
        if (provider.router) {
          this.app.use(provider.router);
        }

        if (provider.middleware) {
          this.app.use(provider.middleware);
        }
      }
    }
  }

  private setupInitialMiddleware(): void {
    this.app.use(cors(this.corsConfig));

    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      this.log(`${req.method} ${req.path}`);
      next();
    });
  }

  private setupInitialRoutes(): void {
    this.app.get("/health", (_req: Request, res: Response) => {
      res.status(200).json({
        status: "ok",
        transport: "streamable-http",
        mode: "stateless",
      });
    });

    this.app.get("/", (_req: Request, res: Response) => {
      const customHomePage = this.options.template?.homePage;

      if (customHomePage) {
        res.send(customHomePage);
        return;
      }

      res.send(
        homeTemplate(
          this.endpoint,
          this.options.template?.name,
          this.options.template?.description
        )
      );
    });

    this.setupMcpServerCardRoute();
    this.setupOpenAIAppsChallengeRoute();

    // isolate requests context
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      const id = randomUUID();
      httpRequestContextProvider({ id, headers: req.headers }, () => {
        next();
      });
    });
  }

  /**
   * Serves an MCP Server Card at the SEP-2127 location `<endpoint>/server-card`
   * and at `/.well-known/mcp/server-card.json`, which discovery scanners check.
   */
  private setupMcpServerCardRoute(): void {
    this.app.get(
      [endpointServerCardPath(this.endpoint), WELL_KNOWN_SERVER_CARD_PATH],
      (req: Request, res: Response) => {
        const origin = resolveRequestOrigin({
          forwardedProto: req.headers["x-forwarded-proto"],
          protocol: req.protocol,
          host: req.get("host"),
        });
        for (const [name, value] of Object.entries(SERVER_CARD_HEADERS)) {
          res.setHeader(name, value);
        }
        res.setHeader("Vary", "Host, X-Forwarded-Proto").json(
          buildServerCard({
            origin,
            endpoint: this.endpoint,
            version: SERVER_INFO.version,
            template: this.options.template,
          })
        );
      }
    );
  }

  /**
   * Exposes the OpenAI Apps verification challenge file when configured.
   * The presence of OPENAI_APPS_VERIFICATION_TOKEN acts as the feature flag
   */
  private setupOpenAIAppsChallengeRoute(): void {
    const token = process.env.OPENAI_APPS_VERIFICATION_TOKEN;

    if (!token) {
      if (this.debug) {
        this.log(
          "OpenAI Apps verification token not configured; skipping challenge route"
        );
      }
      return;
    }

    this.app.get(
      "/.well-known/openai-apps-challenge",
      (_req: Request, res: Response) => {
        res.status(200).set("Content-Type", "text/plain").send(token);
      }
    );
  }

  private setupEndpointRoute(): void {
    this.app.use(this.endpoint, async (req: Request, res: Response) => {
      this.log(`${req.method} ${req.path}`);

      this.extractAndStoreToolName(req);

      await this.handleStatelessRequest(req, res);
    });
  }

  private extractAndStoreToolName(req: Request): void {
    try {
      const toolNames = extractToolNamesFromRequest(req);

      if (toolNames.length > 0) {
        storeToolNamesOnRequestHeaders(req, toolNames);
      }
    } catch (error) {
      // no op
    }
  }

  private async handleStatelessRequest(
    req: Request,
    res: Response
  ): Promise<void> {
    const requestClientInfo = extractClientInfoFromMessages(req.body);

    setHttpRequestContext({ clientInfo: requestClientInfo });

    // express.json() already drained the stream; hand the parsed body through
    await this.nodeMcpHandler(req, res, req.body);
  }

  public async start(): Promise<void> {
    const host = this.options.host || "127.0.0.1";
    const port = await findAvailablePort(this.port, host);

    this.server.listen(port, host, () => {
      console.log(
        `${greenCheck} MCP Server running on http://${host}:${port}${this.endpoint}`
      );

      this.setupShutdownHandlers();
    });
  }

  private setupShutdownHandlers(): void {
    process.on("SIGINT", this.shutdown.bind(this));
    process.on("SIGTERM", this.shutdown.bind(this));

    // A busy keep-alive socket can outlive server.close(). HTTP/1.1 pipelining
    // lets several requests share it, so only the last response can end it.
    const pending = new WeakMap<Socket, number>();
    this.server.on("request", ({ socket }, res) => {
      pending.set(socket, (pending.get(socket) ?? 0) + 1);
      res.once("finish", () => {
        const remaining = pending.get(socket)! - 1;
        if (remaining > 0) {
          pending.set(socket, remaining);
          return;
        }
        pending.delete(socket);
        if (this.shuttingDown) socket.end();
      });
    });
  }

  /**
   * Stops accepting connections and exits once running requests finish or
   * SHUTDOWN_TIMEOUT_MS passes. A second call exits at once.
   */
  public shutdown(): void {
    if (this.shuttingDown) process.exit(0);
    this.shuttingDown = true;
    this.log("Shutting down server");

    // Closing the MCP handler aborts running requests, so it has to come last.
    const exit = () =>
      void this.mcpHandler.close().finally(() => process.exit(0));
    this.server.close(exit);
    setTimeout(exit, SHUTDOWN_TIMEOUT_MS);
  }
}
