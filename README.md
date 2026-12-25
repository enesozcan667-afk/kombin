# Kombin mobil

Android'e ana ekrandan kurulan, sunucusuz uygulama. Kıyafetler, fotoğraflar ve API anahtarı yalnız telefonda durur.
Yapay zekâ açıkken seçilen fotoğraf ve kombin bilgileri Google Gemini'ye gider.

- Kod değişince: `node surum.mjs` (çevrimdışı sürümü yeniler; unutulursa telefon eski sürümde kalır)
- Mantık testleri: `node --test test/` (Python ile karşılaştırma verisi: `python test/fikstur.py`)
- Baştan sona deneme (Chrome, taklit Gemini): `node test/tarayici.mjs <yedek.json> <fotoğraf> <görüntü klasörü>`
- `test/fikstur.py` ve karşılaştırma verisi, bu depoda olmayan Python sürümüne ihtiyaç duyar.
