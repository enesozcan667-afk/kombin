// HEIC çözücü işçisi (klasik worker). Ayrı çalışır: ekran donmaz, belleği iş bitince boşalır.
/* global importScripts, libheif */
const KLASOR = "../heic/1.23.7/";
const AZAMI_PIKSEL = 110e6;

importScripts(KLASOR + "libheif.js");

const hazir = new Promise((resolve, reject) => {
  const modul = libheif({
    locateFile: (ad) => new URL(KLASOR + ad, self.location.href).href,
    // İşçide eşzamanlı çağrılabilir, o anda modul henüz atanmamıştır.
    onRuntimeInitialized: () => queueMicrotask(() => resolve(modul)),
    onAbort: () => reject(new Error("Çözücü başlatılamadı")),
  });
});

async function coz(baytlar, sinir) {
  const modul = await hazir;
  const gorseller = new modul.HeifDecoder().decode(baytlar);
  const gorsel = gorseller.find((g) => g.is_primary()) ?? gorseller[0];
  if (!gorsel) throw new Error("Görsel bulunamadı");

  // Döndürme bilgisi çözücü tarafından uygulanmış boyutlardır.
  const width = gorsel.get_width();
  const height = gorsel.get_height();
  if (!width || !height || width * height > AZAMI_PIKSEL) {
    throw new Error("Görsel boyutu uygun değil");
  }

  const veri = new ImageData(width, height);
  const sonuc = await new Promise((resolve) => gorsel.display(veri, resolve));
  if (!sonuc) throw new Error("Görsel çözülemedi");

  const oran = Math.min(1, sinir / Math.max(width, height));
  return createImageBitmap(veri, {
    resizeWidth: Math.max(1, Math.round(width * oran)),
    resizeHeight: Math.max(1, Math.round(height * oran)),
    resizeQuality: "high",
  });
}

self.onmessage = async ({ data }) => {
  try {
    const bitmap = await coz(new Uint8Array(data.tampon), data.sinir);
    self.postMessage({ bitmap }, [bitmap]);
  } catch (hata) {
    self.postMessage({ hata: String(hata?.message ?? hata) });
  }
};
