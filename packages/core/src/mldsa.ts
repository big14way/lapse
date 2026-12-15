import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { xdr } from "@stellar/stellar-sdk";
import type { OwnerSigner } from "./authorize.js";

/**
 * The signer for Lapse's ML-DSA account contract (`contracts/mldsa-account`):
 * ML-DSA-65 from NIST FIPS 204, pure mode, empty context, over the 32-byte
 * authorization payload.
 */

/** Length of the secret seed a key pair is made from, in bytes. */
export const MLDSA_SEED_LENGTH = 32;
/** Length of an encoded ML-DSA-65 public key, in bytes. */
export const MLDSA_PUBLIC_KEY_LENGTH = 1952;
/** Length of an encoded ML-DSA-65 signature, in bytes. */
export const MLDSA_SIGNATURE_LENGTH = 3309;

export interface MlDsaKey {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

/** Makes the key pair that belongs to a 32-byte seed. The same seed always gives the same pair. */
export function mlDsaKeyFromSeed(seed: Uint8Array): MlDsaKey {
  if (seed.length !== MLDSA_SEED_LENGTH) throw new Error("an ML-DSA seed is 32 bytes");
  return ml_dsa65.keygen(seed);
}

/** Signs an authorization payload and returns the signature bytes. */
export function mlDsaSign(secretKey: Uint8Array, payload: Uint8Array): Uint8Array {
  if (payload.length !== 32) throw new Error("an authorization payload is 32 bytes");
  return ml_dsa65.sign(payload, secretKey);
}

/** The signature as the account contract takes it: one `Bytes` value of 3,309 bytes. */
export function mlDsaSignatureToScVal(signature: Uint8Array): xdr.ScVal {
  if (signature.length !== MLDSA_SIGNATURE_LENGTH) throw new Error("an ML-DSA-65 signature is 3,309 bytes");
  return xdr.ScVal.scvBytes(Buffer.from(signature));
}

/** An owner signer for an ML-DSA account, from its secret key. */
export function mlDsaSigner(secretKey: Uint8Array): OwnerSigner {
  return (payload) => mlDsaSignatureToScVal(mlDsaSign(secretKey, payload));
}
