# Lapse

Lapse shows anyone with a Stellar account which apps can still spend their tokens, how much and until when, and lets them switch those permissions off.

An app you used once may still be able to take tokens from your account. When you swap on a Stellar DEX, lend to a pool or bridge with Circle CCTP, the app often asks for an allowance: permission to spend one of your tokens. It stays open until a date the app chose, whether or not you come back.

**How much is exposed:** on December 25, 2026, spenders could take 2,011,075 USDC from 5,948 Mainnet accounts. Half of those accounts had less than $5 in reach, but 1,400 had $100 or more and 537 had $1,000 or more. Nearly all of it (98%) is open to one contract with no published name. No theft this way is known on Stellar. [Count it yourself](#what-is-open-on-mainnet-today).

Lapse reads the list from the ledger, on Mainnet and Testnet, and closes the ones you choose: one transaction each on Mainnet, or up to 50 with one signature on Testnet, where the batch contract is deployed.

**Watch the 3-minute demo: [youtu.be/BxYhw9ErvvQ](https://youtu.be/BxYhw9ErvvQ)** (recorded on December 16, before I knew of the two tools under [What is different](#what-is-different))

**Try it: [lapsehq.vercel.app](https://lapsehq.vercel.app)**. Paste any address to see its open allowances; no wallet is needed to look. On [Testnet](https://lapsehq.vercel.app/app?network=testnet) the page opens six demo allowances and closes them with one signature, in under a minute with nothing installed.

**Proof:** one allowance closed on Mainnet from the live site with the LOBSTR wallet ([`b7dc215d…8e9f`](https://stellar.expert/explorer/public/tx/b7dc215d69b931d54a258a77bf9fa5d0c1b7578ae6a681de99e52f561fd78e9f)), six closed on Testnet with one wallet signature ([`18f2a19b…33c1`](https://stellar.expert/explorer/testnet/tx/18f2a19b489d52ba74c3b721aa1d91d7d8b41691858361769f6f4c2d3b8233c1)), fifty closed in one transaction ([`deb00e40…a771`](https://stellar.expert/explorer/testnet/tx/deb00e4030d2a40c1b8472bfe5a5ae2039ff475822e3889dbdc21f5697fea771)), and a count of the 8,358 allowances open on Mainnet that you can run again ([`CENSUS.md`](CENSUS.md)).

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14, 2026 to January 1, 2027).

## What is different

Other chains have [revoke.cash](https://revoke.cash) for this. On Stellar, two account-closing tools already have a page that lists an account's allowances and revokes them one transaction at a time. I did not know of them when I built Lapse; I found them on December 31 through Stellar Scout, the ecosystem search behind Stellar Raven. What Lapse adds:

- **One signature for many.** On Testnet a contract with no admin and no storage closes up to 50 allowances in one transaction. In those tools each allowance is its own transaction and its own wallet prompt.
- **Post-quantum accounts.** The same list and button work for a contract account that signs with ML-DSA-65, the post-quantum signature Stellar added this year.
- **A count of the whole network.** How many allowances are open on Mainnet, how much is in reach, which apps hold them, and which of those can replace their own code.
- **No hosted index.** Those tools use a hosted history service to find older approvals. Lapse reads ledger state through the public RPC, at the cost of the blind spot described under [How it finds allowances without an indexer](#how-it-finds-allowances-without-an-indexer).

## For judges

The four scored questions, in the organisers' words, and where to look for about a minute each.

| Scored | Where to look |
| --- | --- |
| Working product: "Does it build, run and do what your README says?" | Steps 1 to 3 of [Try it in a minute](#try-it-in-a-minute) on the live site. The ten transactions under [On Testnet](#on-testnet) and the two under [On Mainnet](#on-mainnet). `pnpm test` (49 tests) and `cargo test` (20 tests) from a clone. |
| Innovation: "Is this new for Stellar, or a real twist on a known idea?" | A twist on a known idea: revoke.cash does this on other chains, and two account-closing tools on Stellar list allowances and revoke them one at a time ([What is different](#what-is-different)). New here: fifty are closed with one signature by a contract with no admin and no storage ([Why a contract](#why-a-contract)). The same list and button work for an account that signs with ML-DSA-65, new in Protocol 30 ([Contract accounts and post-quantum signatures](#contract-accounts-and-post-quantum-signatures)). And what is open across Mainnet has been counted ([What is open on Mainnet today](#what-is-open-on-mainnet-today)). |
| Market fit: "Who is it for, and would they actually use it?" | [What is open on Mainnet today](#what-is-open-on-mainnet-today): 2,011,075 USDC in reach of spenders across 5,948 accounts, 1,400 of them with $100 or more, and which apps hold the permissions. [Why it is needed](#why-it-is-needed) says why closing them takes a tool. |
| Code quality: "Would another developer trust it and build on it?" | [`packages/core`](packages/core) is a library and a command-line tool with its own tests. CI runs on every push. The limits were measured and are in [Why a contract](#why-a-contract). |

## Try it in a minute

Nothing to install, no wallet and no funds needed. On December 23, 2026 steps 1 to 3 took 47 seconds in a browser that had never opened the site.

1. Open [lapsehq.vercel.app/app?network=testnet](https://lapsehq.vercel.app/app?network=testnet).
2. In the dark "Try it on Testnet" card, click **With a post-quantum account**. The page creates a contract account and opens six demo allowances. You should see a list of six rows, each with a token, a spender, an amount and an end date, and a link to the transaction that opened them.
3. Click **Choose what to close**, then **Select all**, **Close 6 selected** and **Sign and close 6**. You should see "6 allowances are set to zero" with one transaction hash, and the list empties.
4. Switch to **Mainnet** and paste any account address. You should see its open allowances, or "No open allowance found". Nothing is signed to look.

With a Stellar wallet on Testnet, **With a wallet** in the same card does steps 2 and 3 from an ordinary account; the account needs test XLM first. Use a wallet that can sign for Testnet (xBull was the one tested): LOBSTR signs for Mainnet only.

The same page from a clone, with Node.js 22.12 or newer and pnpm 10:

```sh
git clone https://github.com/big14way/lapse.git
cd lapse
pnpm install
pnpm build
pnpm --filter @lapse/web dev      # then open http://localhost:3000/app?network=testnet
```

## What is open on Mainnet today

From the census in [`CENSUS.md`](CENSUS.md), run on 2026-12-15 over the 7 days of events the RPC keeps:

- **8,593 accounts** granted an allowance in that week, to 48 spenders on 24 tokens. 270 of the 36,121 approvals (0.7%) were someone closing one.
- **8,358 allowances are open right now**, checked one by one against ledger state, across 8,333 owners.
- **2,029,348 USDC is within a spender's reach**: for each owner, the balance or the allowance, whichever is smaller. 6,118 owners hold USDC that a spender could take today.
- 39 open allowances have no limit at all.

The same week's approvals, read again on 2026-12-25 to see what each account has in reach:

| | |
| --- | ---: |
| Accounts with USDC a spender could take | 5,948 |
| USDC in reach | 2,011,075 |
| Median account | 4.96 |
| Accounts with 100 USDC or more in reach | 1,400 |
| Accounts with 1,000 USDC or more in reach | 537 |

On December 25 almost every owner (8,270 of 8,279) had one open allowance, so for most people the use of Lapse is finding out that it is there. To count it again, after `pnpm install && pnpm build` (about 40 seconds; balances move, so the figures will too):

```sh
gunzip -k packages/core/data/approvals.mainnet.jsonl.gz
node scripts/exposure.mjs packages/core/data/approvals.mainnet.jsonl
```

Read those totals with one thing in mind: 8,205 of the 8,333 owners approved the same contract, each for the same amount and the same 30 days. It is one large application and a long tail of 30 other spenders holding 153 allowances, 39 of them unlimited. The census also read the code interface of every spender that is a contract: 45 of the 48, the other 3 being ordinary accounts. 11 of those 45 contracts have a function that replaces their own code, and those 11 hold **8,312 of the 8,358 open allowances**. An allowance is given to an address, not to the code that runs there today, so these are permissions to whatever those contracts become. Lapse marks them.

Who the spenders are: StellarExpert's public directory has a name for 9 of the 48, and Lapse shows it beside the address. Among them are Circle CCTP (296 accounts approved it in the census week, 68 of those allowances were still open), AXIS DEX (8 open), SoroSwap Router and six BLNT and Comet pools. CCTP and AXIS both reached Stellar this year, and one of the open allowances is on USDT0. Together the named spenders hold 87 of the 8,358 open allowances. The largest spender, the one with 8,205, has no published name.

No theft through an allowance is known on Stellar. Lapse is for seeing what you have agreed to and closing what you no longer want.

## Why it is needed

- **The wallet team already has the first half on its list.** Varial, the Stellar Development Foundation's wallet ([called Freighter until this year](https://stellar.org/blog/foundation-news/freighter-is-now-varial)), has an open issue to show what a transaction exposes, allowance grants included, on its review screen ([stellar/freighter#2975](https://github.com/stellar/freighter/issues/2975), open since August 2026). That covers the moment of signing. Lapse covers what comes after: the list of what is still open, and closing it. I posted Lapse on that issue as a reference a wallet could build its own list from; there is no reply yet.
- **Closing them is slow.** One contract call fits in a Stellar transaction, so an account with six open allowances signs six times to close them.
- **The idea is proven elsewhere.** On Ethereum and other EVM chains, [revoke.cash](https://revoke.cash) lists and closes allowances, and on Stellar two account-closing tools have an allowance page of their own ([What is different](#what-is-different)). What is specific to Stellar: an allowance ends at a ledger, so Lapse shows the date; closing many with one signature needs the batch contract; and the list is read from ledger state without an indexer.
- **Few people close them today.** In the census week, only 270 of 36,121 approvals closed an allowance.
- **Someone other than me has used it.** On December 30, 2026 an X user, Col-Gate, checked their own Mainnet account on the live site and posted the result: no open allowance, after Lapse asked about 2,140 token and spender pairs ([their post](https://x.com/Col_Gate_ML/status/2138338454975176772), shared with their permission). It is one person and one account.

## Status

Everything here was built during the hackathon. What exists:

| Part | State |
| --- | --- |
| `contracts/batch-revoke`: closes up to 50 allowances in one call | Deployed on Testnet, with tests |
| `contracts/demo-seed`: Testnet helper that opens allowances to close | Deployed on Testnet, with tests |
| `packages/core`: finds an account's open allowances, names the spenders that have a published name and builds the transactions that close them | Working on Testnet and, for reading, on Mainnet, with tests and a command-line tool |
| `contracts/mldsa-account`: a contract account that authorizes with an ML-DSA-65 key | Code uploaded on Testnet, with tests. Not audited |
| `apps/web`: the web app | Live at [lapsehq.vercel.app](https://lapsehq.vercel.app): check an address on Testnet or Mainnet, list what is open, close it from a wallet or from an ML-DSA account (Testnet) |
| Mainnet census of open allowances | Done: [`CENSUS.md`](CENSUS.md), reproducible with `lapse census` |

Not done, or not checked:

- **Mainnet has no batch contract.** `batch-revoke` is deployed on Testnet only. On Mainnet Lapse reads allowances and builds one closing transaction per allowance, so closing six there takes six signatures. One such close has been run for real ([On Mainnet](#on-mainnet)); closing several in a row on Mainnet has not.
- **Only two wallet extensions were tried by hand.** Wallet signing goes through Stellar Wallets Kit. On December 16 the whole flow was clicked through on the live site with the xBull extension: six allowances opened and then closed, one signature each (table below). LOBSTR was tried the same day: it connects and signs, but it signs for Mainnet whatever network is asked for (Stellar Wallets Kit's LOBSTR module says the same), so Testnet refused the transaction; Lapse now checks which network a signature is for before sending and says so. On December 23 LOBSTR signed the Mainnet close below. Albedo, Varial, Rabet and Hana have not been tried by hand. The demo video's wallet step was recorded earlier with a test signer that answers through the kit's Rabet interface and signs with a fresh Testnet key (real transactions). The same close was also run from the command line with a Stellar CLI key (table below).
- **No security audit** of the three contracts.
- **Most spenders have no name.** 77 of the 90 spenders in the registry are not in the public directory, the largest one included, so those rows show an address only.
- **The reader has a blind spot**, described under "How it finds allowances without an indexer".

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
| 6 demo allowances opened on the live site from the xBull wallet extension, one signature | [`07c7670f…9f56`](https://stellar.expert/explorer/testnet/tx/07c7670f5ab01a6556204f4ef9e98df377e8c173ef86b6fecd91ce5cd0fe9f56) |
| The same 6 closed, one xBull signature | [`18f2a19b…33c1`](https://stellar.expert/explorer/testnet/tx/18f2a19b489d52ba74c3b721aa1d91d7d8b41691858361769f6f4c2d3b8233c1) |
| ML-DSA account created (1,952-byte public key) | [`3bf06bd1…122e`](https://stellar.expert/explorer/testnet/tx/3bf06bd133026d2c2c9540bc3f17777820e44f6d061cac45d4d7e2ff22d0122e) |
| 6 allowances opened by that account, authorized with one ML-DSA-65 signature | [`7ac898aa…2e4b`](https://stellar.expert/explorer/testnet/tx/7ac898aa77b76299363292b3e33a7ba57fcfec7cc876ecbfdd383b2285c12e4b) |
| The same 6 closed, one ML-DSA-65 signature | [`390ea177…92db`](https://stellar.expert/explorer/testnet/tx/390ea1771fbc256e4cdfbf92cdcf7e2191ed7405f23ba98495e9b577502692db) |

The IDs and hashes are also in [`deployments/testnet.json`](deployments/testnet.json).

## On Mainnet

No contract of this project is deployed on Mainnet. Reading is live there, and on December 23, 2026 one allowance was closed there through the live site, from my own account with the LOBSTR wallet extension.

| | |
| --- | --- |
| An allowance opened for the test: 0.1 XLM from my account to a second address of mine, for one day | [`7d41a9fe…b14e`](https://stellar.expert/explorer/public/tx/7d41a9feaed68eba07e65a81c66348a1c4bcb130a75b3b6a7b84a18aedd7b14e) |
| Lapse listed it, and one LOBSTR signature on [lapsehq.vercel.app](https://lapsehq.vercel.app/app?network=mainnet) set it to zero | [`b7dc215d…8e9f`](https://stellar.expert/explorer/public/tx/b7dc215d69b931d54a258a77bf9fa5d0c1b7578ae6a681de99e52f561fd78e9f) |

The opening transaction was built outside the app and signed in the same wallet, because Lapse does not open allowances on Mainnet. The spender is an address Lapse had never seen; it was found through the account's own recent `approve` event. The close cost 0.0004441 XLM in fees. Both hashes are in [`deployments/mainnet.json`](deployments/mainnet.json).

## How it works

There is no database and no indexer. The web app's server routes call `packages/core`, which talks to the Stellar RPC; the browser holds the keys and does the signing.

Reading an account's allowances:

![Reading: the browser sends an address to /api/allowances, which takes the spenders to check from the registry and the account's own approve events, reads each allowance from current ledger state through the Stellar RPC, and returns the list.](docs/how-it-reads.png)

<details>
<summary>Diagram source (Mermaid)</summary>

```mermaid
flowchart LR
  B["Browser<br/>lapsehq.vercel.app/app"] -->|"address"| A["/api/allowances<br/>(packages/core)"]
  A -->|"1. which spenders to check"| R["Registry of (token, spender) pairs<br/>and the account's own approve events"]
  A -->|"2. getLedgerEntries<br/>up to 200 per request"| L["Stellar RPC<br/>current ledger state"]
  L -->|"amount, expiry ledger, balance"| A
  A -->|"token, spender, amount, end date,<br/>balance in reach, can the spender's code change"| B
```

</details>

Closing the ones you choose:

![Closing: the browser asks /api/revoke for an unsigned transaction, the signer signs it, /api/submit sends it, and the batch-revoke contract checks the owner's authorization once and calls approve(from, spender, 0, 0) on each token.](docs/how-it-closes.png)

<details>
<summary>Diagram source (Mermaid)</summary>

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Signer: wallet or ML-DSA key
  participant A as Lapse server routes
  participant R as Stellar RPC
  participant C as batch-revoke
  participant T as Token contracts
  B->>A: /api/revoke with the chosen allowances
  A->>R: simulate
  A-->>B: unsigned transaction
  B->>S: sign
  S-->>B: signature
  B->>A: /api/submit
  A->>R: send
  R->>C: revoke(from, items)
  C->>C: from.require_auth(), once
  loop each item
    C->>T: approve(from, spender, 0, 0)
  end
  R-->>B: transaction hash
```

</details>

That is the Testnet path. On Mainnet there is no `batch-revoke`, so `/api/revoke` returns one transaction per allowance, each calling `approve(from, spender, 0, 0)` on the token directly, and the wallet signs each. For a contract account the routes are `/api/owner` instead of `/api/revoke`: the owner signs the call's authorization payload, and a separate fee account signs and pays for the transaction (see "Contract accounts and post-quantum signatures").

| Part | Where |
| --- | --- |
| Contracts (Rust, Soroban) | [`contracts/batch-revoke`](contracts/batch-revoke), [`contracts/demo-seed`](contracts/demo-seed), [`contracts/mldsa-account`](contracts/mldsa-account) |
| Reader, transaction builder, census, command-line tool | [`packages/core`](packages/core) |
| Web app and its server routes | [`apps/web`](apps/web) |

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
| Fee charged | 0.0171 XLM (0.0186 offered) | |

What runs out first is none of these. Every token publishes an `approve` event for each allowance it changes, and one transaction may emit at most 16,384 bytes of events. 100 approvals of native XLM in one transaction came to 16,536 bytes and failed ([`ebbb740a…6351`](https://stellar.expert/explorer/testnet/tx/ebbb740ae6bfe6501dd1c530ea398a6183cbf839babb1786b54e8adec22d6351)). An asset with a long code publishes a larger event, so the contract accepts 50 items per call and Lapse splits a longer list into several calls. Simulation does not enforce the event limit, which is why the contract does.

## Contract accounts and post-quantum signatures

An allowance belongs to an address, and on Stellar an address is either an ordinary account (`G…`, one ed25519 key) or a contract account (`C…`, whose own code decides what counts as a signature). Lapse reads allowances for both and closes them for both. The contracts are the same in either case: `batch-revoke` only calls `from.require_auth()`, so it never needs to know how `from` signs.

What differs is who signs what:

| | Ordinary account | Contract account |
| --- | --- | --- |
| Authorizes the call | Its signature on the transaction | A signature inside the call's authorization entry, checked by the account's own code |
| Pays the fee | The same account | A separate fee account. A contract cannot be the source of a transaction |

In the code this is one interface. `prepareOwnerCall` returns the 32-byte payload the owner must sign, a signer turns it into the value the account expects, and `finishOwnerCall` builds the transaction for the fee account ([`packages/core/src/authorize.ts`](packages/core/src/authorize.ts)). The account checks the signature during simulation, so a wrong one is refused before anything is sent.

The first signer is **ML-DSA-65** (FIPS 204), the post-quantum scheme whose verification Protocol 30 "Bell" added for contracts in November 2026. [`contracts/mldsa-account`](contracts/mldsa-account) is a small account contract: it stores one public key at creation and its `__check_auth` verifies an ML-DSA-65 signature over the payload. It has no admin, cannot be upgraded and the key cannot be changed. It is the same design as the [ML-DSA Account example](https://github.com/stellar/soroban-examples/tree/main/ml_dsa_account) in `stellar/soroban-examples`: one ML-DSA-65 key, an empty context string, a signature over the 32-byte payload. This one adds a `public_key` getter and its own tests. In the web app, "Post-quantum account" on Testnet creates one, and the same list and the same button then close its allowances with one ML-DSA signature.

Measured on Testnet on December 15, 2026, closing the same six allowances in one transaction:

| | Ordinary account | ML-DSA account |
| --- | --- | --- |
| Signature that authorizes | 64 bytes | 3,309 bytes |
| Transaction size | 4,384 bytes | 7,836 bytes |
| Fee charged | 0.0022 XLM | 0.0034 XLM |

Creating the account cost 0.077 XLM, once.

Limits, stated plainly:

- Lapse does not connect to a wallet for ML-DSA. Wallets that hold such a key are new (Manatee Wallet is in beta, Nido is on Testnet), and the Stellar docs' [list of post-quantum projects](https://developers.stellar.org/docs/build/quantum-readiness/ecosystem) shows each using its own key size, context string and signature format. So the web app makes the key itself and keeps it in the browser's storage, next to a throwaway fee account. That is acceptable for test XLM and is why this is Testnet only.
- Reading the allowances of those wallets' accounts works today, because reading needs no signature. Closing them is not built: each needs its own signer behind the interface above.
- The account contract is not audited. It is a minimal signer for this purpose, not a full smart wallet: one key, no recovery.
- The account does not extend its own lifetime. A first version did so inside the signature check, and the first call it authorized was charged 2.78 XLM of rent ([`3bc7fd69…411e`](https://stellar.expert/explorer/testnet/tx/3bc7fd69fc959442aa0bf74f28f424af6c8149e4c63d5086625aa65fe15e411e)), so that was removed.
- Ordinary accounts on Stellar sign with ed25519 and Lapse cannot change that. Post-quantum signing is available to contract accounts only.

## How it finds allowances without an indexer

The RPC keeps events for about seven days, but an allowance can stay open for months, so reading `approve` events alone misses the old ones. Lapse does two things instead:

1. It keeps a **registry** of every (token, spender) pair seen in `approve` events. The registry only says which spenders exist.
2. For an account, it reads each candidate allowance from **current ledger state**. A Stellar Asset Contract stores an allowance as a temporary entry under `[Symbol("Allowance"), { from, spender }]`, holding the amount and the expiry ledger, and `getLedgerEntries` returns up to 200 of them per request. Tokens deployed from Wasm are asked through their `allowance` function.

So an allowance granted months ago is found as long as its spender has been seen once by anyone. What Lapse cannot find is an allowance to a spender that never appears in the registry or in the account's own recent events.

The Mainnet registry was last updated on December 31, 2026: 132 pairs, 90 spenders. It was built from three scans, of December 8 to 15, December 18 to 25 and December 23 to 31. The RPC had already dropped the three days between the first two, so a spender approved only in those days is missing from it.

A lookup asks about more pairs than the registry lists. Where a token is a Stellar Asset Contract, a check is one cheap ledger read, so Lapse checks every registry spender on every such token: 27 tokens and 90 spenders on Mainnet. Where a token was deployed from Wasm, each check is a simulated call, so only the 8 pairs seen together are checked. That makes 2,438 pairs for one Mainnet address (2,140 before the December 31 update).

The name beside a spender is not Lapse's own judgment. `lapse names` asks [StellarExpert's public directory](https://stellar.expert/directory) about every spender in the registry and saves the answers to [`packages/core/data/names.mainnet.json`](packages/core/data/names.mainnet.json) with the time they were read, so listing an account makes no extra request. The directory named 9 of the first 48 on December 23, 2026, 1 of the 34 added on December 25 and 3 of the 8 added on December 31. A name says who an address is listed as, not that it is safe, and the page says so. The directory covers Mainnet, so Testnet rows show addresses only.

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

Check the Mainnet census against the week of events it was made from. The file is in the repository (36,121 approvals, 2.7 MB compressed; SHA-256 of the unpacked file `4fce1968…7dff`):

```sh
gunzip -k packages/core/data/approvals.mainnet.jsonl.gz
node packages/core/dist/cli.js census --network mainnet \
  --events packages/core/data/approvals.mainnet.jsonl --out /tmp/CENSUS.md
```

It writes the report to `/tmp/CENSUS.md` and the numbers to `/tmp/CENSUS.json`, and leaves the files in the repository alone. The counts taken from the events (approvals, accounts, spenders, tokens) come out the same as in [`CENSUS.md`](CENSUS.md). The open allowances are read from the ledger when you run it, so that figure moves: 8,358 on December 15, 8,327 on December 16.

Or run a new census on the current week (it reads a week of events, so allow several minutes):

```sh
node packages/core/dist/cli.js scan --network mainnet --events approvals.jsonl   # the week's approvals and the spender registry
node packages/core/dist/cli.js spenders --network mainnet                        # which spenders can replace their code
node packages/core/dist/cli.js names --network mainnet                           # which spenders have a published name
node packages/core/dist/cli.js census --network mainnet --events approvals.jsonl # checks ledger state, writes CENSUS.md
```

The web app, locally. This is the one command that starts the demo; no environment variables are needed:

```sh
pnpm --filter @lapse/web dev      # then open http://localhost:3000/app?network=testnet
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

## What Stellar does here

- **Soroban authorization.** One `require_auth` on the batch call covers the `approve` calls under it, which is what turns many signatures into one. The same mechanism lets a contract account authorize with its own signature scheme.
- **Allowances that expire.** A Stellar Asset Contract stores each allowance as a temporary ledger entry with an expiry ledger, so Lapse can show a date and read the entry directly with `getLedgerEntries`.
- **Protocol 30 "Bell".** Its ML-DSA verification host function is what the post-quantum account's signature check calls.
- **Stellar Wallets Kit** for wallet connection, and the **Stellar CLI** and RPC for everything else. No indexer and no backend database.

## How this meets the brief

The requirements are quoted from the hackathon's [Details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) page.

| Requirement | Where it is met |
| --- | --- |
| "A public GitHub, GitLab or Bitbucket repository with your full source code" | This repository: contracts, library, command-line tool and web app |
| "A clear README: what it does, who it is for, and how to run it" | First paragraph, [Why it is needed](#why-it-is-needed), [How to run](#how-to-run) |
| "If something is unfinished or mocked, say so" | "Not done, or not checked" under [Status](#status), and the limits under [Contract accounts and post-quantum signatures](#contract-accounts-and-post-quantum-signatures) |
| "Something that runs on Stellar ... Include your contract IDs or a few transaction hashes" | [On Testnet](#on-testnet): two contract IDs and ten transactions. [On Mainnet](#on-mainnet): two transactions, no contract |
| "Setup steps, any environment variables (no secrets) and the one command that starts your demo" or "a live link" | [How to run](#how-to-run); live at [lapsehq.vercel.app](https://lapsehq.vercel.app), steps under [Try it in a minute](#try-it-in-a-minute) |
| "Only work done during the hackathon is scored" | [Work done before the hackathon](#work-done-before-the-hackathon); the first commit is dated December 15, 2026 |
| The four scored questions | [For judges](#for-judges), near the top |

## Work done before the hackathon

No code in this repository was written before the submission period opened on December 14, 2026. Before that date I chose the idea and, on December 11, ran a one-off script that sampled `approve` events on Mainnet to check that open allowances are common enough to matter. I also searched GitHub, the Stellar ecosystem project list and the web for an existing tool that lists or closes allowances on Stellar and found none. That search missed two account-closing tools that have an allowance page; I found them on December 31 ([What is different](#what-is-different)). The December 11 script and its output are not in this repository. Every number this README quotes comes from the census command in this repository, run during the hackathon. The December 11 sample turned out to be skewed by a single trading bot, and none of its figures are used.

## Credits

The photographs on the landing page are from Unsplash, under the Unsplash License. Each one is listed with its photographer and source in [`apps/web/public/photos/CREDITS.md`](apps/web/public/photos/CREDITS.md). The page design follows the layout of the Bastion template on the Framer Marketplace; every word, image and line of code here is this project's own. The text faces are Geist and Geist Mono (SIL Open Font License), bundled with the build from the `geist` package, and General Sans, served by Fontshare.

## Licence

MIT. See [LICENSE](LICENSE).
