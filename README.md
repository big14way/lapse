# Lapse

Lapse shows a Stellar account holder every app that can still spend their tokens, for how much and until which ledger, and switches them all off with one signature.

When you use a Stellar DeFi app it often asks for an allowance: permission to spend one of your tokens. The permission stays open until its expiry ledger, often months away, and wallets do not list it. Lapse reads the open allowances of an account from the ledger and closes the ones you choose in one transaction.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14 to 29, 2026).

## What is open on Mainnet today

From the census in [`CENSUS.md`](CENSUS.md), run on 2026-12-15 over the 7 days of events the RPC keeps:

- **8,593 accounts** granted an allowance in that week, to 48 spenders on 24 tokens. 270 of the 36,121 approvals (0.7%) were someone closing one.
- **8,358 allowances are open right now**, checked one by one against ledger state, across 8,333 owners.
- **2,029,348 USDC is within a spender's reach**: for each owner, the balance or the allowance, whichever is smaller. 6,118 owners hold USDC that a spender could take today.
- 39 open allowances have no limit at all.

Read those totals with one thing in mind: 8,205 of the 8,333 owners approved the same contract, each for the same amount and the same 30 days. It is one large application and a long tail of 30 other spenders holding 153 allowances, 39 of them unlimited. The census also read the code interface of every spender. 11 of the 45 spender contracts have a function that replaces their own code, and those 11 hold **8,312 of the 8,358 open allowances**. An allowance is given to an address, not to the code that runs there today, so these are permissions to whatever those contracts become. Lapse marks them.

No theft through an allowance is known on Stellar. Lapse is for seeing what you have agreed to and closing what you no longer want.

## Status

This repository is being built during the hackathon. What exists today:

| Part | State |
| --- | --- |
| `contracts/batch-revoke`: closes up to 50 allowances in one call | Deployed on Testnet, with tests |
| `contracts/demo-seed`: Testnet helper that opens allowances to close | Deployed on Testnet, with tests |
| `packages/core`: finds an account's open allowances and builds the transactions that close them | Working on Testnet, with tests and a command-line tool |
| `apps/web`: the web app | The API works on Testnet and Mainnet (read allowances, build the closing and demo transactions, submit). The interface is not built yet |
| Mainnet census of open allowances | Done: [`CENSUS.md`](CENSUS.md), reproducible with `lapse census` |

This table is updated as parts land.

## On Testnet

| | |
| --- | --- |
| `batch-revoke` | [`CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL`](https://stellar.expert/explorer/testnet/contract/CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL) |
| `demo-seed` | [`CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E`](https://stellar.expert/explorer/testnet/contract/CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E) |
| 50 allowances opened in one transaction | [`91b4626e…2c45`](https://stellar.expert/explorer/testnet/tx/91b4626ecd069218c5412c86abb00ab3fd5868ebcbf34c9d2e9020333f2e2c45) |
| The same 50 closed in one transaction, one signature | [`deb00e40…a771`](https://stellar.expert/explorer/testnet/tx/deb00e4030d2a40c1b8472bfe5a5ae2039ff475822e3889dbdc21f5697fea771) |
| 5 allowances found by the reader and closed with the transaction it built | [`3a3e2d0b…b8cf`](https://stellar.expert/explorer/testnet/tx/3a3e2d0b0627e0b7e0272d5326d66c9e19b52884230d218c165558b2b45fb8cf) |
| 6 demo allowances opened through the web app's API | [`ba17a0c3…c6b9`](https://stellar.expert/explorer/testnet/tx/ba17a0c38acea6b916a279434093a1b79d67221a30d480055cef2c32b7fac6b9) |
| The same 6 found and closed through the API, one signature | [`e0ff4958…b592`](https://stellar.expert/explorer/testnet/tx/e0ff4958ed8ad4b64e94e76f49f88c425f18c3de5fbf5444cd963640bc84b592) |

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

## How it finds allowances without an indexer

The RPC keeps events for about seven days, but an allowance can stay open for months, so reading `approve` events alone misses the old ones. Lapse does two things instead:

1. It keeps a **registry** of every (token, spender) pair seen in `approve` events. The registry only says which spenders exist.
2. For an account, it reads each candidate allowance from **current ledger state**. A Stellar Asset Contract stores an allowance as a temporary entry under `[Symbol("Allowance"), { from, spender }]`, holding the amount and the expiry ledger, and `getLedgerEntries` returns up to 200 of them per request. Tokens deployed from Wasm are asked through their `allowance` function.

So an allowance granted months ago is found as long as its spender has been seen once by anyone. What Lapse cannot find is an allowance to a spender that never appears in the registry or in the account's own recent events.

## How to run

Requirements: [Node.js](https://nodejs.org) 22.12 or newer with [pnpm](https://pnpm.io) 10, and for the contracts [Rust](https://www.rust-lang.org/tools/install) with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) 30 or newer.

```sh
git clone https://github.com/big14way/lapse.git
cd lapse
pnpm install
pnpm build
pnpm test                 # TypeScript unit tests, no network needed
```

List the open allowances of any account:

```sh
node packages/core/dist/cli.js allowances <G… or C… address> --network testnet
node packages/core/dist/cli.js allowances <G… or C… address> --network mainnet
```

Close all of them on Testnet with a key held by the Stellar CLI (`stellar keys generate me --network testnet --fund`):

```sh
ME=$(stellar keys address me)
node packages/core/dist/cli.js revoke $ME --network testnet \
  | stellar tx sign --sign-with-key me --network testnet \
  | stellar tx send --network testnet
```

Repeat the Mainnet census (it reads a week of events, so allow several minutes):

```sh
node packages/core/dist/cli.js scan --network mainnet --events approvals.jsonl   # the week's approvals and the spender registry
node packages/core/dist/cli.js spenders --network mainnet                        # which spenders can replace their code
node packages/core/dist/cli.js census --network mainnet --events approvals.jsonl # checks ledger state, writes CENSUS.md
```

The web app's API, locally:

```sh
pnpm --filter @lapse/web dev
curl "http://localhost:3000/api/allowances?address=<address>&network=mainnet"
```

The contracts:

```sh
cargo test                # contract tests
stellar contract build    # builds target/wasm32v1-none/release/*.wasm
```

To open allowances on Testnet for yourself and repeat the batch measurement:

```sh
SEED=CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E
BATCH=CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL
scripts/measure-batch.sh seed $SEED me 50 spenders.txt        # opens 50 allowances in one transaction
scripts/measure-batch.sh simulate $BATCH me spenders.txt 50   # prints the resources closing them would use
scripts/measure-batch.sh revoke $BATCH me spenders.txt 50     # closes them in one transaction
```

## Work done before the hackathon

No code in this repository was written before the submission period opened on December 14, 2026. Before that date I chose the idea and, on December 11, ran a one-off script that sampled `approve` events on Mainnet to check that open allowances are common enough to matter. That script and its output are not in this repository. Every number this README quotes comes from the census command in this repository, run during the hackathon. The December 11 sample turned out to be skewed by a single trading bot, and none of its figures are used.

## Licence

MIT. See [LICENSE](LICENSE).
