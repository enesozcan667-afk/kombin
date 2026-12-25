// hazirla() işlevini gerçek Chrome'da farklı fotoğraflarla dener: node test/fotograf.mjs <klasör>
import { spawn } from "node:child_process"; import { createServer } from "node:http";
import { readFile, readdir, mkdtemp, rm, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os"; import { join, extname, resolve } from "node:path"; import { fileURLToPath } from "node:url";
const klasor = resolve(process.argv[2]), kok = fileURLToPath(new URL("../", import.meta.url));
const csp = /Policy" content="([^"]+)"/.exec(await readFile(join(kok, "index.html"), "utf8"))[1];
const TUR = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
const sunucu = createServer(async (q, s) => { const y = new URL(q.url, "http://x").pathname.slice(1);
  if (y === "bos") { s.writeHead(200, { "content-type": "text/html" }); return s.end(`<meta http-equiv="Content-Security-Policy" content="${csp}"><input type=file>`); }
  try { const v = await readFile(join(kok, y)); s.writeHead(200, { "content-type": TUR[extname(y)] ?? "text/plain" }); s.end(v); } catch { s.writeHead(404); s.end(); } });
await new Promise((r) => sunucu.listen(0, "127.0.0.1", r));
const profil = await mkdtemp(join(tmpdir(), "kombin-"));
const c = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const ws = new WebSocket(await new Promise((r) => { let m = ""; c.stderr.on("data", (d) => { m += d; const e = /ws:\/\/\S+/.exec(m); if (e) r(e[0]); }); })); await new Promise((r) => { ws.onopen = r; });
let n = 0, o; const b = new Map(); ws.onmessage = ({ data }) => { const m = JSON.parse(data); b.get(m.id)?.(m.result ?? m.error); };
const x = (method, params = {}) => new Promise((r) => { b.set(++n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId: o })); }); const uyu = (t) => new Promise((r) => setTimeout(r, t));
const { targetId } = await x("Target.createTarget", { url: `http://localhost:${sunucu.address().port}/bos` }); o = (await x("Target.attachToTarget", { targetId, flatten: true })).sessionId; await x("Runtime.enable"); await x("DOM.enable"); await uyu(500);
const dene = async (ad, yol, bozan) => {
  const { result } = await x("Runtime.evaluate", { expression: "document.querySelector('input')" }); await x("DOM.setFileInputFiles", { files: [yol], objectId: result.objectId });
  await bozan?.();
  const r = await x("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async()=>{const {hazirla}=await import('/js/resim.js');const f=document.querySelector('input').files[0];const t=performance.now();try{const s=await hazirla(f);const i=await createImageBitmap(s.blob);const k=new OffscreenCanvas(i.width,i.height).getContext('2d');k.drawImage(i,0,0);return [i.width+'x'+i.height,s.renkler.join(' '),'köşe '+k.getImageData(2,2,1,1).data.slice(0,3).join(),Math.round(performance.now()-t)+' ms'].join(' | ')}catch(e){return 'HATA: '+e.message+(e.cause?' ['+e.cause.message+']':'')}})()` });
  console.log(ad.padEnd(16), r.result?.value ?? JSON.stringify(r));
};
for (const a of (await readdir(klasor)).sort()) await dene(a, join(klasor, a));
const g = join(profil, "degisen.jpg"); await copyFile(join(klasor, (await readdir(klasor))[0]), g); await dene("okunamayan", g, async () => { await uyu(1100); await writeFile(g, "x"); });
c.kill(); sunucu.close(); await uyu(800); await rm(profil, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); process.exit();
