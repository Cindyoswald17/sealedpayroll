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
6. **Selective disclosure:** an auditor decrypts only the sealed payroll total
   (Zama ACL delegation from a single-purpose total envelope); individual
   salaries stay sealed from auditor and coworkers alike — attempted live,
   denials recorded.
7. **Proof replay:** a read-only guided tour of the published proof (mint → shield →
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

### Selective disclosure proof — auditor sees the total, never a salary (BSC testnet)

**Real on-chain ACL proof, attempted live against the Zama relayer/KMS** (the demo
card replays this run read-only; it signs and sends nothing). Two employees were
paid unequal salaries confidentially — employee A `0x92524EC13b7625425843Ff66469A07A74E90Fa17` and coworker B
`0xE4f0118A8C15320a721987C9Dca42b5BD7807C0f` — split revealed here only by proof choice
(13 + 17 cUSDCMock (encrypted on-chain)); knowing the total reveals neither split.
A fresh, single-purpose **sealed total envelope** `0x0569dd2CaDa5f26Bf7744b6E4a0474289F0611b2` was funded
confidentially with exactly the batch total, and **only that envelope** delegated
decryption to the auditor `0x73efa0443e2aeA27071aA185e4D7A20cF7E0cFAb` via the Zama ACL
(`delegateForUserDecryption` on cUSDCMock, expires 2026-12-27T00:28:16.076Z).
No employee delegated anything.

| Step | Amount | Transaction | Block |
|---|---|---|---|
| Salary employee A (encrypted) | 13 cUSDCMock salary (encrypted on-chain) | [`0xccf093cd…224cf`](https://testnet.bscscan.com/tx/0xccf093cd04c9d1df8a4f2b6f5069bacf9eba72cb365b2eb174a0e99dd58224cf) | 149480914 |
| Salary coworker B (encrypted) | 17 cUSDCMock salary (encrypted on-chain) | [`0xd88ad7f6…401b6`](https://testnet.bscscan.com/tx/0xd88ad7f6eb54f82fa2b150614b665d70a37d7089b519a62db74159ed420401b6) | 149480966 |
| Sealed total envelope (encrypted) | 30 cUSDCMock sealed payroll total envelope (encrypted on-chain, mock mirror, not salary) | [`0xeb44d895…cf75b`](https://testnet.bscscan.com/tx/0xeb44d8959b80d745f8c77c0b9123a3ccde6b9faebd966e5ab8af6105f1bcf75b) | 149481022 |
| Envelope gas funding | 0.003 tBNB (testnet gas for the ACL delegation tx) | [`0x41c1cbb6…0f48a`](https://testnet.bscscan.com/tx/0x41c1cbb6ca3fb15709d13b7d91def47dd988703215e802b0f1c0209cb840f48a) | 149481035 |
| ACL delegation envelope → auditor | — | [`0x5bb82a3c…55f18`](https://testnet.bscscan.com/tx/0x5bb82a3cc969d81a7512dc3d017969975b68956fc23b067bc21ced4ae3455f18) | 149481051 |

ACL on-chain checks: `totalEnvelope->auditor = ACTIVE`; `employeeA->auditor`,
`coworkerB->auditor`, `employeeA->coworkerB`, `totalEnvelope->coworkerB` = none.

Live decryption attempts (recorded in `proof.json`):

| Attempt | Result |
|---|---|
| auditor decrypts payroll TOTAL (delegated by total envelope) | ✅ decrypted **30 cUSDCMock** |
| auditor tries employee A salary (delegated path) | ⛔ denied — `DELEGATION_NOT_FOUND` |
| auditor tries employee A salary (direct balanceOf) | ⛔ denied — `NOT_ENTITLED` |
| coworker B decrypts own salary | ✅ decrypted **17 cUSDCMock** |
| coworker B tries employee A salary (direct balanceOf) | ⛔ denied — `NOT_ENTITLED` |
| coworker B tries employee A salary (delegated path) | ⛔ denied — `DELEGATION_NOT_FOUND` |
| coworker B tries payroll total envelope (delegated path) | ⛔ denied — `DELEGATION_NOT_FOUND` |

**Honest boundary:** ERC-7984 wrapper has no payroll-sum handle and ACL delegation is per (delegator, delegate, contract), not per salary handle. The total therefore sits in a fresh sealed total envelope funded confidentially with exactly the batch total (mock mirror funding, not extra salary), and only that envelope delegates to the auditor. Production: a payroll contract FHE-adds salary handles and ACL-allows the auditor only the sum handle. Delegation from the envelope technically
covers any cUSDCMock handle the envelope is allowed on — it is fresh and
single-purpose, holding only the total, so its scope is exactly the total.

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
| Auditor (selective disclosure) | Only the sealed payroll total, via ACL delegation from the single-purpose total envelope | Any individual salary — no employee delegated anything; live attempts denied (`NOT_ENTITLED` / `DELEGATION_NOT_FOUND`) |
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
npm run disclosure   # selective-disclosure proof: auditor total-only + coworker denial
```

`scripts/selective-disclosure.mjs` is chain-97 guarded and resumable (recorded
payments are never re-paid): unequal confidential salaries, sealed total envelope,
ACL delegation envelope → auditor, then live decryption attempts whose denials are
recorded in `proof.json` under `selectiveDisclosure`. Role keys are generated
outside the repo and never committed.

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
hash in `proof.json` (single-payroll steps, batch recipients, selective disclosure) and checks for a
successful receipt on two independent BSC testnet RPCs, printing one line per
check and exiting non-zero if any check fails (currently 12 proof transactions ×
2 RPCs = 24 receipt checks, including selective-disclosure payments and delegation). There is no automated unit-test
suite in this repo; the on-chain proof plus this receipt check is the verification.

## Architecture

```text
index.html        premium single-page UI (status pills, stats, coach, proof)
loader.js         verified split-bundle loader (size-checked reassembly)
app/main.js       wallet + Zama SDK logic, validation, error mapping
scripts/flow.mjs  Node end-to-end proof flow (chain-97 guarded)
scripts/batch.mjs Node batch-payroll proof (3 employees, chain-97 guarded, resumable)
scripts/selective-disclosure.mjs auditor total-only ACL proof + coworker denial
scripts/verify-proof.mjs read-only receipt check of proof.json on 2 RPCs
docs/*.svg        README screenshots (JPEG embedded in SVG so they push as text)
scripts/split-bundle.mjs  splits bundle.js into pushable text parts
proof.json        tx hashes + decrypted balances from the live proof run
```

## Limitations & roadmap

- Mock tokens on testnet only; production needs audited confidential-token wrappers.
- Batch payroll is a sequential loop of confidential transfers in one window, not one atomic transaction; a mid-batch failure pays earlier employees and stops, with the partial summary shown plainly.
- Pattern privacy is coached, not enforced; relayer-assisted batching would enforce it.
- Selective disclosure uses a sealed total envelope (mock mirror funding) because the ERC-7984 wrapper has no payroll-sum handle and ACL delegation is per delegator/contract, not per salary handle; a production payroll contract would FHE-add salary handles and ACL-allow the auditor only the sum handle.
- Salary slips as decryptable receipts for employees are planned.

## License

MIT — see [LICENSE](LICENSE).
