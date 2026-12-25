// Uygulamayı gerçek Chrome'da baştan sona dener (telefon boyutu, ayrı geçici profil).
// Gemini yanıtları taklit edilir; gerçek API'ye ve gardıroba dokunmaz.
// Kullanım: node test/tarayici.mjs <yedek.json> <fotoğraf> <ekran-görüntüsü-klasörü> [heic]
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const [yedek, foto, cikti, heic] = process.argv.slice(2).map((p) => resolve(p));
const kok = fileURLToPath(new URL("../", import.meta.url));
const TUR = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
const sunucu = createServer(async (q, s) => {
  const yol = new URL(q.url, "http://x").pathname.replace(/^\/kombin\//, "") || "index.html";
  try { const v = await readFile(join(kok, yol)); s.writeHead(200, { "content-type": TUR[extname(yol)] ?? "text/plain" }); s.end(v); } catch { s.writeHead(404); s.end(); }
});
await new Promise((r) => sunucu.listen(0, "127.0.0.1", r));
const adres = `http://localhost:${sunucu.address().port}/kombin/`;
const profil = await mkdtemp(join(tmpdir(), "kombin-"));
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-first-run", "--disable-extensions", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const ws = new WebSocket(await new Promise((r) => { let m = ""; chrome.stderr.on("data", (d) => { m += d; const e = /ws:\/\/\S+/.exec(m); if (e) r(e[0]); }); }));
await new Promise((r) => { ws.onopen = r; });
let no = 0; const bekleyen = new Map(); const dinle = {}; const hatalar = [];
ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [t, h] = bekleyen.get(m.id); bekleyen.delete(m.id); m.error ? h(new Error(m.error.message)) : t(m.result); } else dinle[m.method]?.(m.params); };
let oturum; const cdp = (method, params = {}) => new Promise((t, h) => { bekleyen.set(++no, [t, h]); ws.send(JSON.stringify({ id: no, method, params, sessionId: oturum })); });
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (ifade) => { const r = await cdp("Runtime.evaluate", { expression: `(async()=>{${ifade}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const bekle = async (ifade, ad = ifade) => { for (let i = 0; i < 80; i++) { if (await js(`return !!(${ifade})`)) return; await uyu(100); } await cek("hata"); throw new Error("Zaman aşımı: " + ad); };
const cek = async (ad) => { await uyu(350); await writeFile(join(cikti, ad + ".png"), Buffer.from((await cdp("Page.captureScreenshot")).data, "base64")); };
const dokun = (metin, kok = "document") => js(`const b=[...${kok}.querySelectorAll('button,summary')].find(b=>(b.getAttribute('aria-label')??b.textContent).trim()===${JSON.stringify(metin)}); if(!b) throw new Error('Düğme yok: '+${JSON.stringify(metin)}); b.click();`);
const dosyaVer = async (secici, dosya) => { const { result } = await cdp("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(secici)})` }); await cdp("DOM.setFileInputFiles", { files: [dosya], objectId: result.objectId }); };
const sekme = async (ad) => { await js(`document.querySelector('[data-sekme=${ad}]').click()`); await bekle(`document.querySelector('[data-sekme=${ad}]').getAttribute('aria-current')&&!document.querySelector('#ekran .yukleniyor')`, ad); };
const tamam = (ad) => console.log("✔ " + ad);

let gemini = () => [500, {}]; const istekler = [];
try {
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
  oturum = (await cdp("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  dinle["Runtime.exceptionThrown"] = (p) => hatalar.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
  dinle["Log.entryAdded"] = ({ entry }) => { if (entry.level === "error" && entry.source !== "network") hatalar.push(entry.text); };
  dinle["Fetch.requestPaused"] = (p) => {
    const basliklar = [{ name: "access-control-allow-origin", value: "*" }, { name: "access-control-allow-headers", value: "*" }, { name: "content-type", value: "application/json" }];
    if (p.request.method === "OPTIONS") return cdp("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: basliklar });
    istekler.push(p.request); const [kod, govde] = gemini(p.request);
    cdp("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: kod, responseHeaders: basliklar, body: Buffer.from(JSON.stringify(govde)).toString("base64") });
  };
  for (const a of ["Page", "Runtime", "Log", "Network", "DOM"]) await cdp(a + ".enable");
  await cdp("Fetch.enable", { patterns: [{ urlPattern: "https://generativelanguage.googleapis.com/*" }] });
  const boyut = (width, height) => cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
  await boyut(390, 844);
  const tema = (value) => cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
  await tema("light");
  await cdp("Page.navigate", { url: adres }); await bekle("document.querySelector('.bos')");
  await js("await navigator.serviceWorker.ready"); tamam("çevrimdışı servis kuruldu");
  const kur = await cdp("Page.getInstallabilityErrors"); assert.deepEqual(kur.installabilityErrors.filter((e) => e.errorId !== "in-incognito"), []); tamam("ana ekrana kurulabilir");

  await sekme("ayarlar"); await dosyaVer("input[type=file]", yedek); await bekle("/parça ve/.test(document.querySelector('#bildirim').textContent)");
  const beklenen = JSON.parse(await readFile(yedek, "utf8"));
  await js("const i=document.querySelector('input[type=password]'); i.value='SAHTE-ANAHTAR-123'; i.dispatchEvent(new Event('input',{bubbles:true}));"); await dokun("Anahtarı kaydet"); await uyu(400);
  await sekme("gardirop"); assert.equal(await js("return document.querySelectorAll('.kart').length"), beklenen.items.length); await cek("gardirop"); tamam("yedek yüklendi: " + beklenen.items.length + " parça");

  // Kombin: ana model yoğun, yedek model yanıtlıyor
  const yanit = (v) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] });
  gemini = (q) => q.url.includes("hydrogen") ? [503, {}] : [200, yanit([{ aday_no: 2, puan: 95, yorum: "<b>Haki</b> ve bej çok uyumlu." }, { aday_no: 1, puan: 70, yorum: "Sade ve sıcak." }])];
  await sekme("kombin"); await bekle("!document.querySelector('.dugme.birincil').disabled");
  await js("const s=document.querySelector('.surgu'); s.value=5; s.dispatchEvent(new Event('input'));"); await dokun("Kombin öner"); await bekle("document.querySelector('.yorum')");
  assert.equal(await js("return document.querySelector('.yorum').textContent"), "<b>Haki</b> ve bej çok uyumlu."); assert.ok(await js("return document.querySelector('.bilgi').textContent.includes('yedek model')"));
  assert.ok(istekler.every((q) => !q.url.includes("SAHTE") && Object.entries(q.headers).some(([a, d]) => a.toLowerCase() === "x-goog-api-key" && d === "SAHTE-ANAHTAR-123")));
  await cek("kombin"); await js("document.querySelector('.kalp').click()"); await bekle("document.querySelector('.kalp').getAttribute('aria-pressed')==='true'");
  await dokun("Neden bu kombin?"); await js("document.querySelector('.kombin-bas').scrollIntoView()"); await cek("neden"); tamam("stilist sıralaması, yedek model, metin güvenli basılıyor");
  await sekme("favoriler"); await bekle("document.querySelectorAll('.kombin').length===1"); await cek("favoriler"); tamam("favori");

  // Ekleme: analiz formu dolduruyor, elle yazılan ad korunuyor
  gemini = () => [200, yanit({ kategori: "alt", alt_tur: "chino", desen: "duz", stil: ["gunluk"], resmiyet: 3, mevsimler: ["kis", "sonbahar"], renkler: ["#223344"], kumas_tahmini: "%100 pamuk", ad_onerisi: "Yapay zekâ adı", aciklama: "x" })];
  await sekme("ekle"); await dosyaVer("input[capture]", foto);
  await js("const i=document.querySelector('form input[type=text]'); i.value='Benim adım'; i.dispatchEvent(new Event('input',{bubbles:true}));");
  await bekle("/Bilgiler dolduruldu/.test(document.querySelector('form').textContent)"); await cek("ekle");
  assert.deepEqual(await js("return [document.querySelector('form input[type=text]').value, document.querySelector('form select').value, document.querySelector('input[type=color]').value, document.querySelectorAll('.kumas-satir').length]"), ["Benim adım", "alt", "#223344", 0]);
  await js("document.querySelector('form').scrollIntoView(); scrollBy(0,620)"); await cek("ekle2");
  await js("const b=document.querySelector('[type=submit]'); b.click(); b.click();"); await bekle(`document.querySelectorAll('.kart').length===${beklenen.items.length + 1}`); tamam("fotoğrafla ekleme, elle yazılan korunuyor, çift kayıt yok");

  // Ayrıntı ve geri tuşu
  await js("[...document.querySelectorAll('.kart')].find(k=>k.textContent.includes('Benim adım')).click()"); await bekle("document.querySelector('.perde .eylemler')"); await cek("ayrinti");
  await js("history.back()"); await bekle("!document.querySelector('.perde')"); assert.equal(await js("return location.hash"), "#gardirop"); tamam("geri tuşu yalnız alt sayfayı kapatıyor");
  await js("[...document.querySelectorAll('.kart')].find(k=>k.textContent.includes('Benim adım')).click()"); await bekle("document.querySelector('.perde .eylemler')"); await dokun("Düzenle"); await bekle("document.querySelector('form')");
  await js("const i=document.querySelector('form input[type=text]'); i.value='Yeni ad'; i.dispatchEvent(new Event('input',{bubbles:true}));"); await dokun("Değişiklikleri kaydet"); await bekle("[...document.querySelectorAll('.kart')].some(k=>k.textContent.includes('Yeni ad'))"); tamam("düzenleme");
  await js("[...document.querySelectorAll('.kart')].find(k=>k.textContent.includes('Yeni ad')).click()"); await bekle("document.querySelector('.perde .eylemler')"); await dokun("Sil"); await uyu(400); await cek("sil"); await js("[...document.querySelectorAll('.perde')].at(-1).querySelector('.eylemler .tehlike').click()"); await bekle(`document.querySelectorAll('.kart').length===${beklenen.items.length}`); tamam("onaylı silme");

  // Yedek gidiş-dönüş ve bozuk yedek
  const y = await js("const d=await import('./js/depo.js'); const t=await (await d.yedekOlustur()).text(); const o=JSON.parse(t); let h=0; for (const b of ['x','{}',t.replace('\"surum\":1','\"surum\":9'),t.replace(/\"resmiyet\":\\d/,'\"resmiyet\":9')]) { try { await d.yedekYukle(b,{uzerineYaz:true}); } catch { h++; } } const once=(await d.listItems()).length; await d.yedekYukle(t,{uzerineYaz:true}); const i=await d.listItems(); return {anahtar:t.includes('SAHTE'), h, once, sonra:i.length, resim:(await Promise.all(i.map(x=>d.resimBlob(x.resim)))).every(b=>b?.size>1000), fav:(await d.listFavorites()).length, ayar:(await d.getAyarlar()).anahtar.length}");
  assert.deepEqual(y, { anahtar: false, h: 4, once: beklenen.items.length, sonra: beklenen.items.length, resim: true, fav: 1, ayar: 17 }); tamam("yedek gidiş-dönüş, bozuk yedek reddi, anahtar yedekte yok");

  // Kapalı sunucu + çevrimdışı
  sunucu.closeAllConnections(); await new Promise((r) => sunucu.close(r)); await cdp("Page.navigate", { url: "about:blank" }); await cdp("Page.navigate", { url: adres + "#gardirop" }); await bekle(`document.querySelectorAll('.kart').length===${beklenen.items.length}`); tamam("sunucu kapalıyken açılıyor");
  if (heic) { await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); await sekme("ekle"); await dosyaVer("form input[type=file]:not([capture])", heic); await bekle("document.querySelector('.onizleme img')?.naturalWidth>500", "HEIC"); await cek("heic"); tamam("galeriden HEIC, internetsiz"); await sekme("gardirop"); }
  await tema("dark"); await cek("gardirop-koyu"); await sekme("kombin"); await cek("kombin-koyu"); await sekme("ayarlar"); await cek("ayarlar-koyu");
  await boyut(320, 640); for (const s of ["kombin", "gardirop", "ekle", "favoriler", "ayarlar"]) { await sekme(s); assert.ok(await js("return document.documentElement.scrollWidth<=320"), s + " taşıyor"); if (s === "ekle") await cek("dar-ekle"); }
  const kucuk = []; await boyut(390, 844); for (const s of ["kombin", "gardirop", "ekle", "favoriler", "ayarlar"]) { await sekme(s); kucuk.push(...await js("return [...document.querySelectorAll('#ekran button,#ekran select,#ekran summary,#gezinme button')].filter(b=>b.offsetParent&&(b.offsetHeight<47||b.offsetWidth<44)).map(b=>b.textContent+' '+b.offsetWidth+'x'+b.offsetHeight)")); }
  assert.deepEqual(kucuk, []); tamam("dar ekranda taşma yok, dokunma hedefleri yeterli");
  assert.deepEqual(hatalar, []); tamam("konsol hatası yok");
} catch (e) { console.error("✖", e, hatalar); process.exitCode = 1; } finally {
  chrome.kill(); sunucu.close(); await uyu(800); await rm(profil, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); process.exit();
}
