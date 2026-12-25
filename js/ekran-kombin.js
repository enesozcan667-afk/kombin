import { el, ikon, bildir, resimEl } from "./arayuz.js";
import { ORTAMLAR } from "./sabitler.js";
import { generate } from "./uret.js";
import { listItems, getAyarlar, listFavorites } from "./depo.js";
import { stylistRank, AIError } from "./ai.js";
import {
  favoriAnahtari,
  favoriyiDegistir
} from "./ekran-favoriler.js";

const BILESENLER = {
  renk: "Renk uyumu",
  termal: "Sıcaklığa uygunluk",
  resmiyet: "Ortama uygunluk",
  mevsim: "Mevsim uyumu",
  pratiklik: "Pratiklik"
};

const durum = {
  sicaklik: 20,
  ortam: "gunluk",
  istek: "",
  sonuc: null,
  islem: null,
  surum: 0,
  kart: 0
};

let etkinGorunum = null;

export function sonuclariTemizle() {
  durum.surum++;
  durum.sonuc = null;
  durum.islem = null;
  durum.kart = 0;
  etkinGorunum?.yenile();
}

function havaNotu(derece) {
  if (derece <= -5) return "Çok soğuk, kalın mont ve katmanlar gerekir";
  if (derece <= 8) return "Soğuk, mont gerekir";
  if (derece <= 15) return "Serin, ceket iyi olur";
  if (derece <= 21) return "Ilık, hafif katmanlar yeterli";
  if (derece <= 27) return "Sıcak, ince kıyafetler uygun";
  if (derece <= 34) return "Çok sıcak, hafif kumaşlar seç";
  return "Aşırı sıcak, bol ve nefes alan kumaşlar seç";
}

function puanSinirla(deger) {
  const sayi = Number(deger);
  return Number.isFinite(sayi) ? Math.max(0, Math.min(100, sayi)) : 0;
}

function kombinBasligi(parcalar) {
  const ust = parcalar.find(item => item.kategori === "ust");
  const alt = parcalar.find(item => item.kategori === "alt");
  const elbise = parcalar.find(item => item.kategori === "elbise");

  if (ust && alt) return `${ust.ad} + ${alt.ad}`;
  if (elbise) return elbise.ad;

  return parcalar.map(item => item.ad).filter(Boolean).join(" + ") ||
    "Kombin";
}

function eksikAciklamasi(items) {
  const kategoriler = new Set(items.map(item => item.kategori));

  if (kategoriler.has("elbise")) return null;

  const ust = kategoriler.has("ust");
  const alt = kategoriler.has("alt");

  if (ust && alt) return null;
  if (ust) return "Kombin oluşturmak için bir alt veya elbise ekle.";
  if (alt) return "Kombin oluşturmak için bir üst veya elbise ekle.";

  return "Kombin oluşturmak için bir üst ve bir alt ya da bir elbise ekle.";
}

function bosDurum(metin, baglam) {
  return el("div", { class: "bos" },
    ikon("dolap"),
    el("h2", {}, "Gardırobunu tamamla"),
    el("p", {}, metin),
    el("button", {
      type: "button",
      class: "dugme birincil",
      onclick: () => baglam.git("ekle")
    }, ikon("arti"), "Parça ekle")
  );
}

function yukleniyor(metin) {
  return el("div", {
    class: "yukleniyor",
    "aria-busy": "true",
    role: "status"
  },
  el("span", { class: "halka", "aria-hidden": "true" }),
  el("p", {}, metin));
}

function nedenEl(skor) {
  const bilesenler = el("dl", { class: "bilesenler" });

  for (const [alan, ad] of Object.entries(BILESENLER)) {
    const oran = puanSinirla(Number(skor.bilesenler?.[alan]) * 100);
    const yuzde = Math.round(oran);

    bilesenler.append(
      el("div", {},
        el("dt", {}, ad),
        el("dd", {},
          el("meter", {
            min: "0",
            max: "100",
            value: oran,
            style: { "--p": yuzde },
            "aria-label": ad,
            "aria-valuetext": `%${yuzde}`
          }, `%${yuzde}`),
          ` %${yuzde}`
        )
      )
    );
  }

  const gerekceler = el("ul", { class: "gerekceler" },
    (skor.gerekceler ?? []).map(metin => el("li", {}, metin))
  );

  const notlar = el("ul", { class: "notlar" },
    (skor.notlar ?? []).map(metin => el("li", {}, metin))
  );

  gerekceler.hidden = !gerekceler.childElementCount;
  notlar.hidden = !notlar.childElementCount;

  return el("details", { class: "neden" },
    el("summary", {}, "Neden bu kombin?", ikon("asagi")),
    bilesenler,
    gerekceler,
    notlar
  );
}

function kolajEl(parcalar) {
  return el("div", {
    class: "kolaj",
    "data-adet": parcalar.length
  },
  parcalar.map(item =>
    el("figure", {
      class: "parca",
      "data-kategori": item.kategori
    },
    resimEl(item),
    el("figcaption", {}, item.ad))
  ));
}

function kalbiGuncelle(dugme, secili) {
  dugme.setAttribute("aria-pressed", String(secili));
  dugme.setAttribute(
    "aria-label",
    secili ? "Favorilerden çıkar" : "Favorilere ekle"
  );
  dugme.replaceChildren(ikon(secili ? "kalp-dolu" : "kalp"));
}

function kartEl(kayit, sonuc, gorunum) {
  const { kombin, harman } = kayit;
  const { parcalar, skor, ai_yorum, ai_puan } = kombin;
  const puan = puanSinirla(harman ?? skor.toplam);
  const yuvarlanmis = Math.round(puan);
  const kimlikler = parcalar.map(item => item.id);
  const anahtar = favoriAnahtari(kimlikler);

  const kalp = el("button", {
    type: "button",
    class: "ikon-dugme kalp",
    disabled: !gorunum.favorilerHazir
  });

  kalbiGuncelle(kalp, gorunum.favoriler.has(anahtar));
  gorunum.kalpler.set(anahtar, kalp);

  kalp.addEventListener("click", async () => {
    if (
      kalp.disabled ||
      gorunum.kapali ||
      durum.sonuc !== sonuc
    ) return;

    kalp.disabled = true;
    kalp.setAttribute("aria-busy", "true");

    const ekle = kalp.getAttribute("aria-pressed") !== "true";

    try {
      const secili = await favoriyiDegistir({
        item_ids: kimlikler,
        temp_c: sonuc.sicaklik,
        ortam: sonuc.ortam,
        puan
      }, ekle);

      if (gorunum.kapali || durum.sonuc !== sonuc) return;

      if (secili) {
        gorunum.favoriler.add(anahtar);
      } else {
        gorunum.favoriler.delete(anahtar);
      }

      kalbiGuncelle(kalp, secili);
      bildir(secili ? "Favorilere eklendi." : "Favorilerden çıkarıldı.");
    } catch {
      if (!gorunum.kapali) {
        bildir("Favori güncellenemedi. Yeniden dene.", {
          tur: "hata"
        });
      }
    } finally {
      kalp.disabled = false;
      kalp.removeAttribute("aria-busy");
    }
  });

  const aciklama = [
    `${sonuc.sicaklik} °C`,
    ORTAMLAR[sonuc.ortam] ?? sonuc.ortam,
    `${parcalar.length} parça`
  ];

  if (ai_puan != null) {
    aciklama.push(`Stilist ${Math.round(puanSinirla(ai_puan))}/100`);
  }

  const puanEl = el("div", {
    class: "puan",
    style: { "--p": yuvarlanmis },
    "aria-label": `100 üzerinden ${yuvarlanmis} puan`
  }, el("strong", {}, yuvarlanmis));

  return el("article", { class: "kombin" },
    kolajEl(parcalar),
    el("div", { class: "kombin-bas" },
      puanEl,
      el("div", {},
        el("h2", {}, kombinBasligi(parcalar)),
        el("p", {}, aciklama.join(" · "))
      ),
      kalp
    ),
    ai_yorum
      ? el("blockquote", { class: "yorum" }, ai_yorum)
      : null,
    nedenEl(skor)
  );
}

function seritOlustur(sonuc, gorunum) {
  const serit = el("div", {
    class: "serit",
    role: "region",
    "aria-label": "Kombin önerileri",
    "aria-roledescription": "Kaydırmalı liste",
    tabIndex: 0
  });

  const noktalar = el("div", {
    class: "noktalar",
    "aria-label": "Öneri sırası"
  });

  const kartlar = sonuc.kayitlar.map((kayit, sira) => {
    const kart = kartEl(kayit, sonuc, gorunum);

    kart.setAttribute(
      "aria-label",
      `${sira + 1}. öneri, toplam ${sonuc.kayitlar.length} öneri`
    );

    serit.append(kart);

    noktalar.append(el("span", {
      "aria-current": "false",
      "aria-label": `${sira + 1}. öneri`
    }));

    return kart;
  });

  const denetleyici = new AbortController();
  const { signal } = denetleyici;
  let kare = 0;
  let ilkKare = 0;
  let etkin = -1;

  function noktayiSec(sira) {
    if (sira === etkin || !kartlar[sira]) return;

    etkin = sira;
    durum.kart = sira;

    [...noktalar.children].forEach((nokta, i) => {
      nokta.setAttribute("aria-current", String(i === sira));
    });
  }

  function konumuOku() {
    kare = 0;
    if (!serit.isConnected || gorunum.kapali) return;

    if (serit.scrollLeft <= 1) {
      noktayiSec(0);
      return;
    }

    if (serit.scrollLeft + serit.clientWidth >= serit.scrollWidth - 1) {
      noktayiSec(kartlar.length - 1);
      return;
    }

    const alan = serit.getBoundingClientRect();
    const merkez = alan.left + alan.width / 2;
    let enYakin = 0;
    let mesafe = Infinity;

    kartlar.forEach((kart, i) => {
      const sinir = kart.getBoundingClientRect();
      const uzaklik = Math.abs(sinir.left + sinir.width / 2 - merkez);

      if (uzaklik < mesafe) {
        enYakin = i;
        mesafe = uzaklik;
      }
    });

    noktayiSec(enYakin);
  }

  function kaydirildi() {
    if (!kare) kare = requestAnimationFrame(konumuOku);
  }

  function kartaGit(sira, davranis = "smooth") {
    const kart = kartlar[sira];
    if (!kart) return;

    const ilk = kartlar[0].getBoundingClientRect();
    const hedef = kart.getBoundingClientRect();

    serit.scrollTo({
      left: hedef.left - ilk.left,
      behavior: davranis
    });
  }

  const baslangic = Math.min(
    Math.max(0, durum.kart),
    kartlar.length - 1
  );

  noktayiSec(baslangic);

  ilkKare = requestAnimationFrame(() => {
    if (!serit.isConnected || gorunum.kapali) return;
    if (baslangic > 0) kartaGit(baslangic, "instant");
    kaydirildi();
  });

  serit.addEventListener("scroll", kaydirildi, {
    passive: true,
    signal
  });

  serit.addEventListener("keydown", olay => {
    if (olay.target !== serit) return;

    if (olay.key === "ArrowRight" || olay.key === "ArrowLeft") {
      olay.preventDefault();
      const yon = olay.key === "ArrowRight" ? 1 : -1;
      kartaGit(Math.max(0, Math.min(kartlar.length - 1, etkin + yon)));
    }
  }, { signal });

  const boyutGozlemcisi = new ResizeObserver(kaydirildi);
  boyutGozlemcisi.observe(serit);

  gorunum.seridiTemizle = () => {
    denetleyici.abort();
    boyutGozlemcisi.disconnect();
    cancelAnimationFrame(kare);
    cancelAnimationFrame(ilkKare);
  };

  noktalar.hidden = kartlar.length < 2;

  return [serit, noktalar];
}

async function onerileriHazirla(islem) {
  const { sicaklik, ortam, istek, surum } = islem;
  const [items, ayarlar] = await Promise.all([
    listItems(),
    getAyarlar()
  ]);

  if (durum.surum !== surum) return null;

  const eksik = eksikAciklamasi(items);

  if (eksik) {
    return {
      sicaklik,
      ortam,
      eksik,
      mesajlar: [],
      kayitlar: []
    };
  }

  const { kombinler, mesajlar } = generate(items, sicaklik, ortam, 20);

  const sonuc = {
    sicaklik,
    ortam,
    mesajlar: [...(mesajlar ?? [])],
    kayitlar: kombinler.slice(0, 5).map(kombin => ({
      kombin,
      harman: kombin.skor.toplam
    })),
    yedek: false,
    uyari: null,
    eksik: null
  };

  if (!kombinler.length) {
    sonuc.eksik = mesajlar?.[0] ??
      "Kombin oluşturmak için uygun bir üst ve alt veya elbise ekle.";
    sonuc.mesajlar = [];
    return sonuc;
  }

  if (!ayarlar.ai_acik || !ayarlar.anahtar?.trim()) {
    return sonuc;
  }

  try {
    const siralama = await stylistRank(
      kombinler,
      sicaklik,
      ortam,
      istek,
      {
        topN: 5,
        anahtar: ayarlar.anahtar,
        model: ayarlar.model,
        onFallback() {
          sonuc.yedek = true;
        }
      }
    );

    if (durum.surum !== surum) return null;

    if (Array.isArray(siralama) && siralama.length) {
      sonuc.kayitlar = siralama.slice(0, 5);
    } else {
      sonuc.uyari =
        "Stilistten sonuç alınamadı. Kural puanlarına göre öneriler gösteriliyor.";
    }
  } catch (hata) {
    if (durum.surum !== surum) return null;

    sonuc.uyari = hata instanceof AIError
      ? `${hata.message} Kural puanlarına göre öneriler gösteriliyor.`
      : "Stilist değerlendirmesi tamamlanamadı. Kural önerileri gösteriliyor.";
  }

  return sonuc;
}

async function oner() {
  if (durum.islem) return;

  const islem = {
    sicaklik: durum.sicaklik,
    ortam: durum.ortam,
    istek: durum.istek.trim(),
    surum: durum.surum
  };

  durum.islem = islem;
  durum.sonuc = null;
  durum.kart = 0;
  etkinGorunum?.yenile();

  try {
    const sonuc = await onerileriHazirla(islem);

    if (durum.islem !== islem || durum.surum !== islem.surum) return;

    durum.sonuc = sonuc;
  } catch {
    if (durum.islem === islem) {
      durum.sonuc = {
        hata: "Öneriler hazırlanamadı. Gardırobunu kontrol edip yeniden dene.",
        kayitlar: [],
        mesajlar: []
      };
    }
  } finally {
    if (durum.islem === islem) {
      durum.islem = null;
      etkinGorunum?.yenile();
      etkinGorunum?.sonucaKaydir();
    }
  }
}

export async function goster(kok, baglam) {
  etkinGorunum?.kapat();

  const denetleyici = new AbortController();
  const { signal } = denetleyici;

  const gorunum = {
    kapali: false,
    favoriler: new Set(),
    favorilerHazir: false,
    kalpler: new Map(),
    seridiTemizle: null,
    yenile() {},
    sonucaKaydir() {},
    kapat() {
      if (gorunum.kapali) return;

      gorunum.kapali = true;
      denetleyici.abort();
      gorunum.seridiTemizle?.();
      gorunum.kalpler.clear();

      if (etkinGorunum === gorunum) etkinGorunum = null;
    }
  };

  etkinGorunum = gorunum;

  kok.addEventListener("ekran:kapat", gorunum.kapat, {
    once: true,
    signal
  });

  const azalt = el("button", {
    type: "button",
    class: "ikon-dugme",
    "aria-label": "Sıcaklığı bir derece azalt"
  }, ikon("eksi"));

  const arttir = el("button", {
    type: "button",
    class: "ikon-dugme",
    "aria-label": "Sıcaklığı bir derece artır"
  }, ikon("arti"));

  const derece = el("output", {
    class: "derece",
    "aria-label": "Sıcaklık",
    "aria-live": "polite",
    for: "kombin-sicaklik"
  });

  const surgu = el("input", {
    id: "kombin-sicaklik",
    type: "range",
    class: "surgu",
    min: "-15",
    max: "40",
    step: "1",
    value: durum.sicaklik,
    "aria-label": "Hava sıcaklığı"
  });

  const hava = el("p", { class: "hava-not" });

  const havaKarti = el("div", { class: "hava" },
    el("section", {
      class: "sicaklik",
      "aria-label": "Hava sıcaklığı"
    }, azalt, derece, arttir),
    surgu,
    hava
  );

  function sicakligiGuncelle(deger) {
    durum.sicaklik = Math.min(40, Math.max(-15, Math.round(deger)));

    derece.textContent = `${durum.sicaklik}°`;
    // Kartın rengi: 0 °C ve altı soğuk, 32 °C ve üstü sıcak.
    havaKarti.style.setProperty(
      "--isi",
      String(Math.min(1, Math.max(0, durum.sicaklik / 32)))
    );
    surgu.value = String(durum.sicaklik);
    surgu.setAttribute("aria-valuetext", `${durum.sicaklik} derece`);
    hava.textContent = havaNotu(durum.sicaklik);
    azalt.disabled = durum.sicaklik <= -15;
    arttir.disabled = durum.sicaklik >= 40;
  }

  azalt.addEventListener("click", () => {
    sicakligiGuncelle(durum.sicaklik - 1);
  }, { signal });

  arttir.addEventListener("click", () => {
    sicakligiGuncelle(durum.sicaklik + 1);
  }, { signal });

  surgu.addEventListener("input", () => {
    sicakligiGuncelle(surgu.valueAsNumber);
  }, { signal });

  sicakligiGuncelle(durum.sicaklik);

  const ortamlar = el("div", {
    class: "cipler kayar",
    role: "group",
    "aria-label": "Ortam"
  });

  for (const [kod, ad] of Object.entries(ORTAMLAR)) {
    const cip = el("button", {
      type: "button",
      class: "cip",
      "aria-pressed": String(kod === durum.ortam),
      "data-ortam": kod
    }, ad);

    cip.addEventListener("click", () => {
      durum.ortam = kod;

      for (const dugme of ortamlar.children) {
        dugme.setAttribute(
          "aria-pressed",
          String(dugme.dataset.ortam === kod)
        );
      }
    }, { signal });

    ortamlar.append(cip);
  }

  const istek = el("textarea", {
    rows: "2",
    placeholder: "Örneğin, rahat ve sade bir kombin",
    value: durum.istek,
    "aria-describedby": "kombin-istek-not"
  });

  istek.addEventListener("input", () => {
    durum.istek = istek.value;
  }, { signal });

  const istekAlani = el("label", {
    class: "alan",
    hidden: true
  },
  el("span", { class: "alan-ad" }, "Özel istek (isteğe bağlı)"),
  istek,
  el("small", {
    id: "kombin-istek-not",
    class: "alan-not"
  }, "Yapay zekâ kombinleri bu isteğe göre sıralar."));

  const onerDugmesi = el("button", {
    type: "button",
    class: "dugme birincil genis",
    disabled: true
  }, ikon("yildiz"), "Kombin öner");

  onerDugmesi.addEventListener("click", () => {
    void oner();
  }, { signal });

  const sonuclar = el("section", {
    "aria-label": "Kombin önerileri"
  });

  kok.replaceChildren(
    el("header", { class: "ust" },
      el("h1", {}, "Bugün ne giysem?"),
      el("p", { class: "ust-alt" }, "Sıcaklığı ve gideceğin ortamı seç.")
    ),
    havaKarti,
    ortamlar,
    istekAlani,
    onerDugmesi,
    sonuclar
  );

  let hazir = false;
  let eksik = null;
  let favoriSurumu = 0;

  async function favorileriOku() {
    const sira = ++favoriSurumu;

    try {
      const favoriler = await listFavorites();

      if (gorunum.kapali || sira !== favoriSurumu) return;

      gorunum.favoriler = new Set(
        favoriler.map(favori => favoriAnahtari(favori.item_ids))
      );

      gorunum.favorilerHazir = true;

      for (const [anahtar, kalp] of gorunum.kalpler) {
        kalbiGuncelle(kalp, gorunum.favoriler.has(anahtar));

        if (!kalp.hasAttribute("aria-busy")) {
          kalp.disabled = false;
        }
      }
    } catch {
      if (gorunum.kapali || sira !== favoriSurumu) return;

      gorunum.favorilerHazir = true;

      for (const kalp of gorunum.kalpler.values()) {
        if (!kalp.hasAttribute("aria-busy")) kalp.disabled = false;
      }

      bildir("Favoriler okunamadı. İşlem sırasında yeniden kontrol edilecek.", {
        tur: "hata"
      });
    }
  }

  window.addEventListener("kombin:favoriler-degisti", () => {
    void favorileriOku();
  }, { signal });

  gorunum.sonucaKaydir = () => {
    const azHareket = matchMedia("(prefers-reduced-motion: reduce)").matches;
    sonuclar.scrollIntoView({
      behavior: azHareket ? "instant" : "smooth",
      block: "start"
    });
  };

  gorunum.yenile = () => {
    if (gorunum.kapali) return;

    gorunum.seridiTemizle?.();
    gorunum.seridiTemizle = null;
    gorunum.kalpler.clear();
    sonuclar.replaceChildren();

    const mesgul = Boolean(durum.islem);

    onerDugmesi.disabled = !hazir || mesgul;
    onerDugmesi.setAttribute("aria-busy", String(mesgul));

    onerDugmesi.replaceChildren(
      ikon("yildiz"),
      mesgul ? "Öneriler hazırlanıyor" : "Kombin öner"
    );

    if (mesgul) {
      sonuclar.append(yukleniyor("Gardırobuna uygun kombinler hazırlanıyor."));
      return;
    }

    const sonuc = durum.sonuc;

    if (!sonuc) {
      if (eksik) sonuclar.append(bosDurum(eksik, baglam));
      return;
    }

    if (sonuc.hata) {
      sonuclar.append(el("p", {
        class: "uyari",
        role: "alert"
      }, sonuc.hata));
      return;
    }

    if (sonuc.eksik) {
      sonuclar.append(bosDurum(sonuc.eksik, baglam));
      return;
    }

    for (const mesaj of sonuc.mesajlar) {
      sonuclar.append(el("p", { class: "uyari" }, mesaj));
    }

    if (sonuc.yedek) {
      sonuclar.append(el("p", { class: "bilgi" },
        "Seçtiğin model yoğun ya da kotası dolu, yedek model kullanıldı."
      ));
    }

    if (sonuc.uyari) {
      sonuclar.append(el("p", {
        class: "uyari",
        role: "status"
      }, sonuc.uyari));
    }

    if (sonuc.kayitlar.length) {
      sonuclar.append(...seritOlustur(sonuc, gorunum));
    }
  };

  gorunum.yenile();

  const favoriOkuma = favorileriOku();

  try {
    const [ayarlar, items] = await Promise.all([
      getAyarlar(),
      listItems()
    ]);

    if (gorunum.kapali) return gorunum.kapat;

    istekAlani.hidden = !(ayarlar.ai_acik && ayarlar.anahtar?.trim());
    eksik = eksikAciklamasi(items);
    hazir = true;
    gorunum.yenile();
  } catch {
    if (!gorunum.kapali) {
      hazir = true;
      gorunum.yenile();

      sonuclar.prepend(el("p", {
        class: "uyari",
        role: "alert"
      }, "Gardırop veya ayarlar okunamadı. Yeniden öneri almayı dene."));
    }
  }

  await favoriOkuma;
  return gorunum.kapat;
}
