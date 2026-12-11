# Kütüphane Yönetimi

Kişisel kütüphane, okuma takibi ve not alma uygulaması. Tamamen ücretsiz altyapıyla çalışır:

| Parça | Ne için | Ücret |
|---|---|---|
| Firebase Authentication | E-posta ile giriş | Ücretsiz (Spark planı) |
| Cloud Firestore | Kitaplar, notlar, raflar, okuma geçmişi, profil | Ücretsiz kota: günde 50.000 okuma, 20.000 yazma, 1 GB |
| Firebase Hosting | Sitenin yayınlanması | Ücretsiz kota: 10 GB depolama, günde 360 MB trafik |
| Google Books, Open Library | ISBN ile kitap bilgisi ve kapak | Ücretsiz, anahtar gerekmez |

> Proje **Spark (ücretsiz) planında** kaldığı sürece kart bilgisi kayıtlı değildir ve fatura çıkamaz. Blaze planına geçme.
> Firebase Storage yeni projelerde yalnızca Blaze planında açıldığı için kapaklar dosya olarak değil, bağlantı (URL) olarak saklanır.

## Özellikler

- ISBN, barkod (telefon kamerası) veya elle kitap ekleme; hızlı çoklu tarama
- **Bende var mı?** — kitapçıda barkod okutunca kitabın kütüphanende olup olmadığını söyler
- **İstek listesi** — almak istediğin kitaplar; "Satın aldım" ile kütüphaneye geçer
- **Ödünç takibi** — kime, ne zaman verdin; 30 günü geçenler kırmızı
- **Seriler** — serideki kitaplar ve eksik ciltler
- Özel raflar, durum (okunacak / okunuyor / okundu), puan, duygu etiketi
- Notlar: **alıntı** ya da **düşünce**, sayfa numarası, kitaba göre gruplama, silmeyi geri alma; Genel Bakış'ta **günün alıntısı**
- **Alıntıyı görsel olarak paylaş** — bir notu telefonda paylaşılabilir karta çevirir
- Kitap sayfasında o kitabın tüm notları, sayfa sırasıyla
- Odaklanma zamanlayıcısı, okuma ısı haritası, yıllık hedef
- **Günlük hedef ve gün serisi** — günde kaç sayfa ya da dakika; 7 günde bir gün kaçırmak seriyi bozmaz
- **Yıl özeti** — bir yılda okuduklarını gösteren, paylaşılabilir görsel kart (Profil; Aralık ve Ocak'ta Genel Bakış)
- **Bitiş tahmini** — son iki haftadaki hızına göre kitabın ne zaman biteceği
- **Bu hafta** — son 7 günde okunan sayfa, okuma günü, süre ve biten kitap; önceki haftayla farkı
- **Okuma ritmi** — günlük ortalama, saatte sayfa, en verimli gün ve hangi saatlerde okuduğun (Profil)
- **Meydan okumalar** — "Aralık'ta 500 sayfa oku" gibi kısa hedefler; ilerleme okuma kayıtlarından hesaplanır
- **Rozetler** — seri, kategori, yazar, uzun kitap ve meydan okuma rozetleri; kilitlilerde ilerleme
- **Okuma hatırlatması** — telefonun takvimine (Google Takvim ya da .ics) tekrarlanan "Okuma zamanı" etkinliği
- Notlarda **#etiketler** ve etikete göre süzme
- **Daha önce okuduklarım** — eski okumaları tarihsiz işaretleme; bu yılın hedefini etkilemez
- **Yedek indir / yedekten yükle** (JSON) ve **Goodreads'ten içe aktarma** (Profil → Verilerim)
- Telefona uygulama olarak kurulabilir (PWA); internet yokken de açılır, değişiklikler bağlantı gelince gönderilir

## Bilgisayarda çalıştırma

Gerekli: [Node.js](https://nodejs.org) (LTS sürümü)

```
npm install
npm run dev
```

Ardından tarayıcıda http://localhost:3000 adresini aç.

## Yayınlama (Firebase Hosting, ücretsiz)

İlk seferde:

```
npx firebase-tools login
```

Her güncellemede:

```
npm run build
npx firebase-tools deploy --only firestore:rules,hosting
```

Site `https://kutuphane-yonetim-3470c.web.app` adresinde yayınlanır.

`firestore:rules` kısmı `firestore.rules` dosyasındaki güvenlik kurallarını da yayınlar. Kurallar
yayınlanmadan uygulamanın yeni bölümleri (raflar, okuma geçmişi, profil) güvenli çalışmaz.

## Güvenlik için bir kerelik ayarlar

1. **API anahtarını kısıtla** (ücretsiz): Google Cloud Console → APIs & Services → Credentials →
   "Browser key (auto created by Firebase)" → Application restrictions: **Websites** →
   şunları ekle: `kutuphane-yonetim-3470c.web.app/*`, `kutuphane-yonetim-3470c.firebaseapp.com/*`,
   `localhost:3000/*`. Kaydet.
2. **Yetkili alan adları**: Firebase Console → Authentication → Settings → Authorized domains listesinde
   yalnızca kullandığın adresler kalsın.

## Telefona kurma

Siteyi telefonda Chrome ile aç → menü → **Ana ekrana ekle / Uygulamayı yükle**.
iPhone'da Safari → Paylaş → **Ana Ekrana Ekle**.
