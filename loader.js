// Loads the app bundle from text parts (bundle/part-*.txt).
// The single-file bundle is 6.1 MB (TFHE WASM inlined), too large for one
// GitHub push through the connector, so it ships split and is reassembled here.
(async () => {
  const base = new URL(".", document.currentScript.src);
  const log = (m) => { const el = document.getElementById("log"); if (el) el.textContent += m + "\n"; };
  try {
    const manifest = await (await fetch(new URL("bundle/parts.json", base))).json();
    const names = Array.from({ length: manifest.parts }, (_, i) =>
      `bundle/part-${String(i + 1).padStart(2, "0")}.txt`);
    const texts = await Promise.all(names.map(async (name) => {
      const r = await fetch(new URL(name, base));
      if (!r.ok) throw new Error(name + " HTTP " + r.status);
      return r.text();
    }));
    const code = texts.join("");
    if (manifest.chars && code.length !== manifest.chars)
      throw new Error(`bundle size mismatch: got ${code.length}, expected ${manifest.chars}`);
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const script = document.createElement("script");
    script.src = url;
    script.onload = () => URL.revokeObjectURL(url);
    script.onerror = () => log("Failed to start app bundle.");
    document.body.appendChild(script);
  } catch (e) {
    log("Failed to load app bundle: " + e.message);
  }
})();
