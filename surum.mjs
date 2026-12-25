// Çevrimdışı dosya listesini ve sürümü sw.js'ye yazar. Dosya değiştirince çalıştır: node surum.mjs
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const kok = new URL("./", import.meta.url);
const liste = ["index.html", "stil.css", "manifest.webmanifest",
  ...["ikon", "js"].flatMap((d) => readdirSync(new URL(d + "/", kok)).sort().map((a) => `${d}/${a}`))];
const ozet = createHash("sha256");
// Satır sonu farkı (Windows/git) sürümü değiştirmesin.
for (const d of liste) { const b = readFileSync(new URL(d, kok)); ozet.update(d).update(d.endsWith(".png") ? b : b.toString("utf8").replace(/\r\n/g, "\n")); }
export const satir = `const SURUM = "kombin-${ozet.digest("hex").slice(0, 12)}";\nconst DOSYALAR = ${JSON.stringify(["./", ...liste.map((d) => "./" + d)])};`;
const sw = new URL("sw.js", kok); const eski = readFileSync(sw, "utf8").replace(/\r\n/g, "\n");
const yeni = eski.replace(/const SURUM = .*\nconst DOSYALAR = .*;/, () => satir);
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(sw, yeni); console.log(satir.split("\n")[0]); }
export const guncel = eski === yeni;
