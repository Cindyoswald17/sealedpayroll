# SealedPayroll

**Salaries anyone can pay. No one can read.**

Confidential payroll on **BNB Smart Chain Testnet** (chain 97) with the **Zama Protocol** (Fully Homomorphic Encryption).
Built for the BNB Chain Privacy Hackathon, Zama track ($10,000).
**Deadline: 15 January 2027, 23:59 UTC = 16 January 2027, 06:59 WIB** (Asia/Jakarta).

- Live demo: https://cindyoswald17.github.io/sealedpayroll/
- Repository: https://github.com/Cindyoswald17/sealedpayroll
- Status: **testnet demo with mock tokens — honest label, real FHE. No mainnet, no real funds.**
- No wallet? Use the **Proof replay** tour on the live demo — read-only, no faucet needed.

![SealedPayroll live demo](docs/screenshot-demo.svg)

*Demo artwork from the project assets. The live demo itself: connect, mint, shield, pay, batch, decrypt — plus a read-only proof replay for judges without a wallet.*

## What it does

1. Employer mints free `USDCMock` (public ERC-20, 6 decimals).
2. Employer shields it into `cUSDCMock` — the balance becomes encrypted on-chain.
3. Employer pays an employee with a confidential transfer — the amount stays encrypted.
4. Each side decrypts only its own balance with the Zama SDK.
5. **Batch payroll:** paste 2–20 employees (`address, amount` per line) and pay them
   all in one window — sequential confidential transfers, per-recipient summary with
   transaction links and total, stopping honestly at the first failure.
6. **Proof replay:** a read-only guided tour of the published proof (mint → shield →
   payroll → batch → decrypt) that needs no wallet and no faucet.

The web app adds guardrails a payroll operator needs: chain-97 enforcement before every
transaction, amount/address validation with inline hints, busy-state locking so actions
cannot double-fire, human-readable wallet errors, and a Privacy Coach that scores
pattern leakage (batching, rounding, address rotation, payday timing).

## On-chain proof (BSC testnet)

A full flow already ran end-to-end; every step is verifiable on BscScan testnet.
Machine-readable copy: [`proof.json`](proof.json), rendered live in the demo.

| Step | Amount | Transaction |
|---|---|---|
| Mint | 1,000 USDCMock | [`0x9f4d4d16…62e8c5`](https://testnet.bscscan.com/tx/0x9f4d4d160c33823e1891288ef7e7f1605dacfd5451bdb944a2093b1db062e8c5) |
| Approve shield | — | [`0x380bbce9…0f2409`](https://testnet.bscscan.com/tx/0x380bbce9ad53e35e6c4b4edd8dc002e00490ff99012a52fc8ad4259cda0f2409) |
| Shield | 600 USDCMock → cUSDCMock | [`0x38c3f1ba…3c8d6`](https://testnet.bscscan.com/tx/0x38c3f1baa4bdd49a02d60c244a5e315dbb8a8eebebd867b955f793259083c8d6) |
| Confidential payroll | 250 cUSDCMock (encrypted) | [`0xbe2a2fe4…17415`](https://testnet.bscscan.com/tx/0xbe2a2fe4ede3c0fed1e52f384fcf954c96ffa7043312b2f2399e48584b417415) |
| Decrypt employer | **350 cUSDCMock** (600 − 250 ✓) | SDK user decryption |
| Decrypt employee | **250 cUSDCMock** ✓ | SDK user decryption |

### Batch payroll proof (BSC testnet)

Three employees paid 15 cUSDCMock each (encrypted on-chain, revealed here only by proof choice) in one payroll window. Employer sealed balance decrypted before **350 cUSDCMock**, after **305 cUSDCMock** — deduction **45 cUSDCMock**, exactly the batch total.

| Employee | Amount | Transaction | Block |
|---|---|---|---|
| 1 · `0x92524EC13b7625425843Ff66469A07A74E90Fa17` | 15 cUSDCMock (encrypted) | [`0x0542d38e…985cb`](https://testnet.bscscan.com/tx/0x0542d38ecd0773d75bfd1ef3c2acc9b804430fc009ced27a7027f320cdb985cb) | 149461765 |
| 2 · `0x5388877c31dDA58C445FC3AB58CC872e75405cC7` | 15 cUSDCMock (encrypted) | [`0x3e202c5a…3e000`](https://testnet.bscscan.com/tx/0x3e202c5a3111d950d02a69632eb670c34ca923516f09f9bbc4effcdbb4f3e000) | 149463338 |
| 3 · `0x888b2c2a09B75bba58242f65460e3C4E9E874132` | 15 cUSDCMock (encrypted) | [`0xdaf4009d…f6d55`](https://testnet.bscscan.com/tx/0xdaf4009d09495a3612abc79ad6a6e61648e413a290cbe6fc6c36ff82106f6d55) | 149463897 |
| **Total** | **45 cUSDCMock** | 3 confidential transfers | |

![SealedPayroll on-chain proof and batch payroll](docs/screenshot-proof.svg)

*Proof artwork from the project assets. The live demo proof card lists every transaction above, including the batch payroll recipients and totals.*

## Privacy model (honest)

| Public | Encrypted |
|---|---|
| Employer + employee addresses | Salary amount |
| Transaction timing | Sealed balances |
| Token contract | Who earns more than whom |

FHE hides amounts, not patterns. Unique amounts and fixed paydays still leak
fingerprints — the in-app Privacy Coach scores batching, rounding, address
rotation, and payday variation. Decrypted proof balances above are shown only
because the proof wallets chose to reveal them.

### Who can decrypt what

Decryption is per-wallet and user-authorized: the Zama SDK asks the wallet to
sign a decryption request, and the threshold KMS re-encrypts the result to that
wallet only. Nobody gets a master key to payroll.

| Role | Can decrypt | Cannot decrypt |
|---|---|---|
| Employer | Own sealed cUSDCMock balance; knows the salary amounts it chose to send | Any employee's sealed balance, or what an employee does with the funds afterwards |
| Employee | Own sealed cUSDCMock balance (their salary, once received) | The employer's balance; other employees' salaries or balances |
| Other employees / coworkers | Only their own balance | Anyone else's salary — who earns more than whom stays encrypted |
| Public, judges, BscScan | Nothing — addresses, timing, token contract and tx hashes are public, amounts and balances are not | Salary amounts and sealed balances |
| Zama relayer / threshold KMS | Decrypts only on a wallet-signed user request, re-encrypted to that wallet | Balances on its own initiative; no single party holds a complete decryption key |

## Contracts (BSC testnet, verified on-chain via 2 RPCs)

- USDCMock: `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`
- cUSDCMock: `0xbD875FBC6048461f703691793049Da082CeF9e78` (`underlying()` returns USDCMock)
- Wrappers registry: `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`
- Relayer: `https://relayer.testnet.zama.org` (shared testnet relayer, no API key)
- SDK: `@zama-fhe/sdk` 3.9.2, preset `bscTestnet`; `viem` for wallet/RPC

## Run the web app

```bash
npm install
npm run build   # esbuild bundle + split into bundle/part-*.txt
npx serve .
```

The bundle is ~6.4 MB (TFHE WASM inlined), too large for a single GitHub push
through the connector, so `npm run build` also splits it into
`bundle/part-*.txt`; `loader.js` verifies part count and total size, then
reassembles and runs it in the browser. The GitHub Pages demo needs no build step.

Connect a wallet on BSC testnet (free tBNB from a faucet), then mint → shield →
pay (single or batch) → decrypt, all from the browser. Without a wallet, the
Proof replay tour walks the published transactions read-only.

## Run the end-to-end flow (Node)

```bash
npm install
# claim free tBNB for the employer address first (faucet), keys stay outside the repo
npm run flow
```

`scripts/flow.mjs` refuses any chain other than 97, mints 1,000 USDCMock, shields 600,
pays 250 cUSDCMock confidentially, decrypts both balances, and writes `proof.json`
with tx hashes. **Never commit keys** — `.gitignore` excludes `*.key`, `.env*`,
`node_modules/`, and the unsplit `bundle.js`.

```bash
npm run batch   # batch payroll proof: 3 employees x 15 cUSDCMock, one window
```

`scripts/batch.mjs` is chain-97 guarded the same way, decrypts the employer sealed
balance before/after, loops `confidentialTransfer` over the employees, and appends a
`batch` section to `proof.json` (the original single-payroll steps are left untouched).
If a batch run is interrupted after some transfers already landed, re-running the
script resumes from the recorded recipients instead of paying anyone twice.

## Verify the proof locally (read-only, no keys)

```bash
npm install
npm run verify
```

`scripts/verify-proof.mjs` needs no wallet and sends nothing: it reads every tx
hash in `proof.json` (single-payroll steps plus batch recipients) and checks for a
successful receipt on two independent BSC testnet RPCs, printing one line per
check and exiting non-zero if any check fails (currently 7 proof transactions ×
2 RPCs = 14 receipt checks). There is no automated unit-test
suite in this repo; the on-chain proof plus this receipt check is the verification.

## Architecture

```text
index.html        premium single-page UI (status pills, stats, coach, proof)
loader.js         verified split-bundle loader (size-checked reassembly)
app/main.js       wallet + Zama SDK logic, validation, error mapping
scripts/flow.mjs  Node end-to-end proof flow (chain-97 guarded)
scripts/batch.mjs Node batch-payroll proof (3 employees, chain-97 guarded, resumable)
scripts/verify-proof.mjs read-only receipt check of proof.json on 2 RPCs
docs/*.svg        README screenshots (JPEG embedded in SVG so they push as text)
scripts/split-bundle.mjs  splits bundle.js into pushable text parts
proof.json        tx hashes + decrypted balances from the live proof run
```

## Limitations & roadmap

- Mock tokens on testnet only; production needs audited confidential-token wrappers.
- Batch payroll is a sequential loop of confidential transfers in one window, not one atomic transaction; a mid-batch failure pays earlier employees and stops, with the partial summary shown plainly.
- Pattern privacy is coached, not enforced; relayer-assisted batching would enforce it.
- Salary slips as decryptable receipts for employees are planned.

## License

MIT — see [LICENSE](LICENSE).
