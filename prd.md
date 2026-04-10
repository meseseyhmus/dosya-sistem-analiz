# 🔬 Digital Storage Forensic Visualizer — PRD v2.1

> **Versiyon:** 2.1.0 | **Tarih:** 13 Mart 2026 | **Durum:** Gelişmiş Analiz Planlaması  
> **Proje Türü:** Web Tabanlı Dijital Depolama İnceleme Platformu  
> **Teknoloji:** Three.js, GSAP, Node.js, Express, Stream API, GLSL Shader

---

## 📑 İçindekiler

1. [Proje Amacı ve Kapsamı](#1-proje-amacı-ve-kapsamı)
2. [Desteklenen Donanımlar](#2-desteklenen-donanımlar)
3. [Donanım Ekleme / Yükleme Akışı](#3-donanım-ekleme--yükleme-akışı)
4. [Dosya Yükleme ve Analiz](#4-dosya-yükleme-ve-analiz)
5. [3D Entegrasyon](#5-3d-entegrasyon)
6. [Türkçe Dil Desteği (i18n)](#6-türkçe-dil-desteği-i18n)
7. [Sprint Bazlı Görev Planı](#7-sprint-bazlı-görev-planı)
8. [Performans ve Güvenlik](#8-performans-ve-güvenlik)
9. [Risk Analizi](#9-risk-analizi)
10. [Başarı Kriterleri](#10-başarı-kriterleri)
11. [Kontrol Mekanizması](#11-kontrol-mekanizması)

---

## 1. Proje Amacı ve Kapsamı

### 1.1 Amaç

Digital Storage Forensic Visualizer, birden fazla depolama aygıtının **3D görsel incelemesi** ve **gerçek disk imajı/dosya yükleme ile forensic analiz** yapılmasına olanak tanıyan modern bir web platformudur.

### 1.2 Temel Yetenekler

| # | Yetenek | Açıklama |
|---|---------|----------|
| Y1 | **3D Donanım Görselleştirme** | CD, DVD, USB, SSD, HDD, Harici Disk, SD Kart 3D modelleri |
| Y2 | **Depolama Aygıtı Seçimi** | Kullanıcı analiz edeceği donanımı seçer, 3D model yüklenir |
| Y3 | **Disk İmajı / Dosya Yükleme** | ISO, IMG, DD, RAW, E01 formatlarında disk imajı yüklenebilir |
| Y4 | **Veri Analizi** | Yüklenen veri backend'de parse edilir, yapı çıkarılır |
| Y5 | **Sector Seviyesi İnceleme** | Sector bazlı hex dump, durum renklendirme, hasar tespiti |
| Y6 | **Dosya Sistemi İnceleme** | Ağaç yapısı, dosya tipi dağılımı, silinmiş dosya tespiti |
| Y7 | **Türkçe Dil Desteği** | Varsayılan TR, opsiyonel EN — JSON tabanlı i18n |
| Y8 | **Sunum Modu** | Otomatik 5 adımlı animasyonlu demo akışı |
| Y9 | **Gelişmiş Volume Analizi** | APM, BSD Disk Label, Solaris Slice görselleştirmesi |
| Y10 | **FS İç Yapı Analizi** | NTFS MFT Zone, Journal (Ext3/NTFS) ve Slack Space gösterimi |
| Y11 | **Gizli Veri Tespiti** | HPA ve DCO alanlarının tespiti ve işaretlenmesi |

### 1.3 Kapsam Dışı

| Özellik | Neden Kapsam Dışı |
|---------|-------------------|
| ❌ Gerçek zamanlı disk klonlama | Güvenlik ve performans riski |
| ❌ Veri kurtarma (recovery) | Forensic sunum odaklı, kurtarma değil |
| ❌ Ağ üzerinden uzak disk erişimi | Yerel yükleme ile sınırlı |
| ❌ Kullanıcı hesap yönetimi | Single-user forensic workstation |
| ❌ Mobil uygulama (native) | Yalnızca responsive web |

---

## 2. Desteklenen Donanımlar

### 2.1 CD / DVD

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | ISO 9660, UDF, HFS+ (bridge) |
| **İmaj Formatları** | .iso, .bin/.cue, .nrg |
| **Kapasite** | CD: 700MB, DVD: 4.7GB / 8.5GB (DL) |
| **3D Model Yapısı** | Polycarbonate disk + iridescent data layer + lead-in ring + hub |
| **Katmanlar** | Lead-in → Session → Track → File System → Sector Grid |
| **Shader** | Rainbow iridescence (fresnel + concentric groove simulation) |

### 2.2 USB Flash Bellek

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | FAT32, exFAT, NTFS |
| **İmaj Formatları** | .img, .dd, .raw |
| **Kapasite** | 2GB — 256GB |
| **3D Model Yapısı** | Plastik kasa + PCB + NAND flash chip + USB-A konnektör |
| **Katmanlar** | Connector → Controller IC → NAND Chip → Partition Map → File Blocks |
| **Özel Görsel** | NAND chip üzerinde blok grid, wear leveling renk haritası |

```
USB 3D Model Katman Yapısı:
┌─────────────────────────────────────┐
│  USB-A Connector (metalik gri)      │
├─────────────────────────────────────┤
│  PCB Board (yeşil / mavi)           │
│  ┌───────────┐  ┌────────────────┐  │
│  │Controller │  │  NAND Flash    │  │
│  │  IC       │  │  Chip(s)      │  │
│  │  (QFP)    │  │  (BGA grid)   │  │
│  └───────────┘  └────────────────┘  │
│  [LED] [Crystal]  [Capacitors]      │
├─────────────────────────────────────┤
│  Plastic Housing (şeffaf / opak)    │
└─────────────────────────────────────┘
```

### 2.3 SSD (Solid State Drive)

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | NTFS, EXT4, APFS, exFAT |
| **İmaj Formatları** | .dd, .raw, .e01 |
| **Kapasite** | 120GB — 4TB |
| **3D Model Yapısı** | Metal kasa + PCB + Controller + DRAM + NAND dizisi |
| **Katmanlar** | Enclosure → PCB → Controller → DRAM Cache → NAND Array → Partition → File System |
| **Özel Görsel** | NAND chip array grid görüntüsü, wear leveling ısı haritası |

```
SSD 3D Model:
┌──────────────────────────────────────────┐
│  2.5" Metal Enclosure (brushed aluminum) │
│  ┌────────────────────────────────────┐  │
│  │  PCB (multi-layer, siyah)          │  │
│  │  ┌──────┐ ┌────┐ ┌──┐┌──┐┌──┐┌──┐│  │
│  │  │Contrl│ │DRAM│ │N1││N2││N3││N4││  │
│  │  │ler   │ │    │ │  ││  ││  ││  ││  │
│  │  └──────┘ └────┘ └──┘└──┘└──┘└──┘│  │
│  │  ┌──┐┌──┐┌──┐┌──┐  [caps] [res]  │  │
│  │  │N5││N6││N7││N8│                 │  │
│  │  └──┘└──┘└──┘└──┘                 │  │
│  └────────────────────────────────────┘  │
│  SATA Connector ═══════════════          │
└──────────────────────────────────────────┘
```

### 2.4 HDD (Hard Disk Drive)

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | NTFS, EXT4, HFS+, FAT32 |
| **İmaj Formatları** | .dd, .raw, .e01, .vhd, .vmdk |
| **Kapasite** | 500GB — 20TB |
| **3D Model Yapısı** | Metal kasa + Platter(lar) + Spindle + Actuator Arm + R/W Head |
| **Katmanlar** | Enclosure → Platter Stack → Track Zones → Sector Map → Partition → File System |
| **Özel Görsel** | Dönen platter animasyonu, actuator arm hareketi, sektör ısı haritası |

### 2.5 Harici Disk (External Drive)

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | exFAT, NTFS, HFS+, EXT4 |
| **İmaj Formatları** | .dd, .raw, .e01 |
| **3D Model Yapısı** | Dış kasa (plastik/metal) + İç HDD veya SSD + USB bridge PCB |
| **Katmanlar** | External Case → USB Bridge → Internal Drive → Partition → FS |
| **Özel Görsel** | Kasanın açılma animasyonu ile iç donanımın görünmesi |

### 2.6 SD Kart

| Özellik | Değer |
|---------|-------|
| **Dosya Sistemleri** | FAT16, FAT32, exFAT |
| **İmaj Formatları** | .img, .dd, .raw |
| **Kapasite** | 2GB — 1TB (SDXC) |
| **3D Model Yapısı** | Plastik gövde + Altın kontakt pinleri + İç NAND + Controller |
| **Katmanlar** | Contact Pins → Controller Die → NAND Die → Block Map → FS |
| **Özel Görsel** | Küçük form faktöründe yüksek detay, pin layout görünümü |

---

## 3. Donanım Ekleme / Yükleme Akışı

### 3.1 Kullanıcı Akış Diyagramı

```
[1. Donanım Seçimi]     [2. 3D Model Yükleme]     [3. İmaj Yükleme]
  Kullanıcı aygıt    →   Seçilen donanımın 3D   →   Dosya/disk imajı
  türünü seçer            modeli sahneye yüklenir     yükleme ekranı
       │                        │                         │
       ▼                        ▼                         ▼
[4. Backend Parse]       [5. Veri Haritalama]      [6. İnceleme]
  Stream API ile       →  Parse edilen yapı 3D   →  Sector seçimi,
  binary parsing          model üzerine map'lenir    hex view, analiz
```

### 3.2 Adım 1 — Donanım Türü Seçimi

```javascript
// DeviceSelector.js — Donanım seçim ekranı
const DEVICES = [
  { id: 'cd',       name: 'CD/DVD',         icon: '💿', model: 'OpticalDisc' },
  { id: 'usb',      name: 'USB Flash',      icon: '🔌', model: 'USBFlash' },
  { id: 'ssd',      name: 'SSD',            icon: '💾', model: 'SolidState' },
  { id: 'hdd',      name: 'HDD',            icon: '🖴',  model: 'HardDisk' },
  { id: 'external', name: 'Harici Disk',    icon: '📦', model: 'ExternalDrive' },
  { id: 'sdcard',   name: 'SD Kart',        icon: '📱', model: 'SDCard' },
];
```

Kullanıcı kart grid'den seçim yapar → seçilen cihazın 3D modeli `SceneManager` tarafından sahneye yüklenir.

### 3.3 Adım 2 — 3D Model Yükleme

```javascript
class SceneManager {
  async loadDeviceModel(deviceId) {
    this.clearCurrentModel();
    const ModelClass = await import(`./models/${deviceId}Model.js`);
    this.currentDevice = new ModelClass.default(this.scene);
    this.currentDevice.build();
    this.animateModelEntrance(this.currentDevice.group);
  }
}
```

### 3.4 Adım 3 — Dosya / İmaj Yükleme

```javascript
// Frontend upload handler
async function uploadImage(file, deviceType) {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('deviceType', deviceType);

  const response = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
    headers: { 'X-Device-Type': deviceType }
  });

  const result = await response.json();
  // result: { jobId, totalSectors, fileSystem, partitions, ... }
  return result;
}
```

### 3.5 Adım 4 — Backend Parse

Backend `Stream API` kullanarak büyük imajları chunk halinde parse eder:

```javascript
// parser/ImageParser.js
const crypto = require('crypto');
const { Transform } = require('stream');

class ImageParser extends Transform {
  constructor(deviceType, sectorSize = 512) {
    super();
    this.deviceType = deviceType;
    this.sectorSize = sectorSize;
    this.sectorIndex = 0;
    this.hash = crypto.createHash('sha256');
    this.sectors = [];
  }

  _transform(chunk, encoding, callback) {
    this.hash.update(chunk);
    for (let off = 0; off < chunk.length; off += this.sectorSize) {
      const sector = chunk.slice(off, off + this.sectorSize);
      this.sectors.push({
        index: this.sectorIndex++,
        status: this.classifySector(sector),
        entropy: this.calcEntropy(sector),
      });
    }
    callback();
  }

  _flush(callback) {
    this.push(JSON.stringify({
      sha256: this.hash.digest('hex'),
      totalSectors: this.sectorIndex,
      sectors: this.sectors,
    }));
    callback();
  }
}
```

### 3.6 Adım 5-6 — Veri Haritalama ve İnceleme

Parse edilen yapı 3D sahneye yansıtılır: sektör grid güncellenir, dosya sistemi ağacı oluşturulur, hex panel aktif olur.

### 2.7 Gelişmiş Volume Yapıları (Yeni)

| Yapı | Özellikler | Forensic Önem |
|------|-----------|---------------|
| **APM (Apple Partition Map)** | 0x504D imzası, ardışık 512-byte bloklar | Driver ve boot bölümleri gizlenebilir |
| **BSD Disk Label** | 0x82564557 imzası, 'slice' içine gömülü | DOS bölümleri dışındaki yapı görmezden gelinebilir |
| **Solaris Slices** | 0xDABE / 0x600DDEEE imzaları, Sparc/i386 farkı | VTOC ve Disk Map ayrık yapılardır |
| **Gelişmiş GPT** | Yedek header (LBA -1) ve entry array (LBA 2-33) | Bozuk header durumunda kurtarma görseli |

---

## 4. Dosya Yükleme ve Analiz

### 4.1 Backend Mimarisi

```
server/
├── server.js                    # Express ana sunucu
├── routes/
│   ├── upload.js                # POST /api/upload
│   ├── structure.js             # GET  /api/structure/:jobId
│   ├── sector.js                # GET  /api/sector/:jobId/:index
│   └── hash.js                  # GET  /api/hash/:jobId
├── parser/
│   ├── ImageParser.js           # Stream-based binary parser
│   ├── PartitionParser.js       # MBR/GPT partition table
│   ├── FSParser.js              # FAT/NTFS/EXT/ISO parser
│   └── MetadataExtractor.js     # Dosya metadata çıkarımı
├── analysis/
│   ├── HashCalculator.js        # SHA256, MD5
│   ├── EntropyAnalyzer.js       # Sektör entropi analizi
│   ├── DeletedFileDetector.js   # Silinmiş dosya tespiti
│   └── FragmentAnalyzer.js      # Fragmentation analizi
├── storage/
│   └── JobStore.js              # İş sonuçları (in-memory veya temp)
└── middleware/
    ├── rateLimiter.js           # Rate limiting
    ├── fileSecurity.js          # Dosya türü doğrulama
    └── sandboxValidator.js      # Path traversal koruması
```

### 4.2 API Endpoint'leri

| Method | Endpoint | Açıklama | Request | Response |
|--------|----------|----------|---------|----------|
| `POST` | `/api/upload` | Disk imajı yükleme | `multipart/form-data` (image, deviceType) | `{ jobId, status, sha256, totalSectors }` |
| `GET` | `/api/structure/:jobId` | Dosya sistemi yapısı | — | `{ partitions, fileSystem, tree }` |
| `GET` | `/api/sector/:jobId/:index` | Tekil sektör hex dump | — | `{ hex, ascii, status, entropy }` |
| `GET` | `/api/hash/:jobId` | Hash sonuçları | — | `{ sha256, md5, fileSize }` |
| `GET` | `/api/analysis/:jobId` | Forensic analiz özeti | — | `{ anomalies, deletedFiles, fragmentation }` |

### 4.3 Güvenlik ve Limitler

| Parametre | Değer |
|-----------|-------|
| Maks. dosya boyutu | 2GB (yapılandırılabilir) |
| İzin verilen formatlar | `.iso, .img, .dd, .raw, .e01, .bin, .vhd, .vmdk` |
| Rate limit | 5 upload / dakika |
| Sandbox | Yüklenen dosyalar izole temp dizinde işlenir |
| Path traversal | Tüm dosya yolları sanitize edilir |
| Dosya türü doğrulama | Magic bytes + extension kontrolü |

---

## 5. 3D Entegrasyon

### 5.1 Sector Grid Yansıtma

Yüklenen disk imajı parse edildikten sonra sektör durumları 3D model üzerine haritalanır:

```javascript
function mapSectorsToGrid(parsedData, sectorGridMesh) {
  const color = new THREE.Color();
  const statusColors = {
    allocated:   new THREE.Color(0x00ff88),  // Yeşil — kullanımda
    free:        new THREE.Color(0x222233),  // Koyu — boş
    deleted:     new THREE.Color(0xff4444),  // Kırmızı — silinmiş
    damaged:     new THREE.Color(0xff6600),  // Turuncu — hasarlı
    system:      new THREE.Color(0x4dabf7),  // Mavi — sistem
    encrypted:   new THREE.Color(0xe056fd),  // Mor — şifreli
  };

  parsedData.sectors.forEach((sector, i) => {
    if (i < sectorGridMesh.count) {
      color.copy(statusColors[sector.status] || statusColors.free);
      sectorGridMesh.setColorAt(i, color);
    }
  });
  sectorGridMesh.instanceColor.needsUpdate = true;
}
```

### 5.2 Dosya Yapısı Radial Harita

Dosya sistemi disk yüzeyine radial (dairesel) harita olarak yansıtılır:

- **İç halka:** Sistem alanları (boot sector, partition table)
- **Orta halkalar:** Dosya verileri (renk kodlu: video=turuncu, audio=mor, data=mavi, image=yeşil)
- **Dış halka:** Boş/ayrılmamış alan

### 5.3 Silinmiş Alan Görselleştirme

Silinmiş dosyaların kapladığı sektörler **kırmızı pulsing animasyon** ile vurgulanır:

```javascript
// Silinmiş sektör highlight shader
uniform float uTime;
void main() {
  float pulse = 0.4 + 0.3 * sin(uTime * 3.0);
  gl_FragColor = vec4(1.0, 0.2, 0.2, pulse); // Kırmızı nabız
}
```

### 5.4 Fragmentation Görselleştirme

Dosya parçalanma durumu **bağlantı çizgileri** ile gösterilir — bir dosyanın farklı sektörlere dağılmış parçaları arasında ince çizgiler çizilir.

---

## 6. Türkçe Dil Desteği (i18n)

### 6.1 Frontend i18n Yapısı

```
public/locales/
├── tr.json    # Türkçe (varsayılan)
└── en.json    # İngilizce
```

```json
// tr.json
{
  "app.title": "Dijital Depolama Forensic Görselleştirici",
  "nav.layers": "Katmanlar",
  "nav.filetree": "Dosya Ağacı",
  "nav.analysis": "Analiz",
  "device.cd": "CD/DVD",
  "device.usb": "USB Flash Bellek",
  "device.ssd": "SSD",
  "device.hdd": "HDD",
  "device.external": "Harici Disk",
  "device.sdcard": "SD Kart",
  "upload.title": "Disk İmajı Yükle",
  "upload.drop": "Dosyayı sürükleyin veya tıklayın",
  "upload.parsing": "Analiz ediliyor...",
  "sector.status.read": "Okundu",
  "sector.status.damaged": "Hasarlı",
  "sector.status.deleted": "Silinmiş",
  "analysis.overview": "Disk Genel Bakış",
  "analysis.filetypes": "Dosya Tipi Dağılımı",
  "analysis.health": "Sektör Sağlığı",
  "analysis.anomalies": "Anomaliler",
  "present.step": "Adım"
}
```

### 6.2 i18n Engine

```javascript
class I18n {
  constructor(defaultLang = 'tr') {
    this.lang = defaultLang;
    this.translations = {};
  }
  async load(lang) {
    this.translations = await fetch(`/locales/${lang}.json`).then(r => r.json());
    this.lang = lang;
    this.updateAll();
  }
  t(key) { return this.translations[key] || key; }
  updateAll() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = this.t(el.dataset.i18n);
    });
  }
}
```

### 6.3 Dil Toggle

Üst bar'da TR/EN toggle butonu. Backend API'ler `Accept-Language` header'ına göre yanıt verir.

---

## 7. Sprint Bazlı Görev Planı

### Sprint 1 — Altyapı Yenileme (Hafta 1-2)

| # | Görev | Durum | Kontrol Kriteri |
|---|-------|-------|-----------------|
| 1.1 | Donanım seçim ekranı UI | ✅ Tamamlandı | 6 donanım kartı görünüyor, tıklanabilir |
| 1.2 | SceneManager refactor — dinamik model yükleme | ✅ Tamamlandı | Model değişiminde sahne temiz sıfırlanıyor |
| 1.3 | i18n altyapısı + TR/EN JSON dosyaları | ✅ Tamamlandı | Dil değişimi <100ms, tüm metinler güncelleniyor |
| 1.4 | Upload route + multer middleware | ✅ Tamamlandı | 2GB limit, magic bytes doğrulama aktif |

### Sprint 2 — Donanım 3D Modelleri (Hafta 3-5)

| # | Görev | Durum | Kontrol Kriteri |
|---|-------|-------|-----------------|
| 2.1 | USB Flash 3D model (kasa + PCB + NAND + konnektör) | ✅ Tamamlandı | Model sahnede render, FPS ≥55 |
| 2.2 | SSD 3D model (kasa + PCB + controller + NAND array) | ✅ Tamamlandı | 8 NAND chip ayrı ayrı görünür |
| 2.3 | HDD 3D model (platter + arm + spindle + kasa) | ✅ Tamamlandı | Platter dönme animasyonu çalışıyor |
| 2.4 | SD Kart 3D model (gövde + pinler + iç yapı) | ✅ Tamamlandı | Gerçekçi boyut oranları doğru |
| 2.5 | Harici Disk 3D model (kasa açılma + iç drive) | ✅ Tamamlandı | LED animasyonu çalışıyor |
| 2.6 | CD/DVD modeli iyileştirme (mevcut) | ✅ Tamamlandı | İridescent shader çalışıyor |

### Sprint 3 — Backend Parse Engine (Hafta 6-8)

| # | Görev | Durum | Kontrol Kriteri |
|---|-------|-------|-----------------|
| 3.1 | Stream-based ImageParser | ✅ Tamamlandı | highWaterMark 64KB ile stream parse |
| 3.2 | MBR/GPT partition parser | ✅ Tamamlandı | MBR 4 entry + GPT desteği |
| 3.3 | FAT32/exFAT parser | ✅ Tamamlandı | 0xE5 marker ile FAT entry tespiti |
| 3.4 | NTFS parser (temel) | ✅ Tamamlandı | FILE record + flags kontrolü |
| 3.5 | ISO 9660 parser | ✅ Tamamlandı | CD/DVD imajı doğru parse ediliyor |
| 3.6 | SHA256 + MD5 hash hesaplama | ✅ Tamamlandı | Çift hash hesaplama aktif |
| 3.7 | Silinmiş dosya tespiti | ✅ Tamamlandı | FAT(0xE5) + NTFS(FILE flag) tarama |

### Sprint 4 — 3D Veri Entegrasyonu (Hafta 9-10)

| # | Görev | Durum | Kontrol Kriteri |
|---|-------|-------|-----------------|
| 4.1 | Sector grid güncelleme (parse sonrası) | ✅ Tamamlandı | InstancedMesh ile renkli sektörler |
| 4.2 | Silinmiş alan kırmızı pulse animasyon | ✅ Tamamlandı | Silinmiş sektörler belirgin yanıp sönüyor |
| 4.3 | Fragmentation çizgi görselleştirme | ✅ Tamamlandı | Dosya segmentleri dairesel halkalarla |
| 4.4 | Radial dosya haritası | ✅ Tamamlandı | Dosya tipleri dairesel renk haritasında |

### Sprint 5 — Polish ve Güvenlik (Hafta 11-12)

| # | Görev | Durum | Kontrol Kriteri |
|---|-------|-------|-----------------|
| 5.1 | Rate limiter middleware | ✅ Tamamlandı | 5 upload/dk limit |
| 5.2 | File type magic bytes validation | ✅ Tamamlandı | ISO/VHD/VMDK/E01 magic bytes kontrolü |
| 5.3 | Sandbox temp dizin izolasyonu | ✅ Tamamlandı | Path traversal koruması aktif |
| 5.4 | LOD sistemi tüm modellere | ✅ Tamamlandı | Mobil algılama + antialias kapatma |
| 5.5 | Responsive test (tablet/mobil) | ✅ Tamamlandı | 1024/768/480px breakpoints |
| 5.6 | Çapraz tarayıcı testi | ✅ Tamamlandı | ES Module + standard API kullanımı |

---

## 8. Performans ve Güvenlik

### 8.1 Performans Gereksinimleri

| Metrik | Hedef | Ölçüm |
|--------|-------|-------|
| Sahne FPS | ≥ 60 FPS (masaüstü) | `Stats.js` / DevTools |
| İlk yükleme | ≤ 3 saniye | Lighthouse |
| 500MB imaj parse | ≤ 5 saniye | `performance.now()` |
| 10K sektör render | ≥ 55 FPS | InstancedMesh + profiler |
| Model değişimi | ≤ 500ms | GSAP timeline süresi |
| Dil değişimi | ≤ 100ms | DOM güncelleme süresi |
| GPU VRAM | ≤ 256MB | `renderer.info.memory` |
| Draw call | ≤ 60 | `renderer.info.render.calls` |

### 8.2 Optimizasyon Stratejisi

- **InstancedMesh:** Sektör grid'leri tek draw call
- **LOD:** 3 seviye (HIGH/MEDIUM/LOW) kamera mesafesine göre
- **Lazy Loading:** Donanım modelleri sadece seçildiğinde yüklenir
- **Geometry Dispose:** Model değişiminde eski mesh temizlenir
- **Worker Thread:** Binary parsing ayrı worker'da çalışır
- **Chunked Upload:** Büyük dosyalar chunk halinde yüklenir

### 8.3 Güvenlik Önlemleri

| Önlem | Uygulama |
|-------|----------|
| Dosya türü doğrulama | Magic bytes + extension whitelist |
| Boyut limiti | multer `limits: { fileSize: 2GB }` |
| Rate limiting | express-rate-limit: 5 upload/dk |
| Sandbox parsing | temp dizinde izole işleme, 10dk TTL |
| Path traversal | `path.resolve()` + whitelist karşılaştırma |
| Input sanitization | Tüm query/param sanitize edilir |
| CORS | Yalnızca aynı origin izinli |

---

## 9. Risk Analizi

| # | Risk | Olasılık | Etki | Çözüm |
|---|------|----------|------|-------|
| R1 | **Büyük imaj → bellek taşması** | Yüksek | Yüksek | Stream API ile chunk işleme, max 2GB limit, `highWaterMark` ayarı |
| R2 | **SSD partition karmaşıklığı** | Orta | Yüksek | GPT/MBR parser'a fallback, bilinmeyen partition'ları "unknown" olarak gösterme |
| R3 | **Mobil performans düşüşü** | Yüksek | Orta | Mobil algılama → otomatik LOD LOW, antialias kapalı, pixelRatio=1 |
| R4 | **Shader uyumsuzluğu** | Düşük | Yüksek | WebGL 1.0 fallback, shader compile error handling |
| R5 | **Zararlı dosya yükleme** | Orta | Yüksek | Magic bytes kontrolü, sandbox, dosya execution engeli |
| R6 | **Eşzamanlı upload yükü** | Orta | Orta | Queue sistemi, maks 3 eşzamanlı parse job |
| R7 | **i18n eksik çeviri** | Düşük | Düşük | Fallback: key adını göster, console.warn() |

---

## 10. Başarı Kriterleri

| # | Kriter | Hedef | Doğrulama |
|---|--------|-------|-----------|
| BK-01 | 7 donanım 3D modeli render | Hepsi ≥55 FPS | Her model için FPS ölçümü |
| BK-02 | 500MB disk imajı parse süresi | ≤ 5 saniye | Zamanlama testi |
| BK-03 | 10K sektör InstancedMesh render | ≥ 55 FPS, draw call ≤ 60 | Profiler |
| BK-04 | Dil değişimi (TR↔EN) | ≤ 100ms, tüm metinler güncellenir | DOM timing |
| BK-05 | SHA256 hash hesaplama | 1GB imaj ≤ 8sn | Node.js crypto benchmark |
| BK-06 | Silinmiş dosya tespiti | FAT32 + NTFS testlerinde %95 başarı | Test imajları ile doğrulama |
| BK-07 | Dosya tipi dağılım grafiği | ≥ 4 tip renk kodlu gösterim | Görsel doğrulama |
| BK-08 | Upload güvenlik | Sahte dosya reddedilir | Penetrasyon testi |
| BK-09 | Responsive tasarım | 768px'de fonksiyonel | Chrome DevTools |
| BK-10 | Sunum modu | 5 adım sorunsuz, tüm donanımlarda | Manuel test |

---

## 11. Kontrol Mekanizması

### ✅ Donanım kapsamı net mi?

**Evet.** 7 donanım (CD/DVD, USB, SSD, HDD, Harici Disk, SD Kart) ayrı ayrı teknik özellikleri, dosya sistemleri, 3D model yapısı ve katman hiyerarşisi ile tanımlanmıştır.

### ✅ Upload akışı teknik olarak doğru mu?

**Evet.** 6 adımlı akış (seçim → model yükleme → upload → stream parse → haritalama → inceleme) teknik detaylarıyla, kod örnekleriyle ve API endpoint'leriyle belgelenmiştir. Stream API ile bellek verimli chunk işleme tanımlanmıştır.

### ✅ 3D entegrasyon gerçekçi mi?

**Evet.** Sektör grid InstancedMesh üzerine renk haritalama, silinmiş alan pulse shader, fragmentation çizgi görselleştirme ve radial dosya haritası teknik olarak uygulanabilir düzeyde tanımlanmıştır.

### ✅ Güvenlik önlemleri yeterli mi?

**Evet.** 7 katmanlı güvenlik: magic bytes doğrulama, boyut limiti, rate limiting, sandbox parsing, path traversal koruması, input sanitization ve CORS politikası tanımlanmıştır.

### ✅ Dil desteği uygulanabilir mi?

**Evet.** JSON tabanlı i18n yapısı, `data-i18n` attribute sistemi, I18n sınıfı ve dinamik DOM güncelleme mekanizması ile uygulanabilir düzeyde tanımlanmıştır. Varsayılan dil Türkçe olarak belirlenmiştir.

---

> **Doküman Sonu**  
> Bu PRD, Digital Storage Forensic Visualizer v2.0 projesinin teknik kapsamını tanımlar.  
> Son güncelleme: 3 Mart 2026 | Versiyon: 2.0.0
