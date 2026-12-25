import { baskinRenkler } from "./renk.js";

const JPEG_KALITESI = 0.85;
const EN_BUYUK_KENAR = 1280;
const RENK_KENARI = 128;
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

function tuvalOlustur(width, height) {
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
    alpha: false,
  });

  if (!ctx) {
    throw new Error("Görsel işleme alanı oluşturulamadı.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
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

export async function hazirla(file) {
  if (!(file instanceof Blob) || file.size === 0) {
    throw new Error("Görsel dosyası boş veya geçersiz.");
  }

  let bitmap;
  let anaTuval;
  let renkTuvali;

  try {
    bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });

    if (!bitmap.width || !bitmap.height) {
      throw new Error();
    }

    const anaBoyut = boyutlar(
      bitmap.width,
      bitmap.height,
      EN_BUYUK_KENAR
    );

    const ana = tuvalOlustur(anaBoyut.width, anaBoyut.height);

    anaTuval = ana.tuval;

    ana.ctx.drawImage(
      bitmap,
      0,
      0,
      anaBoyut.width,
      anaBoyut.height
    );

    bitmap.close();
    bitmap = null;

    const renkBoyutu = boyutlar(
      anaBoyut.width,
      anaBoyut.height,
      RENK_KENARI
    );

    const kucuk = tuvalOlustur(
      renkBoyutu.width,
      renkBoyutu.height
    );

    renkTuvali = kucuk.tuval;

    kucuk.ctx.drawImage(
      anaTuval,
      0,
      0,
      renkBoyutu.width,
      renkBoyutu.height
    );

    const goruntu = kucuk.ctx.getImageData(
      0,
      0,
      renkBoyutu.width,
      renkBoyutu.height
    );

    const renkler = baskinRenkler({
      data: goruntu.data,
      width: goruntu.width,
      height: goruntu.height,
    });

    const blob = await jpegOlustur(anaTuval);

    if (!blob || !blob.size || blob.type !== "image/jpeg") {
      throw new Error();
    }

    return { blob, renkler };
  } catch {
    throw new Error(
      "Görsel açılamadı veya hazırlanamadı. Lütfen geçerli bir fotoğraf seçin."
    );
  } finally {
    bitmap?.close();

    if (anaTuval) {
      anaTuval.width = 1;
      anaTuval.height = 1;
    }

    if (renkTuvali) {
      renkTuvali.width = 1;
      renkTuvali.height = 1;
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
