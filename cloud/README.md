# Cloudflare sürümü

[Canlı günlük](https://yasinbaran-journal.yasinbaran.workers.dev/gunluk.html) Cloudflare Workers, D1 ve Workers AI kullanır. Bu klasör kökteki yerel Node.js sunucusundan bağımsızdır. GitHub'a gönderim Cloudflare dağıtımını tetiklemez.

## Kurulum

Komutları bu klasörde çalıştır. Node.js, npm ve Python 3 gerekir.

1. `npm ci` ve `npx wrangler login` komutlarını çalıştır.
2. `wrangler.example.jsonc` dosyasını `wrangler.jsonc` adıyla kopyala. Cloudflare panelindeki D1 kimliğini `database_id` alanına yaz. Yeni kurulumda önce `npx wrangler d1 create yasinbaran-journal` çalıştır.
3. Yeni veritabanında `npx wrangler d1 execute yasinbaran-journal --remote --file=schema.sql` ile tabloları oluştur.
4. `python3 build.py` ve `npx wrangler deploy --dry-run` ile paketi kontrol et. Ardından `npx wrangler deploy` ile yayınla.
5. Yeni kurulumda `npx wrangler secret put OWNER_HASH` ile parola yöneticisinde üretilmiş en az 24 rastgele baytlık parolanın UTF-8 metninin satır sonu içermeyen SHA-256 özetini küçük harfli hex biçiminde gir. Mevcut kurulumun sırrını değiştirme. Parolayı veya özeti Git'e ekleme.

Tek kullanıcı hesabı kullanılır. Yedekler kişisel veri içerir. Workers AI, haftalık analiz için yalnızca etkinlik sayılarını ve profil asistanı için tarayıcıda eşleşmeyen soruları işler.
