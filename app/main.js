import { createPublicClient, createWalletClient, custom, http, parseUnits, formatUnits, isAddress } from "viem";
import { bscTestnet } from "viem/chains";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as bscTestnetFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";

const USDCMOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const CUSDCMOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const CHAIN_ID = 97;
const erc20Abi = [
  { type: "function", name: "mint", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [], stateMutability: "nonpayable" },
  { type: "function", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }], stateMutability: "view" },
];
const $ = (id) => document.getElementById(id);
const ACTION_IDS = ["connect", "mint", "shield", "pay", "decrypt", "batchPay"];
let account = null, wrapped = null, publicClient = null, walletClient = null, busy = false;

function log(message) {
  const el = $("log");
  const time = new Date().toLocaleTimeString([], { hour12: false });
  el.textContent += `[${time}] ${message}\n`;
  el.scrollTop = el.scrollHeight;
}
function setStatus(text, kind = "") {
  const el = $("netStatus");
  if (!el) return;
  el.textContent = text;
  el.className = "pill" + (kind ? " " + kind : "");
}
function setBusy(value) {
  busy = value;
  for (const id of ACTION_IDS) { const b = $(id); if (b) b.disabled = value; }
}
function friendlyError(error) {
  const code = error?.code;
  const raw = String(error?.shortMessage || error?.message || error || "Unknown error");
  if (code === 4001 || /user rejected|denied/i.test(raw)) return "Request rejected in wallet. Nothing was sent.";
  if (/insufficient funds/i.test(raw)) return "Insufficient tBNB for gas. Claim free testnet BNB from a faucet, then retry.";
  if (/chain|network/i.test(raw) && /mismatch|switch|unsupported/i.test(raw)) return "Wrong network. Switch the wallet to BNB Smart Chain Testnet (chain 97).";
  return raw.length > 280 ? raw.slice(0, 280) + "…" : raw;
}
function validateAmount() {
  const input = $("amount"), hint = $("amountHint");
  const value = input.value.trim();
  let error = "";
  if (!/^\d+(\.\d{1,6})?$/.test(value)) error = "Enter a plain number with up to 6 decimal places.";
  else if (Number(value) <= 0) error = "Amount must be greater than 0.";
  else if (Number(value) > 1000000) error = "Amount is capped at 1,000,000 for this testnet demo.";
  input.setAttribute("aria-invalid", error ? "true" : "false");
  if (hint) { hint.textContent = error || "Greater than 0, at most 1,000,000, up to 6 decimal places."; hint.className = "hint" + (error ? " bad" : ""); }
  if (error) throw new Error(error);
  return parseUnits(value, 6);
}
function validateEmployee() {
  const input = $("employee"), hint = $("employeeHint");
  const value = input.value.trim();
  let error = "";
  if (!value) error = "Employee address is required for payroll.";
  else if (!isAddress(value)) error = "That is not a valid EVM address (0x + 40 hex characters).";
  else if (account && value.toLowerCase() === account.toLowerCase()) error = "Employee address equals the employer address. Use a different wallet.";
  input.setAttribute("aria-invalid", error ? "true" : "false");
  if (hint) { hint.textContent = error || "Valid employee address."; hint.className = "hint" + (error ? " bad" : ""); }
  if (error) throw new Error(error);
  return value;
}
function requireConnected() {
  if (!account || !walletClient || !wrapped) throw new Error("Connect a BSC testnet wallet first.");
}
async function assertChain97() {
  const id = await window.ethereum.request({ method: "eth_chainId" });
  if (parseInt(id, 16) !== CHAIN_ID) throw new Error("Wrong network. Switch the wallet to BNB Smart Chain Testnet (chain 97).");
}
async function connect() {
  if (!window.ethereum) throw new Error("No wallet found. Install MetaMask or open this page in a wallet browser.");
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  if (!accounts?.[0]) throw new Error("Wallet returned no account.");
  account = accounts[0];
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] });
  } catch (e) {
    if (e.code !== 4902) throw e;
    await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{
      chainId: "0x61", chainName: "BNB Smart Chain Testnet",
      nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
      rpcUrls: ["https://bsc-testnet.bnbchain.org"], blockExplorerUrls: ["https://testnet.bscscan.com"] }] });
  }
  await assertChain97();
  publicClient = createPublicClient({ chain: bscTestnet, transport: http("https://bsc-testnet.bnbchain.org") });
  walletClient = createWalletClient({ account, chain: bscTestnet, transport: custom(window.ethereum) });
  const sdk = new ZamaSDK(createConfig({ chains: [bscTestnetFhe], publicClient, walletClient,
    relayers: { [bscTestnetFhe.id]: web() } }));
  wrapped = sdk.createWrappedToken(CUSDCMOCK);
  $("account").textContent = account;
  $("copyAccount").disabled = false;
  setStatus("Connected · BSC testnet chain 97", "ok");
  log("Connected on BSC testnet (chain 97): " + account);
  await refresh();
}
async function refresh() {
  if (!account || !publicClient) return;
  try {
    const pub = await publicClient.readContract({ address: USDCMOCK, abi: erc20Abi, functionName: "balanceOf", args: [account] });
    $("publicBal").textContent = formatUnits(pub, 6) + " USDCMock";
  } catch (e) { log("Public balance refresh failed: " + friendlyError(e)); }
}
async function run(label, fn) {
  if (busy) { log("Another action is already running. Wait for it to finish."); return; }
  setBusy(true);
  try {
    log(label + " …");
    const result = await fn();
    const hash = result?.hash || result?.transactionHash || (typeof result === "string" ? result : "");
    log(label + " OK" + (hash ? " " + hash : ""));
    if (hash && /^0x[0-9a-fA-F]{64}$/.test(hash)) log("Explorer: https://testnet.bscscan.com/tx/" + hash);
    await refresh();
  } catch (e) {
    log(label + " FAILED: " + friendlyError(e));
  } finally { setBusy(false); }
}
$("connect").onclick = () => run("Connect", connect);
$("copyAccount").onclick = async () => {
  if (!account) return;
  try { await navigator.clipboard.writeText(account); log("Address copied."); }
  catch { log("Copy failed. Select the address text manually."); }
};
$("amount").addEventListener("input", () => { try { validateAmount(); } catch { /* hint already shown */ } });
$("employee").addEventListener("input", () => { if ($("employee").value.trim()) { try { validateEmployee(); } catch { /* hint already shown */ } } });
$("mint").onclick = () => run("Mint USDCMock", async () => {
  requireConnected(); await assertChain97();
  const hash = await walletClient.writeContract({ address: USDCMOCK, abi: erc20Abi, functionName: "mint", args: [account, validateAmount()] });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Mint transaction reverted on-chain.");
  return { hash };
});
$("shield").onclick = () => run("Shield to cUSDCMock", async () => {
  requireConnected(); await assertChain97();
  return wrapped.shield(validateAmount());
});
$("pay").onclick = () => run("Confidential payroll transfer", async () => {
  requireConnected(); await assertChain97();
  return wrapped.confidentialTransfer(validateEmployee(), validateAmount());
});
$("decrypt").onclick = () => run("Decrypt my balance", async () => {
  requireConnected(); await assertChain97();
  const balance = await wrapped.balanceOf(account);
  $("sealedBal").textContent = formatUnits(BigInt(balance), 6) + " cUSDCMock (decrypted by you)";
  return "";
});
// Batch payroll: sequential confidential transfers to many employees in one
// payroll window. Stops at the first failure and reports an honest partial
// summary (paid / failed / not attempted) instead of guessing.
function parseBatch() {
  const input = $("batchList"), hint = $("batchHint");
  const fail = (msg) => {
    input.setAttribute("aria-invalid", "true");
    if (hint) { hint.textContent = msg; hint.className = "hint bad"; }
    throw new Error(msg);
  };
  const lines = input.value.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) fail("Batch needs at least 2 employees, one per line: address, amount.");
  if (lines.length > 20) fail("Batch is capped at 20 employees per run in this testnet demo.");
  const seen = new Set();
  const entries = lines.map((line, i) => {
    const parts = line.split(/[,\s]+/).filter(Boolean);
    if (parts.length !== 2) fail(`Line ${i + 1}: use exactly "address, amount".`);
    const [to, amountText] = parts;
    if (!isAddress(to)) fail(`Line ${i + 1}: not a valid EVM address (0x + 40 hex characters).`);
    if (account && to.toLowerCase() === account.toLowerCase()) fail(`Line ${i + 1}: employee address equals the employer address.`);
    if (seen.has(to.toLowerCase())) fail(`Line ${i + 1}: duplicate employee address in this batch.`);
    seen.add(to.toLowerCase());
    if (!/^\d+(\.\d{1,6})?$/.test(amountText)) fail(`Line ${i + 1}: amount must be a plain number with up to 6 decimal places.`);
    if (Number(amountText) <= 0) fail(`Line ${i + 1}: amount must be greater than 0.`);
    if (Number(amountText) > 1000000) fail(`Line ${i + 1}: amount is capped at 1,000,000 for this testnet demo.`);
    return { to, amountText, amount: parseUnits(amountText, 6), status: "pending", hash: "" };
  });
  input.setAttribute("aria-invalid", "false");
  if (hint) {
    const total = entries.reduce((sum, e) => sum + e.amount, 0n);
    hint.textContent = `${entries.length} employees, total ${formatUnits(total, 6)} cUSDCMock (amounts stay encrypted on-chain).`;
    hint.className = "hint";
  }
  return entries;
}
function batchLog(message) {
  const el = $("batchLog");
  const time = new Date().toLocaleTimeString([], { hour12: false });
  el.textContent += `[${time}] ${message}\n`;
  el.scrollTop = el.scrollHeight;
}
function renderBatchSummary(entries) {
  const box = $("batchSummary");
  box.textContent = "";
  const table = document.createElement("table");
  const head = document.createElement("tr");
  for (const label of ["Employee", "Amount", "Status / transaction"]) {
    const th = document.createElement("th"); th.textContent = label; head.append(th);
  }
  table.append(head);
  let paidTotal = 0n, plannedTotal = 0n;
  for (const entry of entries) {
    plannedTotal += entry.amount;
    if (entry.status === "success") paidTotal += entry.amount;
    const row = document.createElement("tr");
    const who = document.createElement("td"); who.className = "mono";
    who.textContent = entry.to.slice(0, 10) + "…" + entry.to.slice(-6);
    const amt = document.createElement("td"); amt.textContent = entry.amountText + " cUSDCMock";
    const cell = document.createElement("td");
    if (entry.hash) {
      const link = document.createElement("a");
      link.href = "https://testnet.bscscan.com/tx/" + entry.hash;
      link.target = "_blank"; link.rel = "noopener"; link.className = "mono";
      link.textContent = entry.status + " · " + entry.hash.slice(0, 14) + "…";
      cell.append(link);
    } else {
      cell.textContent = entry.status + (entry.error ? " — " + entry.error : "");
    }
    row.append(who, amt, cell);
    table.append(row);
  }
  const totalRow = document.createElement("tr");
  const label = document.createElement("td"); label.textContent = "Total paid / planned";
  const totalCell = document.createElement("td");
  totalCell.textContent = `${formatUnits(paidTotal, 6)} / ${formatUnits(plannedTotal, 6)} cUSDCMock`;
  const note = document.createElement("td");
  note.textContent = paidTotal === plannedTotal ? "Batch complete." : "Partial batch — see per-recipient status above.";
  totalRow.append(label, totalCell, note);
  table.append(totalRow);
  box.append(table);
}
$("batchList")?.addEventListener("input", () => {
  if ($("batchList").value.trim()) { try { parseBatch(); } catch { /* hint already shown */ } }
});
$("batchPay").onclick = () => run("Batch payroll", async () => {
  requireConnected(); await assertChain97();
  const entries = parseBatch();
  $("batchLog").textContent = "";
  renderBatchSummary(entries);
  batchLog(`Starting batch: ${entries.length} employees, total ${formatUnits(entries.reduce((s, e) => s + e.amount, 0n), 6)} cUSDCMock (encrypted on-chain).`);
  for (const [i, entry] of entries.entries()) {
    entry.status = "sending";
    renderBatchSummary(entries);
    try {
      await assertChain97();
      const tx = await wrapped.confidentialTransfer(entry.to, entry.amount);
      entry.hash = tx.hash || tx.transactionHash || "";
      const receipt = entry.hash ? await publicClient.waitForTransactionReceipt({ hash: entry.hash }) : null;
      entry.status = receipt ? receipt.status : "sent";
      batchLog(`${i + 1}/${entries.length} ${entry.to} ${entry.amountText} cUSDCMock -> ${entry.status} ${entry.hash}`);
      renderBatchSummary(entries);
      if (receipt && receipt.status !== "success") throw new Error(`Transfer ${i + 1} reverted on-chain. Batch stopped; later employees were not attempted.`);
    } catch (e) {
      if (entry.status !== "success") entry.status = "failed";
      entry.error = friendlyError(e);
      batchLog(`${i + 1}/${entries.length} FAILED: ${entry.error}`);
      batchLog("Batch stopped at first failure. Summary above shows who was paid and who was not attempted.");
      renderBatchSummary(entries);
      throw e;
    }
  }
  batchLog("Batch complete. Decrypt your balance to see the sealed remainder.");
  return "";
});
if (window.ethereum?.on) {
  window.ethereum.on("accountsChanged", (accounts) => {
    account = accounts?.[0] || null;
    $("account").textContent = account || "not connected";
    $("copyAccount").disabled = !account;
    setStatus(account ? "Account changed · reconnect to refresh" : "Wallet not connected", account ? "warn" : "");
    log(account ? "Wallet account changed. Press Connect to refresh the session." : "Wallet disconnected.");
  });
  window.ethereum.on("chainChanged", (chainId) => {
    const ok = parseInt(chainId, 16) === CHAIN_ID;
    setStatus(ok ? "BSC testnet chain 97" : "Wrong network · switch to chain 97", ok ? "ok" : "bad");
    if (!ok) log("Network changed away from BSC testnet. Actions are blocked until chain 97 is selected.");
  });
}
// Privacy Coach: pattern-privacy score from habits the user ticks.
function updateCoach() {
  const checks = [...document.querySelectorAll(".coach-check")];
  const done = checks.filter((c) => c.checked).length;
  const score = 35 + done * 16;
  $("coachBar").style.width = score + "%";
  $("coachScore").textContent = `Pattern-privacy score: ${score}/100`;
  $("coachVerdict").textContent =
    score >= 95 ? "Strong pattern privacy: sealed amounts plus disciplined payroll habits." :
    score >= 67 ? "Good progress. Remaining habits still narrow the anonymity set." :
    "Amounts are sealed, but timing and unique figures can still fingerprint a salary.";
}
document.querySelectorAll(".coach-check").forEach((c) => c.addEventListener("change", updateCoach));
updateCoach();
// On-chain proof: render with DOM text nodes only (no innerHTML from JSON).
async function renderProof() {
  const box = $("proof");
  try {
    const response = await fetch("proof.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const proof = await response.json();
    box.textContent = "";
    const labels = { mint: "Mint", approve: "Approve shield", shield: "Shield", payrollTransfer: "Confidential payroll",
      employerDecryptedBalance: "Employer decrypted", employeeDecryptedBalance: "Employee decrypted" };
    for (const [key, value] of Object.entries(proof.steps || {})) {
      const row = document.createElement("div"); row.className = "proofrow";
      const name = document.createElement("span"); name.textContent = labels[key] || key;
      const cell = document.createElement("div");
      if (value && typeof value === "object" && /^0x[0-9a-fA-F]{64}$/.test(value.hash || "")) {
        const link = document.createElement("a");
        link.href = "https://testnet.bscscan.com/tx/" + value.hash;
        link.target = "_blank"; link.rel = "noopener"; link.className = "mono";
        link.textContent = value.hash.slice(0, 18) + "…";
        cell.append(link);
        if (value.amount) { const amt = document.createElement("div"); amt.textContent = value.amount; cell.append(amt); }
      } else { cell.textContent = String(value); }
      row.append(name, cell); box.append(row);
    }
    if (proof.batch && Array.isArray(proof.batch.recipients)) {
      const title = document.createElement("p");
      const bold = document.createElement("b");
      bold.textContent = `Batch payroll proof: ${proof.batch.recipients.length} employees, total ${proof.batch.total || ""}`;
      title.append(bold); box.append(title);
      proof.batch.recipients.forEach((r, i) => {
        const row = document.createElement("div"); row.className = "proofrow";
        const name = document.createElement("span"); name.textContent = `Batch employee ${i + 1}`;
        const cell = document.createElement("div");
        if (/^0x[0-9a-fA-F]{64}$/.test(r.hash || "")) {
          const link = document.createElement("a");
          link.href = "https://testnet.bscscan.com/tx/" + r.hash;
          link.target = "_blank"; link.rel = "noopener"; link.className = "mono";
          link.textContent = r.hash.slice(0, 18) + "…";
          cell.append(link);
        }
        const detail = document.createElement("div");
        detail.textContent = `${r.amount || ""} · ${r.status || ""} · to ${r.to || ""}`;
        cell.append(detail);
        row.append(name, cell); box.append(row);
      });
      const balances = document.createElement("p");
      balances.textContent = `Employer sealed balance before ${proof.batch.employerDecryptedBalanceBefore || "—"}, after ${proof.batch.employerDecryptedBalanceAfter || "—"} (deduction ${proof.batch.deduction || "—"}). Amounts encrypted on-chain, revealed here only by proof choice.`;
      box.append(balances);
    }
    const meta = document.createElement("p");
    meta.textContent = `Network: ${proof.network || "BNB Smart Chain Testnet"} (chain ${proof.chainId || 97}) · finished ${proof.finishedAt || ""}`;
    box.append(meta);
  } catch (e) {
    box.textContent = "Proof file could not be loaded (" + friendlyError(e) + "). Contracts and flow script are in the repository.";
  }
}
renderProof();
