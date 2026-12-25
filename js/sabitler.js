export const KATEGORILER = [
  "ust", "alt", "elbise", "dis", "ayakkabi", "aksesuar"
];

export const KATEGORI_ADLARI = {
  ust: "Üst",
  alt: "Alt",
  elbise: "Elbise",
  dis: "Dış giyim",
  ayakkabi: "Ayakkabı",
  aksesuar: "Aksesuar"
};

export const MEVSIMLER = ["ilkbahar", "yaz", "sonbahar", "kis"];

export const MEVSIM_ADLARI = {
  ilkbahar: "İlkbahar",
  yaz: "Yaz",
  sonbahar: "Sonbahar",
  kis: "Kış"
};

export const ORTAMLAR = {
  gunluk: "Günlük",
  is: "İş",
  spor: "Spor",
  ozel: "Özel davet"
};

export const DESENLER = {
  duz: "Düz",
  cizgili: "Çizgili",
  ekose: "Ekose",
  cicekli: "Çiçekli",
  puantiyeli: "Puantiyeli",
  baskili: "Baskılı/grafik",
  desenli: "Diğer desen"
};

export const STILLER = {
  klasik: "Klasik",
  smart_casual: "Smart casual",
  gunluk: "Günlük",
  sokak: "Sokak",
  spor: "Spor",
  bohem: "Bohem",
  minimal: "Minimal"
};

export const RESMIYET_ADLARI = {
  1: "Spor",
  2: "Rahat",
  3: "Orta",
  4: "Şık",
  5: "Resmî"
};

export function capitalize(metin) {
  if (!metin) return "";
  const ilk = String.fromCodePoint(metin.codePointAt(0));
  return ilk.toLocaleUpperCase("tr") + metin.slice(ilk.length).toLowerCase();
}

export function strip(metin) {
  return metin.replace(
    /^[\p{White_Space}\u001c-\u001f]+|[\p{White_Space}\u001c-\u001f]+$/gu,
    ""
  );
}

function combining(karakter) {
  if (!/\p{M}/u.test(karakter)) return false;
  const yuksek = "\u0345";
  const dusuk = "\u0334";
  return (
    (yuksek + karakter).normalize("NFD") !== yuksek + karakter ||
    (karakter + dusuk).normalize("NFD") !== karakter + dusuk
  );
}

export function sadelestir(metin) {
  const katlanmis = strip(metin)
    .toLowerCase()
    .replace(/[ßẞ]/gu, "ss")
    .replace(/ς/gu, "σ")
    .replace(/\u0345/gu, "ι")
    .replace(/ı/gu, "i")
    .normalize("NFKD");

  let sonuc = "";
  for (const karakter of katlanmis) {
    if (!combining(karakter)) sonuc += karakter;
  }
  return sonuc;
}

export function toplam(degerler) {
  let ana = 0;
  let duzeltme = 0;

  for (const deger of degerler) {
    const yeni = ana + deger;
    if (Math.abs(ana) >= Math.abs(deger)) {
      duzeltme += (ana - yeni) + deger;
    } else {
      duzeltme += (deger - yeni) + ana;
    }
    ana = yeni;
  }

  return duzeltme && Number.isFinite(duzeltme)
    ? ana + duzeltme
    : ana;
}

export function hassasToplam(degerler) {
  const parcalar = [];

  for (let x of degerler) {
    let i = 0;

    for (let j = 0; j < parcalar.length; j++) {
      let y = parcalar[j];

      if (Math.abs(x) < Math.abs(y)) {
        [x, y] = [y, x];
      }

      const yuksek = x + y;
      const dusuk = y - (yuksek - x);

      if (dusuk !== 0) parcalar[i++] = dusuk;
      x = yuksek;
    }

    parcalar.length = i;
    if (x !== 0) parcalar.push(x);
  }

  let n = parcalar.length;
  if (!n) return 0;

  let yuksek = parcalar[--n];
  let dusuk = 0;

  while (n > 0) {
    const x = yuksek;
    const y = parcalar[--n];
    yuksek = x + y;
    dusuk = y - (yuksek - x);
    if (dusuk !== 0) break;
  }

  if (
    n > 0 &&
    ((dusuk < 0 && parcalar[n - 1] < 0) ||
      (dusuk > 0 && parcalar[n - 1] > 0))
  ) {
    const y = dusuk * 2;
    const x = yuksek + y;
    if (y === x - yuksek) yuksek = x;
  }

  return yuksek;
}

const BITS = new DataView(new ArrayBuffer(8));
const ON_KUVVETLERI = [1n];

function onKuvveti(n) {
  while (ON_KUVVETLERI.length <= n) {
    ON_KUVVETLERI.push(ON_KUVVETLERI.at(-1) * 10n);
  }
  return ON_KUVVETLERI[n];
}

function kesir(x) {
  BITS.setFloat64(0, x, false);
  const bits = BITS.getBigUint64(0, false);
  const us = Number((bits >> 52n) & 2047n);
  const mantis = bits & ((1n << 52n) - 1n);
  const pay = us === 0 ? mantis : mantis | (1n << 52n);
  const kaydirma = (us === 0 ? 1 : us) - 1075;

  return kaydirma >= 0
    ? [pay << BigInt(kaydirma), 1n]
    : [pay, 1n << BigInt(-kaydirma)];
}

function ciftYuvarla(pay, payda) {
  const bolum = pay / payda;
  const ikiKalan = (pay % payda) * 2n;

  if (
    ikiKalan > payda ||
    (ikiKalan === payda && (bolum & 1n) === 1n)
  ) {
    return bolum + 1n;
  }

  return bolum;
}

function olcekliYuvarla(x, basamak) {
  let [pay, payda] = kesir(x);

  if (basamak >= 0) {
    pay *= onKuvveti(basamak);
  } else {
    payda *= onKuvveti(-basamak);
  }

  return ciftYuvarla(pay, payda);
}

function isaret(x) {
  return x < 0 || Object.is(x, -0) ? "-" : "";
}

function ozelSayi(x) {
  if (Number.isNaN(x)) return "nan";
  return x < 0 ? "-inf" : "inf";
}

export function formatF(x, basamak = 2) {
  if (!Number.isFinite(x)) return ozelSayi(x);

  const onEk = isaret(x);
  const mutlak = Math.abs(x);

  if (basamak === 0 && mutlak < 2 ** 52) {
    const taban = Math.floor(mutlak);
    const fark = mutlak - taban;
    const sonuc = fark > 0.5 || (fark === 0.5 && taban % 2 === 1)
      ? taban + 1
      : taban;

    return onEk + String(sonuc);
  }

  let rakamlar = olcekliYuvarla(mutlak, basamak).toString();

  if (basamak === 0) return onEk + rakamlar;

  rakamlar = rakamlar.padStart(basamak + 1, "0");

  return (
    onEk +
    rakamlar.slice(0, -basamak) +
    "." +
    rakamlar.slice(-basamak)
  );
}

export function formatG(x) {
  if (!Number.isFinite(x)) return ozelSayi(x);

  const onEk = isaret(x);
  const mutlak = Math.abs(x);

  if (mutlak === 0) return onEk + "0";

  if (Number.isInteger(mutlak) && mutlak < 1000000) {
    return onEk + String(mutlak);
  }

  let us = Number(mutlak.toExponential().split("e")[1]);
  let rakamlar = olcekliYuvarla(mutlak, 5 - us).toString();

  if (rakamlar.length > 6) {
    us++;
    rakamlar = rakamlar.slice(0, 6);
  }

  rakamlar = rakamlar.padStart(6, "0");

  if (us < -4 || us >= 6) {
    const kalan = rakamlar.slice(1).replace(/0+$/, "");
    const mantis = rakamlar[0] + (kalan ? "." + kalan : "");
    const usMetni = Math.abs(us).toString().padStart(2, "0");

    return onEk + mantis + "e" + (us < 0 ? "-" : "+") + usMetni;
  }

  const nokta = us + 1;
  let sonuc;

  if (nokta <= 0) {
    sonuc = "0." + "0".repeat(-nokta) + rakamlar;
  } else if (nokta >= rakamlar.length) {
    sonuc = rakamlar + "0".repeat(nokta - rakamlar.length);
  } else {
    sonuc = rakamlar.slice(0, nokta) + "." + rakamlar.slice(nokta);
  }

  if (sonuc.includes(".")) {
    sonuc = sonuc.replace(/0+$/, "").replace(/\.$/, "");
  }

  return onEk + sonuc;
}

export function pythonRepr(deger) {
  if (deger === null || deger === undefined) return "None";
  if (deger === true) return "True";
  if (deger === false) return "False";
  if (typeof deger !== "string") return String(deger);

  const tirnak = deger.includes("'") && !deger.includes('"') ? '"' : "'";
  let sonuc = tirnak;

  for (const karakter of deger) {
    if (karakter === tirnak || karakter === "\\") {
      sonuc += "\\" + karakter;
    } else if (karakter === "\n") {
      sonuc += "\\n";
    } else if (karakter === "\r") {
      sonuc += "\\r";
    } else if (karakter === "\t") {
      sonuc += "\\t";
    } else if (karakter !== " " && /[\p{C}\p{Z}]/u.test(karakter)) {
      const kod = karakter.codePointAt(0);
      const uzunluk = kod <= 255 ? 2 : kod <= 65535 ? 4 : 8;
      const ek = uzunluk === 2 ? "\\x" : uzunluk === 4 ? "\\u" : "\\U";
      sonuc += ek + kod.toString(16).padStart(uzunluk, "0");
    } else {
      sonuc += karakter;
    }
  }

  return sonuc + tirnak;
}
