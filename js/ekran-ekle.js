import {
  KATEGORILER,
  KATEGORI_ADLARI,
  MEVSIMLER,
  MEVSIM_ADLARI,
  RESMIYET_ADLARI,
  DESENLER,
  STILLER
} from "./sabitler.js";
import {
  MALZEMELER,
  MALZEME_ADLARI,
  parseLabel,
  validate
} from "./kumas.js";
import {
  getItem,
  addItem,
  updateItem,
  getAyarlar,
  resimBlob
} from "./depo.js";
import { hazirla, GorselHatasi } from "./resim.js";
import { analyzeImage, AIError, MODEL_VARSAYILAN } from "./ai.js";
import { el, ikon, bildir, resimEl } from "./arayuz.js";

let cizimSirasi = 0;

const HEX = /^#[0-9a-f]{6}$/i;

function alan(ad, girdi, not = "") {
  return el("label", { class: "alan" },
    el("span", { class: "alan-ad" }, ad),
    girdi,
    not ? el("small", { class: "alan-not" }, not) : null
  );
}

function secim(secenekler, deger, yerTutucu = "") {
  const liste = el("select", {});

  if (yerTutucu) {
    liste.append(el("option", { value: "" }, yerTutucu));
  }

  for (const [anahtar, ad] of Object.entries(secenekler)) {
    liste.append(el("option", { value: anahtar }, ad));
  }

  liste.value = deger ?? "";
  return liste;
}

function hata(metin) {
  bildir(metin, { tur: "hata" });
}

function yukleme(metin) {
  return el("div", {
    class: "yukleniyor",
    "aria-busy": "true"
  },
    el("span", { class: "halka", "aria-hidden": "true" }),
    el("p", {}, metin)
  );
}

function gecerliRenkler(renkler) {
  if (!Array.isArray(renkler)) return [];

  return renkler
    .filter(renk => typeof renk === "string" && HEX.test(renk))
    .map(renk => renk.toLowerCase());
}

export async function goster(kok, baglam) {
  const sira = ++cizimSirasi;
  const duzenleId = baglam.veri?.duzenle;
  const duzenleme = duzenleId !== undefined && duzenleId !== null;

  const baslik = el("header", { class: "ust" },
    el("h1", {}, duzenleme ? "Parçayı düzenle" : "Parça ekle"),
    el("p", { class: "ust-alt" },
      duzenleme
        ? "Bilgileri güncelle veya fotoğrafı değiştir."
        : "Fotoğrafını seç, bilgilerini kontrol et ve kaydet."
    )
  );

  kok.replaceChildren(baslik, yukleme("Form hazırlanıyor."));

  const etkin = () =>
    sira === cizimSirasi && baslik.parentNode === kok;

  let ayarlar;
  let mevcut;

  try {
    [ayarlar, mevcut] = await Promise.all([
      getAyarlar(),
      duzenleme ? getItem(duzenleId) : Promise.resolve(null)
    ]);
  } catch {
    if (!etkin()) return;

    kok.replaceChildren(baslik,
      el("div", { class: "bos" },
        ikon("uyari"),
        el("h2", {}, "Form açılamadı"),
        el("p", {}, "Kayıtlar okunurken bir sorun oluştu."),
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

  if (duzenleme && !mevcut) {
    kok.replaceChildren(baslik,
      el("div", { class: "bos" },
        ikon("dolap"),
        el("h2", {}, "Parça bulunamadı"),
        el("p", {}, "Bu parça gardıroptan silinmiş olabilir."),
        el("button", {
          type: "button",
          class: "dugme birincil",
          onclick: () => baglam.git("gardirop")
        }, "Gardıroba dön")
      )
    );
    return;
  }

  const aiEtkin = Boolean(ayarlar.ai_acik && ayarlar.anahtar?.trim());
  const dokunulan = new Set();

  let fotoNo = 0;
  let analizNo = 0;
  let yeniBlob = null;
  let fotoRenkleri = [];
  let onizlemeUrl = null;
  let hazirlaniyor = false;
  let analizSuruyor = false;
  let kaydediliyor = false;
  let tamamlandi = false;

  const form = el("form", {
    novalidate: true,
    onsubmit: kaydet
  });

  function dokun(alanAdi) {
    dokunulan.add(alanAdi);
  }

  function izle(girdi, alanAdi) {
    const degisti = () => dokun(alanAdi);
    girdi.addEventListener("input", degisti);
    girdi.addEventListener("change", degisti);
    return girdi;
  }

  function onizlemeBirak() {
    if (onizlemeUrl) {
      URL.revokeObjectURL(onizlemeUrl);
      onizlemeUrl = null;
    }
  }

  const gozlemci = new MutationObserver(() => {
    if (!etkin()) {
      fotoNo++;
      analizNo++;
      onizlemeBirak();
      gozlemci.disconnect();
    }
  });

  gozlemci.observe(kok, { childList: true });

  const onizleme = el("figure", {
    class: "onizleme",
    hidden: true
  });

  const fotoDurumu = el("div", {
    "aria-live": "polite"
  });

  const analizDurumu = el("div", {
    "aria-live": "polite"
  });

  const renkUyarisi = el("p", {
    class: "uyari",
    hidden: true
  }, "Renkler fotoğraftan hesaplandı. Arka plan karışmış olabilir, kontrol edin.");

  const fotoGirdileri = [];

  function fotoSecici(ad, ikonAdi, kamera) {
    const girdi = el("input", {
      type: "file",
      accept: "image/*",
      capture: kamera ? "environment" : null,
      class: "gizli-girdi",
      "aria-label": ad,
      // Aynı dosya yeniden seçilebilsin. Seçimden sonra temizlenirse bazı
      // telefonlarda dosyaya erişim okunmadan kapanabilir.
      onclick: event => {
        event.currentTarget.value = "";
      },
      onchange: event => {
        const dosya = event.currentTarget.files?.[0];

        if (dosya && !kaydediliyor) {
          fotografSec(dosya);
        }
      }
    });

    fotoGirdileri.push(girdi);

    return el("label", { class: "foto-dugme" },
      ikon(ikonAdi),
      ad,
      girdi
    );
  }

  const fotoSec = el("div", { class: "foto-sec" },
    fotoSecici("Kamera", "kamera", true),
    fotoSecici("Galeri", "galeri", false)
  );

  const yeniden = el("button", {
    type: "button",
    class: "dugme ikincil genis",
    disabled: true,
    onclick: yenidenDoldur
  }, "Yeniden doldur");

  const aiBilgisi = aiEtkin
    ? null
    : el("p", { class: "bilgi" },
        ayarlar.ai_acik
          ? "API anahtarı kayıtlı değil. "
          : "Yapay zekâ kapalı. ",
        el("button", {
          type: "button",
          class: "dugme sade",
          onclick: () => baglam.git("ayarlar")
        }, "Ayarlar")
      );

  const ad = izle(el("input", {
    type: "text",
    value: mevcut?.ad ?? "",
    required: true,
    autocomplete: "off",
    placeholder: "Örneğin beyaz keten gömlek"
  }), "ad");

  const kategori = izle(
    secim(
      Object.fromEntries(
        KATEGORILER.map(k => [k, KATEGORI_ADLARI[k]])
      ),
      mevcut?.kategori ?? "",
      "Kategori seç"
    ),
    "kategori"
  );

  kategori.required = true;

  const altTur = izle(el("input", {
    type: "text",
    value: mevcut?.alt_tur ?? "",
    placeholder: "Örneğin gömlek",
    autocomplete: "off"
  }), "alt_tur");

  const desen = izle(
    secim(DESENLER, mevcut?.desen ?? "duz"),
    "desen"
  );

  const renk = izle(el("input", {
    type: "color",
    value: mevcut?.renk ?? "#808080"
  }), "renk");

  const renk2 = izle(el("input", {
    type: "color",
    value: mevcut?.renk2 ?? "#ffffff",
    disabled: !mevcut?.renk2
  }), "renk2");

  const ikinciRenkVar = el("input", {
    type: "checkbox",
    role: "switch",
    checked: Boolean(mevcut?.renk2),
    onchange: () => {
      dokun("renk2");
      renk2.disabled = !ikinciRenkVar.checked;
    }
  });

  const renkler = el("div", { class: "renkler" },
    el("label", { class: "renk" },
      renk,
      el("span", {}, "Ana renk")
    ),
    el("label", { class: "renk" },
      renk2,
      el("span", {}, "İkinci renk")
    )
  );

  function cipGrubu(etiket, secenekler, ilkDeger, tek, alanAdi) {
    const grup = el("div", {
      class: "cipler",
      role: "group",
      "aria-label": etiket
    });

    const secilenler = new Set(
      tek ? [String(ilkDeger)] : (ilkDeger ?? []).map(String)
    );

    const dugmeler = new Map();

    function yenile() {
      for (const [deger, dugme] of dugmeler) {
        dugme.setAttribute("aria-pressed", String(secilenler.has(deger)));
      }
    }

    for (const [deger, ad] of Object.entries(secenekler)) {
      const dugme = el("button", {
        type: "button",
        class: "cip",
        "aria-pressed": String(secilenler.has(deger)),
        onclick: () => {
          dokun(alanAdi);

          if (tek) {
            secilenler.clear();
            secilenler.add(deger);
          } else if (secilenler.has(deger)) {
            secilenler.delete(deger);
          } else {
            secilenler.add(deger);
          }

          yenile();
        }
      }, ad);

      dugmeler.set(deger, dugme);
      grup.append(dugme);
    }

    return {
      grup,

      oku() {
        const degerler = [...dugmeler.keys()]
          .filter(deger => secilenler.has(deger));

        return tek ? degerler[0] : degerler;
      },

      yaz(deger) {
        const degerler = tek ? [String(deger)] : deger;

        if (!Array.isArray(degerler)) return;

        const uygun = degerler
          .map(String)
          .filter(anahtar => dugmeler.has(anahtar));

        if (tek && !uygun.length) return;

        secilenler.clear();

        for (const anahtar of uygun) {
          secilenler.add(anahtar);
        }

        yenile();
      }
    };
  }

  const resmiyet = cipGrubu(
    "Resmiyet",
    RESMIYET_ADLARI,
    mevcut?.resmiyet ?? 2,
    true,
    "resmiyet"
  );

  const mevsimler = cipGrubu(
    "Mevsimler",
    Object.fromEntries(
      MEVSIMLER.map(m => [m, MEVSIM_ADLARI[m]])
    ),
    mevcut?.mevsimler ?? [],
    false,
    "mevsimler"
  );

  const stil = cipGrubu(
    "Stil",
    STILLER,
    mevcut?.stil ?? [],
    false,
    "stil"
  );

  const kumasSatirlari = el("div", {});
  const kumasNotu = el("p", {
    class: "uyari",
    hidden: true
  }, "Bu, fotoğraftan yapılan bir tahmin. Etiketle karşılaştır, doğruysa Etiketten doldur'a dokun.");

  const kumasHatasi = el("p", {
    class: "uyari",
    role: "alert",
    hidden: true
  });

  const etiket = el("textarea", {
    rows: 2,
    placeholder: "%60 pamuk, %40 polyester",
    oninput: () => {
      dokun("kumas");
      kumasHatasi.hidden = true;
    }
  });

  const malzemeAdlari = Object.fromEntries(
    Object.keys(MALZEMELER).map(anahtar => [
      anahtar,
      MALZEME_ADLARI[anahtar] ?? anahtar
    ])
  );

  function kumasaDokun() {
    dokun("kumas");
    kumasNotu.hidden = true;
    kumasHatasi.hidden = true;
  }

  function kumasSatiriEkle(parca = null) {
    const malzeme = secim(
      malzemeAdlari,
      parca?.material ?? "",
      "Malzeme seç"
    );

    malzeme.setAttribute("aria-label", "Kumaş malzemesi");
    malzeme.addEventListener("change", kumasaDokun);

    const yuzde = el("input", {
      type: "number",
      min: "0",
      max: "100",
      step: "any",
      inputmode: "decimal",
      value: parca?.percent ?? "",
      placeholder: "%",
      "aria-label": "Malzeme yüzdesi",
      oninput: kumasaDokun
    });

    const satir = el("div", { class: "kumas-satir" },
      malzeme,
      yuzde,
      el("button", {
        type: "button",
        class: "ikon-dugme",
        "aria-label": "Kumaş satırını kaldır",
        onclick: () => {
          kumasaDokun();
          const sonraki = satir.nextElementSibling
            ?? satir.previousElementSibling;

          satir.remove();

          if (sonraki) {
            sonraki.querySelector("select")?.focus();
          } else {
            satirEkle.focus();
          }
        }
      }, ikon("eksi"))
    );

    kumasSatirlari.append(satir);
    return malzeme;
  }

  function kumasYaz(parcalar) {
    kumasSatirlari.replaceChildren();

    for (const parca of parcalar) {
      kumasSatiriEkle(parca);
    }
  }

  function kumasOku() {
    return Array.from(kumasSatirlari.children, satir => {
      const malzeme = satir.querySelector("select");
      const yuzde = satir.querySelector("input");

      return {
        material: malzeme.value,
        percent: yuzde.valueAsNumber
      };
    });
  }

  function kumasHataGoster(metin) {
    kumasBolumu.open = true;
    kumasHatasi.textContent = metin;
    kumasHatasi.hidden = false;
  }

  const satirEkle = el("button", {
    type: "button",
    class: "dugme sade",
    onclick: () => {
      kumasaDokun();
      kumasSatiriEkle().focus();
    }
  }, ikon("arti"), "Malzeme ekle");

  const etikettenDoldur = el("button", {
    type: "button",
    class: "dugme ikincil",
    onclick: () => {
      kumasaDokun();

      const parcalar = parseLabel(etiket.value.trim());

      if (!parcalar.length) {
        kumasHataGoster(
          "Etiket okunamadı. Malzeme adlarını ve yüzdelerini kontrol et."
        );
        etiket.focus();
        return;
      }

      kumasYaz(parcalar);

      const hatalar = validate(parcalar);

      if (hatalar.length) {
        kumasHataGoster(hatalar.join(" "));
      }
    }
  }, "Etiketten doldur");

  const kumasBolumu = el("details", { class: "bolum" },
    el("summary", {}, "Kumaş bilgisi (isteğe bağlı)"),
    kumasNotu,
    alan(
      "Etiket metni",
      etiket,
      "Malzeme adlarını yüzdeleriyle birlikte gir."
    ),
    etikettenDoldur,
    kumasSatirlari,
    satirEkle,
    kumasHatasi
  );

  kumasYaz(mevcut?.kumas ?? []);

  const kaydetDugmesi = el("button", {
    type: "submit",
    class: "dugme birincil genis"
  }, duzenleme ? "Değişiklikleri kaydet" : "Gardıroba ekle");

  const iptal = el("button", {
    type: "button",
    class: "dugme sade genis",
    onclick: () => {
      if (!kaydediliyor) baglam.git("gardirop");
    }
  }, "Vazgeç");

  form.append(
    el("section", { class: "bolum" },
      el("h2", {}, "Fotoğraf"),
      onizleme,
      fotoSec,
      fotoDurumu,
      aiBilgisi,
      aiEtkin ? yeniden : null,
      analizDurumu
    ),
    el("section", { class: "bolum" },
      el("h2", {}, "Parça bilgileri"),
      alan("Parça adı *", ad),
      alan("Kategori *", kategori),
      el("div", { class: "alan-ikili" },
        alan("Alt tür", altTur),
        alan("Desen", desen)
      )
    ),
    el("section", { class: "bolum" },
      el("h2", {}, "Renkler"),
      renkler,
      el("label", { class: "anahtar" },
        el("span", {}, "İkinci renk kullan"),
        ikinciRenkVar
      ),
      renkUyarisi
    ),
    el("section", { class: "bolum" },
      el("h2", {}, "Resmiyet"),
      resmiyet.grup,
      el("h2", {}, "Mevsimler"),
      mevsimler.grup,
      el("h2", {}, "Stil"),
      stil.grup
    ),
    kumasBolumu,
    kaydetDugmesi,
    iptal
  );

  kok.replaceChildren(baslik, form);

  function dugmeleriGuncelle() {
    kaydetDugmesi.disabled = kaydediliyor || hazirlaniyor || tamamlandi;
    iptal.disabled = kaydediliyor;

    for (const girdi of fotoGirdileri) {
      girdi.disabled = kaydediliyor;
    }

    yeniden.hidden = !yeniBlob && !mevcut?.resim;
    yeniden.disabled =
      !aiEtkin ||
      hazirlaniyor ||
      analizSuruyor ||
      kaydediliyor ||
      (!yeniBlob && !mevcut?.resim);
  }

  function renkleriYaz(liste, yerel) {
    const uygun = gecerliRenkler(liste);

    if (!uygun.length) return;

    let yazildi = false;

    if (!dokunulan.has("renk")) {
      renk.value = uygun[0];
      yazildi = true;
    }

    if (!dokunulan.has("renk2")) {
      ikinciRenkVar.checked = Boolean(uygun[1]);
      renk2.disabled = !ikinciRenkVar.checked;

      if (uygun[1]) {
        renk2.value = uygun[1];
      }

      yazildi = true;
    }

    renkUyarisi.hidden = !yerel || !yazildi;
  }

  function analizYaz(sonuc) {
    if (!dokunulan.has("ad") && sonuc.ad_onerisi?.trim()) {
      ad.value = sonuc.ad_onerisi.trim();
    }

    if (
      !dokunulan.has("kategori") &&
      KATEGORILER.includes(sonuc.kategori)
    ) {
      kategori.value = sonuc.kategori;
    }

    if (
      !dokunulan.has("alt_tur") &&
      typeof sonuc.alt_tur === "string"
    ) {
      altTur.value = sonuc.alt_tur;
    }

    if (
      !dokunulan.has("desen") &&
      Object.hasOwn(DESENLER, sonuc.desen)
    ) {
      desen.value = sonuc.desen;
    }

    if (!dokunulan.has("resmiyet")) {
      resmiyet.yaz(sonuc.resmiyet);
    }

    if (!dokunulan.has("mevsimler")) {
      mevsimler.yaz(sonuc.mevsimler);
    }

    if (!dokunulan.has("stil")) {
      stil.yaz(sonuc.stil);
    }

    const aiRenkleri = gecerliRenkler(sonuc.renkler);

    if (aiRenkleri.length) {
      renkleriYaz(aiRenkleri, false);
    } else {
      renkleriYaz(fotoRenkleri, true);
    }

    if (
      !dokunulan.has("kumas") &&
      typeof sonuc.kumas_tahmini === "string" &&
      sonuc.kumas_tahmini.trim()
    ) {
      const tahmin = parseLabel(sonuc.kumas_tahmini);

      if (tahmin.length && !validate(tahmin).length) {
        // Tahmin kullanıcı onaylamadan gerçek kumaş bilgisi olarak kaydedilmez.
        etiket.value = sonuc.kumas_tahmini;
        kumasNotu.hidden = false;
        kumasHatasi.hidden = true;
        kumasBolumu.open = true;
      }
    }
  }

  async function analizEt(blob, fotografSirasi) {
    if (!aiEtkin || !blob || !etkin() || kaydediliyor) return;

    const no = ++analizNo;

    const gecerli = () =>
      etkin() &&
      no === analizNo &&
      fotografSirasi === fotoNo &&
      !kaydediliyor &&
      !tamamlandi;

    analizSuruyor = true;
    dugmeleriGuncelle();

    analizDurumu.replaceChildren(
      yukleme("Fotoğraf inceleniyor. Formu doldurmaya devam edebilirsin.")
    );

    let yedekKullanildi = false;

    try {
      const sonuc = await analyzeImage(blob, {
        anahtar: ayarlar.anahtar,
        model: ayarlar.model || MODEL_VARSAYILAN,
        onFallback: () => {
          if (!gecerli()) return;

          yedekKullanildi = true;
          analizDurumu.replaceChildren(
            yukleme("Yedek modelle fotoğraf inceleniyor.")
          );
        }
      });

      if (!gecerli()) return;

      analizYaz(sonuc);

      analizDurumu.replaceChildren(
        el("p", { class: "bilgi" },
          yedekKullanildi
            ? "Yedek model bilgileri doldurdu. Kaydetmeden önce kontrol et."
            : "Bilgiler dolduruldu. Kaydetmeden önce kontrol et."
        )
      );
    } catch (hataNesnesi) {
      if (!gecerli()) return;

      renkleriYaz(fotoRenkleri, true);

      const mesaj = hataNesnesi instanceof AIError
        ? hataNesnesi.message
        : "Fotoğraf analiz edilemedi.";

      analizDurumu.replaceChildren(
        el("p", { class: "uyari" },
          `${mesaj} Bilgileri elle girebilir veya yeniden deneyebilirsin.`
        )
      );
    } finally {
      if (no === analizNo && fotografSirasi === fotoNo && etkin()) {
        analizSuruyor = false;
        dugmeleriGuncelle();
      }
    }
  }

  async function fotografSec(dosya) {
    const no = ++fotoNo;
    analizNo++;

    analizSuruyor = false;
    hazirlaniyor = true;

    analizDurumu.replaceChildren();
    fotoDurumu.replaceChildren(yukleme("Fotoğraf hazırlanıyor."));
    dugmeleriGuncelle();

    try {
      const sonuc = await hazirla(dosya);

      if (!etkin() || no !== fotoNo || kaydediliyor) return;

      const url = URL.createObjectURL(sonuc.blob);

      onizlemeBirak();
      onizlemeUrl = url;

      yeniBlob = sonuc.blob;
      fotoRenkleri = gecerliRenkler(sonuc.renkler);

      const resim = el("img", {
        src: url,
        alt: "Seçilen parçanın fotoğrafı"
      });

      onizleme.replaceChildren(resim);
      onizleme.hidden = false;

      fotoDurumu.replaceChildren();
      renkUyarisi.hidden = true;

      if (!dokunulan.has("kumas") && !kumasNotu.hidden) {
        kumasYaz(mevcut?.kumas ?? []);
        etiket.value = "";
        kumasNotu.hidden = true;
        kumasHatasi.hidden = true;
      }

      hazirlaniyor = false;
      dugmeleriGuncelle();

      if (aiEtkin) {
        void analizEt(yeniBlob, no);
      } else {
        renkleriYaz(fotoRenkleri, true);
      }
    } catch (hataNesnesi) {
      if (!etkin() || no !== fotoNo) return;

      fotoDurumu.replaceChildren(
        el("p", { class: "uyari", role: "alert" },
          hataNesnesi instanceof GorselHatasi
            ? hataNesnesi.message
            : "Fotoğraf açılamadı. Başka bir fotoğraf seçmeyi dene."
        )
      );

      if (!yeniBlob && mevcut?.resim && !onizleme.firstChild) {
        void mevcutFotografiGoster(no);
      }
    } finally {
      if (etkin() && no === fotoNo) {
        hazirlaniyor = false;
        dugmeleriGuncelle();
      }
    }
  }

  async function mevcutFotografiGoster(no) {
    if (!mevcut?.resim) return;

    try {
      const resim = await resimEl(mevcut, "ayrinti-resim");

      if (!etkin() || no !== fotoNo || yeniBlob) return;

      onizleme.replaceChildren(resim);
      onizleme.hidden = false;
    } catch {
      if (!etkin() || no !== fotoNo || yeniBlob) return;

      fotoDurumu.replaceChildren(
        el("p", { class: "uyari" },
          "Kayıtlı fotoğraf görüntülenemedi. Yeni bir fotoğraf seçebilirsin."
        )
      );
    }
  }

  async function yenidenDoldur() {
    if (
      !etkin() ||
      !aiEtkin ||
      hazirlaniyor ||
      analizSuruyor ||
      kaydediliyor
    ) {
      return;
    }

    const no = fotoNo;

    if (yeniBlob) {
      await analizEt(yeniBlob, no);
      return;
    }

    if (!mevcut?.resim) return;

    const istekNo = ++analizNo;

    analizSuruyor = true;
    dugmeleriGuncelle();

    analizDurumu.replaceChildren(
      yukleme("Kayıtlı fotoğraf hazırlanıyor.")
    );

    try {
      const blob = await resimBlob(mevcut.resim);

      if (
        !etkin() ||
        no !== fotoNo ||
        istekNo !== analizNo ||
        kaydediliyor
      ) {
        return;
      }

      if (!blob) {
        throw new Error("Fotoğraf bulunamadı.");
      }

      const sonuc = await hazirla(blob);

      if (
        !etkin() ||
        no !== fotoNo ||
        istekNo !== analizNo ||
        kaydediliyor
      ) {
        return;
      }

      fotoRenkleri = gecerliRenkler(sonuc.renkler);

      await analizEt(sonuc.blob, no);
    } catch {
      if (
        etkin() &&
        no === fotoNo &&
        istekNo === analizNo &&
        !kaydediliyor
      ) {
        analizDurumu.replaceChildren(
          el("p", { class: "uyari" },
            "Kayıtlı fotoğraf okunamadı. Yeni bir fotoğraf seçebilirsin."
          )
        );
      }
    } finally {
      if (etkin() && no === fotoNo && istekNo === analizNo) {
        analizSuruyor = false;
        dugmeleriGuncelle();
      }
    }
  }

  async function kaydet(event) {
    event.preventDefault();

    if (!etkin() || kaydediliyor || tamamlandi || hazirlaniyor) return;

    if (!yeniBlob && !mevcut?.resim) {
      hata("Önce bir fotoğraf seç.");
      fotoGirdileri[0].focus();
      return;
    }

    if (!ad.value.trim()) {
      hata("Parçanın adını gir.");
      ad.focus();
      return;
    }

    if (!KATEGORILER.includes(kategori.value)) {
      hata("Bir kategori seç.");
      kategori.focus();
      return;
    }

    const kumas = kumasOku();

    if (kumas.some(parca =>
      !parca.material ||
      !Number.isFinite(parca.percent) ||
      parca.percent <= 0 ||
      parca.percent > 100
    )) {
      kumasHataGoster(
        "Her satırda bir malzeme seç ve geçerli bir yüzde gir. Kullanmadığın satırları kaldır."
      );

      const eksik = Array.from(kumasSatirlari.children).find(satir => {
        const sec = satir.querySelector("select");
        const sayi = satir.querySelector("input");

        return !sec.value ||
          !Number.isFinite(sayi.valueAsNumber) ||
          sayi.valueAsNumber <= 0 ||
          sayi.valueAsNumber > 100;
      });

      if (eksik) {
        const sec = eksik.querySelector("select");
        (sec.value ? eksik.querySelector("input") : sec).focus();
      }

      return;
    }

    const hatalar = validate(kumas);

    if (hatalar.length) {
      kumasHataGoster(hatalar.join(" "));
      kumasSatirlari.querySelector("input")?.focus();
      return;
    }

    kumasHatasi.hidden = true;

    const item = {
      id: mevcut?.id ?? null,
      ad: ad.value.trim(),
      kategori: kategori.value,
      alt_tur: altTur.value.trim(),
      resim: mevcut?.resim ?? "",
      renk: renk.value.toLowerCase(),
      renk2: ikinciRenkVar.checked
        ? renk2.value.toLowerCase()
        : null,
      resmiyet: Number(resmiyet.oku()),
      mevsimler: mevsimler.oku(),
      kumas,
      olusturma: mevcut?.olusturma ?? new Date().toISOString(),
      desen: desen.value,
      stil: stil.oku()
    };

    kaydediliyor = true;
    analizNo++;
    analizSuruyor = false;

    analizDurumu.replaceChildren();
    dugmeleriGuncelle();

    kaydetDugmesi.textContent = "Kaydediliyor";
    form.setAttribute("aria-busy", "true");

    try {
      if (duzenleme) {
        await updateItem(item, yeniBlob);
      } else {
        await addItem(item, yeniBlob);
      }
    } catch {
      kaydediliyor = false;

      if (etkin()) {
        form.removeAttribute("aria-busy");
        kaydetDugmesi.textContent = duzenleme
          ? "Değişiklikleri kaydet"
          : "Gardıroba ekle";

        dugmeleriGuncelle();

        hata("Parça kaydedilemedi. Depolama alanını kontrol edip yeniden dene.");
      }

      return;
    }

    tamamlandi = true;
    onizlemeBirak();
    gozlemci.disconnect();

    baglam.gardiropDegisti();

    bildir(
      duzenleme
        ? "Parça güncellendi."
        : "Parça gardıroba eklendi.",
      { tur: "bilgi" }
    );

    if (etkin()) {
      baglam.git("gardirop");
    }
  }

  dugmeleriGuncelle();

  if (mevcut?.resim) {
    void mevcutFotografiGoster(fotoNo);
  }
}
