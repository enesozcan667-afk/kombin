import { resimBlob } from "./depo.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function el(etiket, ozellikler = {}, ...cocuklar) {
  const dugum = document.createElement(etiket);

  for (const [ad, deger] of Object.entries(ozellikler ?? {})) {
    if (deger == null) continue;

    if (ad === "class" || ad === "className") {
      dugum.className = deger;
    } else if (ad === "text" || ad === "textContent") {
      dugum.textContent = String(deger);
    } else if (ad === "dataset") {
      Object.assign(dugum.dataset, deger);
    } else if (ad === "style") {
      for (const [alan, stil] of Object.entries(deger)) {
        if (alan === "--p") {
          dugum.style.setProperty("--p", String(stil));
        } else if (
          ["background", "backgroundColor", "color"].includes(alan) &&
          /^#[0-9a-f]{6}$/i.test(stil)
        ) {
          dugum.style[alan] = stil;
        }
      }
    } else if (/^on/i.test(ad) && typeof deger === "function") {
      dugum.addEventListener(ad.slice(2).toLowerCase(), deger);
    } else if (ad === "on" && typeof deger === "object") {
      for (const [olay, dinleyici] of Object.entries(deger)) {
        dugum.addEventListener(olay, dinleyici);
      }
    } else if (ad.startsWith("aria-") || ad.startsWith("data-")) {
      dugum.setAttribute(ad, String(deger));
    } else if (
      ["value", "checked", "selected", "disabled", "hidden", "readOnly",
        "required", "multiple", "open", "inert", "tabIndex"].includes(ad)
    ) {
      dugum[ad] = deger;
    } else if (ad === "htmlFor") {
      dugum.htmlFor = deger;
    } else if (
      ad !== "innerHTML" &&
      ad !== "outerHTML" &&
      !/^on/i.test(ad) &&
      deger !== false
    ) {
      dugum.setAttribute(ad, deger === true ? "" : String(deger));
    }
  }

  function ekle(cocuk) {
    if (cocuk == null || typeof cocuk === "boolean") return;

    if (Array.isArray(cocuk)) {
      cocuk.forEach(ekle);
    } else if (cocuk instanceof Node) {
      dugum.append(cocuk);
    } else {
      const metin = document.createTextNode("");
      metin.textContent = String(cocuk);
      dugum.append(metin);
    }
  }

  cocuklar.forEach(ekle);

  if (etiket === "select" && ozellikler?.value != null) {
    dugum.value = ozellikler.value;
  }

  return dugum;
}

const IKONLAR = {
  hanger: [
    "M9 6a3 3 0 1 1 4.5 2.6L12 9.5V11",
    "M12 11 3 17a2 2 0 0 0 1.1 3h15.8a2 2 0 0 0 1.1-3L12 11Z"
  ],
  dolap: [
    "M5 3h14a1 1 0 0 1 1 1v16H4V4a1 1 0 0 1 1-1Z",
    "M12 3v17M9 10v3m6-3v3M6 20v2m12-2v2"
  ],
  arti: ["M12 5v14M5 12h14"],
  kalp: [
    "M20.8 4.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.5a5.5 5.5 0 0 0 0-7.8Z"
  ],
  ayar: [
    "M10 2h4l.6 2.5 2 .9 2.3-1.3 2.8 2.8-1.3 2.3.9 2 2.2.6v3.1l-2.5.6-.9 2 1.3 2.3-2.8 2.8-2.3-1.3-2 .9-.6 2.5h-4l-.6-2.5-2-.9-2.3 1.3-2.8-2.8 1.3-2.3-.9-2L.5 14.9v-3.1l2.5-.6.9-2-1.3-2.3 2.8-2.8 2.3 1.3 2-.9Z",
    "M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"
  ],
  kamera: [
    "M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z",
    "M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
  ],
  galeri: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z",
    "M3 17l5-5 4 4 3-3 6 6",
    "M17 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"
  ],
  eksi: ["M5 12h14"],
  kapat: ["M6 6l12 12M18 6 6 18"],
  geri: ["M20 12H4m7-7-7 7 7 7"],
  asagi: ["M6 9l6 6 6-6"],
  cop: [
    "M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14",
    "M10 10v7m4-7v7"
  ],
  kalem: [
    "M15 5l4 4M4 16 17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Z"
  ],
  yildiz: [
    "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3L7.5 14 3 9.6l6.2-.9Z"
  ],
  paylas: [
    "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
    "M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
    "M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
    "M8.6 10.5l6.8-4M8.6 13.5l6.8 4"
  ],
  indir: ["M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"],
  yukle: ["M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"],
  goz: [
    "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z",
    "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
  ],
  "goz-kapali": [
    "M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 4",
    "M6 6.5A19 19 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5-1.3",
    "M9.9 9.9a3 3 0 0 0 4.2 4.2"
  ],
  uyari: [
    "M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z",
    "M12 9v4m0 4h.01"
  ],
  ust: [
    "M8 3 2 6l2 5 3-1v11h10V10l3 1 2-5-6-3a4 4 0 0 1-8 0Z"
  ],
  alt: [
    "M6 3h12l2 18h-6l-2-11-2 11H4L6 3Z",
    "M6 7h12M12 3v4"
  ],
  elbise: [
    "M9 3h6l2 4-2 4 5 10H4l5-10-2-4 2-4Z",
    "M9 11h6M9 3a3 3 0 0 0 6 0"
  ],
  dis: [
    "M8 3 4 5 2 17l4 1 1-7v10h10V11l1 7 4-1-2-12-4-2",
    "M8 3h8l-4 6-4-6Zm4 6v12M8 15h2m4 0h2"
  ],
  ayakkabi: [
    "M3 6h5l2 5 5 3 5 1a2 2 0 0 1 2 2v2H3a1 1 0 0 1-1-1V9l1-3Z",
    "M2 16h20M12 12l-1 2m4 0-1 2"
  ],
  aksesuar: [
    "M5 8h14l2 13H3L5 8Z",
    "M8 10V7a4 4 0 0 1 8 0v3"
  ]
};

IKONLAR["kalp-dolu"] = IKONLAR.kalp;
IKONLAR.ayar = [
  "M9.5 3.5 10 2h4l.5 1.5 2.1.9 1.5-.7 2.8 2.8-.7 1.5.9 2.1 1.5.5v3l-1.5.5-.9 2.1.7 1.5-2.8 2.8-1.5-.7-2.1.9L14 22h-4l-.5-1.5-2.1-.9-1.5.7-2.8-2.8.7-1.5-.9-2.1-1.5-.5v-3l1.5-.5.9-2.1-.7-1.5 2.8-2.8 1.5.7Z",
  "M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"
];

export function ikon(ad) {
  const svg = document.createElementNS(SVG_NS, "svg");

  const nitelikler = {
    xmlns: SVG_NS,
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: ad === "kalp-dolu" ? "currentColor" : "none",
    stroke: "currentColor",
    "stroke-width": "1.75",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false"
  };

  for (const [ad, deger] of Object.entries(nitelikler)) {
    svg.setAttribute(ad, deger);
  }

  const yollar = Object.hasOwn(IKONLAR, ad)
    ? IKONLAR[ad]
    : IKONLAR.hanger;

  for (const d of yollar) {
    const yol = document.createElementNS(SVG_NS, "path");
    yol.setAttribute("d", d);
    svg.append(yol);
  }

  return svg;
}

// Açık bildirim, yeni açılan alt sayfanın metnini örtmesin.
function bildirimiKaldir() {
  const alan = document.getElementById("bildirim");
  if (!alan) return;

  bildirimSayaci++;
  clearTimeout(bildirimZamani);
  alan.replaceChildren();
  alan.hidden = true;
}

let bildirimSayaci = 0;
let bildirimZamani;

export function bildir(metin, { tur = "bilgi", eylem } = {}) {
  const alan = document.getElementById("bildirim");
  if (!alan) return;

  const sira = ++bildirimSayaci;
  clearTimeout(bildirimZamani);

  function temizle() {
    if (sira !== bildirimSayaci) return;
    clearTimeout(bildirimZamani);
    alan.replaceChildren();
    alan.hidden = true;
    alan.removeAttribute("data-tur");
  }

  alan.hidden = false;
  alan.dataset.tur = tur === "hata" ? "hata" : "bilgi";
  alan.replaceChildren(el("span", {}, metin));

  if (eylem && typeof eylem.calistir === "function") {
    const dugme = el("button", {
      type: "button",
      class: "dugme sade"
    }, eylem.etiket);

    dugme.addEventListener("click", async () => {
      if (dugme.disabled || sira !== bildirimSayaci) return;

      dugme.disabled = true;
      temizle();

      try {
        await eylem.calistir();
      } catch {
        bildir("İşlem tamamlanamadı. Lütfen yeniden deneyin.", {
          tur: "hata"
        });
      }
    });

    alan.append(dugme);
  }

  bildirimZamani = setTimeout(temizle, eylem ? 9000 : 4000);
}

const sayfalar = [];
const gecmisAlani = "__kombinAltSayfa";
const oturum = crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");

let sayfaSayaci = 0;
let gecmisBekleniyor = false;
let gecmisHedefi = 0;
let kilitliAlanlar = [];
let bekleyenler = [];

const ODAK_SECICI = [
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  "summary",
  "[contenteditable=true]",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

function ustSayfa() {
  return sayfalar.at(-1);
}

function gecmisBilgisi(durum = history.state) {
  const bilgi = durum?.[gecmisAlani];
  return bilgi?.oturum === oturum ? bilgi : null;
}

function gecmisTemeli() {
  const durum = { ...(history.state ?? {}) };
  delete durum[gecmisAlani];
  return durum;
}

function odaklan(dugum) {
  if (!dugum?.isConnected || dugum.closest("[inert]")) return;
  dugum.focus({ preventScroll: true });
}

function odaklanabilirler(sayfa) {
  return [...sayfa.querySelectorAll(ODAK_SECICI)].filter(dugum =>
    dugum.tabIndex >= 0 &&
    !dugum.closest("[inert], [hidden]") &&
    dugum.getClientRects().length > 0 &&
    getComputedStyle(dugum).visibility !== "hidden"
  );
}

function sayfaOdakla(kayit) {
  if (ustSayfa() !== kayit) return;

  const adaylar = odaklanabilirler(kayit.sayfa);
  const ilk = adaylar.find(dugum => dugum.hasAttribute("autofocus"));
  odaklan(ilk ?? adaylar[0] ?? kayit.sayfa);
}

function arkaPlaniKilitle() {
  kilitliAlanlar = ["ekran", "gezinme", "bildirim"]
    .map(id => document.getElementById(id))
    .filter(Boolean)
    .map(dugum => ({ dugum, onceki: dugum.inert }));

  for (const { dugum } of kilitliAlanlar) {
    dugum.inert = true;
  }
}

function arkaPlaniAc() {
  for (const { dugum, onceki } of kilitliAlanlar) {
    dugum.inert = onceki;
  }
  kilitliAlanlar = [];
}

function gorunumuKapat(derinlik) {
  let geriOdak;

  while (sayfalar.length > derinlik) {
    const kayit = sayfalar.pop();

    kayit.kapali = true;
    kayit.denetleyici.abort();
    kayit.perde.remove();
    geriOdak = kayit.oncekiOdak;
    kayit.kapaninca?.();
  }

  const ust = ustSayfa();

  if (ust) {
    ust.perde.inert = false;
  } else {
    arkaPlaniAc();
  }

  if (geriOdak?.isConnected && !geriOdak.closest("[inert]")) {
    odaklan(geriOdak);
  } else if (ust) {
    sayfaOdakla(ust);
  }
}

function bekleyenleriTamamla() {
  if (gecmisBekleniyor) return;

  const liste = bekleyenler;
  bekleyenler = [];
  liste.forEach(tamamla => tamamla());
}

function gecmisiEsitle() {
  if (gecmisBekleniyor) return;

  const mevcut = gecmisBilgisi()?.derinlik ?? 0;

  if (mevcut > gecmisHedefi) {
    gecmisBekleniyor = true;
    history.go(gecmisHedefi - mevcut);
    return;
  }

  for (let i = mevcut; i < sayfalar.length; i++) {
    history.pushState({
      ...gecmisTemeli(),
      [gecmisAlani]: {
        oturum,
        derinlik: i + 1,
        id: sayfalar[i].id
      }
    }, "", location.href);
  }

  gecmisHedefi = sayfalar.length;
  bekleyenleriTamamla();
}

function kaydiKapat(kayit) {
  const sira = sayfalar.indexOf(kayit);
  if (sira < 0) return;

  gorunumuKapat(sira);
  gecmisHedefi = Math.min(gecmisHedefi, sira);
  gecmisiEsitle();
}

export function altSayfalariKapat() {
  if (sayfalar.length) {
    gorunumuKapat(0);
    gecmisHedefi = 0;
    gecmisiEsitle();
  }

  if (!gecmisBekleniyor) return Promise.resolve();

  return new Promise(tamamla => {
    bekleyenler.push(tamamla);
  });
}

export function altSayfaAcik() {
  return sayfalar.length > 0 || gecmisBekleniyor;
}

window.addEventListener("popstate", olay => {
  const bilgi = gecmisBilgisi(olay.state);
  const derinlik = bilgi?.derinlik ?? 0;

  if (gecmisBekleniyor) {
    gecmisBekleniyor = false;

    if (derinlik < gecmisHedefi) {
      gecmisHedefi = derinlik;
      gorunumuKapat(derinlik);
    }

    gecmisiEsitle();
    return;
  }

  if (
    derinlik > sayfalar.length ||
    (derinlik > 0 && sayfalar[derinlik - 1]?.id !== bilgi.id)
  ) {
    gorunumuKapat(0);
    gecmisHedefi = 0;
    history.replaceState(gecmisTemeli(), "", location.href);
    bekleyenleriTamamla();
    return;
  }

  if (derinlik < sayfalar.length) {
    gorunumuKapat(derinlik);
  }

  gecmisHedefi = derinlik;
  bekleyenleriTamamla();
});

if (history.state?.[gecmisAlani]) {
  history.replaceState(gecmisTemeli(), "", location.href);
}

export function altSayfa({
  baslik,
  icerik,
  tam = false,
  kapaninca
}) {
  const katman = document.getElementById("katman");
  const id = ++sayfaSayaci;
  const baslikId = `alt-sayfa-baslik-${id}`;
  const oncekiOdak = document.activeElement;
  const denetleyici = new AbortController();
  const { signal } = denetleyici;

  const kapatDugmesi = el("button", {
    type: "button",
    class: "ikon-dugme",
    "aria-label": "Kapat"
  }, ikon("kapat"));

  const sayfa = el("section", {
    class: tam ? "sayfa tam" : "sayfa",
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": baslikId,
    tabIndex: -1
  },
  el("header", { class: "sayfa-bas" },
    el("h2", { id: baslikId }, baslik),
    kapatDugmesi
  ),
  el("div", { class: "sayfa-ic" }, icerik));

  const perde = el("div", { class: "perde" }, sayfa);

  const kayit = {
    id,
    perde,
    sayfa,
    oncekiOdak,
    denetleyici,
    kapaninca,
    kapali: false
  };

  function kapat() {
    kaydiKapat(kayit);
  }

  bildirimiKaldir();

  const onceki = ustSayfa();

  if (onceki) {
    onceki.perde.inert = true;
  } else {
    arkaPlaniKilitle();
  }

  sayfalar.push(kayit);
  katman.append(perde);

  if (!gecmisBekleniyor) {
    gecmisHedefi = sayfalar.length;
    gecmisiEsitle();
  }

  kapatDugmesi.addEventListener("click", kapat, { signal });

  let perdedeBasladi = false;

  perde.addEventListener("pointerdown", olay => {
    perdedeBasladi = olay.target === perde;
  }, { signal });

  perde.addEventListener("click", olay => {
    if (
      ustSayfa() === kayit &&
      olay.target === perde &&
      (perdedeBasladi || olay.detail === 0)
    ) {
      kapat();
    }
    perdedeBasladi = false;
  }, { signal });

  document.addEventListener("keydown", olay => {
    if (ustSayfa() !== kayit || olay.isComposing) return;

    if (olay.key === "Escape") {
      olay.preventDefault();
      olay.stopImmediatePropagation();
      kapat();
      return;
    }

    if (olay.key !== "Tab") return;

    const adaylar = odaklanabilirler(sayfa);
    const ilk = adaylar[0];
    const son = adaylar.at(-1);
    const etkin = document.activeElement;

    if (!ilk) {
      olay.preventDefault();
      odaklan(sayfa);
    } else if (olay.shiftKey && (etkin === ilk || !adaylar.includes(etkin))) {
      olay.preventDefault();
      odaklan(son);
    } else if (!olay.shiftKey && (etkin === son || !adaylar.includes(etkin))) {
      olay.preventDefault();
      odaklan(ilk);
    }
  }, { capture: true, signal });

  document.addEventListener("focusin", olay => {
    if (ustSayfa() === kayit && !sayfa.contains(olay.target)) {
      sayfaOdakla(kayit);
    }
  }, { capture: true, signal });

  sayfaOdakla(kayit);

  return { kapat };
}

export function onay({
  baslik,
  metin,
  eylem = "Onayla",
  tehlikeli = false
}) {
  return new Promise(tamamla => {
    let kabul = false;

    const vazgec = el("button", {
      type: "button",
      class: "dugme ikincil",
      autofocus: true
    }, "Vazgeç");

    const onayla = el("button", {
      type: "button",
      class: `dugme ${tehlikeli ? "tehlike" : "birincil"}`
    }, eylem);

    const pencere = altSayfa({
      baslik,
      icerik: [
        el("p", {}, metin),
        el("div", { class: "eylemler" }, vazgec, onayla)
      ],
      kapaninca() {
        tamamla(kabul);
      }
    });

    vazgec.addEventListener("click", pencere.kapat);

    onayla.addEventListener("click", () => {
      kabul = true;
      pencere.kapat();
    });
  });
}

const resimOnbellegi = new Map();
const ONBELLEK_SINIRI = 100;

function kaydiBirak(kayit) {
  kayit.gecersiz = true;

  if (kayit.url && kayit.yuklenen === 0) {
    URL.revokeObjectURL(kayit.url);
    kayit.url = null;
  }
}

function resimKaydi(id) {
  let kayit = resimOnbellegi.get(id);

  if (kayit) {
    resimOnbellegi.delete(id);
    resimOnbellegi.set(id, kayit);
    return kayit;
  }

  kayit = {
    url: null,
    yuklenen: 0,
    gecersiz: false,
    hazir: null
  };

  kayit.hazir = Promise.resolve()
    .then(() => resimBlob(id))
    .then(blob => {
      if (!blob || kayit.gecersiz) return null;
      kayit.url = URL.createObjectURL(blob);
      return kayit.url;
    })
    .catch(() => null)
    .then(url => {
      if (!url && resimOnbellegi.get(id) === kayit) {
        resimOnbellegi.delete(id);
      }
      return url;
    });

  resimOnbellegi.set(id, kayit);

  while (resimOnbellegi.size > ONBELLEK_SINIRI) {
    const [eskiId, eskiKayit] = resimOnbellegi.entries().next().value;
    resimOnbellegi.delete(eskiId);
    kaydiBirak(eskiKayit);
  }

  return kayit;
}

export function resimOnbelleginiTemizle() {
  for (const kayit of resimOnbellegi.values()) {
    kaydiBirak(kayit);
  }
  resimOnbellegi.clear();
}

window.addEventListener("pagehide", olay => {
  if (!olay.persisted) resimOnbelleginiTemizle();
});

export function resimEl(item, sinif = "") {
  function yerTutucu() {
    const kutu = el("div", {
      class: sinif,
      role: "img",
      "aria-label": item?.ad || "Fotoğraf bulunamadı"
    }, ikon(item?.kategori ?? "hanger"));

    if (/^#[0-9a-f]{6}$/i.test(item?.renk ?? "")) {
      kutu.style.backgroundColor = item.renk;
    }

    return kutu;
  }

  if (!item?.resim) return yerTutucu();

  const resim = el("img", {
    class: sinif,
    alt: item.ad || "Kıyafet",
    decoding: "async",
    draggable: "false"
  });

  const kayit = resimKaydi(item.resim);

  kayit.hazir.then(url => {
    if (!url || kayit.gecersiz) {
      resim.replaceWith(yerTutucu());
      return;
    }

    kayit.yuklenen++;

    function tamamlandi() {
      resim.removeEventListener("load", tamamlandi);
      resim.removeEventListener("error", hata);

      kayit.yuklenen--;

      if (kayit.gecersiz && kayit.yuklenen === 0) {
        kaydiBirak(kayit);
      }
    }

    function hata() {
      tamamlandi();
      resim.replaceWith(yerTutucu());

      if (resimOnbellegi.get(item.resim) === kayit) {
        resimOnbellegi.delete(item.resim);
        kaydiBirak(kayit);
      }
    }

    resim.addEventListener("load", tamamlandi);
    resim.addEventListener("error", hata);
    resim.src = url;
  });

  return resim;
}
