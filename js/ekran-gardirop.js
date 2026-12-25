import {
  KATEGORILER,
  KATEGORI_ADLARI,
  MEVSIM_ADLARI,
  RESMIYET_ADLARI,
  DESENLER,
  STILLER
} from "./sabitler.js";
import { describe } from "./kumas.js";
import { colorName } from "./renk.js";
import { listItems, deleteItem, favoriSayisi } from "./depo.js";
import { el, ikon, bildir, altSayfa, onay, resimEl } from "./arayuz.js";

let seciliKategori = "";
let cizimSirasi = 0;

function renkNoktasi(renk) {
  const nokta = el("i", {
    class: "renk-nokta",
    "aria-hidden": "true"
  });
  nokta.style.background = renk;
  return nokta;
}

function ozellik(ad, deger) {
  return el("div", {},
    el("dt", {}, ad),
    el("dd", {}, deger)
  );
}

function renkBilgisi(renk) {
  return el("span", {},
    renkNoktasi(renk),
    ` ${colorName(renk)} (${renk.toUpperCase()})`
  );
}

function hata(metin) {
  bildir(metin, { tur: "hata" });
}

export async function goster(kok, baglam) {
  const sira = ++cizimSirasi;

  const altBaslik = el("p", { class: "ust-alt" }, "Parçalar yükleniyor.");
  const baslik = el("header", { class: "ust" },
    el("h1", {}, "Gardırop"),
    altBaslik
  );

  const yukleniyor = el("div", {
    class: "yukleniyor",
    "aria-busy": "true"
  },
    el("span", { class: "halka", "aria-hidden": "true" }),
    el("p", {}, "Gardırop yükleniyor.")
  );

  kok.replaceChildren(baslik, yukleniyor);

  const etkin = () =>
    sira === cizimSirasi && baslik.parentNode === kok;

  let parcalar;
  let ayrintiSirasi = 0;
  let filtreSirasi = 0;
  let siliniyor = false;

  try {
    parcalar = await listItems();
  } catch {
    if (!etkin()) return;

    altBaslik.textContent = "Parçalar okunamadı.";
    yukleniyor.replaceWith(
      el("div", { class: "bos" },
        ikon("uyari"),
        el("h2", {}, "Gardırop açılamadı"),
        el("p", {}, "Telefondaki kayıtlar okunurken bir sorun oluştu."),
        el("button", {
          type: "button",
          class: "dugme ikincil",
          onclick: () => goster(kok, baglam)
        }, "Yeniden dene")
      )
    );
    return;
  }

  if (!etkin()) return;

  const filtreler = el("div", {
    class: "cipler kayar",
    role: "group",
    "aria-label": "Kategoriye göre filtrele"
  });

  const izgara = el("div", { class: "izgara" });

  const ekle = el("button", {
    type: "button",
    class: "dugme birincil genis",
    onclick: () => baglam.git("ekle")
  }, ikon("arti"), "Parça ekle");

  function bosDurum() {
    return el("div", { class: "bos" },
      ikon("dolap"),
      el("h2", {}, "Gardırobun henüz boş"),
      el("p", {}, "İlk parçanın fotoğrafını ekleyerek başlayabilirsin."),
      el("button", {
        type: "button",
        class: "dugme birincil",
        onclick: () => baglam.git("ekle")
      }, ikon("arti"), "Parça ekle")
    );
  }

  function filtreleriCiz() {
    const sayilar = new Map(
      KATEGORILER.map(kategori => [kategori, 0])
    );

    for (const parca of parcalar) {
      sayilar.set(
        parca.kategori,
        (sayilar.get(parca.kategori) ?? 0) + 1
      );
    }

    if (seciliKategori && !sayilar.get(seciliKategori)) {
      seciliKategori = "";
    }

    filtreler.replaceChildren();

    for (const kategori of ["", ...KATEGORILER]) {
      const sayi = kategori ? sayilar.get(kategori) : parcalar.length;
      const ad = kategori ? KATEGORI_ADLARI[kategori] : "Tümü";

      const dugme = el("button", {
        type: "button",
        class: "cip",
        dataset: { kategori },
        "aria-pressed": String(seciliKategori === kategori),
        onclick: () => {
          if (!etkin() || seciliKategori === kategori) return;

          seciliKategori = kategori;

          for (const cip of filtreler.children) {
            cip.setAttribute(
              "aria-pressed",
              String(cip.dataset.kategori === kategori)
            );
          }

          izgarayiCiz();
        }
      }, `${ad} (${sayi})`);

      filtreler.append(dugme);
    }
  }

  function izgarayiCiz() {
    const filtreNo = ++filtreSirasi;

    const gorunenler = seciliKategori
      ? parcalar.filter(parca => parca.kategori === seciliKategori)
      : parcalar;

    altBaslik.textContent = seciliKategori
      ? `${KATEGORI_ADLARI[seciliKategori]} · ${gorunenler.length} parça`
      : `${parcalar.length} parça`;

    izgara.replaceChildren();

    if (!gorunenler.length) {
      izgara.replaceWith(
        el("div", { class: "bos" },
          ikon(seciliKategori || "dolap"),
          el("h2", {}, "Bu kategoride parça yok"),
          el("p", {}, "Yeni bir parça ekleyebilir veya diğer kategorilere bakabilirsin."),
          el("button", {
            type: "button",
            class: "dugme ikincil",
            onclick: () => {
              seciliKategori = "";
              ekraniCiz();
            }
          }, "Tüm parçaları göster")
        )
      );
      return;
    }

    if (izgara.parentNode !== kok) {
      kok.replaceChildren(baslik, filtreler, izgara, ekle);
    }

    for (const parca of gorunenler) {
      const kart = el("button", {
        type: "button",
        class: "kart",
        "aria-label": `${parca.ad}, ${KATEGORI_ADLARI[parca.kategori]}`,
        onclick: () => ayrintiAc(parca, kart)
      });

      const ad = el("span", { class: "kart-ad" }, parca.ad);
      const alt = el("span", { class: "kart-alt" },
        renkNoktasi(parca.renk),
        ` ${KATEGORI_ADLARI[parca.kategori]}`
      );

      kart.append(ad, alt);
      izgara.append(kart);

      Promise.resolve()
        .then(() => resimEl(parca, "kart-resim"))
        .then(resim => {
          if (
            etkin() &&
            filtreNo === filtreSirasi &&
            kart.parentNode === izgara
          ) {
            kart.prepend(resim);
          }
        })
        .catch(() => {
          if (
            etkin() &&
            filtreNo === filtreSirasi &&
            kart.parentNode === izgara
          ) {
            kart.prepend(ikon(parca.kategori));
          }
        });
    }
  }

  function ekraniCiz() {
    if (!etkin()) return;

    if (!parcalar.length) {
      seciliKategori = "";
      altBaslik.textContent = "0 parça";
      kok.replaceChildren(baslik, bosDurum());
      return;
    }

    filtreleriCiz();
    kok.replaceChildren(baslik, filtreler, izgara, ekle);
    izgarayiCiz();
  }

  async function ayrintiAc(parca, kart) {
    if (!etkin() || siliniyor) return;

    const no = ++ayrintiSirasi;

    const ozellikler = el("dl", { class: "ozellikler" },
      ozellik("Kategori", KATEGORI_ADLARI[parca.kategori]),
      parca.alt_tur
        ? ozellik("Alt tür", parca.alt_tur)
        : null,
      ozellik("Ana renk", renkBilgisi(parca.renk)),
      parca.renk2
        ? ozellik("İkinci renk", renkBilgisi(parca.renk2))
        : null,
      ozellik(
        "Resmiyet",
        RESMIYET_ADLARI[parca.resmiyet] ?? "Belirtilmedi"
      ),
      ozellik(
        "Mevsim",
        parca.mevsimler?.length
          ? parca.mevsimler.map(m => MEVSIM_ADLARI[m] ?? m).join(", ")
          : "Belirtilmedi"
      ),
      ozellik(
        "Desen",
        DESENLER[parca.desen] ?? "Belirtilmedi"
      ),
      ozellik(
        "Stil",
        parca.stil?.length
          ? parca.stil.map(stil => STILLER[stil] ?? stil).join(", ")
          : "Belirtilmedi"
      ),
      ozellik(
        "Kumaş",
        parca.kumas?.length ? describe(parca.kumas) : "Belirtilmedi"
      )
    );

    const duzenle = el("button", {
      type: "button",
      class: "dugme birincil",
      onclick: () => {
        if (!etkin() || siliniyor) return;
        sayfa.kapat();
        baglam.git("ekle", { duzenle: parca.id });
      }
    }, ikon("kalem"), "Düzenle");

    const sil = el("button", {
      type: "button",
      class: "dugme tehlike",
      onclick: silmeyiSor
    }, ikon("cop"), "Sil");

    const icerik = el("div", { class: "ayrinti" },
      ozellikler,
      el("div", { class: "eylemler" }, duzenle, sil)
    );

    const sayfa = altSayfa({
      baslik: parca.ad,
      icerik,
      tam: false
    });

    try {
      const resim = await resimEl(parca, "ayrinti-resim");

      if (etkin() && no === ayrintiSirasi && icerik.isConnected) {
        icerik.prepend(resim);
      }
    } catch {
      if (etkin() && no === ayrintiSirasi && icerik.isConnected) {
        icerik.prepend(
          el("p", { class: "uyari" }, "Fotoğraf görüntülenemedi.")
        );
      }
    }

    async function silmeyiSor() {
      if (siliniyor || !etkin()) return;

      siliniyor = true;
      sil.disabled = true;
      duzenle.disabled = true;

      try {
        const sayi = await favoriSayisi(parca.id);

        if (!etkin() || no !== ayrintiSirasi || !icerik.isConnected) {
          return;
        }

        const metin = sayi > 0
          ? `“${parca.ad}” ve bu parçayı içeren ${sayi} favori kombin silinecek. Bu işlem geri alınamaz.`
          : `“${parca.ad}” ve fotoğrafı silinecek. Bu işlem geri alınamaz.`;

        const kabul = await onay({
          baslik: "Parçayı silmek istiyor musun?",
          metin,
          eylem: "Sil",
          tehlikeli: true
        });

        if (!kabul || !etkin() || no !== ayrintiSirasi) return;

        const eskiSira = Array.from(izgara.children).indexOf(kart);

        await deleteItem(parca.id);
        baglam.gardiropDegisti();

        if (!etkin()) return;

        parcalar = parcalar.filter(item => item.id !== parca.id);

        if (icerik.isConnected) sayfa.kapat();

        ekraniCiz();

        bildir("Parça gardıroptan silindi.", { tur: "bilgi" });

        requestAnimationFrame(() => {
          if (!etkin()) return;

          const hedef = izgara.isConnected
            ? izgara.children[Math.max(
                0,
                Math.min(eskiSira, izgara.children.length - 1)
              )]
            : null;

          (hedef ?? kok.querySelector("button"))?.focus();
        });
      } catch {
        if (etkin()) {
          hata("Parça silinemedi. Lütfen yeniden dene.");
        }
      } finally {
        siliniyor = false;
        sil.disabled = false;
        duzenle.disabled = false;
      }
    }
  }

  ekraniCiz();
}
