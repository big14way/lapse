# Lapse

Lapse shows a Stellar account holder every app that can still spend their tokens, for how much and until which ledger, and switches them all off with one signature.

When you use a Stellar DeFi app it often asks for an allowance: permission to spend one of your tokens. The permission stays open until its expiry ledger, often months away, and wallets do not list it. Lapse reads the open allowances of an account from the ledger and closes the ones you choose in one transaction.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14 to 29, 2026).

## Status

This repository is being built during the hackathon. What exists today:

| Part | State |
| --- | --- |
| `contracts/batch-revoke`: closes up to 50 allowances in one call | Deployed on Testnet, with tests |
| `contracts/demo-seed`: Testnet helper that opens allowances to close | Deployed on Testnet, with tests |
| Allowance reader (TypeScript) | Not yet |
| Web app | Not yet |
| Mainnet census of open allowances | Not yet |

This table is updated as parts land.

## On Testnet

| | |
| --- | --- |
| `batch-revoke` | [`CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL`](https://stellar.expert/explorer/testnet/contract/CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL) |
| `demo-seed` | [`CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E`](https://stellar.expert/explorer/testnet/contract/CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E) |
| 50 allowances opened in one transaction | [`91b4626e…2c45`](https://stellar.expert/explorer/testnet/tx/91b4626ecd069218c5412c86abb00ab3fd5868ebcbf34c9d2e9020333f2e2c45) |
| The same 50 closed in one transaction, one signature | [`deb00e40…a771`](https://stellar.expert/explorer/testnet/tx/deb00e4030d2a40c1b8472bfe5a5ae2039ff475822e3889dbdc21f5697fea771) |

The IDs and hashes are also in [`deployments/testnet.json`](deployments/testnet.json).

## Why a contract

A Stellar transaction carries one contract call. Closing five allowances directly on the tokens takes five transactions and five signatures. The `batch-revoke` contract takes the list and calls `approve(from, spender, 0, 0)` on each token. The account signs once: the token calls sit under the one call it authorized.

The contract holds no funds and no state, has no admin and cannot be upgraded. It can only lower an allowance to zero, and only for the account that authorized the call.

```rust
fn revoke(env: Env, from: Address, items: Vec<Item>) -> Result<u32, Error>
// Item { token: Address, spender: Address }
```

### How many fit in one call

Measured on Testnet on December 15, 2026 with [`scripts/measure-batch.sh`](scripts/measure-batch.sh), on the native XLM token contract:

| | Used by a batch of 50 | Network limit per transaction |
| --- | --- | --- |
| CPU instructions | 15,271,699 | 400,000,000 |
| Ledger entries written | 50 | 200 |
| Bytes written | 15,000 | 132,096 |
| Fee | 0.0186 XLM | |

What runs out first is none of these. Every token publishes an `approve` event for each allowance it changes, and one transaction may emit at most 16,384 bytes of events. 100 approvals of native XLM in one transaction came to 16,536 bytes and failed. An asset with a long code publishes a larger event, so the contract accepts 50 items per call and Lapse splits a longer list into several calls. Simulation does not enforce the event limit, which is why the contract does.

## How to run

Requirements: [Rust](https://www.rust-lang.org/tools/install) with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) 30 or newer.

```sh
git clone https://github.com/big14way/lapse.git
cd lapse
cargo test                # contract tests
stellar contract build    # builds target/wasm32v1-none/release/*.wasm
```

To repeat the Testnet measurement with your own account (`stellar keys generate me --network testnet --fund`):

```sh
SEED=CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E
BATCH=CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL
scripts/measure-batch.sh seed $SEED me 50 spenders.txt        # opens 50 allowances in one transaction
scripts/measure-batch.sh simulate $BATCH me spenders.txt 50   # prints the resources closing them would use
scripts/measure-batch.sh revoke $BATCH me spenders.txt 50     # closes them in one transaction
```

## Work done before the hackathon

No code in this repository was written before the submission period opened on December 14, 2026. Before that date I chose the idea and, on December 11, ran a one-off script that sampled `approve` events on Mainnet to check that open allowances are common enough to matter. That script and its output are not in this repository. Every number this README will quote comes from the census script in this repository, run during the hackathon.

## Licence

MIT. See [LICENSE](LICENSE).
