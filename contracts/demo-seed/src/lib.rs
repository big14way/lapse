//! Demo seed: opens several SEP-41 token allowances for one account in a
//! single contract call.
//!
//! This is a testnet helper. Lapse closes allowances, so a demo account needs
//! some open ones first, and opening them one transaction at a time is slow.
//! It is the mirror image of `batch-revoke` and is not meant for Mainnet:
//! nobody should sign a call that hands out allowances in bulk on a network
//! where the tokens are worth something.
#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, token, Address, Env, Vec};

/// Most allowances one call accepts.
pub const MAX_GRANTS: u32 = 150;

/// One allowance to open.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Grant {
    pub token: Address,
    pub spender: Address,
    pub amount: i128,
    pub live_until_ledger: u32,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The list holds more than `MAX_GRANTS` entries.
    TooManyGrants = 1,
}

#[contract]
pub struct DemoSeed;

#[contractimpl]
impl DemoSeed {
    /// Opens every allowance in `grants` for `from`, and returns how many
    /// were opened. `from` must authorize the call.
    pub fn open(env: Env, from: Address, grants: Vec<Grant>) -> Result<u32, Error> {
        from.require_auth();

        let count = grants.len();
        if count > MAX_GRANTS {
            return Err(Error::TooManyGrants);
        }

        for grant in grants.iter() {
            token::TokenClient::new(&env, &grant.token).approve(
                &from,
                &grant.spender,
                &grant.amount,
                &grant.live_until_ledger,
            );
        }

        Ok(count)
    }
}

mod test;
