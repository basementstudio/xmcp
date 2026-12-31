import {
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  type JsonWebKey,
  type KeyObject,
} from "node:crypto";

/**
 * Signed receipts in the JWS format of the x402 `offer-receipt` extension,
 * with the post-quantum signature algorithm ML-DSA-65 (RFC 9964)
 */
const RECEIPT_ALGORITHM = "ML-DSA-65";

export interface X402ReceiptPayload {
  version: 1;
  /** CAIP-2 network id, e.g. `eip155:8453` */
  network: string;
  /** The paid tool, as in the x402 offer: `mcp://tool/<name>` */
  resourceUrl: string;
  payer: string;
  /** Unix time in seconds */
  issuedAt: number;
  /** Only present when the server sets `receipts.includeTransaction` */
  transaction?: string;
}

export interface X402SignedReceipt {
  format: "jws";
  signature: string;
}

export type ReceiptSigner = (
  payment: Pick<X402ReceiptPayload, "network" | "resourceUrl" | "payer"> & {
    transaction?: string;
  }
) => X402SignedReceipt;

export function createReceiptSigner(options: {
  kid: string;
  privateKey: string;
  includeTransaction?: boolean;
}): ReceiptSigner {
  let key: KeyObject;
  try {
    key = createPrivateKey(options.privateKey);
  } catch {
    throw new Error(
      "receipts.privateKey: could not read the key. It must be an ML-DSA-65 private key in PEM format, which needs Node.js 24.7 or later"
    );
  }
  assertMlDsa65(key, "receipts.privateKey");

  const header = encodeJson({ alg: RECEIPT_ALGORITHM, kid: options.kid });

  return ({ network, resourceUrl, payer, transaction }) => {
    // The format requires canonical JSON (RFC 8785): keep the keys sorted
    const payload = encodeJson({
      issuedAt: Math.floor(Date.now() / 1000),
      network,
      payer,
      resourceUrl,
      transaction: options.includeTransaction ? transaction : undefined,
      version: 1,
    });
    const signature = sign(null, Buffer.from(`${header}.${payload}`), key);

    return {
      format: "jws",
      signature: `${header}.${payload}.${signature.toString("base64url")}`,
    };
  };
}

/**
 * Check the signature of a receipt and return what it says. Throws when the
 * receipt was not signed by `publicKey` under `kid`. The caller compares the
 * tool, payer and time with its own payment.
 */
export function verifyReceipt(
  receipt: unknown,
  options: {
    /** The key id this server signs with */
    kid: string;
    /** The server's public key, as PEM or JWK, from a source you trust */
    publicKey: string | JsonWebKey;
  }
): X402ReceiptPayload {
  const { publicKey, kid } = options;
  if (typeof publicKey === "object" && "priv" in publicKey) {
    throw new Error("Invalid receipt key: it contains a private key");
  }
  const key =
    typeof publicKey === "string"
      ? createPublicKey(publicKey)
      : createPublicKey({ key: publicKey, format: "jwk" });
  assertMlDsa65(key, "publicKey");

  const { format, signature: jws } = (receipt ?? {}) as X402SignedReceipt;
  if (format !== "jws" || typeof jws !== "string") {
    throw new Error("Invalid receipt: not a JWS receipt");
  }

  const parts = jws.split(".");
  if (parts.length !== 3) throw new Error("Invalid receipt: not a compact JWS");
  const [header, payload, signature] = parts.map(decodeBase64url);

  const { alg, kid: signedKid, jwk, crit } = parseObject(header);
  if (alg !== RECEIPT_ALGORITHM || crit !== undefined) {
    throw new Error("Invalid receipt: unsupported signature");
  }
  if (signedKid !== kid) throw new Error("Invalid receipt: unknown key id");
  if (jwk !== undefined && !isSameKey(jwk, key)) {
    throw new Error("Invalid receipt: key does not match");
  }

  if (!verify(null, Buffer.from(`${parts[0]}.${parts[1]}`), key, signature)) {
    throw new Error("Invalid receipt: wrong signature");
  }

  const claims = parseObject(payload);
  if (
    claims.version !== 1 ||
    typeof claims.network !== "string" ||
    typeof claims.resourceUrl !== "string" ||
    typeof claims.payer !== "string" ||
    !Number.isSafeInteger(claims.issuedAt) ||
    (claims.transaction !== undefined && typeof claims.transaction !== "string")
  ) {
    throw new Error("Invalid receipt: unexpected content");
  }
  return claims as unknown as X402ReceiptPayload;
}

function assertMlDsa65(key: KeyObject, name: string): void {
  // Not in the type of every supported Node.js version
  const type: string | undefined = key.asymmetricKeyType;
  if (type !== "ml-dsa-65") {
    throw new Error(`${name}: expected an ML-DSA-65 key, got ${type}`);
  }
}

function isSameKey(jwk: unknown, key: KeyObject): boolean {
  const { kty, alg, pub, priv } = (jwk ?? {}) as Record<string, unknown>;
  const expected = key.export({ format: "jwk" }) as Record<string, unknown>;
  return (
    kty === expected.kty &&
    alg === expected.alg &&
    pub === expected.pub &&
    priv === undefined
  );
}

function encodeJson(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decodeBase64url(text: string): Buffer {
  const bytes = Buffer.from(text, "base64url");
  // Buffer skips invalid characters, so one receipt could have many spellings
  if (bytes.toString("base64url") !== text) {
    throw new Error("Invalid receipt: not base64url");
  }
  return bytes;
}

function parseObject(bytes: Buffer): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf-8"));
  } catch {
    value = undefined;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid receipt: not JSON");
  }
  return value as Record<string, unknown>;
}
