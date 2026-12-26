# Yazılar

Her yazı bu klasörde bir `.md` dosyasıdır. Dosya adı adresi belirler: `ilk-yazi.md` → `yazi/ilk-yazi.html`.

```
---
baslik: Yazının başlığı
tarih: 2026-12-23
konu: Seyahat
ozet: Listede ve paylaşım önizlemesinde görünen tek cümle.
taslak: evet
---

Yazının metni.
```

`taslak: evet` olan yazılar yalnızca yerelde görünür. Yayınlamak için satırı sil veya `hayir` yap.

Çevirileri aynı dosya adıyla `en/`, `es/`, `de/`, `pt/` ve `it/` klasörlerine koy. Onlarda `tarih` ve `taslak` yazılmaz, Türkçe aslından gelir. Çevirisi olmayan yazı o dillerin listesinde Türkçe aslına bağlanır.

Desteklenenler: `##` ve `###` başlıklar, **kalın**, *italik*, bağlantı, listeler, `>` alıntı ve kod. Görselleri `gorsel/` klasörüne koy ve ayrı bir satıra `![Açıklama](gorsel/dosya.webp)` yaz.

Yerelde görmek için kök klasörde `python3 sayfalar.py` komutunu çalıştır.
