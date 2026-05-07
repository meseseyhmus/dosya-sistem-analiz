# 🔬 Optical Media Forensic Visualizer — Product Requirements Document (PRD)

> **Versiyon:** 1.0.0  
> **Tarih:** 27 Şubat 2026  
> **Durum:** Aktif Geliştirme  
> **Proje Türü:** Web Tabanlı 3D Forensic Görselleştirme Platformu  
> **Teknoloji Odağı:** Three.js (WebGL), GSAP, HTML5, CSS3

---

## 📑 İçindekiler

1. [Proje Amacı ve Kapsamı](#1-proje-amacı-ve-kapsamı)
2. [Teknik Mimari](#2-teknik-mimari)
3. [3D Sahne Mimarisi](#3-3d-sahne-mimarisi)
4. [Kullanıcı Etkileşimleri](#4-kullanıcı-etkileşimleri)
5. [Sunum Modu](#5-sunum-modu)
6. [Sprint Bazlı Görev Planı](#6-sprint-bazlı-görev-planı)
7. [Performans Gereksinimleri](#7-performans-gereksinimleri)
8. [Risk Analizi ve Çözüm Planı](#8-risk-analizi-ve-çözüm-planı)
9. [Başarı Kriterleri](#9-başarı-kriterleri)
10. [Kontrol Listesi](#10-kontrol-listesi)

---

## 1. Proje Amacı ve Kapsamı

### 1.1 Amaç

Optical Media Forensic Visualizer, CD/DVD optik medya yapılarının **Three.js tabanlı, etkileşimli 3D ortamda** görselleştirilmesi ve incelenmesine odaklanan bir web uygulamasıdır. Sistem; disk yüzey geometrisi, katman yapısı (Lead-in, Session, Track, File System, Sector Grid), sektör düzeni ve dosya sistemi hiyerarşisini **tamamen görsel ve interaktif** biçimde sunar.

Kullanıcılar disk modelini 360° döndürebilir, katmanları ayrıştırabilir, tek tek sektörleri seçerek hex önizleme panelinde inceleyebilir ve otomatik sunum modu ile animasyonlu bir demo akışı izleyebilir. Tüm veriler **statik demo veri seti** üzerinden sunulur; gerçek zamanlı ISO işleme veya dosya yükleme bulunmaz.

### 1.2 Hedef Kullanıcılar

| Kullanıcı Profili | Kullanım Senaryosu |
|---|---|
| Dijital Forensic Uzmanları | Optik medya yapısını görsel olarak analiz etme |
| Akademisyenler & Araştırmacılar | Disk yapısının katmanlı sunumunu inceleme |
| Güvenlik Analistleri | Sektör düzeyinde veri dağılımını görselleştirme |
| Teknik Sunumcular | Demo/sunum modunu kullanarak canlı anlatım yapma |

### 1.3 Kapsam İçi

- Three.js ile etkileşimli 3D disk modeli render
- Katmanlı disk yapısı görselleştirmesi (Lead-in → Sector Grid)
- Mouse/touch etkileşimleri (döndürme, zoom, seçim, şeffaflaştırma)
- Sektör seçimi ve hex preview paneli
- Otomatik sunum/demo animasyon modu
- GSAP tabanlı animasyon sistemi
- Statik demo veri seti ile çalışma
- Responsive tasarım

### 1.4 Kapsam Dışı (Explicit Exclusions)

> [!CAUTION]
> Aşağıdaki özellikler bu projenin kapsamında **değildir** ve geliştirilmeyecektir:

| Kapsam Dışı Özellik | Açıklama |
|---|---|
| ❌ ISO Upload / Dosya Yükleme | Kullanıcıdan ISO veya disk imajı yükleme kabul edilmez |
| ❌ Gerçek ISO İşleme | Gerçek zamanlı ISO parse, mount veya analiz yapılmaz |
| ❌ Eğitim Modülü | Interaktif eğitim, tutorial veya guided tour sistemi yoktur |
| ❌ Kullanıcı Görev Takip Sistemi | Task management, checklist veya progress tracking yoktur |
| ❌ Kullanıcı Hesap Yönetimi | Login, register, profil yönetimi yoktur |
| ❌ Veritabanı | Kalıcı veri saklama veya veritabanı entegrasyonu yoktur |
| ❌ Gerçek Forensic Analiz Motoru | Hash doğrulama, imza analizi gibi forensic işlemler yoktur |

---

## 2. Teknik Mimari

### 2.1 Genel Mimari Diyagramı

```
┌─────────────────────────────────────────────────────────┐
│                    CLIENT (Browser)                     │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐    │
│  │ Three.js │  │   GSAP   │  │   UI Components    │    │
│  │ WebGL    │  │ Animator │  │   (HTML5/CSS3)     │    │
│  │ Engine   │  │          │  │                    │    │
│  └────┬─────┘  └────┬─────┘  └────────┬───────────┘    │
│       │              │                 │                │
│  ┌────▼──────────────▼─────────────────▼───────────┐    │
│  │              Application Core                    │    │
│  │  ┌─────────────┐  ┌──────────────────────────┐  │    │
│  │  │SceneManager │  │  InteractionController   │  │    │
│  │  │LayerManager │  │  PresentationEngine      │  │    │
│  │  │ShaderEngine │  │  HexPreviewPanel         │  │    │
│  │  └─────────────┘  └──────────────────────────┘  │    │
│  └─────────────────────┬───────────────────────────┘    │
│                        │                                │
│  ┌─────────────────────▼───────────────────────────┐    │
│  │              Static Data Layer                   │    │
│  │  demo-data.json / sectors.json / fs-tree.json   │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│              SERVER (Node.js + Express)                  │
│              Yalnızca Statik Veri Sunumu                 │
│                                                         │
│  GET /api/disk-model     → disk geometri verisi         │
│  GET /api/sectors        → sektör haritası              │
│  GET /api/filesystem     → dosya sistemi ağacı          │
│  GET /api/hex/:sectorId  → sektör hex dump verisi       │
│                                                         │
│  ⚠️ Gerçek ISO işleme YOKTUR. Tüm veri statiktir.      │
└─────────────────────────────────────────────────────────┘
```

### 2.2 Frontend Teknoloji Stack

| Teknoloji | Versiyon | Kullanım Alanı |
|---|---|---|
| **Three.js** | ≥ r160 | WebGL tabanlı 3D sahne render, mesh oluşturma, shader yönetimi |
| **GSAP** | ≥ 3.12 | Timeline animasyonları, easing, sunum modu geçişleri |
| **HTML5** | — | Semantik yapı, Canvas entegrasyonu, panel layout |
| **CSS3** | — | Glassmorphism UI, responsive grid, CSS custom properties |
| **Vanilla JS (ES2022+)** | — | Modüler uygulama mantığı, event yönetimi |

### 2.3 Frontend Modül Yapısı

```
src/
├── index.html
├── css/
│   ├── main.css              # Ana stil dosyası, CSS custom properties
│   ├── panels.css            # Hex preview, info panel stilleri
│   ├── controls.css          # Kontrol butonları, slider stilleri
│   └── animations.css        # CSS keyframe animasyonları
├── js/
│   ├── app.js                # Ana uygulama giriş noktası
│   ├── core/
│   │   ├── SceneManager.js   # Three.js sahne, kamera, renderer yönetimi
│   │   ├── LayerManager.js   # Disk katman yönetimi (açma/kapama/şeffaflık)
│   │   └── ShaderEngine.js   # Custom shader materyalleri
│   ├── models/
│   │   ├── DiskModel.js      # Ana disk geometrisi oluşturma
│   │   ├── LeadInLayer.js    # Lead-in bölgesi mesh
│   │   ├── SessionLayer.js   # Session katmanı mesh
│   │   ├── TrackLayer.js     # Track spiral geometrisi
│   │   ├── FileSystemLayer.js# Dosya sistemi blok görselleştirmesi
│   │   └── SectorGrid.js     # Sektör grid overlay
│   ├── interaction/
│   │   ├── OrbitController.js # Mouse/touch 360° kontrol
│   │   ├── RayCaster.js      # Sektör seçimi ve hover algılama
│   │   └── LayerToggle.js    # Katman açma/kapama UI kontrolü
│   ├── panels/
│   │   ├── HexPreview.js     # Hex dump önizleme paneli
│   │   ├── InfoPanel.js      # Seçili öğe bilgi paneli
│   │   └── LayerPanel.js     # Katman kontrol paneli
│   ├── presentation/
│   │   ├── PresentationEngine.js  # Sunum modu motor
│   │   ├── AnimationSteps.js      # Adım adım animasyon tanımları
│   │   └── Timeline.js            # GSAP timeline yönetimi
│   └── data/
│       ├── DataLoader.js     # Statik veri yükleme servisi
│       └── SectorMapper.js   # Sektör-veri eşleme mantığı
└── assets/
    ├── textures/             # Disk yüzey dokuları
    ├── shaders/              # GLSL vertex/fragment shader dosyaları
    │   ├── disk.vert
    │   ├── disk.frag
    │   ├── highlight.vert
    │   └── highlight.frag
    └── fonts/                # UI fontları
```

### 2.4 Backend Mimarisi (Minimal — Statik Veri Sunumu)

> [!IMPORTANT]
> Backend yalnızca statik JSON veri dosyalarını HTTP üzerinden sunmak amacıyla kullanılır. **Gerçek ISO işleme, dosya parse etme veya disk imajı analizi YOKTUR.**

```javascript
// server.js — Minimal Express Server Yapısı
const express = require('express');
const app = express();

app.use(express.static('public'));

// Statik demo veri endpoint'leri
app.get('/api/disk-model', (req, res) => {
  res.json(require('./data/disk-model.json'));
});

app.get('/api/sectors', (req, res) => {
  res.json(require('./data/sectors.json'));
});

app.get('/api/filesystem', (req, res) => {
  res.json(require('./data/filesystem.json'));
});

app.get('/api/hex/:sectorId', (req, res) => {
  const hexData = require('./data/hex-dumps.json');
  res.json(hexData[req.params.sectorId] || { error: 'Sector not found' });
});

app.listen(3000);
```

### 2.5 Statik Demo Veri Yapısı

```json
// disk-model.json — Disk geometri düzeni
{
  "diskType": "DVD-R",
  "capacity": "4.7GB",
  "totalSectors": 2298496,
  "sectorSize": 2048,
  "layers": {
    "leadIn": { "startRadius": 22.0, "endRadius": 25.0, "color": "#1a1a2e" },
    "session": { "startRadius": 25.0, "endRadius": 28.0, "sessions": 2 },
    "track":  { "startRadius": 25.0, "endRadius": 58.0, "spiralTurns": 22188 },
    "fileSystem": { "startRadius": 25.0, "endRadius": 58.0, "format": "ISO9660" },
    "sectorGrid": { "radialDivisions": 64, "angularDivisions": 128 }
  }
}
```

---

## 3. 3D Sahne Mimarisi

### 3.1 Scene Yapısı

```
THREE.Scene
├── AmbientLight (intensity: 0.3, color: #404060)
├── DirectionalLight (intensity: 0.8, position: [5, 10, 7])
├── PointLight (intensity: 0.5, position: [0, 5, 0])  // Disk üstü spot
├── THREE.Group ("DiskAssembly")
│   ├── THREE.Group ("LeadInLayer")
│   │   └── THREE.Mesh (RingGeometry + ShaderMaterial)
│   ├── THREE.Group ("SessionLayer")
│   │   ├── THREE.Mesh (Session_0: RingGeometry + MeshPhysicalMaterial)
│   │   └── THREE.Mesh (Session_1: RingGeometry + MeshPhysicalMaterial)
│   ├── THREE.Group ("TrackLayer")
│   │   └── THREE.Line (SpiralBufferGeometry + LineBasicMaterial)
│   ├── THREE.Group ("FileSystemLayer")
│   │   └── THREE.InstancedMesh (BoxGeometry × N + ShaderMaterial)
│   └── THREE.Group ("SectorGrid")
│       └── THREE.InstancedMesh (PlaneGeometry × M + ShaderMaterial)
├── THREE.Group ("UIOverlays")
│   ├── CSS2DRenderer labels
│   └── Sprite tooltips
└── OrbitControls (target: [0, 0, 0])
```

### 3.2 Camera Konfigürasyonu

```javascript
// PerspectiveCamera Ayarları
const camera = new THREE.PerspectiveCamera(
  45,                          // FOV: Forensic detay için dar açı
  window.innerWidth / window.innerHeight,  // Aspect ratio
  0.1,                         // Near clipping plane
  1000                         // Far clipping plane
);
camera.position.set(0, 80, 120); // Başlangıç: yukarıdan açılı bakış
camera.lookAt(0, 0, 0);

// OrbitControls Sınırları
controls.minDistance = 30;      // Minimum zoom mesafesi
controls.maxDistance = 250;     // Maximum zoom mesafesi
controls.minPolarAngle = 0.1;  // Tam üstten bakışa yakın sınır
controls.maxPolarAngle = Math.PI / 2.1; // Diskin altına geçişi engelle
controls.enableDamping = true;  // Yumuşak hareket
controls.dampingFactor = 0.08;
```

### 3.3 Işık Sistemi

| Işık Tipi | Parametre | Değer | Amaç |
|---|---|---|---|
| `AmbientLight` | color / intensity | `#404060` / `0.3` | Genel ortam aydınlatma, gölge derinliği |
| `DirectionalLight` | position / intensity | `[5,10,7]` / `0.8` | Ana yönlü ışık, disk yüzey yansımaları |
| `PointLight` | position / intensity | `[0,5,0]` / `0.5` | Disk merkezi spot, holografik efekt |
| `SpotLight` (sunum) | angle / penumbra | `0.3` / `0.5` | Sunum modunda vurgulama |

### 3.4 Disk Modeli Katman Yapısı

#### 3.4.1 Lead-in Layer (En İç Halka)

```javascript
// Lead-in: Disk başlangıç bölgesi — TOC verisi içerir
const leadInGeometry = new THREE.RingGeometry(22, 25, 128, 1);
const leadInMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uColor: { value: new THREE.Color('#1a1a2e') },
    uGlow: { value: 0.6 },
    uTime: { value: 0.0 },
    uOpacity: { value: 1.0 }
  },
  vertexShader: leadInVertShader,
  fragmentShader: leadInFragShader,
  transparent: true,
  side: THREE.DoubleSide
});
```

- **Açıklama:** Diskin en iç halkası. TOC (Table of Contents) verisini sembolize eder.
- **Etkileşim:** Hover'da parlama animasyonu, tıklamada TOC bilgi paneli açılır.
- **Açma/Kapama:** `LayerManager.toggle('leadIn')` ile görünürlük kontrolü.

#### 3.4.2 Session Layer

```javascript
// Her session için ayrı RingGeometry
sessions.forEach((session, i) => {
  const geo = new THREE.RingGeometry(
    session.startRadius, session.endRadius, 128, 1
  );
  const mat = new THREE.MeshPhysicalMaterial({
    color: sessionColors[i],
    metalness: 0.3,
    roughness: 0.5,
    transparent: true,
    opacity: 0.85,
    clearcoat: 0.4
  });
  const mesh = new THREE.Mesh(geo, mat);
  sessionGroup.add(mesh);
});
```

- **Açıklama:** Multi-session disklerde her oturumun radyal alanını gösterir.
- **Renk Kodlama:** Her session farklı renk tonu ile ayırt edilir.
- **Ayrışma Animasyonu:** Sunum modunda Y ekseninde dikey ayrışma.

#### 3.4.3 Track Layer (Spiral)

```javascript
// Spiral track geometrisi — BufferGeometry ile optimize
const trackPoints = [];
const totalTurns = 22188;
const samplesPerTurn = 36; // Performans optimizasyonu
for (let i = 0; i < totalTurns * samplesPerTurn; i++) {
  const t = i / (totalTurns * samplesPerTurn);
  const angle = t * totalTurns * Math.PI * 2;
  const radius = THREE.MathUtils.lerp(25.0, 58.0, t);
  trackPoints.push(new THREE.Vector3(
    Math.cos(angle) * radius, 0, Math.sin(angle) * radius
  ));
}
const trackGeometry = new THREE.BufferGeometry().setFromPoints(trackPoints);
```

- **Açıklama:** Gerçek disk spiral track yapısını simüle eder.
- **LOD:** Zoom seviyesine göre `samplesPerTurn` dinamik güncellenir.

#### 3.4.4 File System Layer

```javascript
// ISO 9660 dosya sistemi bloklarını InstancedMesh ile görselleştirme
const blockGeo = new THREE.BoxGeometry(0.5, 0.3, 0.5);
const blockMat = new THREE.ShaderMaterial({
  uniforms: {
    uHighlightId: { value: -1 },
    uColorMap: { value: colorMapTexture }
  },
  vertexShader: fsBlockVertShader,
  fragmentShader: fsBlockFragShader,
  transparent: true
});
const instancedMesh = new THREE.InstancedMesh(blockGeo, blockMat, blockCount);
```

- **Açıklama:** ISO 9660 / UDF dosya sistemi blok yapısını 3D kutucuklar olarak gösterir.
- **Renk Kodlama:** Dosya tiplerine göre renk ayrımı (veri, audio, video, boş).
- **Etkileşim:** Blok seçiminde ilgili dosya bilgisi InfoPanel'de gösterilir.

#### 3.4.5 Sector Grid (En Dış Overlay)

```javascript
// Sektör grid — radyal ve açısal bölümleme
const sectorGrid = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(sectorWidth, sectorHeight),
  sectorShaderMaterial,
  totalVisibleSectors
);
// Her instance için: pozisyon, rotasyon, renk (durum kodlu)
```

- **Açıklama:** Disk yüzeyine kaplanan sektör haritası. Her hücre bir sektörü temsil eder.
- **Durum Renkleri:** `#00ff88` okunmuş, `#ff4444` hasarlı, `#ffaa00` kısmi, `#666666` boş.
- **Seçim:** Raycaster ile tıklanan sektörün hex dump verisi HexPreview panelinde gösterilir.

### 3.5 Katman Açma/Kapama Sistemi

Her katman bağımsız olarak açılıp kapatılabilir:

```javascript
class LayerManager {
  constructor(scene) {
    this.layers = {
      leadIn:     { group: null, visible: true, opacity: 1.0 },
      session:    { group: null, visible: true, opacity: 1.0 },
      track:      { group: null, visible: true, opacity: 1.0 },
      fileSystem: { group: null, visible: true, opacity: 1.0 },
      sectorGrid: { group: null, visible: true, opacity: 1.0 }
    };
  }

  toggle(layerName) {
    const layer = this.layers[layerName];
    layer.visible = !layer.visible;
    gsap.to(layer, {
      opacity: layer.visible ? 1.0 : 0.0,
      duration: 0.6,
      ease: 'power2.inOut',
      onUpdate: () => this.updateMaterialOpacity(layerName)
    });
  }

  isolate(layerName) {
    Object.keys(this.layers).forEach(name => {
      if (name !== layerName) this.toggle(name);
    });
  }
}
```

### 3.6 Shader Yapısı

#### Vertex Shader (disk.vert)
```glsl
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPosition;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
```

#### Fragment Shader (disk.frag)
```glsl
uniform vec3 uColor;
uniform float uGlow;
uniform float uTime;
uniform float uOpacity;
uniform int uHighlightId;
uniform sampler2D uColorMap;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPosition;

void main() {
  vec3 baseColor = uColor;
  // Holografik iridescence efekti
  float fresnel = pow(1.0 - dot(vNormal, vec3(0.0, 1.0, 0.0)), 3.0);
  vec3 iridescence = 0.15 * vec3(
    sin(vUv.x * 40.0 + uTime),
    sin(vUv.x * 40.0 + uTime + 2.094),
    sin(vUv.x * 40.0 + uTime + 4.189)
  );
  vec3 finalColor = baseColor + iridescence * fresnel + uGlow * 0.1;
  gl_FragColor = vec4(finalColor, uOpacity);
}
```

#### Highlight Shader (highlight.frag)
```glsl
uniform float uTime;
uniform vec3 uHighlightColor;

varying vec2 vUv;

void main() {
  float pulse = 0.5 + 0.5 * sin(uTime * 3.0);
  float edge = smoothstep(0.45, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  vec3 color = mix(uHighlightColor, vec3(1.0), edge * pulse);
  float alpha = mix(0.3, 0.8, edge);
  gl_FragColor = vec4(color, alpha);
}
```

---

## 4. Kullanıcı Etkileşimleri

### 4.1 Etkileşim Haritası

| Etkileşim | Girdi | Davranış | Animasyon |
|---|---|---|---|
| **360° Döndürme** | Sol tık + sürükle | OrbitControls ile serbest rotasyon | Damping: 0.08, inertia aktif |
| **Zoom** | Scroll wheel / pinch | Kameraya yakınlaştırma/uzaklaştırma | Smooth lerp, min:30 max:250 |
| **Katman Şeffaflaştırma** | Sağ panel slider | Seçili katmanın opacity değeri 0-1 | GSAP tween, `power2.inOut` |
| **Katman Açma/Kapama** | Sağ panel toggle | Katman görünürlük on/off | Fade in/out 600ms |
| **Sektör Seçimi** | Sol tık (disk üzerinde) | Raycaster ile sektör tespiti | Pulse highlight + glow |
| **Sektör Hover** | Mouse move (disk üzerinde) | Sektör altını vurgulama | Border highlight, tooltip |
| **Hex Preview Açma** | Sektör tıklama sonrası | HexPreview paneli slide-in | GSAP slideIn, 400ms |
| **Katman İzolasyonu** | Çift tık (katman üzerinde) | Diğer tüm katmanları gizle | Simultaneous fade 800ms |
| **Sıfırlama** | `R` tuşu veya buton | Kamera ve katmanlar başlangıç konumu | GSAP timeline, 1200ms |

### 4.2 Raycaster Sektör Seçim Mekanizması

```javascript
class RayCasterController {
  constructor(camera, scene, domElement) {
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.selectedSector = null;
    this.hoveredSector = null;

    domElement.addEventListener('mousemove', (e) => this.onMouseMove(e));
    domElement.addEventListener('click', (e) => this.onMouseClick(e));
  }

  onMouseMove(event) {
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);

    const intersects = this.raycaster.intersectObject(this.sectorGrid, false);
    if (intersects.length > 0) {
      const instanceId = intersects[0].instanceId;
      this.highlightSector(instanceId);
      this.showTooltip(instanceId, event.clientX, event.clientY);
    } else {
      this.clearHover();
    }
  }

  onMouseClick(event) {
    if (this.hoveredSector !== null) {
      this.selectedSector = this.hoveredSector;
      this.triggerHighlightAnimation(this.selectedSector);
      HexPreviewPanel.open(this.selectedSector);
    }
  }

  triggerHighlightAnimation(sectorId) {
    gsap.to(this.highlightUniforms.uTime, {
      value: Math.PI * 2,
      duration: 1.5,
      repeat: 2,
      ease: 'sine.inOut'
    });
  }
}
```

### 4.3 Hex Preview Paneli

Bir sektör seçildiğinde ekranın sağ tarafından kayarak açılan panel:

```
┌──────────────────────────────────────────┐
│  📋 Sector #14592 — Hex Preview         │
│  Status: ● Read OK    Size: 2048 bytes  │
├──────────────────────────────────────────┤
│  Offset   00 01 02 03 04 05 06 07  ASCII│
│  0x0000   43 44 30 30 31 01 00 00  CD001.│
│  0x0008   00 00 00 00 00 00 00 00  ......│
│  0x0010   20 20 20 20 20 20 20 20         │
│  0x0018   ...                            │
├──────────────────────────────────────────┤
│  📁 File: /VIDEO_TS/VTS_01_1.VOB        │
│  📐 LBA: 14592  |  Track: 1  |  Ses: 1  │
│  🎨 Type: Video Data                    │
└──────────────────────────────────────────┘
```

- **Açılma:** GSAP `x: '100%' → x: '0%'`, duration 0.4s
- **Kapanma:** Dışarı tıklama veya `Esc` tuşu
- **İçerik:** Statik hex dump verisi `hex-dumps.json` dosyasından yüklenir

---

## 5. Sunum Modu (Presentation Mode)

### 5.1 Amaç

Sunum modu, teknik konferans, eğitim sunumu veya müşteri demo senaryoları için **otomatik animasyon akışı** sağlar. Kullanıcı müdahalesi olmadan tüm disk yapısı adım adım görselleştirilir.

> [!NOTE]
> Bu mod yalnızca demo/sunum amaçlıdır. Analiz işlevi taşımaz.

### 5.2 Animasyon Akış Adımları

```javascript
class PresentationEngine {
  buildTimeline() {
    const tl = gsap.timeline({ paused: true });

    // Adım 1: Disk Açılma Animasyonu (0s - 3s)
    tl.add('diskReveal')
      .from(diskGroup.scale, { x:0, y:0, z:0, duration:2, ease:'back.out(1.7)' })
      .from(diskGroup.rotation, { y: Math.PI*4, duration:2.5, ease:'power3.out' }, '<0.2')
      .to(ambientLight, { intensity: 0.3, duration:1 }, '<');

    // Adım 2: Katman Ayrışması (3s - 7s)
    tl.add('layerExplode', '+=0.5')
      .to(leadInGroup.position,   { y:8,  duration:1.5, ease:'power2.out' })
      .to(sessionGroup.position,  { y:4,  duration:1.5, ease:'power2.out' }, '<0.15')
      .to(trackGroup.position,    { y:0,  duration:1.5, ease:'power2.out' }, '<0.15')
      .to(fsGroup.position,       { y:-4, duration:1.5, ease:'power2.out' }, '<0.15')
      .to(sectorGroup.position,   { y:-8, duration:1.5, ease:'power2.out' }, '<0.15');

    // Adım 3: Sektör Zoom (7s - 11s)
    tl.add('sectorZoom', '+=1')
      .to(camera.position, { x:15, y:10, z:15, duration:2.5, ease:'power2.inOut' })
      .to(controls.target, { x:10, y:-8, z:0, duration:2.5, ease:'power2.inOut' }, '<')
      .call(() => this.highlightSectorRange(14590, 14600));

    // Adım 4: Data Highlight (11s - 15s)
    tl.add('dataHighlight', '+=0.5')
      .call(() => HexPreviewPanel.open(14592))
      .to('.hex-panel', { opacity:1, x:0, duration:0.8, ease:'power2.out' })
      .to(highlightMat.uniforms.uGlow, { value:1.5, duration:0.5, yoyo:true, repeat:3 });

    // Adım 5: Final Birleşme (15s - 19s)
    tl.add('reassemble', '+=1')
      .to('.hex-panel', { opacity:0, x:'100%', duration:0.6 })
      .to([leadInGroup, sessionGroup, trackGroup, fsGroup, sectorGroup].map(g => g.position),
        { y:0, duration:2, ease:'power2.inOut', stagger:0.1 })
      .to(camera.position, { x:0, y:80, z:120, duration:2.5, ease:'power2.inOut' }, '<')
      .to(diskGroup.rotation, { y:'+='+Math.PI*2, duration:3, ease:'none', repeat:-1 });

    return tl;
  }
}
```

### 5.3 Sunum Kontrolleri

| Kontrol | Fonksiyon |
|---|---|
| ▶️ Play / ⏸️ Pause | Timeline başlat / duraklat |
| ⏮️ Önceki Adım | Timeline'ı önceki label'a geri sar |
| ⏭️ Sonraki Adım | Timeline'ı sonraki label'a atla |
| 🔄 Başa Dön | Timeline'ı sıfırla ve yeniden başlat |
| ⏱️ Hız Kontrolü | 0.5x / 1x / 2x playback hızı |

---

## 6. Sprint Bazlı Görev Planı

### Sprint 1 — Temel Altyapı (Hafta 1-2)

| # | Görev | Durum | Kontrol Kriteri |
|---|---|---|---|
| 1.1 | Proje yapısını oluştur (dizin, paket, build config) | 📋 Yapılacak | `npm run dev` komutunun hatasız çalışması |
| 1.2 | Three.js sahne boilerplate (Scene, Camera, Renderer, OrbitControls) | 📋 Yapılacak | Boş sahnenin 60 FPS render etmesi |
| 1.3 | CSS tasarım sistemi (custom properties, dark tema, glassmorphism) | 📋 Yapılacak | Tüm UI bileşenlerinin tutarlı tema kullanması |
| 1.4 | Express sunucu + statik veri endpoint'leri | 📋 Yapılacak | 4 API endpoint'inin 200 OK dönmesi |
| 1.5 | Demo veri dosyalarını oluştur (JSON) | 📋 Yapılacak | Şema doğrulamasının geçmesi |

### Sprint 2 — Disk Modeli ve Katmanlar (Hafta 3-4)

| # | Görev | Durum | Kontrol Kriteri |
|---|---|---|---|
| 2.1 | DiskModel.js — Ana disk geometrisi (RingGeometry base) | 📋 Yapılacak | Disk mesh'inin sahnede görünür olması |
| 2.2 | LeadInLayer — İç halka + custom shader | 📋 Yapılacak | Parlama animasyonunun çalışması |
| 2.3 | SessionLayer — Çoklu session halka render | 📋 Yapılacak | 2 session'ın farklı renklerde görünmesi |
| 2.4 | TrackLayer — Spiral geometri (BufferGeometry) | 📋 Yapılacak | Spiral'in disk üzerinde doğru yerleşmesi |
| 2.5 | FileSystemLayer — InstancedMesh blok grid | 📋 Yapılacak | Dosya tipine göre renk kodlamasının çalışması |
| 2.6 | SectorGrid — InstancedMesh sektör overlay | 📋 Yapılacak | Sektör hücrelerinin radyal/açısal hizalanması |
| 2.7 | LayerManager — Tüm katmanların açma/kapama/opacity | 📋 Yapılacak | Her katmanın bağımsız toggle edilmesi |

### Sprint 3 — Etkileşim Sistemi (Hafta 5-6)

| # | Görev | Durum | Kontrol Kriteri |
|---|---|---|---|
| 3.1 | OrbitController entegrasyonu + sınır konfigürasyonu | 📋 Yapılacak | Zoom/rotate limitlerin çalışması |
| 3.2 | Raycaster — sektör hover ve seçim | 📋 Yapılacak | Hover'da sektör vurgulanması |
| 3.3 | HexPreview paneli — slide-in/out + veri gösterimi | 📋 Yapılacak | Sektör tıklamada hex verinin gösterilmesi |
| 3.4 | InfoPanel — seçili öğe detay bilgisi | 📋 Yapılacak | Dosya adı, LBA, track bilgisinin doğruluğu |
| 3.5 | LayerPanel — katman kontrol UI (toggle, slider) | 📋 Yapılacak | Slider ile opacity değişiminin anlık olması |
| 3.6 | Klavye kısayolları (R: reset, 1-5: katman toggle) | 📋 Yapılacak | Tüm kısayolların çalışması |
| 3.7 | Highlight shader animasyonu (pulse, glow) | 📋 Yapılacak | Seçilen sektörün nabız efekti göstermesi |

### Sprint 4 — Sunum Modu (Hafta 7-8)

| # | Görev | Durum | Kontrol Kriteri |
|---|---|---|---|
| 4.1 | PresentationEngine — GSAP timeline oluşturma | 📋 Yapılacak | 5 adımlı timeline'ın sorunsuz çalışması |
| 4.2 | Disk açılma animasyonu (scale + rotation tween) | 📋 Yapılacak | Smooth reveal efektinin 60 FPS çalışması |
| 4.3 | Katman ayrışma animasyonu (Y ekseni explode) | 📋 Yapılacak | 5 katmanın eşit aralıkla ayrışması |
| 4.4 | Sektör zoom + data highlight animasyonu | 📋 Yapılacak | Kameranın hedef sektöre smooth geçiş yapması |
| 4.5 | Final birleşme + sonsuz dönüş animasyonu | 📋 Yapılacak | Katmanların birleşip dönen diskin kalması |
| 4.6 | Sunum kontrol UI (play, pause, adım, hız) | 📋 Yapılacak | Tüm kontrollerin timeline'ı yönetmesi |

### Sprint 5 — Performans ve Polish (Hafta 9-10)

| # | Görev | Durum | Kontrol Kriteri |
|---|---|---|---|
| 5.1 | LOD sistemi — zoom seviyesine göre detay ayarlama | 📋 Yapılacak | Yakın/uzak görünümde FPS farkının <%5 olması |
| 5.2 | InstancedMesh optimizasyonu — gereksiz draw call azaltma | 📋 Yapılacak | Draw call sayısının <50 olması |
| 5.3 | Shader derleme optimizasyonu | 📋 Yapılacak | İlk yükleme shader compile süresinin <500ms olması |
| 5.4 | Responsive tasarım — mobil/tablet uyum | 📋 Yapılacak | 768px genişlikte tüm panellerin kullanılabilir olması |
| 5.5 | GPU bellek profiling ve optimizasyon | 📋 Yapılacak | GPU bellek kullanımının <256MB olması |
| 5.6 | Final entegrasyon testi | 📋 Yapılacak | Tüm akışların Chrome/Firefox/Edge'de çalışması |

---

## 7. Performans Gereksinimleri

### 7.1 FPS Hedefleri

| Senaryo | Hedef FPS | Ölçüm Yöntemi |
|---|---|---|
| Boş sahne (sadece disk) | ≥ 60 FPS | `Stats.js` veya Chrome DevTools Performance |
| Tüm katmanlar açık | ≥ 60 FPS | Ortalama 10 saniyelik pencere |
| Sunum modu animasyon | ≥ 55 FPS | Animasyon boyunca minimum değer |
| Sektör hover + highlight | ≥ 58 FPS | Raycaster aktifken sürekli ölçüm |

### 7.2 GPU Acceleration Stratejisi

- **WebGL 2.0** context kullanımı (fallback: WebGL 1.0)
- `renderer.powerPreference = 'high-performance'` ayarı
- `antialias: true` yalnızca masaüstü; mobilde `false`
- `pixelRatio` üst sınır: `Math.min(window.devicePixelRatio, 2)`

### 7.3 Polygon Optimizasyonu

| Bileşen | Segment Sayısı | Toplam Polygon | Optimizasyon |
|---|---|---|---|
| Lead-in Ring | 128 segments | ~256 tri | — |
| Session Rings (×2) | 128 segments | ~512 tri | — |
| Track Spiral | ~22K points → LOD | Değişken | LOD: 3 seviye |
| File System Blocks | InstancedMesh × N | N × 12 tri | Frustum culling |
| Sector Grid | InstancedMesh × M | M × 2 tri | View distance culling |

### 7.4 InstancedMesh Kullanımı

```javascript
// Binlerce sektörü tek draw call ile render etme
const sectorCount = 8192; // Görünür sektör sayısı
const geometry = new THREE.PlaneGeometry(0.4, 0.4);
const material = new THREE.ShaderMaterial({ /* ... */ });
const mesh = new THREE.InstancedMesh(geometry, material, sectorCount);

// Her instance için transform matrisi ve renk
const matrix = new THREE.Matrix4();
const color = new THREE.Color();
for (let i = 0; i < sectorCount; i++) {
  matrix.setPosition(positions[i]);
  mesh.setMatrixAt(i, matrix);
  mesh.setColorAt(i, color.set(statusColors[sectors[i].status]));
}
mesh.instanceMatrix.needsUpdate = true;
mesh.instanceColor.needsUpdate = true;
```

### 7.5 LOD (Level of Detail) Stratejisi

```javascript
// Kamera mesafesine göre 3 LOD seviyesi
const lodThresholds = {
  HIGH:   { distance: 50,  spiralSamples: 72,  sectorRes: 'full' },
  MEDIUM: { distance: 120, spiralSamples: 36,  sectorRes: 'half' },
  LOW:    { distance: 200, spiralSamples: 12,  sectorRes: 'quarter' }
};

function updateLOD(cameraDistance) {
  let level;
  if (cameraDistance < lodThresholds.HIGH.distance) level = 'HIGH';
  else if (cameraDistance < lodThresholds.MEDIUM.distance) level = 'MEDIUM';
  else level = 'LOW';

  if (level !== currentLOD) {
    currentLOD = level;
    rebuildTrackGeometry(lodThresholds[level].spiralSamples);
    updateSectorGridResolution(lodThresholds[level].sectorRes);
  }
}
```

### 7.6 Bellek Bütçesi

| Kaynak | Maks. Bütçe | İzleme |
|---|---|---|
| GPU VRAM | 256 MB | `renderer.info.memory` |
| Texture bellek | 64 MB | Texture atlas kullanımı |
| Geometry buffer | 32 MB | BufferGeometry boyut takibi |
| JavaScript heap | 128 MB | `performance.memory` |

---

## 8. Risk Analizi ve Çözüm Planı

### 8.1 Teknik Riskler

| # | Risk | Olasılık | Etki | Çözüm Planı |
|---|---|---|---|---|
| R1 | **Yüksek Polygon Sayısı** — Spiral track ve sektör grid birlikte yüksek polygon üretir | Yüksek | Yüksek | InstancedMesh kullanımı, LOD sistemi, frustum culling, view distance culling. Toplam polygon <500K hedefi |
| R2 | **Shader Karmaşıklığı** — Custom shader'lar GPU'da darboğaz oluşturabilir | Orta | Yüksek | Shader branching minimizasyonu, uniform buffer optimizasyonu, shader warmup (ilk karede compile) |
| R3 | **Mobil Uyumluluk** — Düşük GPU'lu mobil cihazlarda performans düşüşü | Yüksek | Orta | Mobil cihaz tespiti, otomatik kalite düşürme (LOD LOW), antialias kapatma, pixelRatio=1 |
| R4 | **Raycaster Performansı** — Binlerce instance üzerinde her frame raycasting | Orta | Orta | Raycaster throttle (16ms), BVH acceleration, sadece görünür sektörler üzerinde intersect |
| R5 | **Tarayıcı Uyumsuzluğu** — WebGL 2.0 desteği olmayan eski tarayıcılar | Düşük | Yüksek | WebGL 1.0 fallback, `WEBGL_lose_context` event handling, kullanıcı uyarısı |
| R6 | **GSAP Timeline Senkronizasyonu** — Sunum modunda Three.js render loop ile GSAP timeline uyumsuzluğu | Orta | Orta | `gsap.ticker` yerine Three.js `requestAnimationFrame` entegrasyonu, `onUpdate` callback senkronizasyonu |
| R7 | **Bellek Sızıntısı** — Sahne dispose edilmeden geometri/materyal birikiyor | Orta | Yüksek | Dispose manager pattern, geometry/material/texture referans sayacı, sahne yeniden inşasında tam temizlik |

### 8.2 Risk İzleme Metrikleri

```javascript
// Runtime performans monitörü
class PerformanceMonitor {
  constructor(renderer) {
    this.renderer = renderer;
    this.metrics = {
      fps: 0,
      drawCalls: 0,
      triangles: 0,
      textureMemory: 0,
      geometryMemory: 0
    };
  }

  update() {
    const info = this.renderer.info;
    this.metrics.drawCalls = info.render.calls;
    this.metrics.triangles = info.render.triangles;
    this.metrics.textureMemory = info.memory.textures;
    this.metrics.geometryMemory = info.memory.geometries;
  }

  checkThresholds() {
    if (this.metrics.fps < 30) this.triggerQualityReduction();
    if (this.metrics.triangles > 500000) this.triggerLODIncrease();
    if (this.metrics.drawCalls > 100) this.triggerBatchingOptimization();
  }
}
```

---

## 9. Başarı Kriterleri

### 9.1 Ölçülebilir Teknik Kriterler

| # | Kriter | Hedef Değer | Doğrulama Yöntemi |
|---|---|---|---|
| BK-01 | Sahne render FPS | ≥ 60 FPS (masaüstü) | Chrome DevTools Performance tab, 30 saniyelik kayıt |
| BK-02 | İlk yükleme süresi | ≤ 3 saniye (3G hariç) | Lighthouse Performance audit |
| BK-03 | Katman toggle yanıt süresi | ≤ 100ms (animasyon başlangıcı) | `performance.now()` ile ölçüm |
| BK-04 | Raycaster sektör tespiti | ≤ 16ms (tek frame) | DevTools Profiler |
| BK-05 | HexPreview panel açılma | ≤ 500ms (animasyon dahil) | Görsel doğrulama + zamanlama |
| BK-06 | GPU bellek kullanımı | ≤ 256 MB | `renderer.info.memory` çıktısı |
| BK-07 | Draw call sayısı | ≤ 50 (tüm katmanlar açık) | `renderer.info.render.calls` |
| BK-08 | Sunum modu toplam süre | 18-22 saniye (1x hız) | GSAP timeline duration check |
| BK-09 | Tarayıcı uyumu | Chrome, Firefox, Edge (son 2 versiyon) | Manuel test her tarayıcıda |
| BK-10 | Mobil responsive | 768px genişlikte fonksiyonel | Responsive test (Chrome DevTools) |
| BK-11 | Shader compile süresi | ≤ 500ms | `EXT_disjoint_timer_query` veya `performance.now()` |
| BK-12 | Toplam polygon sayısı | ≤ 500.000 triangle | `renderer.info.render.triangles` |

### 9.2 Fonksiyonel Doğrulama Kriterleri

| # | Kriter | Doğrulama |
|---|---|---|
| FK-01 | 5 katman bağımsız açılıp kapanabilir | Her katman için toggle test |
| FK-02 | Sektör tıklama → hex preview açılır | 10 farklı sektörde test |
| FK-03 | Sunum modu 5 adımı sırayla tamamlar | Timeline tüm label'lardan geçer |
| FK-04 | Sunum modu duraklatılıp devam ettirilebilir | Pause/resume 3 farklı noktada test |
| FK-05 | Kamera sıfırlama başlangıç konumuna döner | `R` tuşu ile doğrulama |
| FK-06 | Katman izolasyonu çalışır | Çift tıklama ile tek katman kalır |
| FK-07 | Opacity slider tüm katmanlarda çalışır | Her katman slider 0-1 aralığı test |

---

## 10. Kontrol Listesi

### ✅ Kapsam Dışı Özellikler Net Mi?

**Evet.** Bölüm 1.4'te 7 adet kapsam dışı özellik açıkça listelenmiş ve her biri negatif ifade ile belirtilmiştir: ISO upload yok, gerçek ISO işleme yok, eğitim modülü yok, görev takip sistemi yok, kullanıcı hesap yönetimi yok, veritabanı yok, gerçek forensic analiz motoru yok.

### ✅ Teknik Mimari Yeterince Detaylı Mı?

**Evet.** Bölüm 2'de frontend modül yapısı dosya bazında (18+ dosya), backend endpoint'leri, API şemaları, statik veri formatları ve mimari diyagram detaylandırılmıştır. Teknoloji versiyonları, kullanım alanları ve modüller arası bağımlılıklar belirtilmiştir.

### ✅ 3D Yapı Açıkça Tanımlandı Mı?

**Evet.** Bölüm 3'te Scene graph hiyerarşisi (ağaç gösterimi), kamera konfigürasyonu (tüm parametreler), ışık sistemi (4 ışık tipi), 5 disk katmanının her biri için geometri tipi, materyal, shader kodu, etkileşim davranışı ve açma/kapama mekanizması ayrı ayrı tanımlanmıştır. GLSL shader kodları vertex ve fragment olarak verilmiştir.

### ✅ Performans Kriterleri Ölçülebilir Mi?

**Evet.** Bölüm 7 ve 9'da 12 adet ölçülebilir teknik kriter (BK-01 – BK-12) sayısal hedef değerler ve doğrulama yöntemleri ile tanımlanmıştır. FPS (≥60), bellek (≤256MB), draw call (≤50), polygon (≤500K), yükleme süresi (≤3s) gibi tüm metrikler ölçüm aracıyla birlikte belirtilmiştir.

### ✅ Görevler Doğrulanabilir Mi?

**Evet.** Bölüm 6'daki sprint planında her görev maddesinin yanında spesifik "Kontrol Kriteri" sütunu bulunmaktadır. Her kriter somut, ölçülebilir ve binary (geçti/kaldı) formatındadır. Örneğin: "`npm run dev` komutunun hatasız çalışması", "4 API endpoint'inin 200 OK dönmesi", "Hover'da sektör vurgulanması" gibi.

---

> **Doküman Sonu**  
> Bu PRD, Optical Media Forensic Visualizer projesinin teknik kapsamını ve gereksinimlerini tanımlar.  
> Son güncelleme: 27 Şubat 2026 | Versiyon: 1.0.0
