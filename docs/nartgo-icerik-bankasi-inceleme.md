# NartGo İçerik Bankası ve içerik oluşturma incelemesi

**20 Aralık 2026 · Admin paneli ve içerik servisi**

> **Kapsam**  
> Bu değerlendirme, çalışma alanındaki frontend ve backend kaynak kodlarına dayanıyor. Canlı veri, Claude ile gerçek üretim, Instagram bağlantısı ve uçtan uca yayın işlemleri test edilmedi. Aşağıdaki riskler kod incelemesinde tespit edildi. Öneriler henüz uygulanmadı.

## Yönetici özeti

Panelde **İçerik Bankası**, Editör Masası'ndaki fikir havuzunda bir kaynak filtresi olarak yer alıyor. Editörler burada bir fikir seçip Stüdyo'da gönderiye dönüştürebiliyor. Doğrudan NartGo makalesi yazmak isteyenler ise ayrı bir editör kullanıyor.

İki akış yayın aşamasında birleşiyor. Uygun bir gönderinin durumu **Yayında** olduğunda sunucu otomatik olarak bir NartGo makalesi oluşturabiliyor. Sonraki değişiklikler iki kayıt arasında eşitlenmiyor. Makale oluşturma başarısız olsa bile gönderi Yayında görünebiliyor.

İlk öncelik, editörün çalışmasını korumak ve her kanalın yayın sonucunu görünür kılmak. Ardından fikir, kaynak, tasarım ve yayın işlemleri tek bir çalışma alanında birleştirilebilir.

## 1. Panelde nereden başlanır?

| Amaç | Menü | Adres |
|---|---|---|
| Hazır fikirden gönderi üretmek | İçerik & Yayın → Editör Masası → Plan → Fikirler | `/editor-masasi` |
| Doğrudan makale yazmak | Makaleler & İçerikler → Yeni İçerik | `/content/new` |
| Yayınlanan makaleyi düzeltmek | Makaleler & İçerikler → Düzenle | `/content/:id/edit` |
| Harici kaynaktan içerik almak | Dış Kaynaktan İçerik Çek | `/content/ingest` |
| Videoları denetlemek | Video Akışı Moderasyonu | `/feeds` |

Editör Masası'nda **Plan** üretim ve takvimi, **Paylaşım** Instagram kuyruğunu, **Performans** gönderi sonuçlarını, **Hesap** ise Instagram hesap analizini kapsıyor.

Plan sekmesinde Akış, Takvim, Plan, Fikirler, Fakt Bankası, Atlas, Araştırma, Arşiv, Profil ve Kanon görünümleri bulunuyor. Bu nedenle üst sekmedeki Plan ile içerideki otomatik planlama ekranı aynı adı taşıyor.

## 2. Fikirden gönderiye

```text
İçerik Bankası / araştırmalar / strateji raporu / Claude önerileri
                              ↓
                        Fikir havuzu
                              ↓
               Stüdyo ← Fakt Bankası ve Atlas
                              ↓
                  Metin, slaytlar ve görseller
                              ↓
                   Tarihsiz taslak veya takvim
                              ↓
                  Hazırlık kontrolü ve onay
                              ↓
           ┌──────────────────┴───────────────────┐
           ↓                                      ↓
   ZIP → Instagram kuyruğu             Elle Yayında durumuna geçiş
           ↓                                      │
   Başarılı paylaşım → Yayında                    │
           └──────────────────┬───────────────────┘
                              ↓
              Uygunsa NartGo makalesi oluşturma
```

### Fikir havuzu

**Fikirler → Tüm kaynaklar → İçerik bankası** seçimi, havuzu bu kaynaktan gelen fikirlerle sınırlar. Araştırma, strateji raporu, Claude önerisi ve Foundry de kaynak seçenekleri arasındadır.

- Metin veya fikir kimliğiyle arama yapılabilir.
- Araştırma sekmesi ve güven düzeyiyle filtreleme yapılabilir. Güven düzeyleri Kesin, Güçlü ve Tartışmalı olarak tanımlanmıştır.
- Kullanılmış fikirler gösterilebilir veya gizlenebilir. İlişkili gönderi varsa doğrudan açılabilir.
- Fikre tıklamak Stüdyo'yu açar. **Post oluştur** ayrıca yapay zekâ üretimini başlatır.
- Stüdyo'da fikirden gönderi kaydedildiğinde fikir kullanıldı olarak işaretlenir. Bağlı gönderi silindiğinde bu ilişki kaldırılabilir.

Claude, konu ipuçları ve plandaki kategori eksiklerinden hareketle yeni fikirler önerebilir. Editör öneriyi havuza kaydedebilir, takvime ekleyebilir, mevcut bir gönderinin yerine koyabilir veya Stüdyo'da açabilir.

Hazır fikirlerin temel kaynağı sunucudaki veri dosyalarıdır. İçerik Bankası'na özel, tüm hazır kayıtları ekleme, düzenleme, silme ve arşivleme işlevlerini bir araya getiren bağımsız bir ekran görülmedi.

### Stüdyo

| Alan | İşlevler |
|---|---|
| Üst bölüm | Başlık ve çalışma alanı kontrolleri |
| Sol sütun | Kategori, biçim, ölçü, eylem çağrısı, içerik özeti, kaynaklar ve Claude'a not |
| Orta sütun | Slayt önizleme, slaytlar arası gezinme, metin ve görsel düzenleme |
| Sağ sütun | Instagram önizlemesi, açıklama, etiketler, indirme, yayın kontrolü ve risk notları |
| Alt çubuk | Yayın tarihi, ilk boş gün, tarihsiz taslak, takvime ekleme veya kaydetme |

**Kategoriler** arasında Tarih, Gelenek, Dil, Nartlar, Mutfak, Sanat ve zanaat, Topluluk, NartGo, NartStore ve NartBusiness bulunur.

**Biçim seçenekleri** Carousel, Reel, Tek görsel ve Story'dir. Görsel oranları 4:5, 1:1 ve 9:16 olarak seçilebilir. Instagram yayın servisinde tek görsel ve carousel gönderimi görüldü. Reel ve Story için uçtan uca otomatik gönderim doğrulanamadı.

### Yapay zekâ ve kaynak doğruluğu

Editör başlık, biçim, kategori, bağlı kaynaklar, eylem çağrısı ve özel talimatlarla üretimi yönlendirir. Örnek bir editör notu aşağıdaki gibi olabilir.

> Çerkes misafirperverliğini altı slaytta anlat. İlk slaytta merak uyandıran bir soru sor. Son slaytta okuyucuyu kendi deneyimini paylaşmaya davet et.

Claude başlık, slayt metinleri, açıklama, etiketler ve risk notları hazırlayabilir. Tek bir slayt yeniden yazdırılabilir. Tüm tasarım yeniden üretilirken aynı sıradaki mevcut fotoğraflar korunmaya çalışılır.

Tarih, Gelenek, Dil, Nartlar, Mutfak ve Sanat ve zanaat kategorilerinde Stüdyo, en az bir kaynak bağlanmadan otomatik üretimi başlatmaz. Hazırlık kontrolü, bulunamayan veya reddedilmiş kaynakları işaretler. Her iddianın dayanağını inceleme sorumluluğu editörde kalır.

## 3. Kayıt, onay ve planlama

```text
Taslak → Araştırma → Yazım → Tasarım → Onay → Planlandı → Yayında → Ölçüldü
```

Bu sıra editoryal aşamaları gösterir. Arayüzde durumlar elle seçilebildiği için her aşamanın tamamlanması zorunlu değildir.

Stüdyo'da yeni bir gönderi slaytlıysa **Tasarım**, slaytsızsa **Yazım** durumuyla kaydedilir. Tarihsiz taslak seçimi tarihi boş bırakır. Takvime tarih eklemek tek başına Instagram paylaşımını zamanlamaz.

| Hazırlık kontrolü | Başarı ölçütü |
|---|---|
| Slayt | En az bir slayt var |
| Görsel | Her slaytta fotoğraf veya bilinçli görselsiz kullanım onayı var |
| Açıklama | Güncel açıklama ve etiketler onaylanmış |
| Kaynak | Gerekli kategorilerde kaynak bağlı, sorunlu kaynak yok |
| Tarih | Yayın tarihi seçilmiş |

Açıklama veya etiketler değiştiğinde önceki onay geçersiz olur. Hazırlık göstergesi beş ölçüte bakar. Elle durum değiştirme ve sunucudaki otomatik makale oluşturma işlemleri aynı beş ölçütü zorunlu tutmaz.

## 4. Yayın kanalları

### Instagram

1. Editör, Stüdyo'da **Tümü (.zip)** seçeneğini kullanır.
2. Tarayıcı paketi indirirken panel aynı paketi Instagram kuyruğuna göndermeyi dener.
3. Editör, kuyruk bildiriminden paketin eklenip eklenmediğini kontrol eder.
4. Yönetici Paylaşım sekmesinde hemen yayınlar veya tarih ve saat seçer.
5. Başarılı işlemden sonra sistem gönderiyi Yayında durumuna getirir ve NartGo makalesi için uygunluğu kontrol eder.

Paket durumları `READY`, `SCHEDULED`, `PUBLISHING`, `PUBLISHED` ve `FAILED` olarak tutulur. Zamanlama servisi varsayılan olarak her dakika kontrol yapar. Önerilen paylaşım saati İstanbul saat dilimine göre hesaplanır.

Editör ve yönetici paket yükleyebilir. Yayınlama, zamanlama, zamanlamayı kaldırma ve paket silme işlemleri yönetici yetkisi gerektirir.

### NartGo makalesi

Durumu **Yayında** veya **Ölçüldü** olan bir gönderi için başlık ve açıklama doluysa otomatik makale oluşturulabilir. Silinmiş veya arşivlenmiş kayıtlar, Story biçimi, NartStore ve NartBusiness bu akışın dışındadır.

| Gönderi serisi | Makale kategorisi |
|---|---|
| Tarih | Tarih |
| Gelenek, Sanat ve zanaat | Kültür |
| Dil | Eğitim |
| Nartlar | Mitoloji |
| Mutfak | Yemek |
| Topluluk | Topluluk |
| NartGo | Duyuru |

Başlık, açıklama, özet, kapak ve etiketler gönderiden türetilir. Yazar NartGo olarak atanır. Gönderi ve makale kimlikleri eşleştirilerek aynı gönderiden tekrar makale oluşturulması önlenir.

**Yayın sonrası düzeltme:** Editör Masası'nda yapılan sonraki değişiklikler mevcut makaleye aktarılmaz. Düzeltme, Makaleler & İçerikler ekranında ayrıca yapılır.

**Hata görünürlüğü:** Editör Masası kayıt isteğinde makale oluşturma hatası sunucu günlüğüne yazılabilir ve kayıt işlemi yine de başarılı dönebilir. Gönderinin Yayında görünmesi, uygulamada makalenin oluştuğunu tek başına doğrulamaz.

## 5. Bağımsız makale editörü

**Makaleler & İçerikler → Yeni İçerik** ekranı makale, haber, galeri, video, podcast, etkinlik özeti ve rehber olmak üzere yedi içerik türü ve 14 kategori tanımlar.

Editör başlık, otomatik URL, özet, kapak yükleme ve kırpma, görsel odak noktası, blok veya HTML düzenleme, etiketler, yazar, mobil ve masaüstü önizleme, taslak ve yayın işlemleri sunar. Öne çıkarma ve son dakika seçenekleri kullanıcı rolüne göre değişir.

Kod incelemesinde üç somut sorun görüldü.

- **Taslak yönlendirmesi.** Yeni kayıt sonrasında editör `/content/edit/{id}` adresine gidiyor. Router ise `/content/:id/edit` yolunu tanımlıyor. Taslak oluşturulduktan sonra düzenleme ekranı açılamayabilir.
- **Blok ve HTML geçişi.** İki mod ayrı verilerle çalışıyor. Geçiş düğmeleri yalnızca modu değiştiriyor. Son düzenleme diğer moda taşınmadan kaydedilirse eski veya boş içerik kaydedilebilir.
- **Galeri yükleme.** Çoklu görsel seçme alanı gösteriliyor. İncelenen bileşende bu alana dosya seçme ve yükleme işlemi bağlanmamış.

## 6. Teknik mimari ve veri sahipliği

Admin paneli React, TypeScript ve Material UI kullanıyor. Editör Masası, panel içinde iframe ile açılan HTML ve JavaScript uygulaması olarak çalışıyor. Bir adaptör veri erişimi, Claude çağrıları ve Instagram paket aktarımını içerik servisine bağlıyor. Sunucuda Spring Boot ve PostgreSQL kullanılıyor.

| Veri | Saklandığı yer |
|---|---|
| Hazır fikirler | `ideas.json` |
| Kaynaklı bilgiler | `facts.json` |
| Araştırmalar ve editoryal referanslar | `research.json`, `kanon.json` |
| Özel günler, atlas ve arşiv | `gunler.json`, `atlas.json`, `archive.json` |
| Gönderiler ve kullanıcı düzenlemeleri | PostgreSQL `desk_docs`, JSONB |
| Instagram paketleri | `desk_ig_packages` |
| Gönderi ve makale ilişkileri | `desk_article_links` |
| Yayınlanan NartGo makaleleri | Article servisi |

Aşağıdaki örnek bir gönderinin veri yapısını gösterir. Kimlikler ve içerik temsilidir.

```json
{
  "title": "Çerkeslerde misafirperverlik",
  "series": "Gelenek",
  "format": "Carousel",
  "status": "Yazım",
  "date": "2026-12-25",
  "ideaId": "idea-123",
  "facts": ["fact-12", "fact-45"],
  "brief": "Misafirperverlik kültürünü anlat",
  "cta": "Yorum yap",
  "design": {
    "slides": [],
    "caption": "Gönderi açıklaması",
    "hashtags": ["#Çerkes", "#NartGo"]
  },
  "checks": {},
  "metrics": {}
}
```

## 7. Öncelikli iyileştirmeler

| Öncelik | Risk | Önerilen değişiklik ve doğrulama |
|---|---|---|
| Kritik | Eksik içerik Yayında durumuna alınabiliyor | Yayın kurallarını sunucuda kanal bazında uygula. Eksik koşulu editöre göster. |
| Kritik | Makale aktarım hatası panelde görünmeyebiliyor | Makale kimliği, bağlantısı, aktarım sonucu ve güvenli yeniden deneme işlemi ekle. |
| Kritik | Stüdyo kapatılırken kaydedilmemiş çalışma kaybolabiliyor | Otomatik taslak, kayıt göstergesi ve çıkış uyarısı ekle. Yeniden açıldığında son değişikliği doğrula. |
| Kritik | İlk taslak kaydı hatalı adrese yönlendiriyor | Düzenleme rotasını tek yerde tanımla. İlk kayıttan sonra aynı kimlikle düzenlemeye devam edildiğini test et. |
| Yüksek | Blok ve HTML modları farklı içerik gösterebiliyor | Ortak içerik modeli kullan. İki yönlü geçişte metin ve görsellerin korunduğunu test et. |
| Yüksek | ZIP indirme ile kuyruk işlemi birbirine bağlı | Dosya indirme ve Instagram kuyruğuna gönderme için ayrı düğmeler sun. |
| Yüksek | Yayın sonrası iki kopya farklılaşabiliyor | Makale bağlantısını ve güncellik durumunu göster. Editör onayıyla güncelleme sun. |
| Yüksek | Hazır fikirler tek yerden yönetilemiyor | Kaynak, kategori ve kullanım geçmişiyle birlikte ekleme, düzenleme, arşivleme ve silme ekranı oluştur. |
| Yüksek | Galeri yükleme alanı eksik | Çoklu seçme, yükleme, sıralama, kaldırma ve yeniden açma işlemlerini tamamla. |
| Orta | Çok sayıda ekran ve tek büyük HTML dosyası bakım maliyetini artırıyor | Stüdyo, kaynaklar, takvim ve yayın işlemlerini aşamalı olarak ayrı bileşenlere taşı. |

## 8. Önerilen İçerik Merkezi

Aşağıdaki yapı bir ürün önerisidir. Mevcut Claude, Fakt Bankası, tasarım, planlama ve Instagram servislerini koruyarak içerik üretimini tek çalışma alanında toplamayı amaçlar.

```text
İçerik Merkezi
├── Genel Bakış
├── İçerik Bankası
│   ├── Tüm İçerikler ve Fikirler
│   ├── Taslaklar ve Onay Bekleyenler
│   └── Planlananlar ve Yayınlananlar
├── İçerik Oluştur
│   ├── Manuel veya yapay zekâ ile
│   └── Fikirden, kaynaktan veya URL'den
├── Bilgi ve Kaynak Bankası
│   └── Faktlar, araştırmalar, kaynaklar ve Atlas
├── Medya Kütüphanesi
├── Yayın Takvimi
├── Paylaşım Kuyruğu
└── İstatistikler
```

### Tek çalışma alanı

- **Üst çubuk** içerik başlığını, kayıt durumunu ve sabit yayın düğmesini gösterir.
- **İçerik alanı** kategori, tür, dil, kaynaklar, metin, yapay zekâ talimatları ve görsel düzenlemeyi bir araya getirir.
- **Önizleme** seçilen kanala göre güncellenir. Her kanalın yayın tarihi, onayı, bağlantısı ve hata bilgisi ayrı tutulur.
- **Alt çubuk** eksikleri ve Taslağı kaydet, Onaya gönder, Zamanla, Şimdi yayınla işlemlerini görünür tutar.

### Tek araştırmadan farklı yayınlar

Örneğin “Çerkeslerde misafirperverlik” için kaynaklar ve ana metin bir kez hazırlanır. Editör her kanala özel çıktıyı ayrı ayrı gözden geçirir.

| Önerilen kanal | İçerik örneği |
|---|---|
| NartGo | Kaynaklı uzun makale |
| Instagram | Yedi slaytlık gönderi |
| Story | Üç kısa hikâye |
| Reels | 30 saniyelik video senaryosu |
| Web | Arama motorlarına uygun makale |
| Mobil bildirim | Kısa başlık ve açıklama |

İlk sürümde NartGo ve Instagram için bağımsız yayın sonuçları gösterilebilir. Diğer kanallar için yayın desteği ayrıca planlanmalıdır.

## 9. Kod referansları

Bağlantılar, admin paneli ve Backend klasörlerinin aynı çalışma alanında bulunduğu dizin düzenine göredir.

| Konu | Kaynak |
|---|---|
| Menü ve rotalar | [nartgoNav.tsx](../src/config/nav/nartgoNav.tsx#L136) · [App.tsx](../src/App.tsx#L227) |
| Editör Masası sekmeleri ve iframe | [EditorMasasi.tsx](../src/pages/EditorMasasi/EditorMasasi.tsx) · [EditorsDesk.tsx](../src/pages/EditorsDesk/EditorsDesk.tsx) |
| Fikir havuzu ve durum seçimi | [Fikirler](../public/desk/index.html#L1799) · [Durum düğmeleri](../public/desk/index.html#L2040) |
| Stüdyo | [Alanlar](../public/desk/index.html#L2565) · [Üretim](../public/desk/index.html#L2958) · [Kayıt](../public/desk/index.html#L3034) · [Hazırlık kontrolü](../public/desk/index.html#L3153) |
| ZIP ve Instagram kuyruğu | [claude-shim.js](../public/desk/claude-shim.js#L293) |
| Makale editörü | [Taslak yönlendirmesi](../src/pages/Content/ContentEditor.tsx#L208) · [Mod geçişi](../src/pages/Content/ContentEditor.tsx#L524) · [Galeri](../src/pages/Content/ContentEditor.tsx#L597) |
| Kayıt ve aktarım | [DeskController.java](../../Backend/services/content-service/src/main/java/com/xeku/contentservice/desk/DeskController.java#L52) · [DeskStore.java](../../Backend/services/content-service/src/main/java/com/xeku/contentservice/desk/DeskStore.java) |
| Makaleye dönüştürme | [DeskArticlePublisher.java](../../Backend/services/content-service/src/main/java/com/xeku/contentservice/desk/DeskArticlePublisher.java#L50) |
| Instagram yetkileri ve yayın | [DeskInstagramController.java](../../Backend/services/content-service/src/main/java/com/xeku/contentservice/desk/DeskInstagramController.java#L95) · [DeskInstagramService.java](../../Backend/services/content-service/src/main/java/com/xeku/contentservice/desk/DeskInstagramService.java#L241) |
