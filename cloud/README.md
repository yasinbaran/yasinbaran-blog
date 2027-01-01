# Cloudflare sürümü

[Canlı günlük](https://gunluk.baranlarinyasin.com/gunluk.html) Cloudflare Workers, D1 ve Workers AI kullanır. Bu klasör kökteki yerel Node.js sunucusundan bağımsızdır. `main` dalına gönderim, `CLOUDFLARE_API_TOKEN` tanımlıysa günlüğü de yayınlar.

## Kurulum

Komutları bu klasörde çalıştır. Node.js, npm ve Python 3 gerekir.

1. `npm ci` ve `npx wrangler login` komutlarını çalıştır.
2. `wrangler.example.jsonc` dosyasını `wrangler.jsonc` adıyla kopyala. Cloudflare panelindeki D1 kimliğini `database_id` alanına yaz. Yeni kurulumda önce `npx wrangler d1 create yasinbaran-journal` çalıştır.
3. Yeni veritabanında `npx wrangler d1 execute yasinbaran-journal --remote --file=schema.sql` ile tabloları oluştur.
4. `python3 build.py` ve `npx wrangler deploy --dry-run` ile paketi kontrol et. Ardından `npx wrangler deploy` ile yayınla.
5. Yeni kurulumda `npx wrangler secret put OWNER_HASH` ile parola yöneticisinde üretilmiş en az 24 rastgele baytlık parolanın UTF-8 metninin satır sonu içermeyen SHA-256 özetini küçük harfli hex biçiminde gir. Mevcut kurulumun sırrını değiştirme. Parolayı veya özeti Git'e ekleme.

Herkes kullanıcı adı ve parola ile kaydolabilir. İlk sürümdeki baranlarinyasin hesabı kendi tablosunu kullanmaya devam eder. Güncellemede de schema.sql çalıştırılmalıdır. İlk çok kullanıcılı dağıtımdan önce kriptografik olarak rastgele üretilmiş 32 baytlık ayrı bir sırrı hex olarak bir defa `npx wrangler secret put PASSWORD_PEPPER` ile tanımla. Mevcut sırrı değiştirmek üye parolalarını geçersiz kılar. Yedekler kişisel veri içerir. Workers AI, haftalık analiz için yalnızca etkinlik sayılarını ve profil asistanı için tarayıcıda eşleşmeyen soruları işler.

## GitHub Pages

`main` dalına yapılan gönderimler `.github/workflows/publish.yml` ile `python3 cloud/build.py --pages` çalıştırır. Statik çıktı yasinbaran.github.io deposunun gh-pages dalına gönderilir. Bu dalı elle düzenleme, her yayın üzerine yazar. Alan adı `sayfalar.py` içindeki `DOMAIN` değeridir. Yayındaki `CNAME` dosyası, sayfa adresleri, site haritası ve RSS ondan üretilir. Kökteki `CNAME` dosyası bu deponun kendi Pages ayarına aittir, yayına girmez. Alan adı değişirse `cloud/worker.mjs` içindeki `BLOG` değerini de değiştir. BLOG_PAGES_DEPLOY_KEY yalnızca hedef depoya yazabilen dağıtım anahtarıdır. Eski formasyon sitesi backup/formasyon-6c4374d dalındadır.

Günlük hesapları ve oturumları Cloudflare üzerinde kalır. GitHub Pages üzerinden yalnızca herkese açık profil sorguları Worker'a ulaşabilir. 

## Günlüğün otomatik yayını

`main` dalına yapılan gönderimler `.github/workflows/journal.yml` ile Worker'ı da yayınlar. Üç GitHub sırrı gerekir: `CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers izinleri, yalnızca bu hesap), `CLOUDFLARE_ACCOUNT_ID` ve `CLOUDFLARE_D1_ID`. Token yoksa iş uyarı verip yayını atlar. `schema.sql` otomatik çalışmaz. Şema değişirse önce onu elle uygula.

## Günlük adresi

`gunluk.baranlarinyasin.com`, Worker'a özel alan adı olarak bağlıdır. Alan adının DNS'i Cloudflare'dedir, blog kayıtları "DNS only" kalmalıdır. Bağlantı yerelden bir kez `npx wrangler deploy --domain gunluk.baranlarinyasin.com` ile kuruldu, otomatik yayın ona dokunmaz. Eski `workers.dev` adresi açık durur, çünkü hesapsız günlükler tarayıcıda o adrese bağlıdır. Orada `account.js` taşınma notunu gösterir.

## Yayın öncesi kontroller

Yayın, aşağıdaki kontrollerden biri başarısız olursa durur. Yerelde kök klasörde aynı sırayla çalıştırılabilir:

```
python3 cloud/build.py --pages   # blogu üret
python3 kontrol/veri.py          # rehber verisi, iç bağlantılar, ortak menü
python3 cloud/build.py           # Günlük dosyalarını üret
node kontrol/sayfa.mjs           # blog ve Günlük sayfalarını Chrome'da aç, Yasin AI'a örnek soruları sor
node kontrol/hesap.mjs           # hesap işlemlerini geçici bir yerel veritabanında dene
```

Yasin AI yanıtları `profile.js` içindedir, örnek sorular `kontrol/sorular.json` dosyasındadır. `node kontrol/sayfa.mjs --yaz` bütün yanıtları yazdırır.

Üst menü ve alt bilgi yalnızca `index.html` içinde düzenlenir. `python3 sayfalar.py` onları ve ülke sayılarını diğer sayfalara taşır. Stil ve betik adreslerindeki sürüm numarasını derleme ekler.

Worker'da yalnızca Günlük ve gizlilik sayfası durur. Diğer blog adresleri baranlarinyasin.com'a yönlenir.

## Ülke sayfaları

`sayfalar.py` her ülke için `rehber/<ad>.html` sayfası üretir. GitHub Pages çıktısına ayrıca paylaşım görselleri, `sitemap.xml` ve `robots.txt` eklenir (Pillow gerekir). `guides.json` içinde `planned` olup `reviewed` tarihi bulunmayan ülkeler `noindex` ile üretilir ve site haritasına girmez. Bir planın durakları doğrulanınca `reviewed` alanına tarih yaz. Yerel sunucudan önce kök klasörde `python3 sayfalar.py` çalıştır.

## Hesap işlemleri

Üyeler günlük sayfasındaki hesap ayarlarından parolalarını değiştirebilir, kurtarma kodu oluşturabilir ve hesaplarını silebilir. Parola sıfırlama yalnızca kurtarma koduyla yapılır, e-posta gönderilmez. Site sahibinin hesabı `OWNER_HASH` ile çalıştığı için bu işlemlerin dışındadır. `member_details` tablosu yeni sürüm yayınlanmadan önce `schema.sql` ile oluşturulmalıdır. Saklanan veriler değişirse `gizlilik.html` dosyasını da güncelle.

## Okur önerileri

Ülke rehberlerinin altındaki form (`yorum.js`) önerileri `comments` tablosuna yazar. Öneriler onaylanana kadar görünmez. Site sahibi Günlük’te giriş yapınca “Okur önerileri” altında yayınlar veya siler. Yayınlanan öneri, sayfası bir dilde ilk açıldığında Workers AI ile o dile çevrilir ve `comment_texts` tablosunda saklanır. Tablolar, yeni sürüm yayınlanmadan önce `schema.sql` ile oluşturulmalıdır.

## Diller

Türkçe sayfalar sitenin kökünde durur. İngilizce, İspanyolca, Almanca, Portekizce ve İtalyanca sayfaları `cloud/build.py --pages` yayın sırasında `/en/`, `/es/`, `/de/`, `/pt/` ve `/it/` klasörlerine üretir; depoda tutulmazlar. Yerelde görmek için komutu çalıştırıp `cloud/pages-dist` klasörünü aç.

Çeviriler `diller/` klasöründedir: `Türkçe | İngilizce | İspanyolca | Almanca | Portekizce | İtalyanca`. Türkçe bir metni değiştirince ilgili satırı da değiştir. Menü ve sayfa metinlerinden biri çevrilmemişse yayın durur ve eksik metni yazar. Tanıtım metni çevrilmemiş ülke rehberleri o dilde aramaya kapalıdır. Günlük metinleri `diller/gunluk.txt` içindedir. Gizlilik metninin her dili `diller/gizlilik/` klasöründe ayrı dosyadır; `gizlilik.html` değişince hepsini güncelle. Günlük yanıtları her dilde aynı Türkçe değerlerle (`EVET`, `HAYIR`) saklanır, yalnızca ekranda çevrilir.

## Gezi uygulamasının rehberi

Her blog yayını `uygulama/rehber.mjs` ile sitenin `/uygulama/` klasörüne ülke, şehir, yer ve çeviri verisinden bir paket koyar. Uygulama `surum.json` dosyasına bakıp yalnızca değişen dosyaları indirir; rehbere eklenen şehir ayrı bir güncelleme olmadan telefonlara ulaşır. Paket hata verirse ya da sayılar beklenenden azsa blog yine yayınlanır ve sitedeki son paket korunur. `uygulama/ek/` içindeki listeler uygulama deposundan kopyalanır, elle değiştirilmez.

Yerelde: `python3 cloud/build.py --pages`, `npm ci --prefix uygulama`, `node uygulama/rehber.mjs cloud/pages-dist`.
