// Mobil mantığın Python sürümüyle aynı sonucu verdiğini doğrular (önce: python test/fikstur.py).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { colorName, isNeutral, toHsv, baskinRenkler, hexToRgb } from "../js/renk.js";
import { parseLabel, validate, profile, describe } from "../js/kumas.js";
import { scoreOutfit, itemFit } from "../js/puan.js";
import { generate } from "../js/uret.js";

const f = JSON.parse(readFileSync(new URL("./fikstur.json", import.meta.url), "utf8"));
const yakin = (a, b, n) => assert.ok(Math.abs(a - b) < 1e-9, `${n}: ${a} != ${b}`);
const tr = (m) => m.replace(/Ilkbahar/g, "İlkbahar"); // Python capitalize Türkçe bilmez

test("renk adları ve HSV", () => { for (const [h, ad, n, hsv] of f.renk) {
  assert.equal(colorName(h), ad, h); assert.equal(isNeutral(h), n, h); toHsv(h).forEach((v, i) => yakin(v, hsv[i], h)); } });
test("kumaş etiketi", () => { for (const [e, p, v] of f.etiket) { assert.deepEqual(parseLabel(e), p, e); assert.deepEqual(validate(p), v, e); } });
test("puanlama", () => { f.puan.forEach((x, i) => {
  const s = scoreOutfit(x.p, x.t, x.o); yakin(s.toplam, x.s.toplam, i);
  for (const k in x.s.bilesenler) yakin(s.bilesenler[k], x.s.bilesenler[k], `${i} ${k}`);
  assert.deepEqual(s.gerekceler, x.s.gerekceler.map(tr), `${i}`); assert.deepEqual(s.notlar, x.s.notlar);
  x.p.forEach((p, j) => { yakin(itemFit(p, x.t, x.o), x.fit[j], `fit ${i}`); assert.equal(describe(p.kumas), x.desc[j]);
    const pr = profile(p); for (const k in x.prof[j]) typeof x.prof[j][k] === "number" ? yakin(pr[k], x.prof[j][k], k) : assert.equal(pr[k], x.prof[j][k]); });
}); });
test("kombin üretimi", () => { f.uret.forEach((x, i) => {
  const s = generate(x.p, x.t, x.o, x.k); assert.deepEqual(s.mesajlar, x.m);
  assert.deepEqual(s.kombinler.map((k) => k.parcalar.map((p) => p.id)), x.a.map((a) => a[0]), `${i}`);
  s.kombinler.forEach((k, j) => yakin(k.skor.toplam, x.a[j][1], i)); }); });
test("baskın renk: ortadaki kıyafet, tek renk, boş", () => {
  const ciz = (w, h, fn) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...fn(x, y), 255], (y * w + x) * 4); return { data, width: w, height: h }; };
  const g = ciz(128, 128, (x, y) => x > 34 && x < 94 && y > 28 && y < 100 ? [200, 185, 160] : x % 16 < 8 ? [60, 60, 70] : [180, 180, 182]);
  const r = baskinRenkler(g); hexToRgb(r[0]).forEach((v, i) => assert.ok(Math.abs(v - [200, 185, 160][i]) < 15, r));
  assert.deepEqual(baskinRenkler(g), r); assert.deepEqual(baskinRenkler(ciz(90, 120, () => [15, 90, 200])), ["#0f5ac8"]);
});
test("sw.js sürümü dosyalarla uyumlu (değilse: node surum.mjs)", async () => { assert.ok((await import("../surum.mjs")).guncel); });
test("fotoğraf biçimi baytlardan bulunur", async () => {
  const { bicimBul } = await import("../js/resim.js"); const b = (m) => Uint8Array.from(m, (c) => c.charCodeAt(0));
  for (const [m, ad] of [["\xff\xd8\xff\xe0", "JPEG"], ["\x89PNG\r\n", "PNG"], ["RIFF1234WEBPVP8 ", "WebP"], ["\0\0\0\x18ftypheic\0\0\0\0mif1heic", "HEIC"], ["\0\0\0\x18ftypmif1\0\0\0\0mif1heic", "HEIC"], ["\0\0\0\x1cftypavif\0\0\0\0mif1avif", "AVIF"], ["x", "bilinmeyen biçim"]]) assert.equal(bicimBul(b(m)), ad);
});
