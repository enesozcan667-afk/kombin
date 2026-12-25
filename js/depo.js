import {
  KATEGORILER,
  MEVSIMLER,
  ORTAMLAR,
  DESENLER,
  STILLER,
} from "./sabitler.js";
import { MALZEMELER, normalizeName, validate } from "./kumas.js";
import { blobToBase64, base64ToBlob } from "./resim.js";

const DB_ADI = "kombin";
const DB_SURUM = 1;
const VERI_DEPOLARI = ["items", "resimler", "favoriler"];

const VARSAYILAN_AYARLAR = Object.freeze({
  ai_acik: true,
  anahtar: "",
  model: "gemini-4-hydrogen",
  son_yedek: null,
});

const RESIM_TURLERI = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const RESIM_ID_RE = /^[a-zA-Z0-9_-]+(?:\.(?:jpg|jpeg|png|webp))?$/i;
const ISO_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|([+-])(\d{2}):(\d{2}))?$/;

const ITEM_ALANLARI = [
  "id",
  "ad",
  "kategori",
  "alt_tur",
  "resim",
  "renk",
  "renk2",
  "resmiyet",
  "mevsimler",
  "kumas",
  "olusturma",
  "desen",
  "stil",
];

const FAVORI_ALANLARI = [
  "id",
  "item_ids",
  "temp_c",
  "ortam",
  "puan",
  "tarih",
];

let dbSozu = null;

class DepoHatasi extends Error {
  constructor(mesaj) {
    super(mesaj);
    this.name = "DepoHatasi";
  }
}

function depoHatasi(hata) {
  if (hata instanceof DepoHatasi) {
    return hata;
  }

  if (hata?.name === "QuotaExceededError") {
    return new DepoHatasi(
      "Depolama alanı doldu. Telefonunuzda yer açıp tekrar deneyin."
    );
  }

  if (hata?.name === "ConstraintError") {
    return new DepoHatasi(
      "Aynı kimliğe sahip bir kayıt zaten bulunuyor."
    );
  }

  if (hata?.name === "VersionError") {
    return new DepoHatasi(
      "Veritabanı sürümü uyumsuz. Uygulamayı güncelleyip tekrar açın."
    );
  }

  if (hata?.name === "SecurityError") {
    return new DepoHatasi(
      "Tarayıcı yerel depolamaya izin vermiyor. Site izinlerini kontrol edin."
    );
  }

  return new DepoHatasi(
    "Yerel depolama işlemi tamamlanamadı. Lütfen tekrar deneyin."
  );
}

function veritabaniAc() {
  if (dbSozu) {
    return dbSozu;
  }

  const soz = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(
        new DepoHatasi("Bu tarayıcı IndexedDB depolamasını desteklemiyor.")
      );
      return;
    }

    let istek;
    let engellendi = false;

    try {
      istek = indexedDB.open(DB_ADI, DB_SURUM);
    } catch (hata) {
      reject(depoHatasi(hata));
      return;
    }

    istek.onupgradeneeded = () => {
      const db = istek.result;

      if (!db.objectStoreNames.contains("items")) {
        db.createObjectStore("items", {
          keyPath: "id",
          autoIncrement: true,
        });
      }

      if (!db.objectStoreNames.contains("resimler")) {
        db.createObjectStore("resimler", {
          keyPath: "id",
        });
      }

      if (!db.objectStoreNames.contains("favoriler")) {
        db.createObjectStore("favoriler", {
          keyPath: "id",
          autoIncrement: true,
        });
      }

      if (!db.objectStoreNames.contains("ayarlar")) {
        db.createObjectStore("ayarlar", {
          keyPath: "anahtar",
        });
      }
    };

    istek.onblocked = () => {
      engellendi = true;
      reject(
        new DepoHatasi(
          "Veritabanı başka bir sekmede açık. Diğer sekmeleri kapatıp tekrar deneyin."
        )
      );
    };

    istek.onerror = () => {
      reject(depoHatasi(istek.error));
    };

    istek.onsuccess = () => {
      const db = istek.result;

      if (engellendi) {
        db.close();
        return;
      }

      db.onversionchange = () => {
        db.close();

        if (dbSozu === soz) {
          dbSozu = null;
        }
      };

      db.onclose = () => {
        if (dbSozu === soz) {
          dbSozu = null;
        }
      };

      resolve(db);
    };
  });

  dbSozu = soz;

  soz.catch(() => {
    if (dbSozu === soz) {
      dbSozu = null;
    }
  });

  return soz;
}

function idbIstegi(istek) {
  return new Promise((resolve, reject) => {
    istek.onsuccess = () => resolve(istek.result);
    istek.onerror = () => reject(istek.error);
  });
}

async function islem(depoAdlari, mod, calistir) {
  const db = await veritabaniAc();

  return new Promise((resolve, reject) => {
    let tx;

    try {
      tx = db.transaction(depoAdlari, mod);
    } catch (hata) {
      reject(depoHatasi(hata));
      return;
    }

    const depolar = Object.create(null);
    let sonuc;
    let hataNedeni = null;
    let isBitti = false;
    let txBitti = false;

    function tamamla() {
      if (txBitti && isBitti) {
        resolve(sonuc);
      }
    }

    function iptalEt(hata) {
      if (
        !hataNedeni ||
        hata?.name === "QuotaExceededError" ||
        hata instanceof DepoHatasi
      ) {
        hataNedeni = hata;
      }

      try {
        tx.abort();
      } catch {
        reject(depoHatasi(hataNedeni));
      }
    }

    tx.onerror = (olay) => {
      const hata = olay.target?.error;

      if (!hataNedeni || hata?.name === "QuotaExceededError") {
        hataNedeni = hata;
      }
    };

    tx.onabort = () => {
      const hata =
        tx.error?.name === "QuotaExceededError"
          ? tx.error
          : hataNedeni ?? tx.error;

      reject(depoHatasi(hata));
    };

    tx.oncomplete = () => {
      txBitti = true;
      tamamla();
    };

    try {
      for (const ad of depoAdlari) {
        depolar[ad] = tx.objectStore(ad);
      }

      Promise.resolve(calistir(depolar)).then(
        (deger) => {
          sonuc = deger;
          isBitti = true;
          tamamla();
        },
        iptalEt
      );
    } catch (hata) {
      iptalEt(hata);
    }
  });
}

function yeniKimlik() {
  const kaynak = globalThis.crypto;

  if (typeof kaynak?.randomUUID === "function") {
    return kaynak.randomUUID();
  }

  if (typeof kaynak?.getRandomValues !== "function") {
    throw new DepoHatasi("Güvenli görsel kimliği oluşturulamadı.");
  }

  const baytlar = kaynak.getRandomValues(new Uint8Array(16));

  baytlar[6] = (baytlar[6] & 0x0f) | 0x40;
  baytlar[8] = (baytlar[8] & 0x3f) | 0x80;

  const hex = Array.from(
    baytlar,
    (bayt) => bayt.toString(16).padStart(2, "0")
  ).join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

function nesneMi(deger) {
  return (
    deger !== null &&
    typeof deger === "object" &&
    !Array.isArray(deger)
  );
}

function alanlariDogrula(nesne, alanlar, ad) {
  if (
    !nesneMi(nesne) ||
    Object.keys(nesne).length !== alanlar.length ||
    !alanlar.every((alan) => Object.hasOwn(nesne, alan))
  ) {
    throw new DepoHatasi(`${ad} alanları eksik veya geçersiz.`);
  }
}

function kimlikMi(deger) {
  return (
    Number.isSafeInteger(deger) &&
    deger > 0 &&
    deger < Number.MAX_SAFE_INTEGER
  );
}

function tarihMi(deger) {
  if (typeof deger !== "string") {
    return false;
  }

  const eslesme = ISO_RE.exec(deger);

  if (!eslesme) {
    return false;
  }

  const yil = Number(eslesme[1]);
  const ay = Number(eslesme[2]);
  const gun = Number(eslesme[3]);
  const saat = Number(eslesme[4]);
  const dakika = Number(eslesme[5]);
  const saniye = Number(eslesme[6]);

  if (
    yil < 1 ||
    ay < 1 ||
    ay > 12 ||
    gun < 1 ||
    saat > 23 ||
    dakika > 59 ||
    saniye > 59
  ) {
    return false;
  }

  const artikYil =
    yil % 4 === 0 && (yil % 100 !== 0 || yil % 400 === 0);

  const ayGunleri = [
    31,
    artikYil ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (gun > ayGunleri[ay - 1]) {
    return false;
  }

  if (
    eslesme[7] &&
    (Number(eslesme[8]) > 23 || Number(eslesme[9]) > 59)
  ) {
    return false;
  }

  return Number.isFinite(Date.parse(deger));
}

function resimKimligiMi(deger) {
  return (
    typeof deger === "string" &&
    deger.length > 0 &&
    deger.length <= 255 &&
    RESIM_ID_RE.test(deger)
  );
}

function secenekVarMi(kaynak, deger) {
  if (typeof deger !== "string") {
    return false;
  }

  if (Array.isArray(kaynak)) {
    return kaynak.includes(deger);
  }

  if (kaynak instanceof Set || kaynak instanceof Map) {
    return kaynak.has(deger);
  }

  return Object.hasOwn(kaynak, deger);
}

function etiketleriDogrula(deger, izinli, ad) {
  if (
    !Array.isArray(deger) ||
    new Set(deger).size !== deger.length ||
    !deger.every((etiket) => secenekVarMi(izinli, etiket))
  ) {
    throw new DepoHatasi(`${ad} bilgisi geçersiz.`);
  }
}

function kumasiDogrula(kumas) {
  if (!Array.isArray(kumas)) {
    throw new DepoHatasi("Kumaş bilgisi geçersiz.");
  }

  if (kumas.length === 0) {
    return;
  }

  const malzemeler = new Set();

  for (const parca of kumas) {
    alanlariDogrula(parca, ["material", "percent"], "Kumaş");

    const { material, percent } = parca;

    if (
      typeof material !== "string" ||
      !secenekVarMi(MALZEMELER, material) ||
      normalizeName(material) !== material ||
      malzemeler.has(material) ||
      !Number.isFinite(percent) ||
      percent < 0 ||
      percent > 100
    ) {
      throw new DepoHatasi("Kumaş malzemesi veya yüzdesi geçersiz.");
    }

    malzemeler.add(material);
  }

  if (validate(kumas).length > 0) {
    throw new DepoHatasi(
      "Kumaş oranları geçersiz. Malzemeleri ve yüzde toplamını kontrol edin."
    );
  }
}

function kiyafetiDogrula(item) {
  alanlariDogrula(item, ITEM_ALANLARI, "Kıyafet");

  if (!kimlikMi(item.id)) {
    throw new DepoHatasi("Kıyafet kimliği geçersiz.");
  }

  if (
    typeof item.ad !== "string" ||
    !item.ad.trim() ||
    typeof item.alt_tur !== "string"
  ) {
    throw new DepoHatasi("Kıyafet adı veya alt türü geçersiz.");
  }

  if (!secenekVarMi(KATEGORILER, item.kategori)) {
    throw new DepoHatasi("Kıyafet kategorisi geçersiz.");
  }

  if (!secenekVarMi(DESENLER, item.desen)) {
    throw new DepoHatasi("Kıyafet deseni geçersiz.");
  }

  if (item.resim !== "" && !resimKimligiMi(item.resim)) {
    throw new DepoHatasi("Görsel kimliği geçersiz.");
  }

  if (
    typeof item.renk !== "string" ||
    !HEX_RE.test(item.renk) ||
    (item.renk2 !== null &&
      (typeof item.renk2 !== "string" || !HEX_RE.test(item.renk2)))
  ) {
    throw new DepoHatasi("Kıyafet rengi geçersiz. #rrggbb biçimini kullanın.");
  }

  if (
    !Number.isInteger(item.resmiyet) ||
    item.resmiyet < 1 ||
    item.resmiyet > 5
  ) {
    throw new DepoHatasi("Resmiyet 1 ile 5 arasında bir tam sayı olmalıdır.");
  }

  if (!tarihMi(item.olusturma)) {
    throw new DepoHatasi("Kıyafetin oluşturulma tarihi geçersiz.");
  }

  etiketleriDogrula(item.mevsimler, MEVSIMLER, "Mevsim");
  etiketleriDogrula(item.stil, STILLER, "Stil");
  kumasiDogrula(item.kumas);
}

function favoriyiDogrula(favori, kimlikler = null) {
  alanlariDogrula(favori, FAVORI_ALANLARI, "Favori");

  if (!kimlikMi(favori.id)) {
    throw new DepoHatasi("Favori kimliği geçersiz.");
  }

  const ids = favori.item_ids;

  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    new Set(ids).size !== ids.length ||
    !ids.every(kimlikMi)
  ) {
    throw new DepoHatasi("Favorideki kıyafet kimlikleri geçersiz.");
  }

  if (kimlikler && !ids.every((id) => kimlikler.has(id))) {
    throw new DepoHatasi("Favoride bulunmayan bir kıyafete başvuruluyor.");
  }

  if (!Number.isFinite(favori.temp_c)) {
    throw new DepoHatasi("Favorinin sıcaklık bilgisi geçersiz.");
  }

  if (!secenekVarMi(ORTAMLAR, favori.ortam)) {
    throw new DepoHatasi("Favorinin ortam bilgisi geçersiz.");
  }

  if (
    !Number.isFinite(favori.puan) ||
    favori.puan < 0 ||
    favori.puan > 100
  ) {
    throw new DepoHatasi("Favori puanı 0 ile 100 arasında olmalıdır.");
  }

  if (!tarihMi(favori.tarih)) {
    throw new DepoHatasi("Favori tarihi geçersiz.");
  }
}

function resimBlobDogrula(blob) {
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new DepoHatasi("Görsel dosyası boş veya geçersiz.");
  }

  if (!RESIM_TURLERI.has(blob.type)) {
    throw new DepoHatasi("Desteklenmeyen görsel türü.");
  }
}

function kiyafetKaydi(item, resim, olusturma) {
  if (!nesneMi(item)) {
    throw new DepoHatasi("Kıyafet bilgisi geçersiz.");
  }

  const kayit = {
    ad: item.ad,
    kategori: item.kategori,
    alt_tur: item.alt_tur ?? "",
    resim,
    renk: item.renk ?? "#808080",
    renk2: item.renk2 ?? null,
    resmiyet: item.resmiyet ?? 2,
    mevsimler: item.mevsimler ?? [],
    kumas: item.kumas ?? [],
    olusturma,
    desen: item.desen ?? "duz",
    stil: item.stil ?? [],
  };

  kiyafetiDogrula({ id: 1, ...kayit });

  return {
    ...kayit,
    renk: kayit.renk.toLowerCase(),
    renk2: kayit.renk2?.toLowerCase() ?? null,
    mevsimler: kayit.mevsimler.slice(),
    stil: kayit.stil.slice(),
    kumas: kayit.kumas.map(({ material, percent }) => ({
      material,
      percent,
    })),
  };
}

function yenidenEskiye(alan) {
  return (a, b) =>
    Date.parse(b[alan]) - Date.parse(a[alan]) || b.id - a.id;
}

async function kullanilmayanResmiSil(items, resimler, resimId) {
  if (!resimId) {
    return;
  }

  const kayitlar = await idbIstegi(items.getAll());

  if (!kayitlar.some((item) => item.resim === resimId)) {
    await idbIstegi(resimler.delete(resimId));
  }
}

export async function listItems() {
  const kayitlar = await islem(
    ["items"],
    "readonly",
    ({ items }) => idbIstegi(items.getAll())
  );

  return kayitlar.sort(yenidenEskiye("olusturma"));
}

export async function getItem(id) {
  if (!kimlikMi(id)) {
    return null;
  }

  const item = await islem(
    ["items"],
    "readonly",
    ({ items }) => idbIstegi(items.get(id))
  );

  return item ?? null;
}

export async function addItem(item, blob = null) {
  if (blob !== null) {
    resimBlobDogrula(blob);
  }

  const resim = blob === null ? "" : yeniKimlik();

  const kayit = kiyafetKaydi(
    item,
    resim,
    item?.olusturma || new Date().toISOString()
  );

  return islem(
    ["items", "resimler"],
    "readwrite",
    async ({ items, resimler }) => {
      if (blob !== null) {
        await idbIstegi(resimler.add({ id: resim, blob }));
      }

      return idbIstegi(items.add(kayit));
    }
  );
}

export async function updateItem(item, yeniBlob = null) {
  if (!kimlikMi(item?.id)) {
    throw new DepoHatasi("Güncellenecek kıyafetin kimliği eksik.");
  }

  if (yeniBlob !== null) {
    resimBlobDogrula(yeniBlob);
  }

  const id = item.id;
  const yeniResimId = yeniBlob === null ? null : yeniKimlik();

  return islem(
    ["items", "resimler"],
    "readwrite",
    async ({ items, resimler }) => {
      const eski = await idbIstegi(items.get(id));

      if (!eski) {
        throw new DepoHatasi("Güncellenecek kıyafet bulunamadı.");
      }

      const kayit = kiyafetKaydi(
        item,
        yeniResimId ?? eski.resim,
        item.olusturma || eski.olusturma
      );

      if (yeniBlob !== null) {
        await idbIstegi(
          resimler.add({
            id: yeniResimId,
            blob: yeniBlob,
          })
        );
      }

      await idbIstegi(items.put({ id, ...kayit }));

      if (yeniBlob !== null && eski.resim) {
        await kullanilmayanResmiSil(items, resimler, eski.resim);
      }
    }
  );
}

export async function deleteItem(id) {
  if (!kimlikMi(id)) {
    return;
  }

  return islem(
    VERI_DEPOLARI,
    "readwrite",
    async ({ items, resimler, favoriler }) => {
      const eski = await idbIstegi(items.get(id));

      if (!eski) {
        return;
      }

      const tumFavoriler = await idbIstegi(favoriler.getAll());

      for (const favori of tumFavoriler) {
        if (favori.item_ids.includes(id)) {
          await idbIstegi(favoriler.delete(favori.id));
        }
      }

      await idbIstegi(items.delete(id));
      await kullanilmayanResmiSil(items, resimler, eski.resim);
    }
  );
}

export async function resimBlob(resimId) {
  if (!resimKimligiMi(resimId)) {
    return null;
  }

  const kayit = await islem(
    ["resimler"],
    "readonly",
    ({ resimler }) => idbIstegi(resimler.get(resimId))
  );

  return kayit?.blob ?? null;
}

export async function listFavorites() {
  const kayitlar = await islem(
    ["favoriler"],
    "readonly",
    ({ favoriler }) => idbIstegi(favoriler.getAll())
  );

  return kayitlar.sort(yenidenEskiye("tarih"));
}

export async function addFavorite({ item_ids, temp_c, ortam, puan }) {
  const kayit = {
    item_ids: Array.isArray(item_ids) ? item_ids.slice() : item_ids,
    temp_c,
    ortam,
    puan,
    tarih: new Date().toISOString(),
  };

  favoriyiDogrula({ id: 1, ...kayit });

  return islem(
    ["items", "favoriler"],
    "readwrite",
    async ({ items, favoriler }) => {
      for (const id of kayit.item_ids) {
        const mevcut = await idbIstegi(items.getKey(id));

        if (mevcut === undefined) {
          throw new DepoHatasi(
            "Favoriye eklenecek kıyafetlerden biri artık gardıropta bulunmuyor."
          );
        }
      }

      return idbIstegi(favoriler.add(kayit));
    }
  );
}

export async function deleteFavorite(id) {
  if (!kimlikMi(id)) {
    return;
  }

  return islem(
    ["favoriler"],
    "readwrite",
    async ({ favoriler }) => {
      await idbIstegi(favoriler.delete(id));
    }
  );
}

export async function favoriSayisi(itemId) {
  if (!kimlikMi(itemId)) {
    return 0;
  }

  const favoriler = await islem(
    ["favoriler"],
    "readonly",
    (depolar) => idbIstegi(depolar.favoriler.getAll())
  );

  return favoriler.reduce(
    (toplam, favori) =>
      toplam + (favori.item_ids.includes(itemId) ? 1 : 0),
    0
  );
}

function ayarGecerliMi(anahtar, deger) {
  switch (anahtar) {
    case "ai_acik":
      return typeof deger === "boolean";

    case "anahtar":
      return typeof deger === "string";

    case "model":
      return (
        typeof deger === "string" &&
        /^gemini-[a-zA-Z0-9._-]+$/.test(deger)
      );

    case "son_yedek":
      return deger === null || tarihMi(deger);

    default:
      return false;
  }
}

export async function getAyarlar() {
  const kayitlar = await islem(
    ["ayarlar"],
    "readonly",
    ({ ayarlar }) => idbIstegi(ayarlar.getAll())
  );

  const sonuc = { ...VARSAYILAN_AYARLAR };

  for (const { anahtar, deger } of kayitlar) {
    if (
      Object.hasOwn(VARSAYILAN_AYARLAR, anahtar) &&
      ayarGecerliMi(anahtar, deger)
    ) {
      sonuc[anahtar] = deger;
    }
  }

  return sonuc;
}

export async function setAyarlar(kismi) {
  if (!nesneMi(kismi)) {
    throw new DepoHatasi("Ayar bilgisi geçersiz.");
  }

  const girdiler = Object.entries(kismi);

  for (const [anahtar, deger] of girdiler) {
    if (
      !Object.hasOwn(VARSAYILAN_AYARLAR, anahtar) ||
      !ayarGecerliMi(anahtar, deger)
    ) {
      throw new DepoHatasi("Ayar bilgisi geçersiz.");
    }
  }

  if (girdiler.length === 0) {
    return;
  }

  return islem(
    ["ayarlar"],
    "readwrite",
    async ({ ayarlar }) => {
      for (const [anahtar, deger] of girdiler) {
        await idbIstegi(ayarlar.put({ anahtar, deger }));
      }
    }
  );
}

function yedekKiyafeti(item) {
  return {
    id: item.id,
    ad: item.ad,
    kategori: item.kategori,
    alt_tur: item.alt_tur,
    resim: item.resim,
    renk: item.renk,
    renk2: item.renk2,
    resmiyet: item.resmiyet,
    mevsimler: item.mevsimler.slice(),
    kumas: item.kumas.map(({ material, percent }) => ({
      material,
      percent,
    })),
    olusturma: item.olusturma,
    desen: item.desen,
    stil: item.stil.slice(),
  };
}

function yedekFavorisi(favori) {
  return {
    id: favori.id,
    item_ids: favori.item_ids.slice(),
    temp_c: favori.temp_c,
    ortam: favori.ortam,
    puan: favori.puan,
    tarih: favori.tarih,
  };
}

export async function yedekOlustur() {
  const [items, favoriler, resimKayitlari] = await islem(
    VERI_DEPOLARI,
    "readonly",
    (depolar) =>
      Promise.all([
        idbIstegi(depolar.items.getAll()),
        idbIstegi(depolar.favoriler.getAll()),
        idbIstegi(depolar.resimler.getAll()),
      ])
  );

  const tarih = new Date().toISOString();
  const resimler = [];
  const kullanilanResimler = new Set(
    items.map((item) => item.resim).filter(Boolean)
  );

  try {
    for (const { id, blob } of resimKayitlari) {
      if (!kullanilanResimler.has(id)) {
        continue;
      }

      resimBlobDogrula(blob);

      resimler.push({
        id,
        tur: blob.type,
        veri: await blobToBase64(blob),
      });

      kullanilanResimler.delete(id);
    }

    if (kullanilanResimler.size > 0) {
      throw new DepoHatasi(
        "Bazı kıyafet görselleri bulunamadığı için yedek oluşturulamadı."
      );
    }

    const yedek = {
      uygulama: "kombin",
      surum: 1,
      tarih,
      items: items.map(yedekKiyafeti),
      favoriler: favoriler.map(yedekFavorisi),
      resimler,
    };

    return new Blob([JSON.stringify(yedek)], {
      type: "application/json",
    });
  } catch (hata) {
    if (
      hata instanceof DepoHatasi ||
      hata?.name === "QuotaExceededError"
    ) {
      throw depoHatasi(hata);
    }

    throw new DepoHatasi(
      "Yedek dosyası oluşturulamadı. Lütfen tekrar deneyin."
    );
  }
}

async function resimIceriginiDogrula(blob) {
  const baslik = new Uint8Array(
    await blob.slice(0, 16).arrayBuffer()
  );

  let gecerli = false;

  if (blob.type === "image/jpeg") {
    gecerli =
      baslik.length >= 3 &&
      baslik[0] === 0xff &&
      baslik[1] === 0xd8 &&
      baslik[2] === 0xff;
  } else if (blob.type === "image/png") {
    const imza = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

    gecerli = imza.every((bayt, i) => baslik[i] === bayt);
  } else if (blob.type === "image/webp") {
    gecerli =
      baslik.length >= 12 &&
      baslik[0] === 0x52 &&
      baslik[1] === 0x49 &&
      baslik[2] === 0x46 &&
      baslik[3] === 0x46 &&
      baslik[8] === 0x57 &&
      baslik[9] === 0x45 &&
      baslik[10] === 0x42 &&
      baslik[11] === 0x50;
  }

  if (!gecerli) {
    throw new DepoHatasi(
      "Yedekteki görselin içeriği dosya türüyle uyuşmuyor."
    );
  }

  if (typeof globalThis.createImageBitmap === "function") {
    let bitmap;

    try {
      bitmap = await globalThis.createImageBitmap(blob, {
        imageOrientation: "from-image",
        resizeWidth: 1,
        resizeHeight: 1,
      });

      if (!bitmap.width || !bitmap.height) {
        throw new Error();
      }
    } catch {
      throw new DepoHatasi("Yedekteki görsellerden biri açılamıyor.");
    } finally {
      bitmap?.close();
    }
  }
}

async function yedegiDogrula(metin) {
  if (typeof metin !== "string" || !metin.trim()) {
    throw new DepoHatasi("Yedek dosyası boş veya geçersiz.");
  }

  let yedek;

  try {
    yedek = JSON.parse(metin.replace(/^\uFEFF/, ""));
  } catch {
    throw new DepoHatasi("Yedek dosyası geçerli bir JSON dosyası değil.");
  }

  alanlariDogrula(
    yedek,
    ["uygulama", "surum", "tarih", "items", "favoriler", "resimler"],
    "Yedek"
  );

  if (yedek.uygulama !== "kombin") {
    throw new DepoHatasi("Bu yedek Kombin uygulamasına ait değil.");
  }

  if (yedek.surum !== 1) {
    throw new DepoHatasi("Bu yedek sürümü desteklenmiyor.");
  }

  if (!tarihMi(yedek.tarih)) {
    throw new DepoHatasi("Yedek tarihi geçersiz.");
  }

  if (
    !Array.isArray(yedek.items) ||
    !Array.isArray(yedek.favoriler) ||
    !Array.isArray(yedek.resimler)
  ) {
    throw new DepoHatasi("Yedekteki kayıt listeleri geçersiz.");
  }

  const kiyafetKimlikleri = new Set();
  const favoriKimlikleri = new Set();
  const resimKimlikleri = new Set();
  const kullanilanResimler = new Set();

  for (const item of yedek.items) {
    kiyafetiDogrula(item);

    if (kiyafetKimlikleri.has(item.id)) {
      throw new DepoHatasi("Yedekte tekrarlanan kıyafet kimliği var.");
    }

    kiyafetKimlikleri.add(item.id);

    if (item.resim) {
      kullanilanResimler.add(item.resim);
    }
  }

  for (const favori of yedek.favoriler) {
    favoriyiDogrula(favori, kiyafetKimlikleri);

    if (favoriKimlikleri.has(favori.id)) {
      throw new DepoHatasi("Yedekte tekrarlanan favori kimliği var.");
    }

    favoriKimlikleri.add(favori.id);
  }

  for (const resim of yedek.resimler) {
    alanlariDogrula(resim, ["id", "tur", "veri"], "Görsel");

    if (
      !resimKimligiMi(resim.id) ||
      !RESIM_TURLERI.has(resim.tur) ||
      typeof resim.veri !== "string" ||
      !resim.veri.length
    ) {
      throw new DepoHatasi("Yedekte geçersiz görsel bilgisi var.");
    }

    if (resimKimlikleri.has(resim.id)) {
      throw new DepoHatasi("Yedekte tekrarlanan görsel kimliği var.");
    }

    if (!kullanilanResimler.has(resim.id)) {
      throw new DepoHatasi(
        "Yedekte hiçbir kıyafete ait olmayan bir görsel var."
      );
    }

    resimKimlikleri.add(resim.id);
  }

  for (const id of kullanilanResimler) {
    if (!resimKimlikleri.has(id)) {
      throw new DepoHatasi("Yedekte bir kıyafetin görseli eksik.");
    }
  }

  const resimler = [];

  for (const resim of yedek.resimler) {
    let blob;

    try {
      blob = base64ToBlob(resim.veri, resim.tur);
      resimBlobDogrula(blob);
      await resimIceriginiDogrula(blob);
    } catch (hata) {
      if (hata instanceof DepoHatasi) {
        throw hata;
      }

      throw new DepoHatasi(
        "Yedekteki görsel verisi bozuk veya geçersiz."
      );
    }

    resimler.push({ id: resim.id, blob });
  }

  return {
    items: yedek.items,
    favoriler: yedek.favoriler,
    resimler,
  };
}

export async function yedekYukle(metin, { uzerineYaz } = {}) {
  if (typeof uzerineYaz !== "boolean") {
    throw new DepoHatasi(
      "Yedek yükleme yöntemi belirtilmelidir."
    );
  }

  let yedek;

  try {
    yedek = await yedegiDogrula(metin);
  } catch (hata) {
    if (
      hata instanceof DepoHatasi ||
      hata?.name === "QuotaExceededError"
    ) {
      throw depoHatasi(hata);
    }

    throw new DepoHatasi(
      "Yedek dosyası doğrulanamadı. Dosya içeriğini kontrol edin."
    );
  }

  const resimEslemesi = new Map();

  for (const resim of yedek.resimler) {
    resimEslemesi.set(
      resim.id,
      uzerineYaz ? resim.id : yeniKimlik()
    );
  }

  return islem(
    VERI_DEPOLARI,
    "readwrite",
    async ({ items, resimler, favoriler }) => {
      if (uzerineYaz) {
        await Promise.all([
          idbIstegi(items.clear()),
          idbIstegi(resimler.clear()),
          idbIstegi(favoriler.clear()),
        ]);
      }

      for (const resim of yedek.resimler) {
        await idbIstegi(
          resimler.add({
            id: resimEslemesi.get(resim.id),
            blob: resim.blob,
          })
        );
      }

      const kiyafetEslemesi = new Map();

      for (const item of yedek.items) {
        const kayit = yedekKiyafeti(item);

        kayit.resim = item.resim
          ? resimEslemesi.get(item.resim)
          : "";

        if (!uzerineYaz) {
          delete kayit.id;
        }

        const yeniId = await idbIstegi(items.add(kayit));

        kiyafetEslemesi.set(item.id, yeniId);
      }

      for (const favori of yedek.favoriler) {
        const kayit = yedekFavorisi(favori);

        kayit.item_ids = favori.item_ids.map((id) =>
          kiyafetEslemesi.get(id)
        );

        if (!uzerineYaz) {
          delete kayit.id;
        }

        await idbIstegi(favoriler.add(kayit));
      }

      return {
        kiyafet: yedek.items.length,
        favori: yedek.favoriler.length,
      };
    }
  );
}

export async function kaliciDepolamaIste() {
  try {
    const storage = globalThis.navigator?.storage;

    if (typeof storage?.persist !== "function") {
      return false;
    }

    return Boolean(await storage.persist());
  } catch {
    return false;
  }
}
