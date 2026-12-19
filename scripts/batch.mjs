// SealedPayroll batch payroll proof on BNB Smart Chain TESTNET (chain 97) only.
// Loops confidentialTransfer to several employees in one payroll window, then
// decrypts the employer balance before/after so the deduction is verifiable.
// Amounts stay encrypted on-chain; the small mock amounts below are revealed in
// proof.json only because this proof run chose to publish them.
// Keys are read from a local file outside the repo; never commit them.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createPublicClient, createWalletClient, http, formatEther, parseUnits, formatUnits } from "viem";
import { bscTestnet } from "viem/chains";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as bscTestnetFhe } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";

export const USDCMOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
export const CUSDCMOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const RPC = process.env.BSC_TESTNET_RPC || "https://bsc-testnet.bnbchain.org";
const KEY_FILE = process.env.SEALEDPAYROLL_KEYS ||
  path.join(os.homedir(), "workspace/goals/bnb-privacy-hackathon/hidden_files/sealedpayroll-testnet-wallet.json");
const PROOF_FILE = new URL("../proof.json", import.meta.url).pathname;
// Equal, rounded amounts in one window: the pattern-privacy habit the in-app
// Privacy Coach recommends (unique amounts fingerprint salaries).
const PER_EMPLOYEE = "15";
const EMPLOYEE_COUNT = 3;

const erc20Abi = [
  { type: "function", name: "mint", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [], stateMutability: "nonpayable" },
];

function sdkFor(account) {
  const publicClient = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
  const walletClient = createWalletClient({ account, chain: bscTestnet, transport: http(RPC) });
  const config = createConfig({
    chains: [bscTestnetFhe],
    publicClient,
    walletClient,
    relayers: { [bscTestnetFhe.id]: node() },
  });
  return { sdk: new ZamaSDK(config), publicClient, walletClient };
}
const txUrl = (h) => `https://testnet.bscscan.com/tx/${h}`;

async function main() {
  if (bscTestnet.id !== 97) throw new Error("Refusing: not BSC testnet");
  const keys = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
  const employer = privateKeyToAccount(keys.employer.privateKey);
  const knownEmployee = privateKeyToAccount(keys.employee.privateKey);
  const { sdk, publicClient, walletClient } = sdkFor(employer);
  const chainId = await publicClient.getChainId();
  if (chainId !== 97) throw new Error(`Refusing: RPC chainId ${chainId}, expected 97`);
  const gas = await publicClient.getBalance({ address: employer.address });
  console.log("employer", employer.address, "tBNB", formatEther(gas));
  if (gas === 0n) throw new Error("BLOCKED: employer has 0 tBNB for gas (testnet faucet needed)");

  const amount = parseUnits(PER_EMPLOYEE, 6);
  const total = amount * BigInt(EMPLOYEE_COUNT);
  const proof = JSON.parse(fs.readFileSync(PROOF_FILE, "utf8"));

  // Resume support: if an earlier batch run was interrupted after some
  // transfers already landed on-chain, keep the recorded successful
  // recipients and only pay the remaining employees — nobody is paid twice.
  // Recipients beyond the existing proof employee are fresh testnet-only
  // wallets; their keys are not retained (mock tokens, no value).
  const prior = proof.batch && Array.isArray(proof.batch.recipients)
    ? proof.batch.recipients.filter((r) => r.status === "success" && r.hash)
    : [];
  const resuming = prior.length > 0 && prior.length < EMPLOYEE_COUNT;
  const batch = resuming ? proof.batch : {
    note: "Batch payroll proof: sequential confidential transfers in one window. " +
      "Amounts are encrypted on-chain and revealed here only by choice of this proof run. " +
      "Recipient wallets beyond the original proof employee were generated for this testnet batch; keys not retained, mock tokens only.",
    startedAt: new Date().toISOString(),
    perEmployee: PER_EMPLOYEE + " cUSDCMock (encrypted on-chain)",
    total: formatUnits(total, 6) + " cUSDCMock",
    recipients: [],
  };
  if (resuming) {
    batch.recipients = prior;
    batch.resumedAt = new Date().toISOString();
    batch.note += " Run interrupted after " + prior.length + " transfer(s) landed; resumed without re-paying recorded recipients.";
    console.log("resuming batch:", prior.length, "of", EMPLOYEE_COUNT, "already paid on-chain");
  }
  const recipients = batch.recipients.map((r) => r.to);
  if (!recipients.length) recipients.push(knownEmployee.address);
  while (recipients.length < EMPLOYEE_COUNT) {
    recipients.push(privateKeyToAccount(generatePrivateKey()).address);
  }
  const save = () => {
    proof.batch = batch;
    fs.writeFileSync(PROOF_FILE, JSON.stringify(proof, null, 1) + "\n");
  };

  const wrapped = sdk.createWrappedToken(CUSDCMOCK);
  // `before` is the sealed balance before the whole batch (for the deduction
  // check); on resume it comes from the recorded pre-batch balance.
  let before;
  if (resuming && batch.employerDecryptedBalanceBefore) {
    before = parseUnits(String(batch.employerDecryptedBalanceBefore).split(" ")[0], 6);
    console.log("employer sealed balance before batch (recorded)", batch.employerDecryptedBalanceBefore);
  } else {
    before = BigInt(await wrapped.balanceOf(employer.address));
    batch.employerDecryptedBalanceBefore = formatUnits(before, 6) + " cUSDCMock";
    console.log("employer sealed balance before", batch.employerDecryptedBalanceBefore);
  }
  save();

  // Top up only if the current sealed balance cannot cover what remains.
  const alreadyPaid = amount * BigInt(batch.recipients.length);
  const current = BigInt(await wrapped.balanceOf(employer.address));
  if (current < total - alreadyPaid) {
    const need = total - alreadyPaid - current;
    console.log("sealed balance short by", formatUnits(need, 6), "- minting and shielding top-up");
    const mintHash = await walletClient.writeContract({
      address: USDCMOCK, abi: erc20Abi, functionName: "mint", args: [employer.address, need],
    });
    const mintReceipt = await publicClient.waitForTransactionReceipt({ hash: mintHash });
    if (mintReceipt.status !== "success") throw new Error("Top-up mint reverted");
    batch.topUpMint = { hash: mintHash, url: txUrl(mintHash), amount: formatUnits(need, 6) + " USDCMock", status: mintReceipt.status };
    const shieldTx = await wrapped.shield(need);
    const shieldHash = shieldTx?.hash ?? shieldTx?.transactionHash ?? shieldTx?.receipt?.transactionHash;
    const shieldReceipt = await publicClient.waitForTransactionReceipt({ hash: shieldHash });
    if (shieldReceipt.status !== "success") throw new Error("Top-up shield reverted");
    batch.topUpShield = { hash: shieldHash, url: txUrl(shieldHash), amount: formatUnits(need, 6) + " USDCMock -> cUSDCMock", status: shieldReceipt.status };
    before = BigInt(await wrapped.balanceOf(employer.address)) + alreadyPaid;
    batch.employerDecryptedBalanceBefore = formatUnits(before, 6) + " cUSDCMock (after top-up)";
    console.log("employer sealed balance after top-up", batch.employerDecryptedBalanceBefore);
    save();
  }

  // The batch loop: one confidential transfer per employee, sequential so a
  // failure stops the run with an honest partial summary instead of guessing.
  for (const [i, to] of recipients.entries()) {
    if (batch.recipients[i] && batch.recipients[i].status === "success") {
      console.log(`batch ${i + 1}/${recipients.length}`, to, "already paid", batch.recipients[i].hash);
      continue;
    }
    const entry = { to, amount: PER_EMPLOYEE + " cUSDCMock (encrypted on-chain)", status: "pending" };
    batch.recipients.push(entry);
    save();
    const nonceBefore = await publicClient.getTransactionCount({ address: employer.address });
    const startBlock = await publicClient.getBlockNumber();
    try {
      let hash;
      try {
        const tx = await wrapped.confidentialTransfer(to, amount);
        hash = tx?.hash ?? tx?.transactionHash ?? tx?.receipt?.transactionHash ?? tx?.txHash;
        if (!hash) console.log("SDK returned no hash, keys:", tx && typeof tx === "object" ? Object.keys(tx) : typeof tx);
      } catch (sdkError) {
        // The SDK can time out waiting for confirmation even though the
        // transfer landed on-chain. Recover the hash by employer nonce
        // instead of re-paying: scan blocks since the attempt started.
        console.log("SDK error, recovering by nonce", nonceBefore, ":", sdkError.shortMessage || sdkError.message);
        const head = await publicClient.getBlockNumber();
        for (let b = startBlock; b <= head && !hash; b++) {
          const blk = await publicClient.getBlock({ blockNumber: b, includeTransactions: true }).catch(() => null);
          const found = blk?.transactions.find((t) =>
            t.from.toLowerCase() === employer.address.toLowerCase() && t.nonce === nonceBefore);
          if (found) hash = found.hash;
        }
        if (!hash) throw sdkError;
        entry.recovered = "SDK timed out reporting confirmation although the transfer landed; hash recovered from chain by employer nonce.";
      }
      if (!hash) throw new Error("confidentialTransfer returned no transaction hash");
      entry.hash = hash;
      entry.url = txUrl(hash);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      entry.status = receipt.status;
      entry.blockNumber = receipt.blockNumber.toString();
      console.log(`batch ${i + 1}/${recipients.length}`, to, hash, receipt.status, "block", entry.blockNumber);
      save();
      if (receipt.status !== "success") throw new Error(`Batch transfer ${i + 1} reverted on-chain`);
    } catch (e) {
      entry.status = entry.status === "success" ? entry.status : "failed";
      entry.error = String(e.shortMessage || e.message || e).slice(0, 300);
      batch.finishedAt = new Date().toISOString();
      save();
      throw e;
    }
  }

  const after = BigInt(await wrapped.balanceOf(employer.address));
  batch.employerDecryptedBalanceAfter = formatUnits(after, 6) + " cUSDCMock";
  batch.deduction = formatUnits(before - after, 6) + " cUSDCMock";
  batch.finishedAt = new Date().toISOString();
  save();
  console.log("employer sealed balance after", batch.employerDecryptedBalanceAfter);
  console.log("deduction", batch.deduction, "expected total", batch.total);
  if (before - after !== total) {
    throw new Error(`Deduction ${formatUnits(before - after, 6)} != batch total ${formatUnits(total, 6)}`);
  }
  console.log("BATCH PROOF saved to proof.json (batch section; original steps untouched)");
}
main().catch((e) => { console.error("BATCH FAILED:", e.shortMessage || e.message); process.exit(1); });
