#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, Vec,
};

fn new_token<'a>(env: &Env, owner: &Address) -> TokenClient<'a> {
    let issuer = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    StellarAssetClient::new(env, &sac.address()).mint(owner, &1_000_000);
    TokenClient::new(env, &sac.address())
}

#[test]
fn opens_several_allowances_in_one_call() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_sequence_number(1_000);
    let client = DemoSeedClient::new(&env, &env.register(DemoSeed, ()));
    let owner = Address::generate(&env);
    let usd = new_token(&env, &owner);
    let eur = new_token(&env, &owner);
    let a = Address::generate(&env);
    let b = Address::generate(&env);

    let grants = vec![
        &env,
        Grant {
            token: usd.address.clone(),
            spender: a.clone(),
            amount: 500,
            live_until_ledger: 5_000,
        },
        Grant {
            token: eur.address.clone(),
            spender: b.clone(),
            amount: i128::MAX,
            live_until_ledger: 9_000,
        },
    ];
    assert_eq!(client.open(&owner, &grants), 2);
    // The owner signed once for the whole list.
    assert_eq!(env.auths().len(), 1);

    assert_eq!(usd.allowance(&owner, &a), 500);
    assert_eq!(eur.allowance(&owner, &b), i128::MAX);
}

#[test]
fn refuses_without_the_owners_authorization() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_sequence_number(1_000);
    let client = DemoSeedClient::new(&env, &env.register(DemoSeed, ()));
    let owner = Address::generate(&env);
    let usd = new_token(&env, &owner);
    let spender = Address::generate(&env);
    env.set_auths(&[]);

    let grants = vec![
        &env,
        Grant {
            token: usd.address.clone(),
            spender: spender.clone(),
            amount: 500,
            live_until_ledger: 5_000,
        },
    ];
    assert!(client.try_open(&owner, &grants).is_err());
    assert_eq!(usd.allowance(&owner, &spender), 0);
}

#[test]
fn rejects_more_than_the_maximum() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_sequence_number(1_000);
    let client = DemoSeedClient::new(&env, &env.register(DemoSeed, ()));
    let owner = Address::generate(&env);
    let usd = new_token(&env, &owner);

    let mut grants: Vec<Grant> = vec![&env];
    for _ in 0..=MAX_GRANTS {
        grants.push_back(Grant {
            token: usd.address.clone(),
            spender: Address::generate(&env),
            amount: 1,
            live_until_ledger: 5_000,
        });
    }
    assert_eq!(
        client.try_open(&owner, &grants),
        Err(Ok(Error::TooManyGrants))
    );
}
