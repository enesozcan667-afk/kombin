// İki satırı surum.mjs yazar, elle değiştirme.
const SURUM = "kombin-f991abac161e";
const DOSYALAR = ["./","./index.html","./stil.css","./manifest.webmanifest","./ikon/ikon-192.png","./ikon/ikon-512.png","./ikon/ikon-maske-512.png","./js/ai.js","./js/app.js","./js/arayuz.js","./js/depo.js","./js/ekran-ayarlar.js","./js/ekran-ekle.js","./js/ekran-favoriler.js","./js/ekran-gardirop.js","./js/ekran-kombin.js","./js/kumas.js","./js/puan.js","./js/renk.js","./js/resim.js","./js/sabitler.js","./js/uret.js"];

// Yeni sürüm bütün dosyalarıyla birlikte iner. Açık sayfa modüllerini zaten yüklemiş olduğundan
// etkilenmez, app.js yenileme önerir.
self.addEventListener("install", (olay) => {
  olay.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (olay) => {
  olay.waitUntil(caches.keys().then((adlar) => Promise.all(
    adlar.filter((a) => a.startsWith("kombin-") && a !== SURUM).map((a) => caches.delete(a))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (olay) => {
  const { request } = olay;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  olay.respondWith(caches.open(SURUM).then(async (c) =>
    (await c.match(request.mode === "navigate" ? "./" : request, { ignoreSearch: true })) ?? fetch(request)));
});
