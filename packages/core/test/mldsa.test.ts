import { createHash } from "node:crypto";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { scValToNative } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  MLDSA_PUBLIC_KEY_LENGTH,
  MLDSA_SIGNATURE_LENGTH,
  mlDsaKeyFromSeed,
  mlDsaSign,
  mlDsaSignatureToScVal,
  mlDsaSigner,
} from "../src/index.js";

const seed = new Uint8Array(32).fill(1);
const payload = new Uint8Array(32).fill(7);

describe("ML-DSA signer", () => {
  it("makes the same key pair from the same seed, with the sizes the contract expects", () => {
    const key = mlDsaKeyFromSeed(seed);
    expect(key.publicKey).toHaveLength(MLDSA_PUBLIC_KEY_LENGTH);
    expect(mlDsaKeyFromSeed(seed).publicKey).toEqual(key.publicKey);
    expect(mlDsaKeyFromSeed(new Uint8Array(32).fill(2)).publicKey).not.toEqual(key.publicKey);
  });

  it("derives the same public key as the Rust implementation the contract is tested with", () => {
    // contracts/mldsa-account/src/test.rs checks the same fingerprint for the same seed.
    const fingerprint = createHash("sha256").update(mlDsaKeyFromSeed(seed).publicKey).digest("hex");
    expect(fingerprint).toBe("83ee80fcbcaf4872ed023e55cb10d7a2b4f1336a182115ea9c000f7449a7a9b0");
  });

  it("signs a payload with a signature that verifies, with an empty context", () => {
    const key = mlDsaKeyFromSeed(seed);
    const signature = mlDsaSign(key.secretKey, payload);
    expect(signature).toHaveLength(MLDSA_SIGNATURE_LENGTH);
    expect(ml_dsa65.verify(signature, payload, key.publicKey)).toBe(true);
    expect(ml_dsa65.verify(signature, new Uint8Array(32).fill(8), key.publicKey)).toBe(false);
  });

  it("hands the account one Bytes value holding the signature", async () => {
    const key = mlDsaKeyFromSeed(seed);
    const value = await mlDsaSigner(key.secretKey)(payload);
    expect(value.type).toBe("scvBytes");
    const bytes = Uint8Array.from(scValToNative(value) as Uint8Array);
    expect(bytes).toHaveLength(MLDSA_SIGNATURE_LENGTH);
    expect(ml_dsa65.verify(bytes, payload, key.publicKey)).toBe(true);
  });

  it("refuses a seed, payload or signature of the wrong length", () => {
    expect(() => mlDsaKeyFromSeed(new Uint8Array(31))).toThrow("32 bytes");
    expect(() => mlDsaSign(mlDsaKeyFromSeed(seed).secretKey, new Uint8Array(31))).toThrow("32 bytes");
    expect(() => mlDsaSignatureToScVal(new Uint8Array(64))).toThrow("3,309 bytes");
  });
});
