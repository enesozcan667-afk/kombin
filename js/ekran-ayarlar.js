import {
  getAyarlar,
  setAyarlar,
  listItems,
  yedekOlustur,
  yedekYukle,
  kaliciDepolamaIste
} from "./depo.js";
import { MODELLER, MODEL_VARSAYILAN } from "./ai.js";
import { el, ikon, bildir, altSayfa, onay } from "./arayuz.js";

let cizimSirasi = 0;
let yedekIslemiSuruyor = false;
let yuklemeIslemiSuruyor = false;

function alan(ad, girdi, not = "") {
  return el("label", { class: "alan" },
    el("span", { class: "alan-ad" }, ad),
    girdi,
    not ? el("small", { class: "alan-not" }, not) : null
  );
}

function hata(metin) {
  bildir(metin, { tur: "hata" });
}

function bilgi(metin) {
  bildir(metin, { tur: "bilgi" });
}

function tarihMetni(deger) {
  if (!deger) return "Henüz yedek alınmadı.";

  const tarih = new Date(deger);

  if (Number.isNaN(tarih.getTime())) {
    return "Son yedek tarihi bilinmiyor.";
  }

  const metin = new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short"
  }).format(tarih);

  return `Son yedek: ${metin}`;
}

function dosyaAdi() {
  const simdi = new Date();
  const ikiHane = sayi => String(sayi).padStart(2, "0");

  const tarih = [
    simdi.getFullYear(),
    ikiHane(simdi.getMonth() + 1),
    ikiHane(simdi.getDate())
  ].join("-");

  const saat = [
    ikiHane(simdi.getHours()),
    ikiHane(simdi.getMinutes()),
    ikiHane(simdi.getSeconds())
  ].join("-");

  return `kombin-yedek-${tarih}-${saat}.json`;
}

function indir(blob, ad) {
  const url = URL.createObjectURL(blob);
  const baglanti = el("a", {
    href: url,
    download: ad,
    hidden: true
  });

  try {
    document.body.append(baglanti);
    baglanti.click();
  } finally {
    baglanti.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 30000);
  }
}

function paylasilabilir(dosya) {
  if (
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }

  try {
    return navigator.canShare({ files: [dosya] });
  } catch {
    return false;
  }
}

export async function goster(kok, baglam) {
  const sira = ++cizimSirasi;

  const baslik = el("header", { class: "ust" },
    el("h1", {}, "Ayarlar"),
    el("p", { class: "ust-alt" },
      "Yapay zekâ, yedekleme ve telefon depolaması."
    )
  );

  kok.replaceChildren(
    baslik,
    el("div", {
      class: "yukleniyor",
      "aria-busy": "true"
    },
      el("span", { class: "halka", "aria-hidden": "true" }),
      el("p", {}, "Ayarlar yükleniyor.")
    )
  );

  const etkin = () =>
    sira === cizimSirasi && baslik.parentNode === kok;

  let ayarlar;

  try {
    ayarlar = await getAyarlar();
  } catch {
    if (!etkin()) return;

    kok.replaceChildren(baslik,
      el("div", { class: "bos" },
        ikon("uyari"),
        el("h2", {}, "Ayarlar açılamadı"),
        el("p", {}, "Telefonundaki ayarlar okunamadı."),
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

  let anahtarKayitli = Boolean(ayarlar.anahtar?.trim());
  let aiAcik = Boolean(ayarlar.ai_acik);
  let modelDegeri = Object.hasOwn(MODELLER, ayarlar.model)
    ? ayarlar.model
    : MODEL_VARSAYILAN;
  let sonYedek = ayarlar.son_yedek;

  ayarlar = null;

  let anahtarIslemi = false;
  let depolamaIslemi = false;
  let depolamaNo = 0;

  const aiAnahtar = el("input", {
    type: "checkbox",
    role: "switch",
    checked: aiAcik,
    onchange: async () => {
      const yeniDeger = aiAnahtar.checked;
      aiAnahtar.disabled = true;

      try {
        await setAyarlar({ ai_acik: yeniDeger });
        aiAcik = yeniDeger;

        if (etkin()) {
          bilgi(aiAcik ? "Yapay zekâ açıldı." : "Yapay zekâ kapatıldı.");
        }
      } catch {
        if (etkin()) {
          aiAnahtar.checked = aiAcik;
          hata("Yapay zekâ ayarı kaydedilemedi.");
        }
      } finally {
        if (etkin()) aiAnahtar.disabled = false;
      }
    }
  });

  const model = el("select", {
    onchange: async () => {
      const yeniModel = model.value;

      if (!Object.hasOwn(MODELLER, yeniModel)) {
        model.value = modelDegeri;
        return;
      }

      model.disabled = true;

      try {
        await setAyarlar({ model: yeniModel });
        modelDegeri = yeniModel;

        if (etkin()) bilgi("Model seçimi kaydedildi.");
      } catch {
        if (etkin()) {
          model.value = modelDegeri;
          hata("Model seçimi kaydedilemedi.");
        }
      } finally {
        if (etkin()) model.disabled = false;
      }
    }
  });

  for (const [deger, ad] of Object.entries(MODELLER)) {
    model.append(el("option", { value: deger }, ad));
  }

  model.value = modelDegeri;

  const anahtarDurumu = el("p", {
    class: "bilgi",
    "aria-live": "polite"
  });

  const anahtarGirdisi = el("input", {
    type: "password",
    autocomplete: "new-password",
    autocapitalize: "none",
    autocorrect: "off",
    spellcheck: false,
    placeholder: "Yeni API anahtarını gir",
    oninput: () => {
      anahtarKaydet.disabled =
        anahtarIslemi || !anahtarGirdisi.value.trim();
    },
    onkeydown: event => {
      if (event.key === "Enter") {
        event.preventDefault();
        void anahtariKaydet();
      }
    }
  });

  anahtarGirdisi.setAttribute("spellcheck", "false");

  const gorunurluk = el("button", {
    type: "button",
    class: "ikon-dugme",
    "aria-label": "Girilen anahtarı göster",
    "aria-pressed": "false",
    onclick: () => {
      const goster = anahtarGirdisi.type === "password";

      anahtarGirdisi.type = goster ? "text" : "password";

      gorunurluk.setAttribute(
        "aria-label",
        goster ? "Girilen anahtarı gizle" : "Girilen anahtarı göster"
      );
      gorunurluk.setAttribute("aria-pressed", String(goster));
      gorunurluk.replaceChildren(ikon(goster ? "goz-kapali" : "goz"));
    }
  }, ikon("goz"));

  const anahtarKaydet = el("button", {
    type: "button",
    class: "dugme birincil",
    disabled: true,
    onclick: anahtariKaydet
  }, "Anahtarı kaydet");

  const anahtarSil = el("button", {
    type: "button",
    class: "dugme tehlike",
    onclick: anahtariSil
  }, ikon("cop"), "Anahtarı sil");

  function anahtarDurumunuGuncelle() {
    anahtarDurumu.textContent = anahtarKayitli
      ? "API anahtarı kayıtlı."
      : "API anahtarı kayıtlı değil.";

    anahtarGirdisi.disabled = anahtarIslemi;
    gorunurluk.disabled = anahtarIslemi;
    anahtarKaydet.disabled =
      anahtarIslemi || !anahtarGirdisi.value.trim();
    anahtarSil.disabled = anahtarIslemi || !anahtarKayitli;
  }

  function anahtarAlaniniTemizle() {
    anahtarGirdisi.value = "";
    anahtarGirdisi.type = "password";
    gorunurluk.setAttribute("aria-label", "Girilen anahtarı göster");
    gorunurluk.setAttribute("aria-pressed", "false");
    gorunurluk.replaceChildren(ikon("goz"));
  }

  async function anahtariKaydet() {
    if (!etkin() || anahtarIslemi) return;

    if (!anahtarGirdisi.value.trim()) {
      hata("Kaydetmek için bir API anahtarı gir.");
      anahtarGirdisi.focus();
      return;
    }

    anahtarIslemi = true;
    anahtarDurumunuGuncelle();

    try {
      await setAyarlar({ anahtar: anahtarGirdisi.value.trim() });

      anahtarKayitli = true;
      anahtarAlaniniTemizle();

      if (etkin()) bilgi("API anahtarı kaydedildi.");
    } catch {
      if (etkin()) hata("API anahtarı kaydedilemedi.");
    } finally {
      anahtarIslemi = false;
      if (etkin()) anahtarDurumunuGuncelle();
    }
  }

  async function anahtariSil() {
    if (!etkin() || anahtarIslemi || !anahtarKayitli) return;

    anahtarIslemi = true;
    anahtarDurumunuGuncelle();

    try {
      const kabul = await onay({
        baslik: "API anahtarını silmek istiyor musun?",
        metin: "Yeni bir anahtar kaydedene kadar yapay zekâ özellikleri kullanılamayacak.",
        eylem: "Sil",
        tehlikeli: true
      });

      if (!kabul || !etkin()) return;

      await setAyarlar({ anahtar: "" });

      anahtarKayitli = false;
      anahtarAlaniniTemizle();

      if (etkin()) bilgi("API anahtarı silindi.");
    } catch {
      if (etkin()) hata("API anahtarı silinemedi.");
    } finally {
      anahtarIslemi = false;
      if (etkin()) anahtarDurumunuGuncelle();
    }
  }

  anahtarDurumunuGuncelle();

  const aiBolumu = el("section", { class: "bolum" },
    el("h2", {}, "Yapay zekâ"),
    el("label", { class: "anahtar" },
      el("span", {}, "Yapay zekâyı kullan"),
      aiAnahtar
    ),
    alan("Gemini modeli", model),
    anahtarDurumu,
    el("div", { class: "alan-ikili" },
      alan(
        "API anahtarı",
        anahtarGirdisi,
        "Anahtar bu telefonda saklanır ve yedeğe eklenmez."
      ),
      gorunurluk
    ),
    el("div", { class: "eylemler" },
      anahtarKaydet,
      anahtarSil
    ),
    el("p", { class: "uyari" },
      "Yapay zekâ açıkken analiz için seçtiğin fotoğraflar ve kombin önerisi için gerekli bilgiler Google Gemini'ye gönderilir. Ücretsiz katmanda gönderilen içerikler hizmetleri geliştirmek için kullanılabilir. Özel veya hassas bilgiler paylaşma."
    )
  );

  const yedekTarihi = el("p", {
    class: "bilgi",
    "aria-live": "polite"
  }, tarihMetni(sonYedek));

  const yedekDurumu = el("div", {
    "aria-live": "polite"
  });

  const yedekAl = el("button", {
    type: "button",
    class: "dugme birincil genis",
    onclick: yedekHazirla
  }, ikon("paylas"), "Yedek al");

  const yedekGirdisi = el("input", {
    type: "file",
    class: "gizli-girdi",
    accept: ".json,application/json",
    "aria-label": "Yedek dosyası seç",
    onchange: event => {
      const dosya = event.currentTarget.files?.[0];
      event.currentTarget.value = "";

      if (dosya && !yedekIslemiSuruyor && !yuklemeIslemiSuruyor) {
        void yedekDosyasiSecildi(dosya);
      }
    }
  });

  const yedekYukleDugmesi = el("label", {
    class: "foto-dugme"
  },
    ikon("yukle"),
    "Yedek yükle",
    yedekGirdisi
  );

  function yedekDugmeleriniGuncelle() {
    const kilitli = yedekIslemiSuruyor || yuklemeIslemiSuruyor;

    yedekAl.disabled = kilitli;
    yedekGirdisi.disabled = kilitli;

    yedekYukleDugmesi.setAttribute("aria-disabled", String(kilitli));
  }

  function islemGoster(metin) {
    yedekDurumu.replaceChildren(
      el("div", {
        class: "yukleniyor",
        "aria-busy": "true"
      },
        el("span", { class: "halka", "aria-hidden": "true" }),
        el("p", {}, metin)
      )
    );
  }

  async function yedekTarihiniKaydet(paylasildi) {
    const tarih = new Date().toISOString();

    try {
      await setAyarlar({ son_yedek: tarih });
      sonYedek = tarih;

      if (etkin()) {
        yedekTarihi.textContent = tarihMetni(sonYedek);
      }

      bilgi(paylasildi ? "Yedek paylaşıldı." : "Yedek indirme işlemi başlatıldı.");
    } catch {
      hata(
        paylasildi
          ? "Yedek paylaşıldı ancak son yedek tarihi kaydedilemedi."
          : "Yedek indirme işlemi başlatıldı ancak tarih kaydedilemedi."
      );
    }
  }

  async function yedegiDisariVer(blob, ad, dosya, paylas) {
    if (paylas && dosya && paylasilabilir(dosya)) {
      try {
        await navigator.share({
          files: [dosya],
          title: "Kombin yedeği"
        });

        await yedekTarihiniKaydet(true);
        return;
      } catch (hataNesnesi) {
        if (hataNesnesi?.name === "AbortError") return;

        if (etkin()) {
          yedekDurumu.replaceChildren(
            el("p", { class: "uyari" },
              "Paylaşım açılamadı. Yedeği dosya olarak indirebilirsin."
            ),
            el("button", {
              type: "button",
              class: "dugme ikincil genis",
              onclick: async event => {
                if (yedekIslemiSuruyor || yuklemeIslemiSuruyor) return;

                const dugme = event.currentTarget;
                dugme.disabled = true;
                yedekIslemiSuruyor = true;
                yedekDugmeleriniGuncelle();

                try {
                  indir(blob, ad);
                  await yedekTarihiniKaydet(false);
                  if (etkin()) yedekDurumu.replaceChildren();
                } catch {
                  if (etkin()) {
                    dugme.disabled = false;
                    hata("Yedek indirilemedi.");
                  }
                } finally {
                  yedekIslemiSuruyor = false;
                  if (etkin()) yedekDugmeleriniGuncelle();
                }
              }
            }, ikon("indir"), "Yedeği indir")
          );
        }

        return;
      }
    }

    indir(blob, ad);
    await yedekTarihiniKaydet(false);
  }

  function paylasimSecenekleri(blob, ad, dosya) {
    const paylas = el("button", {
      type: "button",
      class: "dugme birincil genis",
      onclick: () => disariVer(true)
    }, ikon("paylas"), "Paylaş");

    const dosyaIndir = el("button", {
      type: "button",
      class: "dugme ikincil genis",
      onclick: () => disariVer(false)
    }, ikon("indir"), "İndir");

    const icerik = el("div", {},
      el("p", { class: "bilgi" },
        "Yedeğin hazır. Bir uygulamayla paylaşabilir veya telefonuna indirebilirsin."
      ),
      paylas,
      dosyaIndir
    );

    const sayfa = altSayfa({
      baslik: "Yedek hazır",
      icerik,
      tam: false
    });

    async function disariVer(paylasilsin) {
      if (
        !etkin() ||
        !icerik.isConnected ||
        yedekIslemiSuruyor ||
        yuklemeIslemiSuruyor
      ) {
        return;
      }

      yedekIslemiSuruyor = true;
      paylas.disabled = true;
      dosyaIndir.disabled = true;
      yedekDugmeleriniGuncelle();

      try {
        const islem = yedegiDisariVer(blob, ad, dosya, paylasilsin);
        sayfa.kapat();
        await islem;
      } catch (hataNesnesi) {
        if (hataNesnesi?.name !== "AbortError" && etkin()) {
          hata("Yedek dışarı aktarılamadı.");
        }
      } finally {
        yedekIslemiSuruyor = false;
        if (etkin()) yedekDugmeleriniGuncelle();
      }
    }
  }

  async function yedekHazirla() {
    if (!etkin() || yedekIslemiSuruyor || yuklemeIslemiSuruyor) return;

    yedekIslemiSuruyor = true;
    yedekDugmeleriniGuncelle();
    islemGoster("Yedek hazırlanıyor.");

    try {
      const blob = await yedekOlustur();

      if (!etkin()) return;

      const ad = dosyaAdi();
      const dosya = typeof File === "function"
        ? new File([blob], ad, { type: "application/json" })
        : null;

      yedekDurumu.replaceChildren();

      if (dosya && paylasilabilir(dosya)) {
        if (navigator.userActivation?.isActive === false) {
          paylasimSecenekleri(blob, ad, dosya);
        } else {
          await yedegiDisariVer(blob, ad, dosya, true);
        }
      } else {
        await yedegiDisariVer(blob, ad, dosya, false);
      }
    } catch (hataNesnesi) {
      if (!etkin()) return;

      yedekDurumu.replaceChildren();

      if (hataNesnesi?.name !== "AbortError") {
        hata("Yedek hazırlanamadı veya indirilemedi. Yeniden dene.");
      }
    } finally {
      yedekIslemiSuruyor = false;

      if (etkin()) {
        yedekDugmeleriniGuncelle();
      }
    }
  }

  async function yedekDosyasiSecildi(dosya) {
    if (!etkin() || yuklemeIslemiSuruyor || yedekIslemiSuruyor) return;

    yuklemeIslemiSuruyor = true;
    yedekDugmeleriniGuncelle();
    islemGoster("Yedek dosyası okunuyor.");

    let metin;
    let dolu;

    try {
      const [icerik, parcalar] = await Promise.all([
        dosya.text(),
        listItems()
      ]);

      if (!etkin()) return;

      metin = icerik;
      dolu = parcalar.length > 0;

      if (!metin.trim()) {
        hata("Seçilen yedek dosyası boş.");
        return;
      }
    } catch {
      if (etkin()) hata("Yedek dosyası okunamadı.");
      return;
    } finally {
      yuklemeIslemiSuruyor = false;

      if (etkin()) {
        yedekDurumu.replaceChildren();
        yedekDugmeleriniGuncelle();
      }
    }

    if (!etkin()) return;

    if (dolu) {
      yuklemeSecenekleri(metin);
    } else {
      await yedegiUygula(metin, false);
    }
  }

  function yuklemeSecenekleri(metin) {
    let kararVeriliyor = false;

    const birlestir = el("button", {
      type: "button",
      class: "dugme birincil genis",
      onclick: () => sec(false)
    }, "Birleştir");

    const uzerineYaz = el("button", {
      type: "button",
      class: "dugme tehlike genis",
      onclick: () => sec(true)
    }, "Üzerine yaz");

    const vazgec = el("button", {
      type: "button",
      class: "dugme sade genis",
      onclick: () => sayfa.kapat()
    }, "Vazgeç");

    const icerik = el("div", {},
      el("p", { class: "bilgi" },
        "Birleştir seçeneği mevcut parçalarını ve favorilerini korur. Yedekteki kayıtlar ayrıca eklenir."
      ),
      birlestir,
      el("p", { class: "uyari" },
        "Üzerine yaz seçeneği mevcut gardırobunu ve favorilerini yedekteki kayıtlarla değiştirir."
      ),
      uzerineYaz,
      vazgec
    );

    const sayfa = altSayfa({
      baslik: "Yedek nasıl yüklensin?",
      icerik,
      tam: false
    });

    async function sec(uzerine) {
      if (
        kararVeriliyor ||
        !etkin() ||
        !icerik.isConnected ||
        yedekIslemiSuruyor ||
        yuklemeIslemiSuruyor
      ) {
        return;
      }

      kararVeriliyor = true;
      birlestir.disabled = true;
      uzerineYaz.disabled = true;
      vazgec.disabled = true;

      try {
        if (uzerine) {
          const kabul = await onay({
            baslik: "Mevcut gardırobun değiştirilsin mi?",
            metin: "Mevcut parçalar, fotoğraflar ve favoriler kaldırılacak. Yedek geçersizse hiçbir kayıt değişmeyecek. Bu işlem tamamlandığında geri alınamaz.",
            eylem: "Üzerine yaz",
            tehlikeli: true
          });

          if (!kabul || !etkin()) return;
        }

        sayfa.kapat();
        await yedegiUygula(metin, uzerine);
      } finally {
        kararVeriliyor = false;
        birlestir.disabled = false;
        uzerineYaz.disabled = false;
        vazgec.disabled = false;
      }
    }
  }

  async function yedegiUygula(metin, uzerineYaz) {
    if (!etkin() || yuklemeIslemiSuruyor || yedekIslemiSuruyor) return;

    yuklemeIslemiSuruyor = true;
    yedekDugmeleriniGuncelle();
    islemGoster("Yedek doğrulanıyor ve yükleniyor.");

    let sonuc;

    try {
      sonuc = await yedekYukle(metin, { uzerineYaz });
    } catch (hataNesnesi) {
      if (etkin()) {
        const mesaj = hataNesnesi instanceof Error &&
          hataNesnesi.message &&
          !(hataNesnesi instanceof DOMException) &&
          !(hataNesnesi instanceof SyntaxError)
          ? hataNesnesi.message
          : "Yedek yüklenemedi. Dosyanın geçerli bir Kombin yedeği olduğunu kontrol et.";

        yedekDurumu.replaceChildren(
          el("p", { class: "uyari", role: "alert" }, mesaj)
        );
      }

      return;
    } finally {
      yuklemeIslemiSuruyor = false;
      if (etkin()) yedekDugmeleriniGuncelle();
    }

    baglam.gardiropDegisti();

    const mesaj = `${sonuc.kiyafet} parça ve ${sonuc.favori} favori yüklendi.`;

    if (etkin()) {
      yedekDurumu.replaceChildren(
        el("p", { class: "bilgi" }, mesaj)
      );
    }

    bilgi(mesaj);
  }

  const yedekBolumu = el("section", { class: "bolum" },
    el("h2", {}, "Yedekleme"),
    el("p", {},
      "Yedek dosyası parçalarını, fotoğraflarını ve favorilerini içerir. API anahtarın dosyaya eklenmez."
    ),
    yedekTarihi,
    yedekAl,
    yedekYukleDugmesi,
    yedekDurumu
  );

  const depolamaDurumu = el("p", {
    class: "bilgi",
    "aria-live": "polite"
  }, "Depolama durumu kontrol ediliyor.");

  const kalicilikIste = el("button", {
    type: "button",
    class: "dugme ikincil genis",
    disabled: true,
    onclick: kaliciligiEtkinlestir
  }, "Kalıcı depolama iste");

  function depolamaGoster(kalici) {
    depolamaDurumu.className = kalici ? "bilgi" : "uyari";

    depolamaDurumu.textContent = kalici
      ? "Kalıcı depolama etkin."
      : "Kalıcı depolama etkin değil. Telefonun depolama alanı azaldığında tarayıcı uygulama verilerini silebilir.";

    kalicilikIste.hidden = kalici;
    kalicilikIste.disabled =
      kalici ||
      depolamaIslemi ||
      typeof navigator.storage?.persist !== "function";
  }

  async function depolamayiKontrolEt() {
    const no = ++depolamaNo;

    if (typeof navigator.storage?.persisted !== "function") {
      depolamaDurumu.textContent =
        "Tarayıcı kalıcı depolama durumunu bildirmiyor.";

      kalicilikIste.disabled =
        typeof navigator.storage?.persist !== "function";

      kalicilikIste.hidden = kalicilikIste.disabled;
      return;
    }

    try {
      const kalici = await navigator.storage.persisted();

      if (!etkin() || no !== depolamaNo) return;

      depolamaGoster(kalici);
    } catch {
      if (!etkin() || no !== depolamaNo) return;

      depolamaDurumu.textContent = "Depolama durumu öğrenilemedi.";
      kalicilikIste.disabled =
        typeof navigator.storage?.persist !== "function";
    }
  }

  async function kaliciligiEtkinlestir() {
    if (!etkin() || depolamaIslemi) return;

    depolamaIslemi = true;
    depolamaNo++;
    kalicilikIste.disabled = true;

    try {
      const kalici = await kaliciDepolamaIste();

      if (!etkin()) return;

      depolamaGoster(kalici);

      if (kalici) {
        bilgi("Kalıcı depolama etkinleştirildi.");
      } else {
        depolamaDurumu.textContent =
          "Tarayıcı kalıcı depolama izni vermedi. Verilerini korumak için düzenli yedek al.";
      }
    } catch {
      if (etkin()) {
        hata("Kalıcı depolama isteği tamamlanamadı.");
      }
    } finally {
      depolamaIslemi = false;

      if (etkin()) {
        kalicilikIste.disabled =
          kalicilikIste.hidden ||
          typeof navigator.storage?.persist !== "function";
      }
    }
  }

  const depolamaBolumu = el("section", { class: "bolum" },
    el("h2", {}, "Telefon depolaması"),
    depolamaDurumu,
    kalicilikIste,
    el("p", { class: "bilgi" },
      "Gardırobun bu cihazdaki tarayıcıda saklanır. Site verilerini temizlemek kayıtlarını silebilir. Kalıcı depolama etkin olsa bile düzenli yedek al."
    )
  );

  kok.replaceChildren(
    baslik,
    aiBolumu,
    yedekBolumu,
    depolamaBolumu
  );

  const gozlemci = new MutationObserver(() => {
    if (!etkin()) {
      anahtarAlaniniTemizle();
      gozlemci.disconnect();
    }
  });

  gozlemci.observe(kok, { childList: true });

  yedekDugmeleriniGuncelle();
  await depolamayiKontrolEt();
}
