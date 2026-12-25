import { baskinRenkler } from "./renk.js";

const JPEG_KALITESI = 0.85;
const EN_BUYUK_KENAR = 1280;
const RENK_KENARI = 128;
const HEIC_SURESI_MS = 60_000;
const BASE64_BLOK = 3 * 8192;
const BASE64_COZME_BLOK = 4 * 8192;

function boyutlar(genislik, yukseklik, sinir) {
  const oran = Math.min(
    1,
    sinir / Math.max(genislik, yukseklik)
  );

  return {
    width: Math.max(1, Math.round(genislik * oran)),
    height: Math.max(1, Math.round(yukseklik * oran)),
  };
}

function tuvalOlustur(width, height, saydam = false) {
  let tuval;

  if (typeof OffscreenCanvas === "function") {
    tuval = new OffscreenCanvas(width, height);
  } else if (typeof document !== "undefined") {
    tuval = document.createElement("canvas");
    tuval.width = width;
    tuval.height = height;
  } else {
    throw new Error("Bu tarayıcı görsel işlemeyi desteklemiyor.");
  }

  const ctx = tuval.getContext("2d", {
    alpha: saydam,
  });

  if (!ctx) {
    throw new Error("Görsel işleme alanı oluşturulamadı.");
  }

  if (!saydam) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  return { tuval, ctx };
}

async function jpegOlustur(tuval) {
  if (typeof tuval.convertToBlob === "function") {
    return tuval.convertToBlob({
      type: "image/jpeg",
      quality: JPEG_KALITESI,
    });
  }

  return new Promise((resolve, reject) => {
    tuval.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error("Görsel JPEG biçimine dönüştürülemedi."));
        }
      },
      "image/jpeg",
      JPEG_KALITESI
    );
  });
}

// Mesajı doğrudan kullanıcıya gösterilebilen fotoğraf hatası.
export class GorselHatasi extends Error {
  constructor(mesaj, neden) {
    super(mesaj, { cause: neden });
    this.name = "GorselHatasi";
  }
}

// Dosya adı ve bildirilen tür yanıltıcı olabilir, biçim ilk baytlardan anlaşılır.
export function bicimBul(baytlar) {
  const metin = (bas, son) =>
    String.fromCharCode(...baytlar.subarray(bas, son));

  if (baytlar[0] === 0xff && baytlar[1] === 0xd8) return "JPEG";
  if (metin(1, 4) === "PNG") return "PNG";
  if (metin(0, 4) === "RIFF" && metin(8, 12) === "WEBP") return "WebP";
  if (metin(0, 3) === "GIF") return "GIF";

  if (metin(4, 8) === "ftyp") {
    const markalar = metin(8, 64);
    if (/avi[fs]/.test(markalar)) return "AVIF";
    if (/hei[cxms]|hev[cxms]|mif1|msf1/.test(markalar)) return "HEIC";
  }

  return "bilinmeyen biçim";
}

// Chrome HEIC açamaz. Fotoğraf telefonda, ayrı bir işçide çözülür.
async function heicAc(blob) {
  const tampon = await blob.arrayBuffer();
  const isci = new Worker(new URL("./heic-isci.js", import.meta.url));
  let zamanlayici;

  try {
    const bitmap = await new Promise((resolve, reject) => {
      zamanlayici = setTimeout(
        () => reject(new Error("HEIC çözme zaman aşımı")), HEIC_SURESI_MS
      );
      isci.onmessage = ({ data }) =>
        data.bitmap ? resolve(data.bitmap) : reject(new Error(data.hata));
      isci.onerror = (olay) => {
        olay.preventDefault();
        reject(new Error("HEIC çözücüsü açılamadı"));
      };
      isci.postMessage({ tampon, sinir: EN_BUYUK_KENAR }, [tampon]);
    });

    return {
      kaynak: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      kapat: () => bitmap.close(),
    };
  } finally {
    clearTimeout(zamanlayici);
    isci.terminate();
  }
}

async function gorseliAc(blob, bicim) {
  // <img>, büyük JPEG'leri tam boyutta belleğe açmadan küçültebilir.
  const url = URL.createObjectURL(blob);

  try {
    const img = new Image();

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });

    if (!img.naturalWidth || !img.naturalHeight) throw new Error();

    return {
      kaynak: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      kapat: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
  }

  if (bicim === "HEIC") return heicAc(blob);

  const bitmap = await createImageBitmap(blob, {
    imageOrientation: "from-image",
  });

  return {
    kaynak: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    kapat: () => bitmap.close(),
  };
}

function kucult(kaynak, width, height, sinir, saydam) {
  const boyut = boyutlar(width, height, sinir);
  const sonuc = tuvalOlustur(boyut.width, boyut.height, saydam);
  sonuc.ctx.drawImage(kaynak, 0, 0, boyut.width, boyut.height);
  return { ...sonuc, ...boyut };
}

export async function hazirla(file) {
  if (!(file instanceof Blob)) {
    throw new GorselHatasi("Fotoğraf dosyası alınamadı. Yeniden seçmeyi dene.");
  }

  let baytlar;

  try {
    baytlar = new Uint8Array(await file.arrayBuffer());
  } catch (hata) {
    throw new GorselHatasi(
      "Telefon bu fotoğrafı Chrome'a okutmadı " +
      `(${hata?.name ?? "okuma hatası"}). Fotoğraf yalnız bulutta olabilir: ` +
      "Galeri'de açıp indir, sonra yeniden seç."
    );
  }

  if (!baytlar.length) {
    throw new GorselHatasi(
      "Fotoğraf dosyası boş geldi. Galeri'de açıp yeniden seçmeyi dene."
    );
  }

  const bicim = bicimBul(baytlar);
  const boyut = (baytlar.length / 1048576).toLocaleString("tr", {
    maximumFractionDigits: 1,
  });
  // Bellekteki kopya, seçilen dosyaya erişim kesilse de kullanılabilir.
  const kopya = new Blob([baytlar], { type: file.type });
  baytlar = null;

  let gorsel;
  const tuvaller = [];

  try {
    gorsel = await gorseliAc(kopya, bicim);

    const ham = kucult(
      gorsel.kaynak, gorsel.width, gorsel.height, EN_BUYUK_KENAR, true
    );
    tuvaller.push(ham.tuval);

    // Çözülemeyen görsel hata vermeden boş çizilebilir.
    const deneme = kucult(ham.tuval, ham.width, ham.height, 32, true);
    tuvaller.push(deneme.tuval);

    const noktalar = deneme.ctx.getImageData(
      0, 0, deneme.width, deneme.height
    ).data;

    if (!noktalar.some((deger, i) => i % 4 === 3 && deger > 0)) {
      throw new Error("Boş çizim");
    }

    const ana = kucult(ham.tuval, ham.width, ham.height, EN_BUYUK_KENAR);
    tuvaller.push(ana.tuval);

    const kucuk = kucult(ana.tuval, ana.width, ana.height, RENK_KENARI);
    tuvaller.push(kucuk.tuval);

    const renkler = baskinRenkler(
      kucuk.ctx.getImageData(0, 0, kucuk.width, kucuk.height)
    );

    const blob = await jpegOlustur(ana.tuval);

    if (!blob?.size || blob.type !== "image/jpeg") {
      throw new Error("JPEG oluşturulamadı");
    }

    return { blob, renkler };
  } catch (hata) {
    throw new GorselHatasi(
      bicim === "HEIC"
        ? `HEIC fotoğraf çevrilemedi (${boyut} MB). ` +
          "Yeniden dene, olmazsa Kamera düğmesiyle çek."
        : `Fotoğraf açılamadı (${bicim}, ${boyut} MB). ` +
          "Başka bir fotoğraf seçmeyi dene.",
      hata
    );
  } finally {
    gorsel?.kapat();

    for (const tuval of tuvaller) {
      tuval.width = 1;
      tuval.height = 1;
    }
  }
}

export async function blobToBase64(blob) {
  if (!(blob instanceof Blob)) {
    throw new Error("Geçersiz dosya verisi.");
  }

  if (blob.size === 0) {
    return "";
  }

  const parcalar = [];

  try {
    const okumaBoyutu = BASE64_BLOK * 32;

    for (let i = 0; i < blob.size; i += okumaBoyutu) {
      const tampon = await blob
        .slice(i, i + okumaBoyutu)
        .arrayBuffer();

      const baytlar = new Uint8Array(tampon);

      for (let j = 0; j < baytlar.length; j += BASE64_BLOK) {
        const blok = baytlar.subarray(j, j + BASE64_BLOK);
        let ikili = "";

        for (let k = 0; k < blok.length; k++) {
          ikili += String.fromCharCode(blok[k]);
        }

        parcalar.push(btoa(ikili));
      }
    }

    return parcalar.join("");
  } catch {
    throw new Error("Dosya Base64 biçimine dönüştürülemedi.");
  }
}

function base64Dogrula(veri) {
  if (typeof veri !== "string" || veri.length % 4 !== 0) {
    return false;
  }

  if (veri.length === 0) {
    return true;
  }

  const dolgu = veri.endsWith("==")
    ? 2
    : veri.endsWith("=")
      ? 1
      : 0;

  const son = veri.length - dolgu;

  for (let i = 0; i < son; i++) {
    const kod = veri.charCodeAt(i);

    if (
      (kod >= 65 && kod <= 90) ||
      (kod >= 97 && kod <= 122) ||
      (kod >= 48 && kod <= 57) ||
      kod === 43 ||
      kod === 47
    ) {
      continue;
    }

    return false;
  }

  if (dolgu > 0) {
    const alfabe =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    const deger = alfabe.indexOf(veri[son - 1]);

    if (deger < 0) {
      return false;
    }

    if (
      (dolgu === 2 && (deger & 15) !== 0) ||
      (dolgu === 1 && (deger & 3) !== 0)
    ) {
      return false;
    }
  }

  return true;
}

export function base64ToBlob(veri, tur) {
  if (
    typeof tur !== "string" ||
    !tur.trim() ||
    !base64Dogrula(veri)
  ) {
    throw new Error("Base64 verisi veya dosya türü geçersiz.");
  }

  try {
    const parcalar = [];

    for (let i = 0; i < veri.length; i += BASE64_COZME_BLOK) {
      const ikili = atob(
        veri.slice(i, i + BASE64_COZME_BLOK)
      );

      const baytlar = new Uint8Array(ikili.length);

      for (let j = 0; j < ikili.length; j++) {
        baytlar[j] = ikili.charCodeAt(j);
      }

      parcalar.push(baytlar);
    }

    return new Blob(parcalar, { type: tur });
  } catch {
    throw new Error("Base64 verisi çözülemedi.");
  }
}
