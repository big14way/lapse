#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, IntoVal, Symbol, Vec,
};

/// A token whose `approve` always fails, to check that a batch is all-or-nothing.
mod failing_token {
    use soroban_sdk::{contract, contractimpl, Address, Env};

    #[contract]
    pub struct FailingToken;

    #[contractimpl]
    impl FailingToken {
        pub fn approve(
            _env: Env,
            _from: Address,
            _spender: Address,
            _amount: i128,
            _live_until_ledger: u32,
        ) {
            panic!("approve is not allowed");
        }
    }
}

struct Setup<'a> {
    env: Env,
    client: BatchRevokeClient<'a>,
    owner: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_sequence_number(1_000);
    let id = env.register(BatchRevoke, ());
    let client = BatchRevokeClient::new(&env, &id);
    let owner = Address::generate(&env);
    Setup { env, client, owner }
}

/// Deploys a Stellar Asset Contract, gives `owner` a balance and returns the token.
fn new_token<'a>(env: &Env, owner: &Address) -> TokenClient<'a> {
    let issuer = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    StellarAssetClient::new(env, &sac.address()).mint(owner, &1_000_000);
    TokenClient::new(env, &sac.address())
}

/// Opens an allowance from `owner` to a new spender and returns the spender.
fn open_allowance(env: &Env, token: &TokenClient, owner: &Address, amount: i128) -> Address {
    let spender = Address::generate(env);
    token.approve(owner, &spender, &amount, &5_000);
    assert_eq!(token.allowance(owner, &spender), amount);
    spender
}

#[test]
fn closes_several_allowances_in_one_call() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let eur = new_token(&s.env, &s.owner);

    let a = open_allowance(&s.env, &usd, &s.owner, 500);
    let b = open_allowance(&s.env, &usd, &s.owner, i128::MAX);
    let c = open_allowance(&s.env, &eur, &s.owner, 42);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: a.clone(),
        },
        Item {
            token: usd.address.clone(),
            spender: b.clone(),
        },
        Item {
            token: eur.address.clone(),
            spender: c.clone(),
        },
    ];
    assert_eq!(s.client.revoke(&s.owner, &items), 3);

    assert_eq!(usd.allowance(&s.owner, &a), 0);
    assert_eq!(usd.allowance(&s.owner, &b), 0);
    assert_eq!(eur.allowance(&s.owner, &c), 0);
}

#[test]
fn a_spender_cannot_spend_after_the_revoke() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let spender = open_allowance(&s.env, &usd, &s.owner, 500);
    let receiver = Address::generate(&s.env);

    usd.transfer_from(&spender, &s.owner, &receiver, &100);
    assert_eq!(usd.balance(&receiver), 100);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: spender.clone(),
        },
    ];
    s.client.revoke(&s.owner, &items);

    assert!(usd
        .try_transfer_from(&spender, &s.owner, &receiver, &100)
        .is_err());
    assert_eq!(usd.balance(&receiver), 100);
}

#[test]
fn leaves_other_allowances_untouched() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let closed = open_allowance(&s.env, &usd, &s.owner, 500);
    let kept = open_allowance(&s.env, &usd, &s.owner, 700);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: closed.clone(),
        },
    ];
    s.client.revoke(&s.owner, &items);

    assert_eq!(usd.allowance(&s.owner, &closed), 0);
    assert_eq!(usd.allowance(&s.owner, &kept), 700);
}

#[test]
fn one_authorization_covers_every_token_call() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let eur = new_token(&s.env, &s.owner);
    let a = open_allowance(&s.env, &usd, &s.owner, 500);
    let b = open_allowance(&s.env, &eur, &s.owner, 500);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: a.clone(),
        },
        Item {
            token: eur.address.clone(),
            spender: b.clone(),
        },
    ];
    s.client.revoke(&s.owner, &items);

    // One entry, signed by the owner, rooted at `revoke`, with both `approve`
    // calls below it.
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    let (signer, invocation) = &auths[0];
    assert_eq!(signer, &s.owner);
    assert_eq!(
        invocation.function,
        AuthorizedFunction::Contract((
            s.client.address.clone(),
            Symbol::new(&s.env, "revoke"),
            (s.owner.clone(), items.clone()).into_val(&s.env),
        ))
    );
    assert_eq!(invocation.sub_invocations.len(), 2);
    for (sub, (token, spender)) in invocation
        .sub_invocations
        .iter()
        .zip([(&usd.address, &a), (&eur.address, &b)])
    {
        assert_eq!(
            sub.function,
            AuthorizedFunction::Contract((
                token.clone(),
                Symbol::new(&s.env, "approve"),
                (s.owner.clone(), spender.clone(), 0_i128, 0_u32).into_val(&s.env),
            ))
        );
        assert!(sub.sub_invocations.is_empty());
    }
}

#[test]
fn refuses_without_the_owners_authorization() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let spender = open_allowance(&s.env, &usd, &s.owner, 500);

    // Drop the mocked authorizations: from here nobody has signed anything.
    s.env.set_auths(&[]);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: spender.clone(),
        },
    ];
    assert!(s.client.try_revoke(&s.owner, &items).is_err());
    assert_eq!(usd.allowance(&s.owner, &spender), 500);
}

#[test]
fn changes_nothing_when_one_token_fails() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let spender = open_allowance(&s.env, &usd, &s.owner, 500);
    let broken = s.env.register(failing_token::FailingToken, ());

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: spender.clone(),
        },
        Item {
            token: broken,
            spender: Address::generate(&s.env),
        },
    ];
    assert!(s.client.try_revoke(&s.owner, &items).is_err());
    assert_eq!(usd.allowance(&s.owner, &spender), 500);
}

#[test]
fn an_empty_list_does_nothing() {
    let s = setup();
    let items: Vec<Item> = vec![&s.env];
    assert_eq!(s.client.revoke(&s.owner, &items), 0);
}

#[test]
fn closing_an_allowance_that_does_not_exist_is_fine() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let never_approved = Address::generate(&s.env);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender: never_approved.clone(),
        },
    ];
    assert_eq!(s.client.revoke(&s.owner, &items), 1);
    assert_eq!(usd.allowance(&s.owner, &never_approved), 0);
}

#[test]
fn closes_an_allowance_that_already_expired() {
    let s = setup();
    let usd = new_token(&s.env, &s.owner);
    let spender = open_allowance(&s.env, &usd, &s.owner, 500);

    s.env.ledger().set_sequence_number(6_000);
    assert_eq!(usd.allowance(&s.owner, &spender), 0);

    let items = vec![
        &s.env,
        Item {
            token: usd.address.clone(),
            spender,
        },
    ];
    assert_eq!(s.client.revoke(&s.owner, &items), 1);
}

#[test]
fn accepts_the_maximum_and_rejects_one_more() {
    let s = setup();
    // The test host meters mocked authorizations far above what the network
    // charges, so its default budget is lifted here. The real cost of a full
    // batch is measured on Testnet with scripts/measure-batch.sh.
    s.env.cost_estimate().budget().reset_unlimited();
    let usd = new_token(&s.env, &s.owner);

    let mut items: Vec<Item> = vec![&s.env];
    for _ in 0..MAX_ITEMS {
        let spender = open_allowance(&s.env, &usd, &s.owner, 10);
        items.push_back(Item {
            token: usd.address.clone(),
            spender,
        });
    }
    assert_eq!(s.client.max_items(), MAX_ITEMS);
    assert_eq!(s.client.revoke(&s.owner, &items), MAX_ITEMS);
    for item in items.iter() {
        assert_eq!(usd.allowance(&s.owner, &item.spender), 0);
    }

    items.push_back(Item {
        token: usd.address.clone(),
        spender: Address::generate(&s.env),
    });
    assert_eq!(
        s.client.try_revoke(&s.owner, &items),
        Err(Ok(Error::TooManyItems))
    );
}
