# Optik Medya Adli Görüntüleyici

> Gerçek zamanlı 3D CD/DVD yapı analizi ve adli bilişim aracı  
> **Three.js · Express.js · Vanilla JavaScript**

---

## 🔬 Proje Özeti

**Optik Medya Adli Görüntüleyici**, CD ve DVD disk görüntülerini (ISO, BIN, IMG, NRG) tarayarak:

- Sektör düzeyinde hasar tespiti
- Gizli / silinmiş dosya kurtarma
- AutoRun tehdit analizi
- SHA-256 / MD5 kriptografik doğrulama
- Etkileşimli Hex Dump görüntüleme

işlemlerini gerçekleştiren tarayıcı tabanlı bir adli bilişim aracıdır.

---

## 🖼️ Ekran Görüntüleri

### 1. Ana Görünüm — 3D Disk & Analiz Paneli
![Ana Görünüm](screenshots/02_dosya_agaci.png)

### 2. Analiz Sekmesi — Sektör Sağlığı & Anomaliler
![Analiz Ekranı](screenshots/03_analiz_ekrani.png)

### 3. CD/DVD Yükleme Modalı — Analiz Yetenekleri
![Yükleme Modalı](screenshots/04_yukleme_modali.png)

---

## ⚙️ Kurulum & Çalıştırma

```bash
# Bağımlılıkları yükle
npm install

# Geliştirme sunucusunu başlat
npm run dev
```

Tarayıcıda aç: **http://localhost:3000**

---

## 📁 Proje Yapısı

```
├── public/
│   ├── index.html          # Ana HTML (tam Türkçe arayüz)
│   ├── css/
│   │   └── main.css        # Cyber-HUD glassmorphism tasarım sistemi
│   ├── js/
│   │   ├── app.js          # Three.js 3D görselleştirme motoru
│   │   └── upload.js       # CD/DVD yükleme & adli analiz kontrolcüsü
│   └── libs/               # GSAP animasyon kütüphanesi
├── data/
│   ├── disk-model.json     # Disk metadata
│   ├── sectors.json        # Sektör haritalama verisi
│   ├── filesystem.json     # Dosya sistemi ağacı
│   └── hex-dumps.json      # Sektör hex dökümleri
├── server.js               # Express API (multer ile ISO/BIN upload)
├── screenshots/            # Sunum ekran görüntüleri
└── package.json
```

---

## 🔑 Ana Özellikler

| Özellik | Açıklama |
|---------|----------|
| 🌀 3D Disk Görüntüleme | Three.js ile gerçek zamanlı interaktif CD/DVD modeli |
| 🗂️ Katman Yönetimi | Lead-in, Oturumlar, Parçalar, Dosya Sistemi, Sektör Izgarası |
| 📁 Dosya Ağacı | ISO 9660 / UDF dizin yapısını canlı görüntüleme |
| 📊 Sektör Analizi | Okunan / Hasarlı / Kısmi / Sistem / Boş sektör istatistikleri |
| ⬆️ ISO/BIN Yükleme | Gerçek dosya analizi + SHA-256 & MD5 üretimi |
| 🔍 Hex Görüntüleyici | Offset / Onaltılık / ASCII sütunları + otomatik kalıp tespiti |
| ⚠️ Tehdit Tespiti | MZ, AUTORUN, E5 silinmiş kayıt gibi 11 imza kontrolü |
| 🛡️ Risk Puanlaması | 0–100 arası tehdit skoru hesaplama |

---

## 🧪 Hex İmza Tespiti

Sistem aşağıdaki hex kalıplarını otomatik olarak tanır:

| Hex | Anlam |
|-----|-------|
| `4D 5A` | Windows PE çalıştırılabilir (MZ başlığı) |
| `5B 61 75 74` | AUTORUN.INF otomatik çalışma komutu |
| `50 4B 03 04` | ZIP / Office arşivi |
| `52 49 46 46` | WAV/AVI RIFF medya kapsayıcısı |
| `FF D8 FF` | JPEG görüntü |
| `89 50 4E 47` | PNG görüntü |
| `53 51 4C 69` | SQLite veritabanı |
| `00 00 01 BA` | MPEG-2 / VOB DVD video akışı |
| `E5 XX XX` | Silinmiş dizin kaydı |

---

## 🛠️ Teknoloji Yığını

- **Frontend**: Vanilla JavaScript (ES6+), Three.js, GSAP
- **Backend**: Node.js, Express.js, Multer
- **Tasarım**: Cyber-HUD Glassmorphism, CSS Custom Properties
- **Kriptografi**: Node.js `crypto` modülü (SHA-256, MD5)

---

## 📄 Lisans

MIT License — Eğitim ve araştırma amaçlı kullanım serbesttir.
