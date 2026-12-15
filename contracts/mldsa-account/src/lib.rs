//! ML-DSA account: a contract account that authorizes with one ML-DSA-65
//! post-quantum key.
//!
//! An ordinary Stellar account signs with ed25519. A contract account decides
//! for itself what a valid signature is, and since Protocol 30 the network can
//! verify ML-DSA (NIST FIPS 204) for it. This is the smallest account that
//! uses it: it stores one public key when it is created, and from then on
//! `require_auth` for its address succeeds only with a signature of that key.
//!
//! Lapse uses it as an owner of allowances. The account holds tokens, grants
//! allowances and closes them like any other account; the only difference is
//! the signature.
//!
//! The key cannot be changed, the contract has no admin and it cannot be
//! upgraded. It has not been audited.
//!
//! The account does not pay to extend its own lifetime. Like any contract it
//! is archived when its time runs out, and the network restores it in the
//! next transaction that uses it. Extending it inside the signature check was
//! tried and dropped: on Testnet the first authorization then cost 2.78 XLM
//! in rent, charged to whoever paid for that transaction.
#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Vec,
};

/// Length of an encoded ML-DSA-65 public key, in bytes.
pub const PUBLIC_KEY_LEN: usize = 1952;
/// Length of an encoded ML-DSA-65 signature, in bytes.
pub const SIGNATURE_LEN: usize = 3309;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    PublicKey,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The account has no key. It was not created through its constructor.
    NoKey = 1,
}

#[contract]
pub struct MlDsaAccount;

#[contractimpl]
impl MlDsaAccount {
    /// Creates the account with the key that will control it.
    pub fn __constructor(env: Env, public_key: BytesN<PUBLIC_KEY_LEN>) {
        env.storage()
            .instance()
            .set(&DataKey::PublicKey, &public_key);
    }

    /// The key that controls the account.
    pub fn public_key(env: Env) -> Result<BytesN<PUBLIC_KEY_LEN>, Error> {
        env.storage()
            .instance()
            .get(&DataKey::PublicKey)
            .ok_or(Error::NoKey)
    }
}

#[contractimpl]
impl CustomAccountInterface for MlDsaAccount {
    type Signature = BytesN<SIGNATURE_LEN>;
    type Error = Error;

    /// Called by the network whenever a contract asks this account to
    /// authorize something. `signature_payload` is the hash of the network,
    /// a one-time nonce, an expiry ledger and the exact calls being
    /// authorized, so a signature cannot be replayed or moved to another
    /// call. The signature is over those 32 bytes, with an empty ML-DSA
    /// context. A signature that does not verify makes the transaction fail.
    #[allow(non_snake_case)]
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<SIGNATURE_LEN>,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let public_key: BytesN<PUBLIC_KEY_LEN> = env
            .storage()
            .instance()
            .get(&DataKey::PublicKey)
            .ok_or(Error::NoKey)?;

        let message: Bytes = signature_payload.to_bytes().into();
        env.crypto()
            .ml_dsa_65_verify(&public_key, &message, &signature, &Bytes::new(&env));
        Ok(())
    }
}

mod test;
