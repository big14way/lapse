# Census of token allowances on Stellar mainnet

Generated 2026-12-15 from `https://mainnet.sorobanrpc.com` by `lapse census`. Every figure below comes from that run. To reproduce it, see the end of this file.

## What was read

Every SEP-41 `approve` event in ledgers 65,891,458 to 66,012,397, about 7.0 days, which is as far back as the RPC keeps events.

| | |
| --- | ---: |
| Approvals | 36,121 |
| of which set an allowance above zero | 35,851 |
| of which closed one (amount zero) | 270 (0.7%) |
| Approvals for the largest possible amount | 309 |
| Addresses that approved | 8,639 |
| of which ordinary accounts (`G…`) | 8,593 |
| Spenders approved | 48 |
| Tokens | 24 |

One address, `GDQJ6Z…EOHU`, made 18,481 of the approvals (51.2%). The counts of accounts below are not affected by it; the counts of approvals are.

## How long approvals are set to last

From the ledger an approval was made in to its expiry ledger, at 5 seconds a ledger.

| Lifetime | Approvals | Share |
| --- | ---: | ---: |
| up to 1 minute | 4,455 | 12.4% |
| up to 1 hour | 172 | 0.5% |
| up to 1 day | 554 | 1.5% |
| up to 7 days | 3,893 | 10.9% |
| up to 30 days | 8,221 | 22.9% |
| up to 90 days | 7 | 0.0% |
| more than 90 days | 18,549 | 51.7% |

## What is still open

For each (owner, token, spender) the latest approval was taken. 8,514 of them were above zero and not yet expired. Events do not show what a spender has used since, so each allowance on a Stellar Asset Contract was then read from ledger state at ledger 66,012,806 (8,512 read; 2 on tokens deployed from Wasm were not checked, because their storage layout is their own).

| | |
| --- | ---: |
| Allowances open right now | 8,359 |
| Accounts and contracts that have at least one | 8,334 |
| Open allowances with no limit | 39, across 28 owners |
| Open allowances valid for more than 30 more days | 42 (0.5%) |

## Who holds them

One spender holds 8,205 of the 8,359 open allowances (98.2%), from 8,205 owners. The other 30 spenders hold 154 between them, 39 of those with no limit. Read every total in this file with that in mind: it describes one large application and a long tail, not thousands of unrelated cases.

| Spender | Open allowances | Owners | With no limit |
| --- | ---: | ---: | ---: |
| `CCZD3AOPOWAABLQCNAUXSDOBAQODUIUEGX36SGQPK6YQD3CQGTYVN6QT` | 8,205 | 8,205 | 0 |
| `CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL` | 69 | 69 | 0 |
| `CCZNHHG5CNUBTDZRSCGCKWQSLYMXZA3PXQSKBOSDF7M2O2XPQOZ7DAHE` | 22 | 22 | 22 |
| `CCQQ3LRFCSGOYSSD6S4MGH6RWWYVDHYPJO6KYDJYC2IDZK4OGCK6P6KN` | 10 | 9 | 0 |
| `CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO` | 6 | 6 | 4 |
| `CCM5AWFXC3CBQQHLMVHSBSJRWIWSOZ5XZE2CTHFQGUKLCGQ3VLOUUTEC` | 6 | 6 | 0 |
| `CA5HX3D47PQZWC2E7VWXCKH4534P2NOJEOIXAWU47MI4QV2FQUYY3FLC` | 6 | 3 | 0 |
| `CDEXKHTLZ24O7OIKNCUMA6I4KFINHOQQAHZ3RNYUH3THVKAFDLOGAXIS` | 8 | 2 | 0 |
| `CAUTPSQDAJEUV5XEU3EXFVYRGDJLEJGVTFJCFZCSPTDCREAMZ573VF4D` | 2 | 2 | 0 |
| `CC3UY463ZNXWUL73G5AXBVJY7EUX4GGWA4MPUI5I6MQIQBTYSIHBOM3X` | 2 | 1 | 0 |

## Can the spender change?

An allowance is given to an address, not to the code that runs there today. For every spender seen in the period, the interface embedded in its Wasm was read (`lapse spenders`).

| | |
| --- | ---: |
| Spenders that are contracts | 45 (45 with a readable interface) |
| of which have a function that replaces their own code | 11 |
| Open allowances held by those contracts | 8,313 of 8,359 (99.4%) |
| Spenders that are ordinary accounts, where a person holds the key | 3 |

A contract counts when one of its functions is named like an upgrade (`upgrade`, `update_wasm` and the like) and takes a 32-byte argument, the shape of a new code hash. The check can miss a contract that replaces its code under another name. A contract with no such function may still be controlled through settings its admin can change.

## What spenders could take right now

For each owner and token: the owner's balance, or the total of its open allowances on that token if that is smaller. Read from ledger state, in token units. For XLM the balance includes the account's reserve.

| Token | Open allowances | Owners | Owners with a balance in reach | In reach |
| --- | ---: | ---: | ---: | ---: |
| USDC | 8,323 | 8,314 | 6,119 | 2,034,467.64 |
| XLM | 17 | 17 | 17 | 1,711.52 |
| BLNT | 5 | 4 | 4 | 273,558.20 |
| AQUA | 2 | 2 | 1 | 389,400.23 |
| BLND | 2 | 2 | 1 | 11,693.52 |
| EURC | 1 | 1 | 1 | 90.69 |
| USDT0 | 1 | 1 | 1 | 77.15 |
| XRF | 1 | 1 | 1 | 3,117.40 |
| PYUSD | 1 | 1 | 1 | 67.36 |
| AUSD1 | 1 | 1 | 1 | 9.69 |
| XUSDT | 1 | 1 | 1 | 24,976.9 |
| AMA1 | 1 | 1 | 1 | 21 |

## Spenders

The contracts most accounts approved in the period.

| Spender | Accounts | Approvals |
| --- | ---: | ---: |
| `CCZD3AOPOWAABLQCNAUXSDOBAQODUIUEGX36SGQPK6YQD3CQGTYVN6QT` | 8,205 | 8,206 |
| `CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL` | 296 | 2,574 |
| `CA5HX3D47PQZWC2E7VWXCKH4534P2NOJEOIXAWU47MI4QV2FQUYY3FLC` | 33 | 567 |
| `CDQMIKIHKA5UY3FQJ2UDTLNX3GOPD3GPNZWSPTOBVOHEUMQJQXOPC7Y3` | 24 | 500 |
| `CCZNHHG5CNUBTDZRSCGCKWQSLYMXZA3PXQSKBOSDF7M2O2XPQOZ7DAHE` | 22 | 22 |
| `CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE` | 20 | 454 |
| `CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO` | 12 | 323 |
| `CCQQ3LRFCSGOYSSD6S4MGH6RWWYVDHYPJO6KYDJYC2IDZK4OGCK6P6KN` | 9 | 112 |
| `CDEXKHTLZ24O7OIKNCUMA6I4KFINHOQQAHZ3RNYUH3THVKAFDLOGAXIS` | 7 | 18,625 |
| `CBWY75BGXII7KOCWWRHKCJ5LXOZZGKIBS6SVYJODYOIMWQ5WPRFR3GGV` | 7 | 8 |
| `CDWTSHMDQO5NOWVBWMBUKBOXXUIWSQZVRWOOS4WIHOA63WEAGH66SG76` | 7 | 8 |
| `CCM5AWFXC3CBQQHLMVHSBSJRWIWSOZ5XZE2CTHFQGUKLCGQ3VLOUUTEC` | 6 | 6 |

## What this does not show

- Allowances approved before the first ledger above and never renewed. They exist, and Lapse finds them for a given account, but a census from events cannot count them.
- Whether a spender is safe. An open allowance is a permission, not a loss. No theft through an allowance is known on Stellar.
- Value in dollars. Amounts are in token units.

## Reproduce

```sh
pnpm install && pnpm build
node packages/core/dist/cli.js scan --network mainnet --events approvals.jsonl
node packages/core/dist/cli.js census --network mainnet --events approvals.jsonl
```

The numbers move with the ledger: a later run reads a later week.
