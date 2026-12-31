import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { Middleware } from "xmcp";
import { extractToolNamesFromRequest } from "xmcp";
import {
  type X402Config,
  type X402ToolContext,
  type X402PaymentContext,
  type PaymentPayload,
  type PaymentRequirements,
  x402ConfigSchema,
} from "./types.js";
import { x402Registry } from "./registry.js";
import {
  verifyPayment,
  settlePayment,
  createPaymentRequiredResponse,
  networkIdOf,
} from "./verify.js";
import { log, logError } from "./logger.js";
import {
  x402ContextProvider,
  toolContextProvider,
  getToolContext,
} from "./context.js";
import { NETWORKS } from "./constants.js";
import { isValidNanoAddress, type NanoPaymentStore } from "./nano.js";
import { createNanoFileStore } from "./nano-store.js";
import { toPaymentHeader } from "./payment-header.js";
import { extractRequestId } from "./request-id.js";
import { createReceiptSigner, type X402SignedReceipt } from "./receipt.js";

interface PendingSettlement {
  payload: PaymentPayload;
  requirements: PaymentRequirements;
  context?: X402PaymentContext;
  release?: () => void;
}

export function x402Provider(config: X402Config): RequestHandler {
  const parsedConfig = x402ConfigSchema.safeParse(config);

  if (!parsedConfig.success) {
    const errors = parsedConfig.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new Error(`x402Provider configuration error:\n${errors}`);
  }

  const { data } = parsedConfig;
  if (
    data.defaults?.network === "nano" &&
    !isValidNanoAddress(data.nano?.wallet ?? data.wallet)
  ) {
    throw new Error(
      "x402Provider configuration error:\n  - nano.wallet: a valid nano_ address is required for the nano network"
    );
  }

  return x402Middleware(data);
}

function x402Middleware(config: X402Config): RequestHandler {
  // Nano block hashes already accepted by this provider, to prevent replay
  const nanoBlocks: NanoPaymentStore = config.nano?.claimsFile
    ? createNanoFileStore(config.nano.claimsFile)
    : new Set<string>();
  const signReceipt = config.receipts && createReceiptSigner(config.receipts);

  return async (req: Request, res: Response, next: NextFunction) => {
    const paidToolResult = findPaidToolInRequest(req);
    if (paidToolResult.error) {
      sendJsonRpcError(
        res,
        extractRequestId(req.body, paidToolResult.toolName),
        -32600,
        paidToolResult.error
      );
      return;
    }

    const toolName = paidToolResult.toolName;
    if (!toolName) {
      next();
      return;
    }

    const toolOptions = x402Registry.get(toolName);

    if (!toolOptions) {
      sendJsonRpcError(
        res,
        extractRequestId(req.body, toolName),
        -32600,
        `Tool ${toolName} not found`
      );
      return;
    }

    const toolCtx: X402ToolContext = {
      toolName,
      toolOptions,
      config,
      nanoBlocks,
      signReceipt,
    };

    toolContextProvider(toolCtx, async () => {
      const paymentHeader = extractPaymentFromMeta(req);
      if (!paymentHeader) {
        sendPaymentRequired(res, req, toolName);
        return;
      }

      const verification = await verifyPayment(paymentHeader);

      if (!verification.valid) {
        sendPaymentRequired(
          res,
          req,
          toolName,
          verification.error,
          verification.isV2Format
        );
        return;
      }

      setupSettlementInterceptor(
        res,
        {
          payload: verification.payload!,
          requirements: verification.requirements!,
          context: verification.context,
          release: verification.release,
        },
        verification.isV2Format ?? false
      );

      x402ContextProvider(verification.context!, () => {
        next();
      });
    });
  };
}

function findPaidToolInRequest(req: Request): {
  toolName?: string;
  error?: string;
} {
  const toolNames = extractToolNamesFromRequest(req);
  const paidTools = toolNames.filter((name) => x402Registry.has(name));

  if (paidTools.length > 1) {
    return {
      toolName: paidTools[0],
      error: `Batch requests with multiple paid tools are not supported. Found: ${paidTools.join(", ")}. Please make separate requests.`,
    };
  }

  return { toolName: paidTools[0] };
}

function extractPaymentFromMeta(req: Request): string | undefined {
  if (!req.body) return undefined;

  const messages = Array.isArray(req.body) ? req.body : [req.body];

  for (const message of messages) {
    if (message?.method === "tools/call") {
      const meta = message.params?._meta;
      if (meta) {
        const payment = meta["x402/payment"] ?? meta["x402.payment"];
        if (payment) return toPaymentHeader(payment);
      }

      const authPayment = message.params?.arguments?.paymentAuthorization;
      if (authPayment) return toPaymentHeader(authPayment);
    }
  }

  return undefined;
}

// --- Response Helpers ---

function sendJsonRpcError(
  res: Response,
  requestId: string | number | null,
  code: number,
  message: string
): void {
  res.status(400).json({
    jsonrpc: "2.0",
    id: requestId,
    error: { code, message },
  });
}

function sendPaymentRequired(
  res: Response,
  req: Request,
  toolName: string,
  error?: string,
  isV2Format?: boolean
): void {
  // Without a payment of a known version, the configured offer version applies
  const paymentRequired = createPaymentRequiredResponse(error, isV2Format);

  res.status(200).json({
    jsonrpc: "2.0",
    id: extractRequestId(req.body, toolName),
    result: {
      isError: true,
      structuredContent: paymentRequired,
      content: [{ type: "text", text: JSON.stringify(paymentRequired) }],
    },
  });
}

function setupSettlementInterceptor(
  res: Response,
  pendingSettlement: PendingSettlement,
  isV2Format: boolean
): void {
  const originalEnd = res.end.bind(res);

  (res as any).end = function (
    chunk?: any,
    encoding?: BufferEncoding | (() => void),
    callback?: () => void
  ) {
    const body = parseResponseBody(chunk);
    if (!body) {
      return originalEnd(
        chunk,
        encoding as BufferEncoding,
        callback as () => void
      );
    }

    if (isToolError(body)) {
      pendingSettlement.release?.();
      return originalEnd(
        chunk,
        encoding as BufferEncoding,
        callback as () => void
      );
    }

    handleSettlement(pendingSettlement, body)
      .then((finalBody) => {
        return originalEnd(
          JSON.stringify(finalBody),
          encoding as BufferEncoding,
          callback as () => void
        );
      })
      .catch((err) => {
        logError("Settlement failed:", err);
        const errorBody = createSettlementErrorResponse(err, isV2Format);

        return originalEnd(
          JSON.stringify(errorBody),
          encoding as BufferEncoding,
          callback as () => void
        );
      });

    return res;
  };
}

function parseResponseBody(chunk: any): unknown | null {
  if (!chunk) return null;

  try {
    const str = typeof chunk === "string" ? chunk : chunk.toString("utf-8");
    return JSON.parse(str);
  } catch {
    return null;
  }
}

async function handleSettlement(
  pendingSettlement: PendingSettlement,
  body: unknown
): Promise<unknown> {
  const { payload, requirements, context } = pendingSettlement;
  const { config } = getToolContext();
  const debug = config.debug ?? false;

  const settlement = await settlePayment(payload, requirements, context);

  log(debug, "Settlement result:", settlement);

  if (settlement.success && settlement.transaction) {
    const network = Object.values(NETWORKS).find(
      (entry) => entry.id === networkIdOf(settlement.network ?? "")
    );
    if (network) {
      log(
        debug,
        `Transaction: ${network.explorer}${network.explorerTxPath}${settlement.transaction}`
      );
    }
  }

  return addPaymentResponseToMeta(
    body,
    settlement,
    issueReceipt(settlement, requirements, context)
  );
}

function issueReceipt(
  settlement: Awaited<ReturnType<typeof settlePayment>>,
  requirements: PaymentRequirements,
  context?: X402PaymentContext
): X402SignedReceipt | undefined {
  const { signReceipt, toolName } = getToolContext();
  const payer = settlement.payer || context?.payer;
  if (!signReceipt || !settlement.success || !payer) return undefined;

  try {
    return signReceipt({
      network: networkIdOf(settlement.network || requirements.network),
      resourceUrl: `mcp://tool/${toolName}`,
      payer,
      transaction: settlement.transaction,
    });
  } catch (error) {
    // The payment is settled, so the caller still gets the tool result
    logError("Could not sign receipt:", error);
    return undefined;
  }
}

function isToolError(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  if ("error" in body) return true;

  if ("result" in body) {
    const result = (body as any).result;
    if (result && typeof result === "object" && result.isError) return true;
  }

  return false;
}

function addPaymentResponseToMeta(
  body: unknown,
  settlement: {
    success: boolean;
    transaction?: string;
    network?: string;
    payer?: string;
  },
  receipt?: X402SignedReceipt
): unknown {
  if (!body || typeof body !== "object") return body;

  const response = body as any;

  if ("result" in response && response.result) {
    if (!response.result._meta) {
      response.result._meta = {};
    }

    response.result._meta["x402/payment-response"] = {
      success: settlement.success,
      transaction: settlement.transaction,
      network: settlement.network,
      payer: settlement.payer,
      ...(receipt && {
        extensions: { "offer-receipt": { info: { receipt } } },
      }),
    };
  }

  return response;
}

function createSettlementErrorResponse(
  error: unknown,
  isV2Format: boolean = false
): unknown {
  const paymentRequired = createPaymentRequiredResponse(
    `Settlement failed: ${error}`,
    isV2Format
  );

  return {
    jsonrpc: "2.0",
    id: null,
    result: {
      isError: true,
      structuredContent: paymentRequired,
      content: [{ type: "text", text: JSON.stringify(paymentRequired) }],
    },
  };
}
