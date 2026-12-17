# SealedPayroll

**Salaries anyone can pay. No one can read.**

Confidential payroll on **BNB Smart Chain Testnet** (chain 97) with the **Zama Protocol** (Fully Homomorphic Encryption).
Built for the BNB Chain Privacy Hackathon, Zama track ($10,000). Deadline 15 Jan 2027.

- Live demo: https://cindyoswald17.github.io/sealedpayroll/
- Repository: https://github.com/Cindyoswald17/sealedpayroll
- Status: **testnet demo with mock tokens — honest label, real FHE. No mainnet, no real funds.**

## What it does

1. Employer mints free `USDCMock` (public ERC-20, 6 decimals).
2. Employer shields it into `cUSDCMock` — the balance becomes encrypted on-chain.
3. Employer pays an employee with a confidential transfer — the amount stays encrypted.
4. Each side decrypts only its own balance with the Zama SDK.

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
pay → decrypt, all from the browser.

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

## Architecture

```text
index.html        premium single-page UI (status pills, stats, coach, proof)
loader.js         verified split-bundle loader (size-checked reassembly)
app/main.js       wallet + Zama SDK logic, validation, error mapping
scripts/flow.mjs  Node end-to-end proof flow (chain-97 guarded)
scripts/split-bundle.mjs  splits bundle.js into pushable text parts
proof.json        tx hashes + decrypted balances from the live proof run
```

## Limitations & roadmap

- Mock tokens on testnet only; production needs audited confidential-token wrappers.
- One employee per transfer in the UI; batch payroll (one window, many receivers) is next.
- Pattern privacy is coached, not enforced; relayer-assisted batching would enforce it.
- Salary slips as decryptable receipts for employees are planned.

## License

MIT — see [LICENSE](LICENSE).
