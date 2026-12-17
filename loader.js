// Loads the app bundle from text parts (bundle/part-*.txt).
// The single-file bundle is ~6.4 MB (TFHE WASM inlined), too large for one
// GitHub push through the connector, so it ships split and is reassembled here.
// Integrity: part count and total character count are verified before running.
(async () => {
  const base = new URL(".", document.currentScript.src);
  const log = (m) => { const el = document.getElementById("log"); if (el) el.textContent += m + "\n"; };
  try {
    log("Loading encrypted-payroll engine…");
    const manifestResponse = await fetch(new URL("bundle/parts.json", base), { cache: "no-cache" });
    if (!manifestResponse.ok) throw new Error("bundle/parts.json HTTP " + manifestResponse.status);
    const manifest = await manifestResponse.json();
    if (!Number.isInteger(manifest.parts) || manifest.parts < 1 || manifest.parts > 64)
      throw new Error("invalid bundle manifest");
    const names = Array.from({ length: manifest.parts }, (_, i) =>
      `bundle/part-${String(i + 1).padStart(2, "0")}.txt`);
    const texts = await Promise.all(names.map(async (name) => {
      const r = await fetch(new URL(name, base));
      if (!r.ok) throw new Error(name + " HTTP " + r.status);
      return r.text();
    }));
    const code = texts.join("");
    if (manifest.chars && code.length !== manifest.chars)
      throw new Error(`bundle size mismatch: got ${code.length}, expected ${manifest.chars}. Hard-refresh the page (Ctrl/Cmd+Shift+R).`);
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const script = document.createElement("script");
    script.src = url;
    script.onload = () => { URL.revokeObjectURL(url); log("Engine ready."); };
    script.onerror = () => log("Failed to start app bundle. Hard-refresh the page and retry.");
    document.body.appendChild(script);
  } catch (e) {
    log("Failed to load app bundle: " + e.message);
  }
})();
