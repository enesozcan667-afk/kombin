import {
  MEVSIM_ADLARI,
  sadelestir,
  formatG,
  formatF,
  toplam,
  hassasToplam,
  pythonRepr,
  strip
} from "./sabitler.js";

import { harmony } from "./renk.js";
import { profile } from "./kumas.js";

const AGIRLIKLAR = {
  renk: 0.35,
  termal: 0.30,
  resmiyet: 0.20,
  mevsim: 0.10,
  pratiklik: 0.05
};

const KATEGORI_AGIRLIKLARI = {
  ust: 1.0,
  alt: 0.7,
  elbise: 1.3,
  dis: 1.6,
  ayakkabi: 0.3,
  aksesuar: 0.0
};

const RESMIYET_ARALIKLARI = {
  gunluk: [1, 3],
  is: [3, 5],
  spor: [1, 2],
  ozel: [4, 5]
};

const ORTAM_ADLARI = {
  gunluk: "Günlük kullanım",
  is: "İş ortamı",
  spor: "Spor",
  ozel: "Özel davet"
};

const ANA_KATEGORILER = new Set(["ust", "alt", "elbise"]);
const BACAK_KATEGORILERI = new Set(["alt", "elbise"]);

const SICAKLIK_KONTROL_KATEGORILERI = new Set([
  "ust", "alt", "elbise", "dis"
]);

const SICAK_HAVA_ESIGI = 24.0;
const SOGUK_HAVA_ESIGI = 10.0;
const TERMAL_TOLERANS = 1.2;
const DIS_GIYIM_EKSIK_CARPANI = 0.4;
const AYAKKABI_CEZASI = 8.0;
const ETIKETSIZ_MEVSIM_PUANI = 0.7;

const BACAK_KORUMA_ESIGI = 15.0;
const BACAK_ISI_ARTISI = 0.025;

const ACIKLIK_KATSAYILARI = {
  mini: 0.25,
  sort: 0.35,
  bermuda: 0.45,
  etek: 0.65,
  kapri: 0.75
};

const SICAK_PARCA_UST_SINIRI = 1.60;
const SICAK_PARCA_ALT_SINIRI = 0.60;

const ZIT_MEVSIMLER = {
  yaz: "kis",
  kis: "yaz"
};

const ZIT_MEVSIM_PUANI = -0.25;
const MEVSIM_ORTALAMA_AGIRLIGI = 0.60;
const MEVSIM_EN_KOTU_AGIRLIGI = 0.40;

function clamp(value) {
  return Math.max(0.0, Math.min(1.0, Number(value)));
}

function validateOrtam(ortam) {
  if (!Object.hasOwn(RESMIYET_ARALIKLARI, ortam)) {
    throw new Error(`Geçersiz ortam: ${pythonRepr(ortam)}`);
  }
}

function fmean(values) {
  return hassasToplam(values) / values.length;
}

function pstdev(values) {
  const n = values.length;

  if (n <= 1) return 0;

  if (values.every(Number.isSafeInteger)) {
    const sum = hassasToplam(values);
    const sumSquares = hassasToplam(values.map(value => value * value));
    const numerator = n * sumSquares - sum * sum;

    return Math.sqrt(Math.max(0, numerator)) / n;
  }

  const mean = fmean(values);
  const differences = values.map(value => value - mean);
  const squared = hassasToplam(differences.map(value => value * value));
  const correction = hassasToplam(differences);

  return Math.sqrt(
    Math.max(0, (squared - correction * correction / n) / n)
  );
}

export function mevsimFromTemp(tempC) {
  if (tempC >= 24) return "yaz";
  if (tempC >= 15) return "ilkbahar";
  if (tempC >= 8) return "sonbahar";
  return "kis";
}

function thermalTarget(tempC) {
  const temperature = Math.max(0.0, Math.min(30.0, Number(tempC)));
  return 3.2 - (3.2 - 0.9) * temperature / 30.0;
}

function thermalContribution(item, fabricProfile) {
  if (!Object.hasOwn(KATEGORI_AGIRLIKLARI, item.kategori)) {
    throw new Error(pythonRepr(item.kategori));
  }

  return Number(fabricProfile.sicaklik) * KATEGORI_AGIRLIKLARI[item.kategori];
}

function coverageFactor(item) {
  if (!BACAK_KATEGORILERI.has(item.kategori)) return 1.0;

  const subtype = sadelestir(item.alt_tur || "");

  if (
    subtype.includes("uzun") ||
    subtype.includes("maksi") ||
    subtype.includes("maxi")
  ) {
    return 1.0;
  }

  let factor = 1.0;

  for (const [hint, value] of Object.entries(ACIKLIK_KATSAYILARI)) {
    if (subtype.includes(hint)) {
      factor = Math.min(factor, value);
    }
  }

  return factor;
}

function minimumLegWarmth(tempC) {
  const temperature = Math.max(0.0, Number(tempC));

  return Math.max(
    0.0,
    (BACAK_KORUMA_ESIGI - temperature) * BACAK_ISI_ARTISI
  );
}

function maximumItemWarmth(tempC) {
  const progress = clamp(
    (tempC - SICAK_HAVA_ESIGI) / (30.0 - SICAK_HAVA_ESIGI)
  );

  return (
    SICAK_PARCA_UST_SINIRI -
    (SICAK_PARCA_UST_SINIRI - SICAK_PARCA_ALT_SINIRI) * progress
  );
}

function itemThermalFactor(item, fabricProfile, tempC) {
  const contribution = thermalContribution(item, fabricProfile);

  if (
    tempC < BACAK_KORUMA_ESIGI &&
    BACAK_KATEGORILERI.has(item.kategori)
  ) {
    const minimum = minimumLegWarmth(tempC);

    const legWarmth =
      Number(fabricProfile.sicaklik) *
      KATEGORI_AGIRLIKLARI.alt *
      coverageFactor(item);

    if (minimum > 0.0 && legWarmth < minimum) {
      const factor = clamp(legWarmth / minimum);

      return [
        factor,
        `«${item.ad}» ${formatG(tempC)} °C için bacakları yeterince sıcak tutmaz`
      ];
    }
  }

  if (
    tempC > SICAK_HAVA_ESIGI &&
    SICAKLIK_KONTROL_KATEGORILERI.has(item.kategori)
  ) {
    const maximum = maximumItemWarmth(tempC);

    if (contribution > maximum) {
      const factor = clamp(maximum / contribution);

      return [
        factor,
        `«${item.ad}» ${formatG(tempC)} °C için fazla sıcak tutar`
      ];
    }
  }

  return [1.0, ""];
}

function seasonFit(item, season) {
  if (!item.mevsimler?.length) {
    return ETIKETSIZ_MEVSIM_PUANI;
  }

  if (item.mevsimler.includes(season)) return 1.0;

  const opposite = ZIT_MEVSIMLER[season];

  if (opposite !== undefined && item.mevsimler.includes(opposite)) {
    return ZIT_MEVSIM_PUANI;
  }

  return 0.0;
}

function formalityDistance(value, ortam) {
  const [lower, upper] = RESMIYET_ARALIKLARI[ortam];

  if (value < lower) return lower - value;
  if (value > upper) return value - upper;

  return 0.0;
}

function formalityScore(items, ortam) {
  const values = items.map(item => Number(item.resmiyet ?? 2));
  const [lower, upper] = RESMIYET_ARALIKLARI[ortam];

  const distances = values.map(value => formalityDistance(value, ortam));

  const meanDistance = fmean(distances);
  const deviation = pstdev(values);

  const score = clamp(
    1.0 - 0.25 * meanDistance - 0.20 * deviation
  );

  let reason;

  if (meanDistance === 0.0) {
    reason =
      `${ORTAM_ADLARI[ortam]} için parçalar ${lower}–${upper} ` +
      `resmiyet aralığında ve standart sapma ${formatF(deviation, 2)}.`;
  } else {
    reason =
      `${ORTAM_ADLARI[ortam]} için hedeflenen ${lower}–${upper} ` +
      `aralığından ortalama uzaklık ${formatF(meanDistance, 2)}, ` +
      `parçalar arasındaki standart sapma ${formatF(deviation, 2)}.`;
  }

  return [score, reason];
}

function thermalScore(items, profiles, tempC) {
  const target = thermalTarget(tempC);

  const total = toplam(
    items.map((item, index) => thermalContribution(item, profiles[index]))
  );

  let score = Math.max(
    0.0,
    1.0 - Math.abs(total - target) / TERMAL_TOLERANS
  );

  const details = [
    `${formatG(tempC)} °C için toplam ısı katkısı ${formatF(total, 2)}, ` +
    `hedef ${formatF(target, 2)}`
  ];

  if (tempC >= SICAK_HAVA_ESIGI) {
    const mainProfiles = profiles.filter(
      (_, index) => ANA_KATEGORILER.has(items[index].kategori)
    );

    if (mainProfiles.length) {
      const breathability = fmean(
        mainProfiles.map(fabricProfile => Number(fabricProfile.nefes))
      );

      const moisture = fmean(
        mainProfiles.map(fabricProfile => Number(fabricProfile.nem))
      );

      score =
        0.60 * score +
        0.25 * breathability +
        0.15 * moisture;

      details.push(
        `nefes alabilirlik %${formatF(breathability * 100, 0)} ` +
        `ve nem yönetimi %${formatF(moisture * 100, 0)} olarak ` +
        "değerlendirildi"
      );
    }
  }

  const hasOuterwear = items.some(item => item.kategori === "dis");

  if (tempC < SOGUK_HAVA_ESIGI && !hasOuterwear) {
    score *= DIS_GIYIM_EKSIK_CARPANI;

    details.push(
      "soğuk havada dış giyim bulunmadığı için termal puan %60 azaltıldı"
    );
  }

  let weakestFactor = 1.0;

  for (let i = 0; i < items.length; i++) {
    const [factor, reason] = itemThermalFactor(
      items[i],
      profiles[i],
      tempC
    );

    if (factor < 1.0) {
      weakestFactor = Math.min(weakestFactor, factor);
      details.push(reason);
    }
  }

  if (weakestFactor < 1.0) {
    score *= weakestFactor;

    details.push(
      "en zayıf parçanın etkisiyle termal puan " +
      `%${formatF((1.0 - weakestFactor) * 100, 0)} azaltıldı`
    );
  }

  return [clamp(score), details.join(", ") + "."];
}

function seasonScore(items, tempC) {
  const season = mevsimFromTemp(tempC);
  const fits = items.map(item => seasonFit(item, season));

  const minimum = Math.min(...fits);
  const maximum = Math.max(...fits);

  const score =
    MEVSIM_ORTALAMA_AGIRLIGI * fmean(fits) +
    MEVSIM_EN_KOTU_AGIRLIGI * minimum;

  const matching = items.filter(
    item => item.mevsimler?.length && item.mevsimler.includes(season)
  ).length;

  const untagged = items.filter(item => !item.mevsimler?.length).length;
  const mismatching = items.length - matching - untagged;

  const oppositeItems = [];

  for (let i = 0; i < items.length; i++) {
    if (fits[i] < 0.0) {
      oppositeItems.push(`«${items[i].ad}»`);
    }
  }

  let reason =
    `${MEVSIM_ADLARI[season]} mevsimine uygun ` +
    `${matching} parça, uygun olmayan ${mismatching} parça ve ` +
    `0,70 puanla değerlendirilen ${untagged} etiketsiz parça var.`;

  if (oppositeItems.length) {
    reason +=
      ` ${oppositeItems.join(", ")} için zıt mevsim ` +
      "cezası uygulandı.";
  }

  if (minimum < maximum) {
    reason +=
      " Mevsim puanında ortalamanın ağırlığı %60, " +
      "en düşük parça puanının ağırlığı %40.";
  }

  return [clamp(score), reason];
}

function practicalityScore(profiles, ortam) {
  const stretch = fmean(
    profiles.map(fabricProfile => Number(fabricProfile.esneme))
  );

  let score;
  let reason;

  if (ortam === "spor") {
    score = stretch;

    reason =
      "Spor için parçaların ortalama esneme oranı " +
      `%${formatF(stretch * 100, 0)}.`;
  } else if (ortam === "is" || ortam === "ozel") {
    const wrinkle = fmean(
      profiles.map(fabricProfile => Number(fabricProfile.kirisma))
    );

    score = 1.0 - wrinkle;

    reason =
      `${ORTAM_ADLARI[ortam]} için ortalama kırışma eğilimi ` +
      `%${formatF(wrinkle * 100, 0)} olarak hesaplandı.`;
  } else {
    score = 0.70 + 0.30 * stretch;

    reason =
      "Günlük kullanımda temel rahatlık puanına " +
      `%${formatF(stretch * 100, 0)} ortalama esnemenin katkısı eklendi.`;
  }

  return [clamp(score), reason];
}

export function itemFit(item, tempC, ortam) {
  validateOrtam(ortam);

  const fabricProfile = profile(item);
  const contribution = thermalContribution(item, fabricProfile);
  const target = thermalTarget(tempC);

  let thermal = clamp(
    1.0 - Math.abs(contribution - target) / target
  );

  if (tempC >= SICAK_HAVA_ESIGI && ANA_KATEGORILER.has(item.kategori)) {
    thermal = clamp(
      0.60 * thermal +
      0.25 * Number(fabricProfile.nefes) +
      0.15 * Number(fabricProfile.nem)
    );
  }

  const [thermalFactor] = itemThermalFactor(item, fabricProfile, tempC);

  thermal *= thermalFactor;

  const season = seasonFit(item, mevsimFromTemp(tempC));

  const formality = clamp(
    1.0 - 0.25 * formalityDistance(item.resmiyet ?? 2, ortam)
  );

  return clamp((thermal + season + formality) / 3.0);
}

export function scoreOutfit(parcalar, tempC, ortam) {
  validateOrtam(ortam);

  const items = parcalar;

  if (!items.length) {
    return {
      toplam: 0.0,
      bilesenler: Object.fromEntries(
        Object.keys(AGIRLIKLAR).map(key => [key, 0.0])
      ),
      gerekceler: [
        "Renk uyumu için değerlendirilecek parça bulunmuyor.",
        "Termal uygunluk için değerlendirilecek parça bulunmuyor.",
        "Resmiyet için değerlendirilecek parça bulunmuyor.",
        "Mevsim uygunluğu için değerlendirilecek parça bulunmuyor.",
        "Pratiklik için değerlendirilecek parça bulunmuyor."
      ],
      notlar: ["Kombin boş."]
    };
  }

  const profiles = items.map(profile);
  const notes = [];

  for (let i = 0; i < items.length; i++) {
    if (profiles[i].tahmini) {
      notes.push(
        `«${items[i].ad}» için kumaş bilgisi girilmedi, tahmini değer kullanıldı`
      );
    }
  }

  const colors = [];

  for (const item of items) {
    const renk = item.renk === undefined ? "#808080" : item.renk;

    if (renk) colors.push(renk);
    if (item.renk2) colors.push(item.renk2);
  }

  let [colorScore, colorReasons] = harmony(colors);

  const colorDetails = colorReasons
    .map(reason => strip(reason))
    .filter(reason => reason.length > 0)
    .map(reason => reason.replace(/\.+$/, ""));

  let colorReason;

  if (colorDetails.length) {
    colorReason = colorDetails[0];

    for (const detail of colorDetails.slice(1)) {
      colorReason +=
        " ve " +
        detail.slice(0, 1).toLowerCase() +
        detail.slice(1);
    }

    colorReason += ".";
  } else {
    colorReason = "Renk uyumu değerlendirildi.";
  }

  const patternedCount = items.filter(
    item => item.kategori !== "ayakkabi" &&
      (item.desen === undefined ? "duz" : item.desen) !== "duz"
  ).length;

  if (patternedCount >= 2) {
    colorScore *= 0.8;

    colorReason +=
      " İki desenli parça bir arada; biri düz olsa daha dengeli olur.";
  }

  const [thermalValue, thermalReason] = thermalScore(
    items,
    profiles,
    tempC
  );

  const [formalityValue, formalityReason] = formalityScore(items, ortam);

  const [seasonValue, seasonReason] = seasonScore(items, tempC);

  const [practicalityValue, practicalityReason] = practicalityScore(
    profiles,
    ortam
  );

  const components = {
    renk: clamp(colorScore),
    termal: thermalValue,
    resmiyet: formalityValue,
    mevsim: seasonValue,
    pratiklik: practicalityValue
  };

  let total = 100.0 * toplam(
    Object.entries(components).map(
      ([key, value]) => AGIRLIKLAR[key] * value
    )
  );

  if (!items.some(item => item.kategori === "ayakkabi")) {
    total -= AYAKKABI_CEZASI;

    notes.push(
      "Ayakkabı bulunmadığı için toplam puandan 8 puan düşüldü."
    );
  }

  total = Math.max(0.0, Math.min(100.0, total));

  return {
    toplam: total,
    bilesenler: components,
    gerekceler: [
      colorReason,
      thermalReason,
      formalityReason,
      seasonReason,
      practicalityReason
    ],
    notlar: notes
  };
}
