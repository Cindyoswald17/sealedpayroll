// SealedPayroll proof verification — read-only, no keys, no transactions.
// Checks every tx hash recorded in proof.json (single-payroll steps, batch
// recipients, and selective-disclosure payments/delegation) for a successful receipt on TWO independent BSC testnet
// RPCs (chain 97). Exit code 0 only if every check passes on both RPCs.
import fs from "node:fs";
import { createPublicClient, http } from "viem";
import { bscTestnet } from "viem/chains";

const RPCS = [
  process.env.BSC_TESTNET_RPC || "https://bsc-testnet.bnbchain.org",
  process.env.BSC_TESTNET_RPC_2 || "https://bsc-testnet-rpc.publicnode.com",
];
const proof = JSON.parse(fs.readFileSync(new URL("../proof.json", import.meta.url), "utf8"));

const entries = [];
for (const [name, step] of Object.entries(proof.steps || {})) {
  if (step && typeof step === "object" && step.hash) entries.push([`steps.${name}`, step.hash]);
}
for (const [i, r] of (proof.batch?.recipients || []).entries()) {
  if (r.hash) entries.push([`batch.recipients[${i}]`, r.hash]);
}
if (proof.batch?.topUpMint?.hash) entries.push(["batch.topUpMint", proof.batch.topUpMint.hash]);
if (proof.batch?.topUpShield?.hash) entries.push(["batch.topUpShield", proof.batch.topUpShield.hash]);
for (const [i, r] of (proof.selectiveDisclosure?.payments || []).entries()) {
  if (r.hash) entries.push([`selectiveDisclosure.payments[${i}]`, r.hash]);
}
if (proof.selectiveDisclosure?.envelopeGasFunding?.hash) entries.push(["selectiveDisclosure.envelopeGasFunding", proof.selectiveDisclosure.envelopeGasFunding.hash]);
if (proof.selectiveDisclosure?.delegation?.hash) entries.push(["selectiveDisclosure.delegation", proof.selectiveDisclosure.delegation.hash]);
if (!entries.length) { console.error("No tx hashes found in proof.json"); process.exit(1); }

let failures = 0;
for (const rpc of RPCS) {
  const pc = createPublicClient({ chain: bscTestnet, transport: http(rpc) });
  const chainId = await pc.getChainId();
  console.log(`RPC ${rpc} chainId ${chainId}`);
  if (chainId !== 97) { console.error("  FAIL: not BSC testnet (97)"); failures++; continue; }
  for (const [name, hash] of entries) {
    try {
      const receipt = await pc.getTransactionReceipt({ hash });
      const ok = receipt.status === "success";
      console.log(`  ${ok ? "OK  " : "FAIL"} ${name} ${hash} block ${receipt.blockNumber} status ${receipt.status}`);
      if (!ok) failures++;
    } catch (e) {
      console.log(`  FAIL ${name} ${hash} ${e.shortMessage || e.message}`);
      failures++;
    }
  }
}
console.log(`${entries.length} proof transactions x ${RPCS.length} RPCs = ${entries.length * RPCS.length} receipt checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
