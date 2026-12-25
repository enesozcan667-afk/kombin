// İki satırı surum.mjs yazar, elle değiştirme.
const SURUM = "kombin-6a0234397006";
const DOSYALAR = ["./","./index.html","./stil.css","./manifest.webmanifest","./ikon/ikon-192.png","./ikon/ikon-512.png","./ikon/ikon-maske-512.png","./js/ai.js","./js/app.js","./js/arayuz.js","./js/depo.js","./js/ekran-ayarlar.js","./js/ekran-ekle.js","./js/ekran-favoriler.js","./js/ekran-gardirop.js","./js/ekran-kombin.js","./js/heic-isci.js","./js/kumas.js","./js/puan.js","./js/renk.js","./js/resim.js","./js/sabitler.js","./js/uret.js"];

// Yeni sürüm bütün dosyalarıyla birlikte iner. Açık sayfa modüllerini zaten yüklemiş olduğundan
// etkilenmez, app.js yenileme önerir.
// Sürümü klasör adında olan büyük dosyalar: her güncellemede yeniden inmez.
const HEIC = "kombin-heic-1.23.7";
const HEIC_DOSYALARI = ["./heic/1.23.7/libheif.js", "./heic/1.23.7/libheif.wasm"];

async function heicHazirla() {
  const c = await caches.open(HEIC);
  const eksik = [];
  for (const d of HEIC_DOSYALARI) if (!(await c.match(d))) eksik.push(d);
  await c.addAll(eksik);
}

self.addEventListener("install", (olay) => {
  olay.waitUntil(heicHazirla().then(() => caches.open(SURUM).then((c) => c.addAll(DOSYALAR.map((d) => new Request(d, { cache: "reload" }))))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (olay) => {
  olay.waitUntil(caches.keys().then((adlar) => Promise.all(
    adlar.filter((a) => a.startsWith("kombin-") && a !== SURUM && a !== HEIC).map((a) => caches.delete(a))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (olay) => {
  const { request } = olay;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const aranan = request.mode === "navigate" ? "./" : request;
  olay.respondWith((async () => {
    for (const ad of [SURUM, HEIC]) {
      const yanit = await (await caches.open(ad)).match(aranan, { ignoreSearch: true });
      if (yanit) return yanit;
    }
    return fetch(request);
  })());
});
