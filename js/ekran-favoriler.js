import { el, ikon, bildir, resimEl } from "./arayuz.js";
import { ORTAMLAR } from "./sabitler.js";
import {
  listFavorites,
  listItems,
  addFavorite,
  deleteFavorite
} from "./depo.js";

let islemSirasi = Promise.resolve();
let etkinGorunum = null;
let gardiropSurumu = 0;

window.addEventListener("kombin:gardirop-degisti", () => {
  gardiropSurumu++;
});

export function favoriAnahtari(itemIds) {
  return [...new Set(itemIds ?? [])]
    .sort((a, b) => a - b)
    .join(",");
}

function sirayaAl(islem) {
  const sonuc = islemSirasi.then(islem, islem);
  islemSirasi = sonuc.catch(() => {});
  return sonuc;
}

function degisikligiDuyur() {
  window.dispatchEvent(new Event("kombin:favoriler-degisti"));
}

function favoriVerisi(favori) {
  return {
    item_ids: [...favori.item_ids],
    temp_c: favori.temp_c,
    ortam: favori.ortam,
    puan: favori.puan
  };
}

export function favoriyiDegistir(veri, ekle) {
  const anahtar = favoriAnahtari(veri.item_ids);
  const surum = gardiropSurumu;

  return sirayaAl(async () => {
    if (!anahtar || surum !== gardiropSurumu) {
      throw new Error("Gardırop değişti.");
    }

    const favoriler = await listFavorites();
    const eslesenler = favoriler.filter(favori =>
      favoriAnahtari(favori.item_ids) === anahtar
    );

    if (ekle) {
      if (eslesenler.length) return true;

      const items = await listItems();
      const kimlikler = new Set(items.map(item => item.id));

      if (
        surum !== gardiropSurumu ||
        !veri.item_ids.every(id => kimlikler.has(id))
      ) {
        throw new Error("Kombindeki bazı parçalar artık gardıropta yok.");
      }

      await addFavorite(favoriVerisi(veri));
      degisikligiDuyur();
      return true;
    }

    for (const favori of eslesenler) {
      if (surum !== gardiropSurumu) {
        throw new Error("Gardırop değişti.");
      }

      await deleteFavorite(favori.id);
    }

    if (eslesenler.length) degisikligiDuyur();
    return false;
  });
}

function tarihMetni(tarih) {
  const zaman = new Date(tarih);

  if (Number.isNaN(zaman.getTime())) {
    return "Tarih bilinmiyor";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(zaman);
}

function baslikMetni(parcalar) {
  const bulunanlar = parcalar.filter(Boolean);
  const ust = bulunanlar.find(item => item.kategori === "ust");
  const alt = bulunanlar.find(item => item.kategori === "alt");
  const elbise = bulunanlar.find(item => item.kategori === "elbise");

  if (ust && alt) return `${ust.ad} + ${alt.ad}`;
  if (elbise) return elbise.ad;

  return bulunanlar.map(item => item.ad).filter(Boolean).join(" + ") ||
    "Kayıtlı kombin";
}

function bosDurum(baglam) {
  return el("div", { class: "bos" },
    ikon("kalp"),
    el("h2", {}, "Henüz favorin yok"),
    el("p", {},
      "Beğendiğin kombinleri kalp düğmesiyle buraya kaydedebilirsin."
    ),
    el("button", {
      type: "button",
      class: "dugme birincil",
      onclick: () => baglam.git("kombin")
    }, ikon("hanger"), "Kombin önerilerine git")
  );
}

function favoriKolaji(parcalar) {
  const kolaj = el("div", {
    class: "kolaj",
    "data-adet": Math.max(1, parcalar.length)
  });

  const liste = parcalar.length ? parcalar : [null];

  for (const item of liste) {
    const fig = el("figure", {
      class: "parca",
      "data-kategori": item?.kategori ?? "eksik"
    });

    if (item) {
      fig.append(
        resimEl(item),
        el("figcaption", {}, item.ad)
      );
    } else {
      fig.append(
        el("div", {
          role: "img",
          "aria-label": "Parça bulunamadı"
        }, ikon("hanger")),
        el("figcaption", {}, "Parça bulunamadı")
      );
    }

    kolaj.append(fig);
  }

  return kolaj;
}

async function favoriyiSil(favori, dugme, gorunum) {
  if (dugme.disabled || gorunum.kapali) return;

  dugme.disabled = true;
  dugme.setAttribute("aria-busy", "true");

  const surum = gardiropSurumu;

  try {
    const silindi = await sirayaAl(async () => {
      if (surum !== gardiropSurumu) return false;

      const favoriler = await listFavorites();
      const mevcut = favoriler.find(kayit => kayit.id === favori.id);

      if (
        !mevcut ||
        mevcut.tarih !== favori.tarih ||
        favoriAnahtari(mevcut.item_ids) !== favoriAnahtari(favori.item_ids)
      ) {
        return false;
      }

      if (surum !== gardiropSurumu) return false;

      await deleteFavorite(favori.id);
      return true;
    });

    degisikligiDuyur();

    if (!silindi) {
      bildir("Favori listesi değişti. Liste yenilendi.");
      return;
    }

    bildir("Kombin favorilerden çıkarıldı.", {
      eylem: {
        etiket: "Geri al",
        async calistir() {
          if (surum !== gardiropSurumu) {
            bildir("Gardırop değiştiği için favori geri alınamadı.", {
              tur: "hata"
            });
            return;
          }

          try {
            await favoriyiDegistir(favoriVerisi(favori), true);
            bildir("Favori geri alındı.");
          } catch {
            bildir("Favori geri alınamadı. Kombindeki parçaları kontrol edin.", {
              tur: "hata"
            });
          }
        }
      }
    });
  } catch {
    if (!gorunum.kapali) {
      bildir("Favori silinemedi. Lütfen yeniden deneyin.", {
        tur: "hata"
      });
    }
  } finally {
    dugme.disabled = false;
    dugme.removeAttribute("aria-busy");
  }
}

function favoriKarti(favori, itemHaritasi, gorunum) {
  const parcalar = (favori.item_ids ?? []).map(id =>
    itemHaritasi.get(id) ?? null
  );

  const eksikAdet = parcalar.filter(item => !item).length;
  const baslik = baslikMetni(parcalar);
  const sayi = Number(favori.puan);
  const puan = Number.isFinite(sayi)
    ? Math.round(Math.max(0, Math.min(100, sayi)))
    : 0;

  const kosullar = [
    tarihMetni(favori.tarih),
    Number.isFinite(favori.temp_c) ? `${favori.temp_c} °C` : null,
    ORTAMLAR[favori.ortam] ?? favori.ortam
  ].filter(Boolean).join(" · ");

  const sil = el("button", {
    type: "button",
    class: "ikon-dugme kalp",
    "aria-label": `${baslik} kombinini favorilerden çıkar`,
    "aria-pressed": "true"
  }, ikon("kalp-dolu"));

  sil.addEventListener("click", () => {
    void favoriyiSil(favori, sil, gorunum);
  }, { signal: gorunum.denetleyici.signal });

  const kart = el("article", {
    class: "kombin",
    "aria-label": baslik
  },
  favoriKolaji(parcalar),
  el("div", { class: "kombin-bas" },
    el("div", {
      class: "puan",
      style: { "--p": puan },
      "aria-label": `100 üzerinden ${puan} puan`
    }, el("strong", {}, puan)),
    el("div", {},
      el("h2", {}, baslik),
      el("p", {}, kosullar)
    ),
    sil
  ));

  if (eksikAdet || !parcalar.length) {
    kart.append(el("p", { class: "uyari" },
      eksikAdet
        ? `Bu kombindeki ${eksikAdet} parça artık gardıropta bulunmuyor.`
        : "Bu kombine ait parçalar bulunamadı."
    ));
  }

  return kart;
}

export async function goster(kok, baglam) {
  etkinGorunum?.kapat();

  const denetleyici = new AbortController();
  const { signal } = denetleyici;

  const gorunum = {
    kapali: false,
    denetleyici,
    sira: 0,
    kapat() {
      if (gorunum.kapali) return;

      gorunum.kapali = true;
      gorunum.sira++;
      denetleyici.abort();

      if (etkinGorunum === gorunum) etkinGorunum = null;
    }
  };

  etkinGorunum = gorunum;

  kok.addEventListener("ekran:kapat", gorunum.kapat, {
    once: true,
    signal
  });

  const altBaslik = el("p", { class: "ust-alt" },
    "Kaydettiğin kombinler"
  );

  const baslik = el("header", { class: "ust" },
    el("h1", {}, "Favoriler"),
    altBaslik
  );

  const liste = el("section", {
    "aria-label": "Kayıtlı kombinler",
    "aria-busy": "true"
  });

  liste.append(el("div", {
    class: "yukleniyor",
    "aria-busy": "true",
    role: "status"
  },
  el("span", { class: "halka", "aria-hidden": "true" }),
  el("p", {}, "Favoriler yükleniyor.")));

  kok.replaceChildren(baslik, liste);

  async function yenile() {
    const sira = ++gorunum.sira;
    liste.setAttribute("aria-busy", "true");

    try {
      await islemSirasi;

      const [favoriler, items] = await Promise.all([
        listFavorites(),
        listItems()
      ]);

      if (gorunum.kapali || sira !== gorunum.sira) return;

      const itemHaritasi = new Map(items.map(item => [item.id, item]));

      const sirali = [...favoriler].sort((a, b) => {
        const aZaman = Date.parse(a.tarih);
        const bZaman = Date.parse(b.tarih);

        return (
          (Number.isFinite(bZaman) ? bZaman : 0) -
          (Number.isFinite(aZaman) ? aZaman : 0)
        ) || b.id - a.id;
      });

      altBaslik.textContent = sirali.length
        ? `${sirali.length} kayıtlı kombin`
        : "Kaydettiğin kombinler";

      if (!sirali.length) {
        liste.replaceChildren(bosDurum(baglam));
        return;
      }

      const icerik = document.createDocumentFragment();

      for (const favori of sirali) {
        icerik.append(favoriKarti(favori, itemHaritasi, gorunum));
      }

      liste.replaceChildren(icerik);
    } catch {
      if (gorunum.kapali || sira !== gorunum.sira) return;

      liste.replaceChildren(
        el("div", { class: "bos" },
          ikon("uyari"),
          el("h2", {}, "Favoriler yüklenemedi"),
          el("p", {}, "Kayıtlı kombinlere şu anda ulaşılamıyor."),
          el("button", {
            type: "button",
            class: "dugme birincil",
            onclick: () => {
              void yenile();
            }
          }, "Yeniden dene")
        )
      );
    } finally {
      if (!gorunum.kapali && sira === gorunum.sira) {
        liste.setAttribute("aria-busy", "false");
      }
    }
  }

  window.addEventListener("kombin:favoriler-degisti", () => {
    void yenile();
  }, { signal });

  await yenile();
  return gorunum.kapat;
}
