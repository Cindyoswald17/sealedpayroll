// SealedPayroll end-to-end flow on BNB Smart Chain TESTNET (chain 97) only.
// mint USDCMock -> shield to cUSDCMock -> confidential payroll transfer -> decrypt balances.
// Keys are read from a local file outside the repo; never commit them.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createPublicClient, createWalletClient, http, formatEther, parseUnits, formatUnits } from "viem";
import { bscTestnet } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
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

const erc20Abi = [
  { type: "function", name: "mint", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [], stateMutability: "nonpayable" },
  { type: "function", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { type: "function", name: "symbol", inputs: [], outputs: [{ type: "string" }], stateMutability: "view" },
];

function clients(account) {
  const publicClient = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
  const walletClient = createWalletClient({ account, chain: bscTestnet, transport: http(RPC) });
  return { publicClient, walletClient };
}
function sdkFor(account) {
  const { publicClient, walletClient } = clients(account);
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
  const employee = privateKeyToAccount(keys.employee.privateKey);
  const { sdk, publicClient, walletClient } = sdkFor(employer);
  const chainId = await publicClient.getChainId();
  if (chainId !== 97) throw new Error(`Refusing: RPC chainId ${chainId}, expected 97`);
  const gas = await publicClient.getBalance({ address: employer.address });
  console.log("employer", employer.address, "tBNB", formatEther(gas));
  console.log("employee", employee.address);
  if (gas === 0n) {
    console.error("BLOCKED: employer has 0 tBNB. Claim free tBNB first (QuickNode faucet, wallet address only):");
    console.error("https://faucet.quicknode.com/binance-smart-chain/bnb-testnet");
    console.error("Then re-run: npm run flow");
    process.exit(2);
  }
  const proof = { chainId: 97, network: "BNB Smart Chain Testnet", employer: employer.address, employee: employee.address,
    usdcMock: USDCMOCK, cUsdcMock: CUSDCMOCK, steps: {}, startedAt: new Date().toISOString() };
  const save = () => fs.writeFileSync(PROOF_FILE, JSON.stringify(proof, null, 1));

  // 1. Mint 1,000 USDCMock (public, 6 decimals)
  const mintAmount = parseUnits("1000", 6);
  const mintHash = await walletClient.writeContract({ address: USDCMOCK, abi: erc20Abi, functionName: "mint", args: [employer.address, mintAmount] });
  const mintReceipt = await publicClient.waitForTransactionReceipt({ hash: mintHash });
  proof.steps.mint = { hash: mintHash, url: txUrl(mintHash), amount: "1000 USDCMock", status: mintReceipt.status };
  console.log("mint", mintHash, mintReceipt.status); save();

  // 2. Shield 600 USDCMock -> cUSDCMock (encrypted balance)
  const wrapped = sdk.createWrappedToken(CUSDCMOCK);
  const shieldTx = await wrapped.shield(parseUnits("600", 6));
  proof.steps.shield = { hash: shieldTx.hash ?? shieldTx.transactionHash, amount: "600 USDCMock -> cUSDCMock" };
  proof.steps.shield.url = txUrl(proof.steps.shield.hash);
  console.log("shield", proof.steps.shield.hash); save();

  // 3. Confidential payroll transfer 250 cUSDCMock to employee (amount encrypted)
  const payTx = await wrapped.confidentialTransfer(employee.address, parseUnits("250", 6));
  proof.steps.payrollTransfer = { hash: payTx.hash ?? payTx.transactionHash, amount: "250 cUSDCMock (encrypted on-chain)", to: employee.address };
  proof.steps.payrollTransfer.url = txUrl(proof.steps.payrollTransfer.hash);
  console.log("payrollTransfer", proof.steps.payrollTransfer.hash); save();

  // 4. Decrypt balances: employer 350, employee 250 (each decrypts only their own)
  const employerBal = await wrapped.balanceOf(employer.address);
  proof.steps.employerDecryptedBalance = formatUnits(BigInt(employerBal), 6) + " cUSDCMock";
  console.log("employer decrypted balance", proof.steps.employerDecryptedBalance); save();

  const emp = sdkFor(employee);
  const empWrapped = emp.sdk.createWrappedToken(CUSDCMOCK);
  const employeeBal = await empWrapped.balanceOf(employee.address);
  proof.steps.employeeDecryptedBalance = formatUnits(BigInt(employeeBal), 6) + " cUSDCMock";
  console.log("employee decrypted balance", proof.steps.employeeDecryptedBalance);
  proof.finishedAt = new Date().toISOString(); save();
  console.log("PROOF saved to proof.json");
}
main().catch((e) => { console.error("FLOW FAILED:", e.shortMessage || e.message); process.exit(1); });
