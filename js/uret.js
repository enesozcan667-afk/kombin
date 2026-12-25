import { itemFit, scoreOutfit } from "./puan.js";

const KATEGORI_LIMITI = 8;

const KATEGORILER = [
  "ust",
  "alt",
  "elbise",
  "dis",
  "ayakkabi"
];

const EKSIK_KATEGORI_MESAJI =
  "Kombin için en az bir üst ve bir alt ya da bir elbise ekleyin.";

const AYAKKABI_MESAJI =
  "Ayakkabı bulunamadı. Kombinler ayakkabısız oluşturuldu " +
  "ve toplam puanlarından 8 puan düşüldü.";

const SOGUK_HAVA_MESAJI =
  "Hava soğuk ancak dış giyim bulunamadı. " +
  "Daha sıcak kombinler için dış giyim ekleyin.";

function selectItems(items, tempC, ortam) {
  const groups = Object.fromEntries(
    KATEGORILER.map(category => [category, []])
  );

  for (const item of items) {
    if (Object.hasOwn(groups, item.kategori)) {
      groups[item.kategori].push(item);
    }
  }

  for (const [category, categoryItems] of Object.entries(groups)) {
    groups[category] = categoryItems
      .map(item => ({
        item,
        fit: itemFit(item, tempC, ortam)
      }))
      .sort((a, b) => b.fit - a.fit)
      .slice(0, KATEGORI_LIMITI)
      .map(entry => entry.item);
  }

  return groups;
}

function outerwearOptions(outerwear, tempC) {
  if (!outerwear.length || tempC > 15) return [null];

  if (tempC <= 8) return outerwear.slice();

  return [null, ...outerwear];
}

function* baseOutfits(groups) {
  for (const upper of groups.ust) {
    for (const lower of groups.alt) {
      yield [upper, lower];
    }
  }

  for (const dress of groups.elbise) {
    yield [dress];
  }
}

function createBaseKey() {
  const objectIds = new WeakMap();
  let nextObjectId = 0;

  function itemKey(item) {
    if (item.id !== null && item.id !== undefined) {
      return ["id", item.id];
    }

    if (!objectIds.has(item)) {
      objectIds.set(item, nextObjectId++);
    }

    return ["nesne", objectIds.get(item)];
  }

  return function baseKey(base) {
    if (base.length === 1) {
      return JSON.stringify(["elbise", itemKey(base[0])]);
    }

    return JSON.stringify([
      "ust_alt",
      itemKey(base[0]),
      itemKey(base[1])
    ]);
  };
}

export function generate(items, tempC, ortam, topN = 5) {
  const groups = selectItems(items, tempC, ortam);

  const hasPair = Boolean(groups.ust.length && groups.alt.length);
  const hasDress = Boolean(groups.elbise.length);

  if (!hasPair && !hasDress) {
    return {
      kombinler: [],
      mesajlar: [EKSIK_KATEGORI_MESAJI]
    };
  }

  const mesajlar = [];

  if (!groups.ayakkabi.length) {
    mesajlar.push(AYAKKABI_MESAJI);
  }

  if (tempC <= 8 && !groups.dis.length) {
    mesajlar.push(SOGUK_HAVA_MESAJI);
  }

  if (topN <= 0) {
    return { kombinler: [], mesajlar };
  }

  const shoes = groups.ayakkabi.length
    ? groups.ayakkabi.slice()
    : [null];

  const outerwear = outerwearOptions(groups.dis, tempC);
  const bestVariants = new Map();
  const baseKey = createBaseKey();

  for (const base of baseOutfits(groups)) {
    const key = baseKey(base);

    for (const shoe of shoes) {
      for (const outer of outerwear) {
        const parts = base.slice();

        if (outer !== null) parts.push(outer);
        if (shoe !== null) parts.push(shoe);

        const score = scoreOutfit(parts, tempC, ortam);

        const outfit = {
          parcalar: parts,
          skor: score,
          ai_puan: null,
          ai_yorum: null
        };

        const previous = bestVariants.get(key);

        if (previous === undefined || score.toplam > previous.skor.toplam) {
          bestVariants.set(key, outfit);
        }
      }
    }
  }

  const ranked = Array.from(bestVariants.values())
    .sort((a, b) => b.skor.toplam - a.skor.toplam);

  return {
    kombinler: ranked.slice(0, topN),
    mesajlar
  };
}
