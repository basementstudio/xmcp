import type { X402ToolOptions } from "xmcp/plugins/x402";
import type {
  PaymentRequirements as PaymentRequirementsV2,
  PaymentRequirementsV1,
  PaymentPayload,
  PaymentPayloadV1,
} from "@x402/core/types";
import { z } from "zod";
import { DEFAULT_FACILITATOR_URL } from "./constants.js";
import {
  isValidNanoAddress,
  type NanoPaymentStore,
  type NanoRpc,
} from "./nano.js";
import type { ReceiptSigner } from "./receipt.js";

export type PaymentRequirements = PaymentRequirementsV2 | PaymentRequirementsV1;

export type { PaymentPayload, PaymentPayloadV1 };

/**
 * Payment context available inside paid tool handlers
 */
export interface X402PaymentContext {
  /** Address that made the payment */
  payer: string;
  /** Amount paid in atomic units */
  amount: string;
  /** Blockchain network used */
  network: string;
  /** Asset/token address */
  asset: string;
  /** Transaction hash (available after settlement) */
  transactionHash?: string;
  /** Tool name that was paid for */
  toolName: string;
}

/**
 * Extra context passed to paid tool handlers
 */
export interface PaidHandlerExtra {
  payment: X402PaymentContext;
}

export const x402ConfigSchema = z.object({
  wallet: z.string(),
  facilitator: z.string().url().optional().default(DEFAULT_FACILITATOR_URL),
  debug: z.boolean().optional().default(false),
  /**
   * Nano (XNO) settings, used by tools on the `nano` network. Nano payments
   * are verified directly against a Nano node instead of a facilitator.
   */
  nano: z
    .object({
      /** `nano_` address that receives XNO. Falls back to `wallet`. */
      wallet: z
        .string()
        .refine(isValidNanoAddress, "Invalid Nano address")
        .optional(),
      /** Nano node RPC URL, or a function that performs the RPC call */
      rpc: z
        .union([
          z.string().url(),
          z.custom<NanoRpc>((value) => typeof value === "function"),
        ])
        .optional(),
      /**
       * File that records every block hash that paid for a call, so a block
       * is still refused after a restart. Without it, used hashes are kept
       * in memory only.
       */
      claimsFile: z.string().min(1).optional(),
      /**
       * Require each payment to be bound to one order (xno-binding v1): the
       * 402 offers an `orderId`, the payer sets the send block's
       * representative to the order commitment and sends exactly the price,
       * and the payload carries `orderId` beside `blockHash`.
       */
      requireBinding: z.boolean().optional(),
      /**
       * x402 version of the 402 offer for a tool on `nano` when the call
       * carries no payment yet. 1 (default) sends network `nano` and
       * `maxAmountRequired`; 2 sends network `nano:mainnet`, `amount` and a
       * top-level `resource`, as x402 v2 Nano clients expect. Payments of
       * either version are accepted, and a rejected payment is answered in
       * its own version.
       */
      x402Version: z.union([z.literal(1), z.literal(2)]).optional(),
    })
    .optional(),
  /**
   * Add a signed receipt to the result of each paid call, in the format of
   * the x402 `offer-receipt` extension. Signed with ML-DSA-65, which needs
   * Node.js 24.7 or later.
   */
  receipts: z
    .object({
      /** Id of the signing key, a DID URL such as `did:web:example.com#key-1` */
      kid: z.string().min(1),
      /** ML-DSA-65 private key in PEM format */
      privateKey: z.string().min(1),
      /** Name the payment transaction in the receipt */
      includeTransaction: z.boolean().optional(),
    })
    .optional(),
  defaults: z
    .object({
      price: z.number().min(0).optional().default(0.01),
      currency: z.string().min(1).max(4).optional().default("USDC"),
      network: z.string().optional().default("base"),
      maxPaymentAge: z.number().min(0).optional().default(300),
    })
    .optional(),
});

export type X402Config = z.input<typeof x402ConfigSchema>;

export interface X402ToolContext {
  toolName: string;
  toolOptions: X402ToolOptions;
  config: X402Config;
  /** Nano block hashes already used to pay for a call */
  nanoBlocks?: NanoPaymentStore;
  signReceipt?: ReceiptSigner;
}

/**
 * User-defined tool handler function
 */
export type UserToolHandler<TArgs = unknown, TResult = unknown> = (
  args: TArgs,
  extra?: unknown
) => TResult | Promise<TResult>;

/**
 * Tool handler function that receives payment context
 */
export type PaidToolHandler<TArgs = unknown, TResult = unknown> = (
  args: TArgs,
  extra: PaidHandlerExtra
) => TResult | Promise<TResult>;

/**
 * A tool handler wrapped with paid() - includes x402 metadata
 */
export type PaidHandler<TArgs = unknown, TResult = unknown> = PaidToolHandler<
  TArgs,
  TResult
> & {
  __x402: X402ToolOptions;
};
