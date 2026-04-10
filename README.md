# 🔬 Digital Storage Forensic Visualizer

> **Dijital depolama aygıtlarını 3D olarak görselleştiren ve adli bilişim (forensic) analizi yapan modern web platformu.**

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-r183-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![GSAP](https://img.shields.io/badge/GSAP-3.14-88CE02?logo=greensock&logoColor=white)](https://greensock.com/gsap/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## 📸 Ekran Görüntüleri

<p align="center">
  <img src="https://raw.githubusercontent.com/meseseyhmus/dosya-sistem-analiz/main/screenshots/device-selector.png" alt="Aygıt Seçimi" width="400" />
  <img src="https://raw.githubusercontent.com/meseseyhmus/dosya-sistem-analiz/main/screenshots/3d-viewer.png" alt="3D Görüntüleyici" width="400" />
</p>

---

## 🎯 Proje Hakkında

Digital Storage Forensic Visualizer, birden fazla depolama aygıtının **3D görsel incelemesi** ve **gerçek disk imajı/dosya yükleme ile forensic analiz** yapılmasına olanak tanıyan modern bir web platformudur.

### ✨ Temel Özellikler

| Özellik | Açıklama |
|---------|----------|
| 🧊 **3D Donanım Görselleştirme** | CD/DVD, USB, SSD, HDD, Harici Disk, SD Kart — 6 farklı cihaz modeli |
| 📤 **Disk İmajı Yükleme** | ISO, IMG, DD, RAW, E01 formatlarında disk imajı yükleyip analiz |
| 🔍 **Sektör Bazlı İnceleme** | InstancedMesh ile renk kodlu sektör haritası, hex dump görüntüleme |
| 📁 **Dosya Sistemi Analizi** | Dosya ağacı, dosya tipi dağılımı, silinmiş dosya tespiti |
| 🔐 **Hash Doğrulama** | SHA-256 ve MD5 ile bütünlük kontrolü |
| 🗂️ **Partition Parsing** | MBR ve GPT bölüm tablosu ayrıştırma |
| 🎬 **Sunum Modu** | 5 adımlı animasyonlu demo akışı (explode → zoom → reassemble) |
| 🌍 **Çoklu Dil** | Türkçe (varsayılan) ve İngilizce dil desteği |
| 🛡️ **Güvenlik** | Magic bytes doğrulama, rate limiting, sandbox parsing, path traversal koruması |

---

## 🧊 Desteklenen Cihazlar ve 3D Modelleri

<table>
  <tr>
    <td align="center"><b>💿 CD/DVD</b><br/>Iridescent shader<br/>Lead-in · Session · Track</td>
    <td align="center"><b>🔌 USB Flash</b><br/>PCB · NAND · Controller<br/>QFP leads · LED animasyonu</td>
    <td align="center"><b>💾 SSD</b><br/>Metal kasa · 8 NAND chip<br/>DRAM · SATA konnektör</td>
  </tr>
  <tr>
    <td align="center"><b>🖴 HDD</b><br/>3 Platter · Actuator arm<br/>Spindle · Voice coil</td>
    <td align="center"><b>📦 Harici Disk</b><br/>Dış kasa · İç platter<br/>USB-C · Bridge chip</td>
    <td align="center"><b>📱 SD Kart</b><br/>9 altın kontak · NAND<br/>Write-protect switch</td>
  </tr>
</table>

---

## 🚀 Kurulum ve Çalıştırma

### Gereksinimler

- [Node.js](https://nodejs.org/) v18 veya üzeri
- npm (Node.js ile birlikte gelir)

### Hızlı Başlangıç

```bash
# 1. Repo'yu klonlayın
git clone https://github.com/meseseyhmus/dosya-sistem-analiz.git
cd dosya-sistem-analiz

# 2. Bağımlılıkları yükleyin
npm install

# 3. Sunucuyu başlatın
npm start
```

Tarayıcınızda **http://localhost:3000** adresine gidin. 🎉

---

## 📂 Proje Yapısı

```
dosya-sistem-analiz/
├── server.js                    # Express sunucu + API endpoints
├── package.json                 # Proje bağımlılıkları
├── prd.md                       # Detaylı PRD dokümanı
├── data/                        # Demo veri dosyaları
│   ├── disk-model.json          # Disk model bilgileri
│   ├── filesystem.json          # Örnek dosya sistemi ağacı
│   ├── hex-dumps.json           # Hex dump verileri
│   └── sectors.json             # Sektör durum verileri
├── public/                      # Frontend dosyaları
│   ├── index.html               # Ana HTML sayfası
│   ├── css/main.css             # Tüm stiller (glassmorphism, dark theme)
│   ├── js/app.js                # Ana uygulama (Three.js, GSAP, i18n)
│   ├── libs/gsap.min.js         # GSAP animasyon kütüphanesi
│   └── locales/                 # Dil dosyaları
│       ├── tr.json              # Türkçe çeviriler
│       └── en.json              # İngilizce çeviriler
└── uploads/                     # Yüklenen disk imajları (geçici)
```

---

## 🔌 API Endpoint'leri

| Method | Endpoint | Açıklama |
|--------|----------|----------|
| `POST` | `/api/upload` | Disk imajı yükleme (multipart/form-data) |
| `GET` | `/api/structure/:jobId` | Dosya sistemi yapısı |
| `GET` | `/api/sector/:jobId/:index` | Tekil sektör bilgisi |
| `GET` | `/api/hash/:jobId` | SHA-256 ve MD5 hash sonuçları |
| `GET` | `/api/analysis/:jobId` | Forensic analiz özeti |
| `GET` | `/api/partitions/:jobId` | Bölüm tablosu bilgileri |
| `GET` | `/api/deleted/:jobId` | Silinmiş dosya listesi |
| `GET` | `/api/disk-model` | Demo disk model verisi |
| `GET` | `/api/sectors` | Demo sektör verileri |
| `GET` | `/api/filesystem` | Demo dosya sistemi |
| `GET` | `/api/hex/:sectorId` | Demo hex dump |

---

## ⌨️ Klavye Kısayolları

| Kısayol | İşlev |
|---------|-------|
| `R` | Görünümü sıfırla |
| `P` | Sunum modunu başlat/durdur |
| `1-5` | Katmanları aç/kapat |
| `Esc` | Hex panelini veya sunumu kapat |

---

## 🛡️ Güvenlik Önlemleri

- **Dosya Doğrulama:** Magic bytes + uzantı kontrolü (ISO, VHD, VMDK, E01)
- **Boyut Limiti:** Maksimum 2GB dosya yükleme
- **Rate Limiting:** IP başına dakikada 5 yükleme
- **Sandbox:** Yüklenen dosyalar izole temp dizinde, 10dk TTL ile otomatik temizlik
- **Path Traversal:** `path.resolve()` ile güvenli yol çözümlemesi
- **CORS:** Yalnızca aynı origin izinli

---

## 🛠️ Kullanılan Teknolojiler

| Teknoloji | Kullanım Alanı |
|-----------|---------------|
| **Three.js** | 3D görselleştirme, InstancedMesh, shader |
| **GSAP** | Animasyonlar, timeline, sunum modu |
| **Node.js + Express** | Backend sunucu, API |
| **Multer** | Dosya yükleme middleware |
| **Crypto** | SHA-256 / MD5 hash hesaplama |
| **Stream API** | Büyük dosyaların chunk bazlı işlenmesi |
| **GLSL** | Özel iridescent shader (CD/DVD) |

---

## 📊 Desteklenen Dosya Formatları

| Format | Tür | Açıklama |
|--------|-----|----------|
| `.iso` | Optik | CD/DVD disk imajı (ISO 9660) |
| `.img` | Generic | Ham disk imajı |
| `.dd` | Forensic | dd ile alınmış bit-for-bit kopya |
| `.raw` | Generic | Ham disk verisi |
| `.bin` | Generic | Binary disk imajı |
| `.e01` | Forensic | EnCase forensic imaj formatı |
| `.vhd` | Sanal | Microsoft Virtual Hard Disk |
| `.vmdk` | Sanal | VMware Virtual Machine Disk |

---

## 🗺️ Yol Haritası

- [ ] FAT32 / NTFS tam dosya sistemi parser
- [ ] Fragmentation (parçalanma) görselleştirme
- [ ] HPA / DCO gizli alan tespiti
- [ ] Web Worker ile arka plan parsing
- [ ] Chunked upload (büyük dosyalar için)
- [ ] NTFS MFT Zone ve Journal görselleştirme
- [ ] Slack Space analizi

---

## 📄 Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.

---

## 👤 Geliştirici

**meseseyhmus**

- GitHub: [@meseseyhmus](https://github.com/meseseyhmus)

---

<p align="center">
  <b>🔬 Digital Storage Forensic Visualizer</b><br/>
  <i>Dijital deliller, 3 boyutlu hikayeler anlatır.</i>
</p>
