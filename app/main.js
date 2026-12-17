import { createPublicClient, createWalletClient, custom, http, parseUnits, formatUnits } from "viem";
import { bscTestnet } from "viem/chains";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as bscTestnetFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";

const USDCMOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const CUSDCMOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const erc20Abi = [
  { type: "function", name: "mint", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [], stateMutability: "nonpayable" },
  { type: "function", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }], stateMutability: "view" },
];
const $ = (id) => document.getElementById(id);
const log = (m) => { $("log").textContent += m + "\n"; };
let account = null, wrapped = null, publicClient = null, walletClient = null;

async function connect() {
  if (!window.ethereum) { log("No wallet found. Install MetaMask or open in a wallet browser."); return; }
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  account = accounts[0];
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] });
  } catch (e) {
    if (e.code === 4902) await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{
      chainId: "0x61", chainName: "BNB Smart Chain Testnet",
      nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
      rpcUrls: ["https://bsc-testnet.bnbchain.org"], blockExplorerUrls: ["https://testnet.bscscan.com"] }] });
    else throw e;
  }
  publicClient = createPublicClient({ chain: bscTestnet, transport: http("https://bsc-testnet.bnbchain.org") });
  walletClient = createWalletClient({ account, chain: bscTestnet, transport: custom(window.ethereum) });
  const sdk = new ZamaSDK(createConfig({ chains: [bscTestnetFhe], publicClient, walletClient,
    relayers: { [bscTestnetFhe.id]: web() } }));
  wrapped = sdk.createWrappedToken(CUSDCMOCK);
  $("account").textContent = account;
  log("Connected on BSC testnet (chain 97): " + account);
  await refresh();
}
async function refresh() {
  if (!account) return;
  const pub = await publicClient.readContract({ address: USDCMOCK, abi: erc20Abi, functionName: "balanceOf", args: [account] });
  $("publicBal").textContent = formatUnits(pub, 6) + " USDCMock";
}
const amt = () => parseUnits($("amount").value || "0", 6);
async function run(label, fn) {
  try { log(label + " ..."); const r = await fn(); log(label + " OK " + (r?.hash || r?.transactionHash || r || "")); await refresh(); }
  catch (e) { log(label + " FAILED: " + (e.shortMessage || e.message)); }
}
$("connect").onclick = () => run("Connect", connect);
$("mint").onclick = () => run("Mint USDCMock", async () => {
  const hash = await walletClient.writeContract({ address: USDCMOCK, abi: erc20Abi, functionName: "mint", args: [account, amt()] });
  await publicClient.waitForTransactionReceipt({ hash }); return { hash };
});
$("shield").onclick = () => run("Shield to cUSDCMock", () => wrapped.shield(amt()));
$("pay").onclick = () => run("Confidential payroll transfer", () => wrapped.confidentialTransfer($("employee").value.trim(), amt()));
$("decrypt").onclick = () => run("Decrypt my balance", async () => {
  const b = await wrapped.balanceOf(account);
  $("sealedBal").textContent = formatUnits(BigInt(b), 6) + " cUSDCMock (decrypted by you)";
  return "";
});
fetch("proof.json").then(r => r.ok ? r.json() : null).then(p => {
  if (!p) { $("proof").textContent = "Live proof run pending tBNB faucet claim. Contracts verified on-chain, flow script ready."; return; }
  $("proof").innerHTML = Object.entries(p.steps || {}).map(([k, v]) =>
    `<div>${k}: ${v.hash ? `<a href="${v.url}" target="_blank" rel="noopener">${v.hash.slice(0, 18)}...</a>` : v}</div>`).join("");
}).catch(() => {});
