import {
  el,
  ikon,
  bildir,
  altSayfaAcik,
  altSayfalariKapat,
  resimOnbelleginiTemizle
} from "./arayuz.js";

import {
  goster as kombinGoster,
  sonuclariTemizle
} from "./ekran-kombin.js";

import { goster as gardiropGoster } from "./ekran-gardirop.js";
import { goster as ekleGoster } from "./ekran-ekle.js";
import { goster as favorilerGoster } from "./ekran-favoriler.js";
import { goster as ayarlarGoster } from "./ekran-ayarlar.js";

const EKRANLAR = {
  kombin: kombinGoster,
  gardirop: gardiropGoster,
  ekle: ekleGoster,
  favoriler: favorilerGoster,
  ayarlar: ayarlarGoster
};

const IKONLAR = {
  kombin: "hanger",
  gardirop: "dolap",
  ekle: "arti",
  favoriler: "kalp",
  ayarlar: "ayar"
};

const BASLIKLAR = {
  kombin: "Kombin",
  gardirop: "Gardırop",
  ekle: "Parça ekle",
  favoriler: "Favoriler",
  ayarlar: "Ayarlar"
};

let ekran;
let gezinme;
let etkinSekme = null;
let etkinVeri = {};
let cizimSayaci = 0;
let yonlendirmeSayaci = 0;
let temizle = null;

function gecerliSekme(sekme) {
  return Object.hasOwn(EKRANLAR, sekme) ? sekme : "kombin";
}

function hashSekmesi() {
  return gecerliSekme(location.hash.slice(1));
}

function veriHazirla(sekme, veri) {
  if (
    sekme === "ekle" &&
    Number.isSafeInteger(veri?.duzenle) &&
    veri.duzenle > 0
  ) {
    return { duzenle: veri.duzenle };
  }

  return {};
}

function ayniVeri(a, b) {
  return a?.duzenle === b?.duzenle;
}

function gezinmeyiGuncelle(sekme) {
  for (const dugme of gezinme.querySelectorAll("button[data-sekme]")) {
    if (dugme.dataset.sekme === sekme) {
      dugme.setAttribute("aria-current", "page");
    } else {
      dugme.removeAttribute("aria-current");
    }
  }
}

function yukleniyor() {
  return el("div", {
    class: "yukleniyor",
    "aria-busy": "true",
    role: "status"
  },
  el("span", { class: "halka", "aria-hidden": "true" }),
  el("p", {}, "Yükleniyor"));
}

function gardiropDegisti() {
  resimOnbelleginiTemizle();
  sonuclariTemizle();

  window.dispatchEvent(new Event("kombin:gardirop-degisti"));

  if (etkinSekme === "kombin" || etkinSekme === "favoriler") {
    void ciz(etkinSekme, etkinVeri);
  }
}

async function ciz(sekme, veri = {}) {
  const sira = ++cizimSayaci;

  if (typeof temizle === "function") {
    try {
      temizle();
    } catch {
      // Önceki ekranın temizliği yeni çizimi engellemez.
    }
  }

  temizle = null;
  ekran.dispatchEvent(new Event("ekran:kapat"));

  etkinSekme = sekme;
  etkinVeri = veriHazirla(sekme, veri);

  const yeniEkran = ekran.cloneNode(false);
  yeniEkran.removeAttribute("inert");
  yeniEkran.removeAttribute("aria-busy");
  yeniEkran.replaceChildren(yukleniyor());

  ekran.replaceWith(yeniEkran);
  ekran = yeniEkran;

  gezinmeyiGuncelle(sekme);

  const baslik = etkinVeri.duzenle
    ? "Parçayı düzenle"
    : BASLIKLAR[sekme];

  document.title = sekme === "kombin" ? "Kombin" : `${baslik} · Kombin`;
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });

  const baglam = {
    git,
    gardiropDegisti,
    veri: { ...etkinVeri }
  };

  try {
    const sonuc = await EKRANLAR[sekme](yeniEkran, baglam);

    if (sira !== cizimSayaci) {
      if (typeof sonuc === "function") sonuc();
      return;
    }

    if (typeof sonuc === "function") temizle = sonuc;
  } catch {
    if (sira !== cizimSayaci) return;

    yeniEkran.replaceChildren(
      el("header", { class: "ust" },
        el("h1", {}, baslik)
      ),
      el("div", { class: "bos" },
        ikon("uyari"),
        el("h2", {}, "Ekran açılamadı"),
        el("p", {}, "Telefonunuzdaki veriler okunamadı. Lütfen yeniden deneyin."),
        el("button", {
          type: "button",
          class: "dugme birincil",
          onclick: () => {
            void ciz(sekme, veri);
          }
        }, "Yeniden dene")
      )
    );
  }
}

async function git(sekme, veri = {}) {
  const sira = ++yonlendirmeSayaci;
  const hedef = gecerliSekme(sekme);
  const hedefVeri = veriHazirla(hedef, veri);

  if (altSayfaAcik()) {
    await altSayfalariKapat();
  }

  if (sira !== yonlendirmeSayaci) return;

  const hash = `#${hedef}`;
  const durum = {
    kombinSekme: hedef,
    kombinVeri: hedefVeri
  };

  if (location.hash !== hash) {
    history.pushState(durum, "", hash);
  } else {
    history.replaceState(durum, "", hash);
  }

  await ciz(hedef, hedefVeri);
}

async function adrestenAc() {
  const sekme = hashSekmesi();
  const hash = `#${sekme}`;

  if (altSayfaAcik() && sekme === etkinSekme) return;

  const veri = history.state?.kombinSekme === sekme
    ? veriHazirla(sekme, history.state.kombinVeri)
    : {};

  if (location.hash !== hash) {
    history.replaceState({
      kombinSekme: sekme,
      kombinVeri: veri
    }, "", hash);
  }

  if (sekme === etkinSekme && ayniVeri(veri, etkinVeri)) return;

  const sira = ++yonlendirmeSayaci;

  if (altSayfaAcik()) {
    await altSayfalariKapat();
  }

  if (sira !== yonlendirmeSayaci) return;

  await ciz(sekme, veri);
}

function baslat() {
  ekran = document.getElementById("ekran");
  gezinme = document.getElementById("gezinme");

  for (const dugme of gezinme.querySelectorAll("button[data-sekme]")) {
    const sekme = dugme.dataset.sekme;
    if (!Object.hasOwn(EKRANLAR, sekme)) continue;

    const yer = dugme.querySelector("span.g-ikon");

    if (yer) {
      yer.replaceChildren(ikon(IKONLAR[sekme]));
      yer.setAttribute("aria-hidden", "true");
    }

    dugme.type = "button";

    if (!dugme.hasAttribute("aria-label") && !dugme.textContent.trim()) {
      dugme.setAttribute("aria-label", BASLIKLAR[sekme]);
    }

    dugme.addEventListener("click", () => {
      if (sekme === etkinSekme && !etkinVeri.duzenle) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      void git(sekme, {});
    });
  }

  window.addEventListener("popstate", () => {
    void adrestenAc();
  });

  window.addEventListener("hashchange", () => {
    void adrestenAc();
  });

  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }

  const sekme = hashSekmesi();

  const veri = history.state?.kombinSekme === sekme
    ? veriHazirla(sekme, history.state.kombinVeri)
    : {};

  history.replaceState({
    kombinSekme: sekme,
    kombinVeri: veri
  }, "", `#${sekme}`);

  void ciz(sekme, veri);

  if (window.isSecureContext && "serviceWorker" in navigator) {
    // İlk kurulumda değil, yalnız çalışan sürüm değişince haber ver.
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        bildir("Uygulamanın yeni sürümü hazır.", {
          eylem: { etiket: "Yenile", calistir: () => location.reload() }
        });
      }, { once: true });
    }

    navigator.serviceWorker.register("./sw.js").catch(() => {
      bildir("Çevrimdışı kullanım hazırlanamadı. Bağlantınızı kontrol edin.", {
        tur: "hata"
      });
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", baslat, { once: true });
} else {
  baslat();
}
