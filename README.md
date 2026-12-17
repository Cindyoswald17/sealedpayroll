# SealedPayroll

Confidential payroll on **BNB Smart Chain Testnet** (chain 97) with the **Zama Protocol** (FHE).
Built for the BNB Chain Privacy Hackathon, Zama track ($10,000 cUSDT). Deadline 15 Jan 2027.

**Salaries anyone can pay. No one can read.**

## What it does

1. Employer mints free `USDCMock` (public ERC-20, 6 decimals).
2. Employer shields it into `cUSDCMock` — balance becomes encrypted on-chain.
3. Employer pays an employee with a confidential transfer — the amount is encrypted.
4. Employee decrypts only their own balance with the Zama SDK.

## Privacy model (honest)

| Public | Encrypted |
|---|---|
| Employer + employee addresses | Salary amount |
| Transaction timing | Sealed balances |
| Token contract | Who earns more than whom |

Unique amounts and fixed paydays still leak patterns. The in-app Privacy Coach explains batching, rounding, and address rotation.

## Contracts (BSC testnet, verified on-chain via 2 RPCs)

- USDCMock: `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`
- cUSDCMock: `0xbD875FBC6048461f703691793049Da082CeF9e78` (underlying() returns USDCMock)
- Wrappers registry: `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`
- Relayer: `https://relayer.testnet.zama.org` (shared testnet relayer, no API key)
- SDK: `@zama-fhe/sdk` 3.9.2, preset `bscTestnet`

## Run the end-to-end flow (Node)

```bash
npm install
# claim free tBNB for the employer address first:
# https://faucet.quicknode.com/binance-smart-chain/bnb-testnet
npm run flow
```

`scripts/flow.mjs` refuses any chain other than 97, mints 1,000 USDCMock, shields 600,
pays 250 cUSDCMock confidentially, decrypts both balances, and writes `proof.json` with tx hashes.
Keys live outside the repo; never commit them.

## Run the web app

```bash
npm install
npm run build
npx serve .
```

The bundle is 6.1 MB (TFHE WASM inlined), too large for a single GitHub push
through the connector, so `npm run build` also splits it into
`bundle/part-*.txt`; `loader.js` reassembles and runs it in the browser.
The GitHub Pages demo needs no build step.

Connect a wallet on BSC testnet, mint, shield, pay, decrypt — all from the browser.

## Status

Testnet demo with mock tokens. Honest label, real FHE. No mainnet, no real funds.
