#![cfg(test)]

use super::*;
use ml_dsa::{MlDsa65, Seed, SigningKey};
use soroban_sdk::{vec, Address, Env, IntoVal, InvokeError};

/// A key pair made from a fixed seed, so the tests are repeatable.
fn key(seed: u8) -> SigningKey<MlDsa65> {
    SigningKey::<MlDsa65>::from_seed(&Seed::from([seed; 32]))
}

fn public_key(env: &Env, key: &SigningKey<MlDsa65>) -> BytesN<PUBLIC_KEY_LEN> {
    let encoded = key.expanded_key().verifying_key().encode();
    BytesN::from_array(env, &encoded.as_slice().try_into().unwrap())
}

/// Signs 32 bytes the way a wallet would: pure ML-DSA-65 with an empty context.
fn sign(env: &Env, key: &SigningKey<MlDsa65>, payload: &[u8; 32]) -> BytesN<SIGNATURE_LEN> {
    let signature = key.expanded_key().sign_deterministic(payload, &[]).unwrap();
    BytesN::from_array(env, &signature.encode().as_slice().try_into().unwrap())
}

fn account(env: &Env, key: &SigningKey<MlDsa65>) -> Address {
    env.register(MlDsaAccount, (public_key(env, key),))
}

fn check(
    env: &Env,
    account: &Address,
    payload: &[u8; 32],
    signature: BytesN<SIGNATURE_LEN>,
) -> bool {
    env.try_invoke_contract_check_auth::<InvokeError>(
        account,
        &BytesN::from_array(env, payload),
        signature.into_val(env),
        &vec![env],
    )
    .is_ok()
}

#[test]
fn stores_the_key_it_was_created_with() {
    let env = Env::default();
    let owner = key(1);
    let id = account(&env, &owner);
    let client = MlDsaAccountClient::new(&env, &id);
    assert_eq!(client.public_key(), public_key(&env, &owner));
}

#[test]
fn derives_the_same_public_key_as_the_javascript_signer() {
    // packages/core/test/mldsa.test.ts checks the same fingerprint for the same seed.
    let env = Env::default();
    let encoded = public_key(&env, &key(1));
    let fingerprint = env.crypto().sha256(&encoded.into()).to_array();
    let expected: [u8; 32] = [
        0x83, 0xee, 0x80, 0xfc, 0xbc, 0xaf, 0x48, 0x72, 0xed, 0x02, 0x3e, 0x55, 0xcb, 0x10, 0xd7,
        0xa2, 0xb4, 0xf1, 0x33, 0x6a, 0x18, 0x21, 0x15, 0xea, 0x9c, 0x00, 0x0f, 0x74, 0x49, 0xa7,
        0xa9, 0xb0,
    ];
    assert_eq!(fingerprint, expected);
}

#[test]
fn accepts_a_signature_of_its_key_over_the_payload() {
    let env = Env::default();
    let owner = key(1);
    let id = account(&env, &owner);
    let payload = [7u8; 32];
    assert!(check(&env, &id, &payload, sign(&env, &owner, &payload)));
}

#[test]
fn rejects_a_signature_over_a_different_payload() {
    let env = Env::default();
    let owner = key(1);
    let id = account(&env, &owner);
    let signature = sign(&env, &owner, &[7u8; 32]);
    assert!(!check(&env, &id, &[8u8; 32], signature));
}

#[test]
fn rejects_a_signature_of_another_key() {
    let env = Env::default();
    let owner = key(1);
    let stranger = key(2);
    let id = account(&env, &owner);
    let payload = [7u8; 32];
    assert!(!check(&env, &id, &payload, sign(&env, &stranger, &payload)));
}

#[test]
fn rejects_a_signature_with_one_byte_changed() {
    let env = Env::default();
    let owner = key(1);
    let id = account(&env, &owner);
    let payload = [7u8; 32];
    let mut bytes = sign(&env, &owner, &payload).to_array();
    bytes[100] ^= 1;
    assert!(!check(
        &env,
        &id,
        &payload,
        BytesN::from_array(&env, &bytes)
    ));
}

#[test]
fn rejects_a_signature_made_with_a_context() {
    let env = Env::default();
    let owner = key(1);
    let id = account(&env, &owner);
    let payload = [7u8; 32];
    let signature = owner
        .expanded_key()
        .sign_deterministic(&payload, b"other")
        .unwrap();
    let bytes: [u8; SIGNATURE_LEN] = signature.encode().as_slice().try_into().unwrap();
    assert!(!check(
        &env,
        &id,
        &payload,
        BytesN::from_array(&env, &bytes)
    ));
}
