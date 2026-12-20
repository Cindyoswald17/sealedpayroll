// SealedPayroll selective-disclosure proof on BNB Smart Chain TESTNET (97) only.
//
// What this proves, live, with the Zama Protocol ACL that already backs
// cUSDCMock (ERC-7984):
//   1. An auditor decrypts ONLY the payroll total.
//   2. A coworker is denied when trying to decrypt another employee's salary.
//   3. The auditor is likewise denied on individual salaries.
//
// Honest mechanism boundary: the ERC-7984 wrapper has no "payroll sum" handle
// and ACL delegation is per (delegator, delegate, contract), not per salary
// handle. So the total lives in a fresh, single-purpose sealed total envelope
// (a vault wallet funded confidentially with exactly the batch total; a mock
// mirror, not extra salary). Only that vault delegates decryption to the
// auditor. No employee delegates anything, so individual balances stay sealed
// from both auditor and coworkers. A production payroll contract would instead
// FHE-add the salary handles on-chain and ACL-allow the auditor only the sum
// handle, avoiding the mirror funding.
//
// Keys are read/generated outside the repo; never commit them.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createPublicClient, createWalletClient, http, formatEther, parseEther, parseUnits, formatUnits } from "viem";
import { bscTestnet } from "viem/chains";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as bscTestnetFhe } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";

export const CUSDCMOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const RPC = process.env.BSC_TESTNET_RPC || "https://bsc-testnet.bnbchain.org";
const HIDDEN = path.join(os.homedir(), "workspace/goals/bnb-privacy-hackathon/hidden_files");
const KEY_FILE = process.env.SEALEDPAYROLL_KEYS || path.join(HIDDEN, "sealedpayroll-testnet-wallet.json");
const ROLE_KEY_FILE = process.env.SEALEDPAYROLL_DISCLOSURE_KEYS || path.join(HIDDEN, "sealedpayroll-selective-disclosure-wallets.json");
const PROOF_FILE = new URL("../proof.json", import.meta.url).pathname;
// Deliberately unequal salaries: knowing the total (30) reveals neither split.
const SALARY_A = "13"; // existing proof employee
const SALARY_B = "17"; // fresh coworker wallet
const TOTAL = "30";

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
const errText = (e) => String(e?.code || e?.name || "Error") + ": " + String(e?.shortMessage || e?.message || e).slice(0, 280);

function loadRoles() {
  if (fs.existsSync(ROLE_KEY_FILE)) return JSON.parse(fs.readFileSync(ROLE_KEY_FILE, "utf8"));
  const roles = {};
  for (const name of ["auditor", "coworker", "totalEnvelope"]) {
    const privateKey = generatePrivateKey();
    roles[name] = { address: privateKeyToAccount(privateKey).address, privateKey };
  }
  roles.note = "Testnet-only selective-disclosure proof wallets. Never commit.";
  fs.writeFileSync(ROLE_KEY_FILE, JSON.stringify(roles, null, 1) + "\n", { mode: 0o600 });
  return roles;
}

async function main() {
  if (bscTestnet.id !== 97) throw new Error("Refusing: not BSC testnet");
  const keys = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
  const employer = privateKeyToAccount(keys.employer.privateKey);
  const employeeA = privateKeyToAccount(keys.employee.privateKey);
  const roles = loadRoles();
  const auditor = privateKeyToAccount(roles.auditor.privateKey);
  const coworker = privateKeyToAccount(roles.coworker.privateKey); // employee B
  const envelope = privateKeyToAccount(roles.totalEnvelope.privateKey);

  const emp = sdkFor(employer);
  const chainId = await emp.publicClient.getChainId();
  if (chainId !== 97) throw new Error(`Refusing: RPC chainId ${chainId}, expected 97`);
  const gas = await emp.publicClient.getBalance({ address: employer.address });
  console.log("employer", employer.address, "tBNB", formatEther(gas));
  console.log("employeeA", employeeA.address, "coworkerB", coworker.address);
  console.log("auditor", auditor.address, "totalEnvelope", envelope.address);
  if (gas === 0n) throw new Error("BLOCKED: employer has 0 tBNB for gas (testnet faucet needed)");

  const proof = JSON.parse(fs.readFileSync(PROOF_FILE, "utf8"));
  const sd = proof.selectiveDisclosure && proof.selectiveDisclosure.totalEnvelope === envelope.address
    ? proof.selectiveDisclosure
    : {
        note: "Selective disclosure proof (BSC testnet, mock tokens): auditor decrypts only the sealed payroll total via Zama ACL delegation from a fresh single-purpose total envelope; auditor and coworker attempts on individual salaries are denied live. Individual amounts are revealed here only by choice of this proof run; on-chain they are encrypted.",
        boundary: "ERC-7984 wrapper has no payroll-sum handle and ACL delegation is per (delegator, delegate, contract), not per salary handle. The total therefore sits in a fresh sealed total envelope funded confidentially with exactly the batch total (mock mirror funding, not extra salary), and only that envelope delegates to the auditor. Production: a payroll contract FHE-adds salary handles and ACL-allows the auditor only the sum handle.",
        startedAt: new Date().toISOString(),
        employer: employer.address,
        employeeA: employeeA.address,
        coworkerB: coworker.address,
        auditor: auditor.address,
        totalEnvelope: envelope.address,
        contract: CUSDCMOCK,
        payments: [],
      };
  const save = () => { proof.selectiveDisclosure = sd; fs.writeFileSync(PROOF_FILE, JSON.stringify(proof, null, 1) + "\n"); };
  save();

  const wrapped = emp.sdk.createWrappedToken(CUSDCMOCK);
  const employerBefore = BigInt(await wrapped.balanceOf(employer.address));
  console.log("employer sealed balance before", formatUnits(employerBefore, 6), "cUSDCMock");
  if (!sd.employerDecryptedBalanceBefore) sd.employerDecryptedBalanceBefore = formatUnits(employerBefore, 6) + " cUSDCMock";

  // 1) Confidential salary payments + sealed total envelope (resumable:
  //    recorded successes are never re-paid).
  const legs = [
    { role: "employeeA", to: employeeA.address, amount: SALARY_A, label: "salary (encrypted on-chain)" },
    { role: "coworkerB", to: coworker.address, amount: SALARY_B, label: "salary (encrypted on-chain)" },
    { role: "totalEnvelope", to: envelope.address, amount: TOTAL, label: "sealed payroll total envelope (encrypted on-chain, mock mirror, not salary)" },
  ];
  for (const leg of legs) {
    let entry = sd.payments.find((p) => p.role === leg.role);
    if (entry?.status === "success" && entry.hash) { console.log(leg.role, "already paid", entry.hash); continue; }
    entry = { role: leg.role, to: leg.to, amount: leg.amount + " cUSDCMock " + leg.label, status: "pending" };
    sd.payments = sd.payments.filter((p) => p.role !== leg.role).concat(entry);
    save();
    const nonceBefore = await emp.publicClient.getTransactionCount({ address: employer.address });
    const startBlock = await emp.publicClient.getBlockNumber();
    try {
      let hash;
      try {
        const tx = await wrapped.confidentialTransfer(leg.to, parseUnits(leg.amount, 6));
        hash = tx?.hash ?? tx?.transactionHash ?? tx?.receipt?.transactionHash ?? tx?.txHash;
      } catch (sdkError) {
        console.log(leg.role, "SDK error, recovering by nonce", nonceBefore, ":", errText(sdkError));
        const head = await emp.publicClient.getBlockNumber();
        for (let b = startBlock; b <= head && !hash; b++) {
          const blk = await emp.publicClient.getBlock({ blockNumber: b, includeTransactions: true }).catch(() => null);
          const found = blk?.transactions.find((t) =>
            t.from.toLowerCase() === employer.address.toLowerCase() && t.nonce === nonceBefore);
          if (found) hash = found.hash;
        }
        if (!hash) throw sdkError;
        entry.recovered = "SDK timed out reporting confirmation although the transfer landed; hash recovered from chain by employer nonce.";
      }
      if (!hash) throw new Error("confidentialTransfer returned no transaction hash");
      entry.hash = hash; entry.url = txUrl(hash);
      const receipt = await emp.publicClient.waitForTransactionReceipt({ hash });
      entry.status = receipt.status; entry.blockNumber = receipt.blockNumber.toString();
      console.log(leg.role, hash, receipt.status, "block", entry.blockNumber);
      save();
      if (receipt.status !== "success") throw new Error(leg.role + " transfer reverted on-chain");
    } catch (e) {
      entry.status = "failed"; entry.error = errText(e); save();
      throw e;
    }
  }
  sd.total = TOTAL + " cUSDCMock";
  sd.salarySplitRevealedByProofChoice = SALARY_A + " + " + SALARY_B + " cUSDCMock (encrypted on-chain)";
  save();

  // 2) Fund the envelope with a little tBNB so it can send the ACL delegation.
  const env = sdkFor(envelope);
  const envGas = await env.publicClient.getBalance({ address: envelope.address });
  if (envGas < parseEther("0.001")) {
    const hash = await emp.walletClient.sendTransaction({ to: envelope.address, value: parseEther("0.003") });
    const receipt = await emp.publicClient.waitForTransactionReceipt({ hash });
    sd.envelopeGasFunding = { hash, url: txUrl(hash), amount: "0.003 tBNB (testnet gas for the ACL delegation tx)", status: receipt.status, blockNumber: receipt.blockNumber.toString() };
    console.log("envelope gas funding", hash, receipt.status);
    save();
    if (receipt.status !== "success") throw new Error("Envelope gas funding reverted");
  }

  // 3) ONLY the total envelope delegates decryption to the auditor (7 days).
  const already = await env.sdk.delegations.isActive({
    contractAddress: CUSDCMOCK, delegatorAddress: envelope.address, delegateAddress: auditor.address,
  }).catch(() => false);
  if (already && sd.delegation?.hash) {
    console.log("delegation already active", sd.delegation.hash);
  } else if (!already) {
    const expirationDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    const res = await env.sdk.delegations.delegateDecryption({
      contractAddress: CUSDCMOCK, delegateAddress: auditor.address, expirationDate,
    });
    const hash = res?.hash ?? res?.transactionHash ?? res?.receipt?.transactionHash;
    if (!hash) throw new Error("delegateDecryption returned no hash: " + JSON.stringify(Object.keys(res || {})));
    const receipt = await env.publicClient.waitForTransactionReceipt({ hash });
    sd.delegation = {
      hash, url: txUrl(hash), status: receipt.status, blockNumber: receipt.blockNumber.toString(),
      delegator: envelope.address, delegate: auditor.address, contract: CUSDCMOCK,
      expiresAt: expirationDate.toISOString(),
      mechanism: "ACL.delegateForUserDecryption(delegate=auditor, contract=cUSDCMock, expiration) sent by the total envelope only",
    };
    console.log("delegation", hash, receipt.status, "expires", sd.delegation.expiresAt);
    save();
    if (receipt.status !== "success") throw new Error("Delegation tx reverted");
  }

  // 4) ACL state reads (on-chain): who delegated to whom.
  const acl = async (delegator, delegate) => env.sdk.delegations.isActive({
    contractAddress: CUSDCMOCK, delegatorAddress: delegator, delegateAddress: delegate,
  });
  sd.aclChecks = {
    "totalEnvelope->auditor": await acl(envelope.address, auditor.address),
    "employeeA->auditor": await acl(employeeA.address, auditor.address),
    "coworkerB->auditor": await acl(coworker.address, auditor.address),
    "employeeA->coworkerB": await acl(employeeA.address, coworker.address),
    "totalEnvelope->coworkerB": await acl(envelope.address, coworker.address),
  };
  console.log("ACL checks", sd.aclChecks);
  save();
  if (!sd.aclChecks["totalEnvelope->auditor"]) throw new Error("ACL delegation not active on-chain");
  if (sd.aclChecks["employeeA->auditor"] || sd.aclChecks["coworkerB->auditor"] || sd.aclChecks["employeeA->coworkerB"]) {
    throw new Error("Unexpected individual delegation exists; refusing to claim total-only");
  }

  // 5) Live decryption attempts. Denials are the proof, so record them.
  const attempt = async (label, fn) => {
    try {
      const value = await fn();
      const out = { label, result: "decrypted", value: formatUnits(BigInt(value), 6) + " cUSDCMock" };
      console.log(label, "=>", out.value);
      return out;
    } catch (e) {
      const out = { label, result: "denied", error: errText(e) };
      console.log(label, "=> DENIED:", out.error);
      return out;
    }
  };
  const aud = sdkFor(auditor);
  const audToken = aud.sdk.createWrappedToken(CUSDCMOCK);
  const cow = sdkFor(coworker);
  const cowToken = cow.sdk.createWrappedToken(CUSDCMOCK);

  sd.attempts = [];
  sd.attempts.push(await attempt("auditor decrypts payroll TOTAL (delegated by total envelope)",
    () => audToken.decryptBalanceAs({ delegatorAddress: envelope.address })));
  save();
  sd.attempts.push(await attempt("auditor tries employee A salary (delegated path)",
    () => audToken.decryptBalanceAs({ delegatorAddress: employeeA.address })));
  save();
  sd.attempts.push(await attempt("auditor tries employee A salary (direct balanceOf)",
    () => audToken.balanceOf(employeeA.address)));
  save();
  sd.attempts.push(await attempt("coworker B decrypts own salary",
    () => cowToken.balanceOf(coworker.address)));
  save();
  sd.attempts.push(await attempt("coworker B tries employee A salary (direct balanceOf)",
    () => cowToken.balanceOf(employeeA.address)));
  save();
  sd.attempts.push(await attempt("coworker B tries employee A salary (delegated path)",
    () => cowToken.decryptBalanceAs({ delegatorAddress: employeeA.address })));
  save();
  sd.attempts.push(await attempt("coworker B tries payroll total envelope (delegated path)",
    () => cowToken.decryptBalanceAs({ delegatorAddress: envelope.address })));
  save();

  const employerAfter = BigInt(await wrapped.balanceOf(employer.address));
  sd.employerDecryptedBalanceAfter = formatUnits(employerAfter, 6) + " cUSDCMock";
  sd.finishedAt = new Date().toISOString();
  save();
  console.log("employer sealed balance after", sd.employerDecryptedBalanceAfter);

  const [totalTry, audA1, audA2, cowOwn, cowA1, cowA2, cowTotal] = sd.attempts;
  const ok = totalTry.result === "decrypted" && totalTry.value.startsWith(TOTAL + " ")
    && audA1.result === "denied" && audA2.result === "denied"
    && cowOwn.result === "decrypted" && cowOwn.value.startsWith(SALARY_B + " ")
    && cowA1.result === "denied" && cowA2.result === "denied" && cowTotal.result === "denied";
  if (!ok) throw new Error("Selective-disclosure assertions failed; see proof.json attempts (recorded honestly)");
  console.log("SELECTIVE DISCLOSURE PROOF saved to proof.json (selectiveDisclosure section)");
}
main().catch((e) => { console.error("SELECTIVE DISCLOSURE FAILED:", errText(e)); process.exit(1); });
