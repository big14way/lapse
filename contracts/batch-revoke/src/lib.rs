//! Batch revoke: sets several SEP-41 token allowances of one account to zero
//! in a single contract call.
//!
//! A Stellar transaction carries one contract invocation, so closing N
//! allowances directly on the tokens takes N transactions and N signatures.
//! This contract takes the list and calls `approve(from, spender, 0, 0)` on
//! each token. The account authorizes the root call once, and the token calls
//! sit below it in the same authorization tree.
//!
//! The contract holds no funds and no state. It has no admin and cannot be
//! upgraded. It can only lower an allowance to zero, and only for the account
//! that authorized the call.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, Vec,
};

/// Most allowances one call accepts. Larger sets are split by the caller.
///
/// The binding network limit is the size of the events one transaction may
/// emit (16,384 bytes on Testnet and Mainnet in December 2026). Every token
/// publishes an `approve` event per item: about 165 bytes for native XLM and
/// up to about 230 for an asset with a 12-character code. On Testnet, 100
/// approvals of native XLM in one transaction went over the limit by 152
/// bytes. 50 leaves room for the longest asset codes. Simulation does not
/// enforce this limit, so the cap is enforced here.
pub const MAX_ITEMS: u32 = 50;

/// One allowance to close: the token contract and the spender it was granted to.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Item {
    pub token: Address,
    pub spender: Address,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The list holds more than `MAX_ITEMS` entries.
    TooManyItems = 1,
}

/// Published once per call, after every allowance in the list was set to zero.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Revoked {
    #[topic]
    pub from: Address,
    pub count: u32,
}

#[contract]
pub struct BatchRevoke;

#[contractimpl]
impl BatchRevoke {
    /// Sets the allowance of every `(token, spender)` in `items` to zero for
    /// `from`, and returns how many were processed.
    ///
    /// `from` must authorize the call. The call is all-or-nothing: if one
    /// token rejects its `approve`, nothing is changed.
    pub fn revoke(env: Env, from: Address, items: Vec<Item>) -> Result<u32, Error> {
        from.require_auth();

        let count = items.len();
        if count > MAX_ITEMS {
            return Err(Error::TooManyItems);
        }

        for item in items.iter() {
            // Amount 0 clears the allowance. SEP-41 lets the expiry ledger be
            // in the past when the amount is 0, so 0 is passed.
            token::TokenClient::new(&env, &item.token).approve(&from, &item.spender, &0, &0);
        }

        if count > 0 {
            Revoked {
                from: from.clone(),
                count,
            }
            .publish(&env);
        }

        Ok(count)
    }

    /// The most items `revoke` accepts in one call.
    pub fn max_items(_env: Env) -> u32 {
        MAX_ITEMS
    }
}

mod test;
