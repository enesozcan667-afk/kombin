import { sadelestir, formatG, toplam, pythonRepr } from "./sabitler.js";

export const MALZEMELER = {
  pamuk: {
    sicaklik: 0.40,
    nefes: 0.90,
    nem: 0.85,
    esneme: 0.20,
    kirisma: 0.75
  },
  polyester: {
    sicaklik: 0.45,
    nefes: 0.35,
    nem: 0.05,
    esneme: 0.30,
    kirisma: 0.10
  },
  yun: {
    sicaklik: 0.90,
    nefes: 0.75,
    nem: 0.90,
    esneme: 0.50,
    kirisma: 0.25
  },
  keten: {
    sicaklik: 0.15,
    nefes: 0.98,
    nem: 0.90,
    esneme: 0.05,
    kirisma: 0.98
  },
  viskon: {
    sicaklik: 0.30,
    nefes: 0.85,
    nem: 0.90,
    esneme: 0.20,
    kirisma: 0.85
  },
  elastan: {
    sicaklik: 0.25,
    nefes: 0.25,
    nem: 0.05,
    esneme: 1.00,
    kirisma: 0.05
  },
  naylon: {
    sicaklik: 0.40,
    nefes: 0.30,
    nem: 0.15,
    esneme: 0.45,
    kirisma: 0.15
  },
  ipek: {
    sicaklik: 0.45,
    nefes: 0.80,
    nem: 0.75,
    esneme: 0.25,
    kirisma: 0.55
  },
  akrilik: {
    sicaklik: 0.80,
    nefes: 0.35,
    nem: 0.10,
    esneme: 0.35,
    kirisma: 0.15
  },
  kasmir: {
    sicaklik: 0.98,
    nefes: 0.80,
    nem: 0.85,
    esneme: 0.45,
    kirisma: 0.25
  },
  deri: {
    sicaklik: 0.70,
    nefes: 0.35,
    nem: 0.40,
    esneme: 0.15,
    kirisma: 0.20
  },
  modal: {
    sicaklik: 0.30,
    nefes: 0.90,
    nem: 0.95,
    esneme: 0.30,
    kirisma: 0.40
  },
  lyocell: {
    sicaklik: 0.30,
    nefes: 0.93,
    nem: 0.95,
    esneme: 0.25,
    kirisma: 0.45
  }
};

export const MALZEME_ADLARI = {
  pamuk: "Pamuk",
  polyester: "Polyester",
  yun: "Yün",
  keten: "Keten",
  viskon: "Viskon",
  elastan: "Elastan",
  naylon: "Naylon",
  ipek: "İpek",
  akrilik: "Akrilik",
  kasmir: "Kaşmir",
  deri: "Deri",
  modal: "Modal",
  lyocell: "Lyocell"
};

const OZELLIKLER = ["sicaklik", "nefes", "nem", "esneme", "kirisma"];

const ES_ADLAR = {
  pamuk: ["pamuk", "cotton", "coton", "co"],
  polyester: ["polyester", "pes", "pet", "pl"],
  yun: ["yun", "wool", "wo", "merino"],
  keten: ["keten", "linen", "li"],
  viskon: ["viskon", "viscose", "rayon", "cv", "vizkon"],
  elastan: ["elastan", "elastane", "spandex", "lycra", "ea", "el"],
  naylon: ["naylon", "nylon", "polyamide", "polyamid", "pa"],
  ipek: ["ipek", "silk", "se"],
  akrilik: ["akrilik", "acrylic", "pc"],
  kasmir: ["kasmir", "cashmere"],
  deri: ["deri", "leather"],
  modal: ["modal", "md"],
  lyocell: ["lyocell", "tencel", "ly", "clv"]
};

const AD_DIZINI = new Map();

for (const [malzeme, esAdlar] of Object.entries(ES_ADLAR)) {
  for (const esAd of esAdlar) {
    AD_DIZINI.set(esAd, malzeme);
  }
}

export function normalizeName(ad) {
  if (typeof ad !== "string") return null;
  return AD_DIZINI.get(sadelestir(ad)) ?? null;
}

function malzemeMetni(deger) {
  return typeof deger === "string" ? deger : pythonRepr(deger);
}

function gecerliYuzde(deger) {
  return Number.isFinite(deger) || typeof deger === "boolean";
}

export function validate(parts) {
  if (!parts?.length) return [];

  const hatalar = [];
  const gorulenler = new Set();
  let toplamYuzde = 0;
  let toplamGecerli = true;

  for (const part of parts) {
    const malzeme = normalizeName(part.material);

    if (malzeme === null) {
      hatalar.push(`Bilinmeyen malzeme: ${malzemeMetni(part.material)}.`);
    } else if (gorulenler.has(malzeme)) {
      hatalar.push(`${MALZEME_ADLARI[malzeme]} birden fazla kez girilmiş.`);
    } else {
      gorulenler.add(malzeme);
    }

    const ad = MALZEME_ADLARI[malzeme] ?? malzemeMetni(part.material);

    if (!gecerliYuzde(part.percent)) {
      hatalar.push(`${ad} için geçerli bir yüzde girilmelidir.`);
      toplamGecerli = false;
      continue;
    }

    if (part.percent <= 0) {
      hatalar.push(`${ad} yüzdesi sıfırdan büyük olmalıdır.`);
    }

    toplamYuzde += Number(part.percent);
  }

  if (toplamGecerli && !(99 <= toplamYuzde && toplamYuzde <= 101)) {
    hatalar.push(
      `Kumaş yüzdelerinin toplamı %100 ±1 olmalıdır. Mevcut toplam %${formatG(toplamYuzde)}.`
    );
  }

  return hatalar;
}

const SAYI = String.raw`[+-]?\p{Nd}+(?:[.,]\p{Nd}+)?`;
const AD = String.raw`[\p{L}\p{Nl}\p{No}]+`;
const BOSLUK = String.raw`[\p{White_Space}\u001c-\u001f]*`;

const ETIKET = new RegExp(
  `(?:` +
    `(?:%${BOSLUK}(?<once_yuzde>${SAYI})|(?<once_sayi>${SAYI})${BOSLUK}%)` +
    `${BOSLUK}(?<sonra_ad>${AD})` +
    `|` +
    `(?<once_ad>${AD})${BOSLUK}` +
    `(?:%${BOSLUK}(?<sonra_yuzde>${SAYI})|(?<sonra_sayi>${SAYI})${BOSLUK}%)` +
  `)`,
  "gu"
);

function ondalikSayi(metin) {
  const ascii = metin.replace(/\p{Nd}/gu, karakter => {
    const kod = karakter.codePointAt(0);
    if (kod >= 48 && kod <= 57) return karakter;

    let baslangic = kod;

    while (
      baslangic > 0 &&
      /\p{Nd}/u.test(String.fromCodePoint(baslangic - 1))
    ) {
      baslangic--;
    }

    return String((kod - baslangic) % 10);
  });

  return Number(ascii.replace(",", "."));
}

export function parseLabel(metin) {
  if (!metin) return [];

  const oranlar = new Map();

  for (const eslesme of metin.matchAll(ETIKET)) {
    const grup = eslesme.groups;
    const ad = grup.sonra_ad || grup.once_ad;
    const malzeme = normalizeName(ad);

    if (malzeme === null) continue;

    const sayi =
      grup.once_yuzde ||
      grup.once_sayi ||
      grup.sonra_yuzde ||
      grup.sonra_sayi;

    const yuzde = ondalikSayi(sayi);
    oranlar.set(malzeme, (oranlar.get(malzeme) ?? 0) + yuzde);
  }

  return Array.from(oranlar, ([material, percent]) => ({
    material,
    percent
  }));
}

function karisim(agirliklar) {
  const girdiler = agirliklar instanceof Map
    ? Array.from(agirliklar)
    : Object.entries(agirliklar);

  const agirlikToplami = toplam(girdiler.map(([, agirlik]) => agirlik));
  const sonuc = {};

  for (const ozellik of OZELLIKLER) {
    sonuc[ozellik] = toplam(
      girdiler.map(
        ([malzeme, agirlik]) => MALZEMELER[malzeme][ozellik] * agirlik
      )
    ) / agirlikToplami;
  }

  return sonuc;
}

function tahminiProfil(item) {
  const altTur = sadelestir(item.alt_tur || "");
  let sonuc;

  if (item.kategori === "ust") {
    sonuc = { ...MALZEMELER.pamuk };
  } else if (item.kategori === "alt") {
    sonuc = {
      ...MALZEMELER.pamuk,
      sicaklik: 0.55,
      nefes: 0.70,
      esneme: 0.20,
      kirisma: 0.50
    };
  } else if (item.kategori === "elbise") {
    sonuc = karisim({ viskon: 60, pamuk: 40 });
  } else if (item.kategori === "dis") {
    sonuc = karisim({ polyester: 60, yun: 40 });
  } else if (item.kategori === "ayakkabi") {
    sonuc = { ...MALZEMELER.deri };
  } else {
    sonuc = Object.fromEntries(OZELLIKLER.map(ozellik => [ozellik, 0.50]));
  }

  if (altTur.includes("keten")) {
    sonuc = { ...MALZEMELER.keten };
  }

  if (["mont", "kaban", "puf"].some(kelime => altTur.includes(kelime))) {
    sonuc.sicaklik = Math.max(sonuc.sicaklik, 0.90);
  } else if (["kazak", "triko", "yun"].some(kelime => altTur.includes(kelime))) {
    sonuc = karisim({ yun: 80, pamuk: 20 });
  } else if (
    ["sort", "atlet", "tisort", "ti-sort", "ti sort"]
      .some(kelime => altTur.includes(kelime))
  ) {
    sonuc.sicaklik = Math.max(0, sonuc.sicaklik - 0.20);
    sonuc.nefes = Math.min(1, sonuc.nefes + 0.10);
  }

  return sonuc;
}

export function profile(item) {
  const agirliklar = new Map();

  for (const part of item.kumas ?? []) {
    const malzeme = normalizeName(part.material);

    if (
      malzeme !== null &&
      gecerliYuzde(part.percent) &&
      part.percent > 0
    ) {
      agirliklar.set(
        malzeme,
        (agirliklar.get(malzeme) ?? 0) + Number(part.percent)
      );
    }
  }

  const tahmini = agirliklar.size === 0;
  const sonuc = tahmini ? tahminiProfil(item) : karisim(agirliklar);

  if (item.kategori === "dis") {
    sonuc.sicaklik = Math.min(1, sonuc.sicaklik + 0.20);
  }

  return { ...sonuc, tahmini };
}

export function describe(parts) {
  if (!parts?.length) return "kumaş bilgisi yok";

  const aciklamalar = [];

  for (const part of parts) {
    const malzeme = normalizeName(part.material);
    const ad = MALZEME_ADLARI[malzeme] ?? malzemeMetni(part.material);

    aciklamalar.push(`%${formatG(Number(part.percent))} ${ad}`);
  }

  return aciklamalar.join(", ");
}
