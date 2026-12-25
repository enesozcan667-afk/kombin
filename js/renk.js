import { capitalize, strip, pythonRepr } from "./sabitler.js";

const CROP_RATIO = 0.10;
const BACKGROUND_DISTANCE = 30.0;
const MIN_FOREGROUND_RATIO = 0.15;
const MIN_SECOND_COLOR_RATIO = 0.15;
const KMEANS_ITERATIONS = 10;
const CENTER_SIGMA = 0.25;
const MERGE_DISTANCE = 35.0;

const BEIGE_MIN_SATURATION = 0.06;
const BEIGE_LOW_SAT_VALUE = 0.50;

const BLACK_VALUE = 0.18;
const NEUTRAL_SATURATION = 0.15;
const WHITE_VALUE = 0.85;

const NAVY_HUE_MIN = 200.0;
const NAVY_HUE_MAX = 250.0;
const NAVY_VALUE = 0.45;

const EARTH_HUE_MIN = 20.0;
const EARTH_HUE_MAX = 50.0;
const EARTH_SATURATION = 0.50;
const EARTH_DARK_VALUE = 0.45;
const EARTH_DARK_SATURATION = 0.70;
const BEIGE_VALUE = 0.65;

const MONOCHROME_DISTANCE = 15.0;
const ANALOGOUS_DISTANCE = 30.0;
const COMPLEMENTARY_MIN = 160.0;
const COMPLEMENTARY_MAX = 200.0;
const HIGH_SATURATION = 0.60;
const CLASH_MIN = 40.0;
const CLASH_MAX = 90.0;

export function hexToRgb(hexColor) {
  if (typeof hexColor !== "string") {
    throw new Error("Renk kodu bir metin olmalıdır.");
  }

  let value = strip(hexColor);

  if (value.startsWith("#")) {
    value = value.slice(1);
  }

  if (value.length === 3) {
    value = Array.from(value, char => char + char).join("");
  }

  if (value.length !== 6 || /[^0123456789abcdefABCDEF]/u.test(value)) {
    throw new Error(`Geçersiz hex renk kodu: ${pythonRepr(hexColor)}`);
  }

  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16)
  ];
}

function roundEven(value) {
  const lower = Math.floor(value);
  const fraction = value - lower;

  if (fraction > 0.5 || (fraction === 0.5 && lower % 2 !== 0)) {
    return lower + 1;
  }

  return lower;
}

function rgbToHex(rgb) {
  return "#" + rgb.map(value =>
    Math.max(0, Math.min(255, roundEven(value)))
      .toString(16)
      .padStart(2, "0")
  ).join("");
}

export function toHsv(hexColor) {
  const [red, green, blue] = hexToRgb(hexColor).map(value => value / 255.0);

  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const range = maximum - minimum;
  const value = maximum;

  if (minimum === maximum) {
    return [0, 0, value];
  }

  const saturation = range / maximum;
  const rc = (maximum - red) / range;
  const gc = (maximum - green) / range;
  const bc = (maximum - blue) / range;

  let hue;

  if (red === maximum) {
    hue = bc - gc;
  } else if (green === maximum) {
    hue = 2.0 + rc - bc;
  } else {
    hue = 4.0 + gc - rc;
  }

  hue = (hue / 6.0) % 1.0;

  if (hue < 0) hue += 1.0;
  if (Object.is(hue, -0)) hue = 0;

  return [hue * 360.0, saturation, value];
}

function isNavy(hue, value) {
  return (
    NAVY_HUE_MIN <= hue &&
    hue <= NAVY_HUE_MAX &&
    value < NAVY_VALUE
  );
}

function isEarthTone(hue, saturation, value) {
  return (
    EARTH_HUE_MIN <= hue &&
    hue <= EARTH_HUE_MAX &&
    (
      saturation < EARTH_SATURATION ||
      (
        value < EARTH_DARK_VALUE &&
        saturation < EARTH_DARK_SATURATION
      )
    )
  );
}

export function isNeutral(hexColor) {
  const [hue, saturation, value] = toHsv(hexColor);

  return (
    value < BLACK_VALUE ||
    saturation < NEUTRAL_SATURATION ||
    isNavy(hue, value) ||
    isEarthTone(hue, saturation, value)
  );
}

export function colorName(hexColor) {
  const [hue, saturation, value] = toHsv(hexColor);

  if (value < BLACK_VALUE) {
    return "siyah";
  }

  if (
    saturation < NEUTRAL_SATURATION &&
    saturation >= BEIGE_MIN_SATURATION &&
    EARTH_HUE_MIN <= hue &&
    hue <= EARTH_HUE_MAX &&
    value >= BEIGE_LOW_SAT_VALUE
  ) {
    return "bej";
  }

  if (saturation < NEUTRAL_SATURATION) {
    return value >= WHITE_VALUE ? "beyaz" : "gri";
  }

  if (isNavy(hue, value)) {
    return "lacivert";
  }

  if (isEarthTone(hue, saturation, value)) {
    return value >= BEIGE_VALUE ? "bej" : "kahverengi";
  }

  if (15.0 <= hue && hue <= 50.0 && value < BEIGE_VALUE) {
    return "kahverengi";
  }

  if ((hue >= 345.0 || hue < 15.0) && saturation < 0.55 && value >= 0.75) {
    return "pembe";
  }

  if (hue < 15.0 || hue >= 345.0) return "kırmızı";
  if (hue < 45.0) return "turuncu";
  if (hue < 70.0) return "sarı";
  if (hue < 165.0) return "yeşil";
  if (hue < 195.0) return "turkuaz";
  if (hue < 255.0) return "mavi";
  if (hue < 315.0) return "mor";

  return "pembe";
}

function distanceSquared(first, second) {
  const dr = first[0] - second[0];
  const dg = first[1] - second[1];
  const db = first[2] - second[2];

  return dr * dr + dg * dg + db * db;
}

function weightedPixels({ data, width, height }) {
  const cropX = Math.floor(width * CROP_RATIO);
  const cropY = Math.floor(height * CROP_RATIO);
  const widthPx = width - 2 * cropX;
  const heightPx = height - 2 * cropY;

  if (widthPx <= 0 || heightPx <= 0) return [[], []];

  const pixels = [];
  const weights = [];
  const denominator = 2 * CENTER_SIGMA ** 2;

  for (let y = 0; y < heightPx; y++) {
    const dy = (y + 0.5) / heightPx - 0.5;

    for (let x = 0; x < widthPx; x++) {
      const offset = ((y + cropY) * width + x + cropX) * 4;

      if (!(data[offset + 3] > 0)) continue;

      const dx = (x + 0.5) / widthPx - 0.5;

      pixels.push([
        data[offset],
        data[offset + 1],
        data[offset + 2]
      ]);

      weights.push(Math.exp(-(dy ** 2 + dx ** 2) / denominator));
    }
  }

  if (pixels.length === 0) return [[], []];

  const corners = [
    [0, 0],
    [0, widthPx - 1],
    [heightPx - 1, 0],
    [heightPx - 1, widthPx - 1]
  ];

  const background = [0, 0, 0];
  let cornerCount = 0;

  for (const [y, x] of corners) {
    const offset = ((y + cropY) * width + x + cropX) * 4;

    if (!(data[offset + 3] > 0)) continue;

    background[0] += data[offset];
    background[1] += data[offset + 1];
    background[2] += data[offset + 2];
    cornerCount++;
  }

  if (cornerCount === 0) return [pixels, weights];

  for (let channel = 0; channel < 3; channel++) {
    background[channel] /= cornerCount;
  }

  const foregroundPixels = [];
  const foregroundWeights = [];

  for (let i = 0; i < pixels.length; i++) {
    const distance = Math.sqrt(distanceSquared(pixels[i], background));

    if (distance >= BACKGROUND_DISTANCE) {
      foregroundPixels.push(pixels[i]);
      foregroundWeights.push(weights[i]);
    }
  }

  if (foregroundPixels.length / pixels.length < MIN_FOREGROUND_RATIO) {
    return [pixels, weights];
  }

  return [foregroundPixels, foregroundWeights];
}

function seededRandom() {
  let state = 35399562948360463058890781895381311971n;

  const increment = 87136372517582989555478159403783844777n;
  const multiplier = 47026247687942121848144207491837523525n;
  const mask64 = (1n << 64n) - 1n;
  const mask128 = (1n << 128n) - 1n;

  return function random() {
    state = (state * multiplier + increment) & mask128;

    const high = state >> 64n;
    const low = state & mask64;
    const mixed = high ^ low;
    const rotation = state >> 122n;

    const output = (
      (mixed >> rotation) |
      (mixed << ((64n - rotation) & 63n))
    ) & mask64;

    return Number(output >> 11n) / 9007199254740992;
  };
}

function arraySum(values, start = 0, length = values.length) {
  if (length < 8) {
    let result = -0;

    for (let i = start; i < start + length; i++) {
      result += values[i];
    }

    return result;
  }

  if (length <= 128) {
    const partials = Array.from(
      { length: 8 },
      (_, index) => values[start + index]
    );

    let i = 8;

    for (; i <= length - 8; i += 8) {
      for (let j = 0; j < 8; j++) {
        partials[j] += values[start + i + j];
      }
    }

    let result =
      ((partials[0] + partials[1]) + (partials[2] + partials[3])) +
      ((partials[4] + partials[5]) + (partials[6] + partials[7]));

    for (; i < length; i++) result += values[start + i];

    return result;
  }

  let middle = Math.floor(length / 2);
  middle -= middle % 8;

  return (
    arraySum(values, start, middle) +
    arraySum(values, start + middle, length - middle)
  );
}

function weightedChoice(weights, random) {
  const total = arraySum(weights);

  if (!(total > 0)) {
    return Math.floor(random() * weights.length);
  }

  const cumulative = new Float64Array(weights.length);
  let sum = 0;

  for (let i = 0; i < weights.length; i++) {
    sum += weights[i] / total;
    cumulative[i] = sum;
  }

  const value = random();

  let left = 0;
  let right = weights.length;

  while (left < right) {
    const middle = (left + right) >>> 1;

    if (value < cumulative[middle] / sum) {
      right = middle;
    } else {
      left = middle + 1;
    }
  }

  return Math.min(left, weights.length - 1);
}

function nearestCenter(color, centers) {
  let label = 0;
  let minimum = distanceSquared(color, centers[0]);

  for (let index = 1; index < centers.length; index++) {
    const distance = distanceSquared(color, centers[index]);

    if (distance < minimum) {
      minimum = distance;
      label = index;
    }
  }

  return label;
}

function kmeans(pixels, k, weights) {
  const random = seededRandom();
  const frequencyMap = new Map();

  for (let i = 0; i < pixels.length; i++) {
    const [r, g, b] = pixels[i];
    const key = r * 65536 + g * 256 + b;

    frequencyMap.set(
      key,
      (frequencyMap.get(key) ?? 0) + (weights === null ? 1 : weights[i])
    );
  }

  const keys = Array.from(frequencyMap.keys()).sort((a, b) => a - b);

  const uniqueColors = keys.map(key => [
    (key >>> 16) & 255,
    (key >>> 8) & 255,
    key & 255
  ]);

  const frequencies = keys.map(key => frequencyMap.get(key));
  const clusterCount = Math.min(k, uniqueColors.length);

  if (clusterCount === uniqueColors.length) {
    return [uniqueColors.map(color => color.slice()), frequencies.slice()];
  }

  const first = weightedChoice(frequencies, random);
  const centers = [uniqueColors[first].slice()];

  const minDistances = uniqueColors.map(
    color => distanceSquared(color, centers[0])
  );

  for (let index = 1; index < clusterCount; index++) {
    const selectionWeights = minDistances.map(
      (distance, i) => distance * frequencies[i]
    );

    const selected = weightedChoice(selectionWeights, random);
    const center = uniqueColors[selected].slice();

    centers.push(center);

    for (let i = 0; i < uniqueColors.length; i++) {
      minDistances[i] = Math.min(
        minDistances[i],
        distanceSquared(uniqueColors[i], center)
      );
    }
  }

  for (let iteration = 0; iteration < KMEANS_ITERATIONS; iteration++) {
    const sums = Array.from(
      { length: clusterCount },
      () => [0, 0, 0]
    );

    const counts = new Float64Array(clusterCount);

    for (let i = 0; i < uniqueColors.length; i++) {
      const color = uniqueColors[i];
      const label = nearestCenter(color, centers);
      const weight = frequencies[i];

      counts[label] += weight;

      for (let channel = 0; channel < 3; channel++) {
        sums[label][channel] += color[channel] * weight;
      }
    }

    for (let index = 0; index < clusterCount; index++) {
      if (counts[index] === 0) continue;

      centers[index] = sums[index].map(value => value / counts[index]);
    }
  }

  const counts = new Array(clusterCount).fill(0);

  for (let i = 0; i < uniqueColors.length; i++) {
    const label = nearestCenter(uniqueColors[i], centers);
    counts[label] += frequencies[i];
  }

  return [centers, counts];
}

export function baskinRenkler(image, k = 5) {
  if (!Number.isInteger(k) || k < 1) {
    throw new Error("Küme sayısı pozitif bir tam sayı olmalıdır.");
  }

  const [pixels, weights] = weightedPixels(image);

  if (pixels.length === 0) return [];

  const [centers, counts] = kmeans(pixels, k, weights);

  const order = counts
    .map((_, index) => index)
    .sort((a, b) => counts[b] - counts[a]);

  const total = arraySum(counts);
  const merged = [];

  for (const index of order) {
    if (counts[index] <= 0) continue;

    let found = false;

    for (const group of merged) {
      if (
        Math.sqrt(distanceSquared(group[0], centers[index])) < MERGE_DISTANCE
      ) {
        group[1] += counts[index];
        found = true;
        break;
      }
    }

    if (!found) {
      merged.push([centers[index], counts[index]]);
    }
  }

  merged.sort((a, b) => b[1] - a[1]);

  const result = [];

  for (const [center, count] of merged) {
    const ratio = count / total;

    if (result.length && ratio < MIN_SECOND_COLOR_RATIO) break;

    const hexColor = rgbToHex(center);

    if (!result.includes(hexColor)) result.push(hexColor);
    if (result.length === 2) break;
  }

  return result;
}

function hueDistance(first, second) {
  const distance = Math.abs(first - second) % 360.0;
  return Math.min(distance, 360.0 - distance);
}

function joinNames(names) {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];

  return names.slice(0, -1).join(", ") + " ve " + names.at(-1);
}

export function harmony(hexList) {
  const neutralColors = [];
  const chromaticColors = [];

  for (const hexColor of hexList) {
    if (isNeutral(hexColor)) {
      neutralColors.push(hexColor);
    } else {
      chromaticColors.push(hexColor);
    }
  }

  const neutralNames = Array.from(new Set(neutralColors.map(colorName)));
  const chromaticNames = Array.from(new Set(chromaticColors.map(colorName)));

  if (chromaticColors.length === 0) {
    if (neutralNames.length) {
      const names = joinNames(neutralNames);

      return [
        0.85,
        [
          `${capitalize(names)} ile oluşturulan kombin tamamen nötr, güvenli bir renk uyumu sunuyor.`
        ]
      ];
    }

    return [
      0.85,
      ["Renk paleti tamamen nötr, güvenli kabul edildi."]
    ];
  }

  if (chromaticColors.length === 1) {
    const name = chromaticNames[0];

    if (neutralNames.length) {
      const neutrals = joinNames(neutralNames);

      return [
        0.90,
        [
          `${capitalize(name)} rengi, nötr ${neutrals} tonlarıyla dengeli bir görünüm oluşturuyor.`
        ]
      ];
    }

    return [
      0.90,
      [
        `${capitalize(name)} tek başına sade ve uyumlu bir renk seçimi.`
      ]
    ];
  }

  const hsvColors = chromaticColors.map(toHsv);
  const hues = hsvColors.map(hsv => hsv[0]);
  const saturations = hsvColors.map(hsv => hsv[1]);

  const pairs = [];
  let maxDistance = 0;

  for (let first = 0; first < hues.length - 1; first++) {
    for (let second = first + 1; second < hues.length; second++) {
      const distance = hueDistance(hues[first], hues[second]);

      pairs.push([first, second, distance]);
      maxDistance = Math.max(maxDistance, distance);
    }
  }

  let hasThreeDistinctHues = false;

  triples:
  for (let first = 0; first < hues.length - 2; first++) {
    for (let second = first + 1; second < hues.length - 1; second++) {
      if (hueDistance(hues[first], hues[second]) <= ANALOGOUS_DISTANCE) {
        continue;
      }

      for (let third = second + 1; third < hues.length; third++) {
        if (
          hueDistance(hues[first], hues[third]) > ANALOGOUS_DISTANCE &&
          hueDistance(hues[second], hues[third]) > ANALOGOUS_DISTANCE
        ) {
          hasThreeDistinctHues = true;
          break triples;
        }
      }
    }
  }

  const clash = pairs.find(([first, second, distance]) =>
    saturations[first] > HIGH_SATURATION &&
    saturations[second] > HIGH_SATURATION &&
    CLASH_MIN <= distance &&
    distance <= CLASH_MAX
  );

  const names = joinNames(chromaticNames);
  const reasons = [];
  let score;

  if (maxDistance <= MONOCHROME_DISTANCE) {
    score = 0.90;

    reasons.push(
      `${capitalize(names)} tonları monokrom bir uyum oluşturuyor.`
    );
  } else if (maxDistance <= ANALOGOUS_DISTANCE) {
    score = 0.85;

    reasons.push(
      `${capitalize(names)} renkleri renk çemberinde birbirine yakın ve analog bir uyum sağlıyor.`
    );
  } else if (
    chromaticColors.length === 2 &&
    COMPLEMENTARY_MIN <= maxDistance &&
    maxDistance <= COMPLEMENTARY_MAX
  ) {
    score = 0.80;

    reasons.push(
      `${capitalize(names)} birbirini tamamlayan renkler olarak dengeli bir kontrast oluşturuyor.`
    );
  } else if (hasThreeDistinctHues) {
    score = 0.35;

    reasons.push(
      `${capitalize(names)} arasında en az üç belirgin farklı ton bulunması renk bütünlüğünü azaltıyor.`
    );
  } else if (clash !== undefined) {
    const [first, second] = clash;
    const firstName = colorName(chromaticColors[first]);
    const secondName = colorName(chromaticColors[second]);

    score = 0.50;

    reasons.push(
      `${capitalize(firstName)} ve ${secondName} yüksek doygunlukları nedeniyle görsel olarak yarışıyor.`
    );
  } else {
    score = 0.70;

    reasons.push(
      `${capitalize(names)} renkleri orta düzeyde bir uyum sağlıyor.`
    );
  }

  const saturatedColors = [];

  for (let i = 0; i < chromaticColors.length; i++) {
    if (saturations[i] > HIGH_SATURATION) {
      saturatedColors.push(colorName(chromaticColors[i]));
    }
  }

  if (saturatedColors.length >= 3) {
    score -= 0.10;

    const saturatedNames = joinNames(Array.from(new Set(saturatedColors)));

    reasons.push(
      `${capitalize(saturatedNames)} tonlarında üç veya daha fazla yüksek doygunluklu renk kullanılması uyum puanını düşürüyor.`
    );
  }

  return [Math.max(0, Math.min(1, score)), reasons];
}
