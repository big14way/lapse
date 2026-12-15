# Lapse

Lapse shows a Stellar account holder every app that can still spend their tokens, for how much and until which ledger, and switches them all off with one signature.

When you use a Stellar DeFi app it often asks for an allowance: permission to spend one of your tokens. The permission stays open until its expiry ledger, often months away, and wallets do not list it. Lapse reads the open allowances of an account from the ledger and closes the ones you choose in one transaction.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14 to 29, 2026).

## Status

This repository is being built during the hackathon. What exists today:

| Part | State |
| --- | --- |
| `contracts/batch-revoke`: closes several allowances in one call | Written, with tests |
| Testnet deployment | Not yet |
| Allowance reader (TypeScript) | Not yet |
| Web app | Not yet |
| Mainnet census of open allowances | Not yet |

This table is updated as parts land.

## Why a contract

A Stellar transaction carries one contract call. Closing five allowances directly on the tokens takes five transactions and five signatures. The `batch-revoke` contract takes the list and calls `approve(from, spender, 0, 0)` on each token. The account signs once: the token calls sit under the one call it authorized.

The contract holds no funds and no state, has no admin and cannot be upgraded. It can only lower an allowance to zero, and only for the account that authorized the call.

```rust
fn revoke(env: Env, from: Address, items: Vec<Item>) -> Result<u32, Error>
// Item { token: Address, spender: Address }
```

## How to run

Requirements: [Rust](https://www.rust-lang.org/tools/install) with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) 30 or newer.

```sh
git clone https://github.com/big14way/lapse.git
cd lapse
cargo test                # contract tests
stellar contract build    # builds target/wasm32v1-none/release/batch_revoke.wasm
```

## Work done before the hackathon

No code in this repository was written before the submission period opened on December 14, 2026. Before that date I chose the idea and, on December 11, ran a one-off script that sampled `approve` events on Mainnet to check that open allowances are common enough to matter. That script and its output are not in this repository. Every number this README will quote comes from the census script in this repository, run during the hackathon.

## Licence

MIT. See [LICENSE](LICENSE).
