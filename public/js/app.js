/* ============================================================
   DIGITAL STORAGE FORENSIC VISUALIZER v2.0 — Main App
   7 devices, upload, i18n, 3D models
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const G = window.gsap;

// ═══ i18n ═══
const i18n = {
    lang: 'tr', data: {},
    async load(l) {
        try {
            this.data = await fetch(`/locales/${l}.json`).then(r => r.json());
            this.lang = l;
            this.updateDOM();
            // Rebuild dynamic panels if viewer is active
            if (!document.getElementById('app').classList.contains('hidden')) {
                buildAnalysis(); buildLayerUI();
            }
        } catch (e) { console.warn('i18n load error:', e) }
    },
    t(k) { return this.data[k] || k },
    updateDOM() { document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = this.t(el.dataset.i18n) }) }
};

// ═══ State ═══
let currentDevice = null, scene, camera, renderer, controls, diskGroup, clock;
const layerGroups = {};
let raycaster, mouse, sectorGridMesh = null, sectorsData = null, fsData = null, diskModelData = null;
const hexCache = {};
let presentationMode = false, presTimeline = null, frameCount = 0, lastFps = 0;
let iridUniforms = null, layerDefs = [], layerState = {};
let animId = null, initialized = false, resizeHandler = null;
let damagedSectorIndices = []; // Track damaged/deleted sectors for pulse animation
const _pulseColor = new THREE.Color(); // Reusable color for pulse (avoid GC in render loop)

// ═══ BOOT ═══
(async () => {
    await i18n.load('tr');
    document.querySelector('.loader-progress').style.width = '100%';
    document.querySelector('.loader-status').textContent = 'Hazır';
    setTimeout(() => { document.getElementById('loading-screen').classList.add('hidden'); showScreen('device-selector'); }, 400);
    initLangButtons();
})();

function initLangButtons() {
    document.querySelectorAll('.lang-btn,.lang-btn-sm').forEach(b => b.addEventListener('click', () => {
        const l = b.dataset.lang;
        document.querySelectorAll('.lang-btn,.lang-btn-sm').forEach(x => x.classList.toggle('active', x.dataset.lang === l));
        i18n.load(l);
    }));
}

// ═══ Screen Management ═══
function showScreen(id) {
    ['device-selector', 'upload-screen', 'app'].forEach(s => {
        const el = document.getElementById(s);
        if (s === id) { el.classList.remove('hidden'); el.style.display = ''; }
        else { el.classList.add('hidden'); el.style.display = 'none'; }
    });
}

// Device Selection
document.querySelectorAll('.device-card').forEach(card => {
    card.addEventListener('click', () => {
        currentDevice = card.dataset.device;
        const icons = { cd: '💿', usb: '🔌', ssd: '💾', hdd: '🖴', external: '📦', sdcard: '📱' };
        const names = { cd: 'CD/DVD', usb: 'USB Flash', ssd: 'SSD', hdd: 'HDD', external: 'Harici Disk', sdcard: 'SD Kart' };
        document.getElementById('upload-device-badge').textContent = `${icons[currentDevice] || '💿'} ${names[currentDevice] || currentDevice}`;
        showScreen('upload-screen');
    });
});

// Back buttons
document.getElementById('btn-back-device').addEventListener('click', () => showScreen('device-selector'));
document.getElementById('btn-back-main').addEventListener('click', () => {
    // Stop animation loop
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (resizeHandler) { window.removeEventListener('resize', resizeHandler); resizeHandler = null; }
    if (renderer) {
        // Dispose all geometries/materials
        if (scene) scene.traverse(c => {
            if (c.geometry) c.geometry.dispose();
            if (c.material) { if (Array.isArray(c.material)) c.material.forEach(m => m.dispose()); else c.material.dispose(); }
        });
        renderer.dispose();
        document.getElementById('canvas-container').innerHTML = '';
        scene = null; diskGroup = null; sectorGridMesh = null;
        Object.keys(layerGroups).forEach(k => delete layerGroups[k]);
    }
    showScreen('device-selector');
});

// Upload
const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('file-input');
uploadZone.addEventListener('click', () => fileInput.click());
uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('dragover') });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
uploadZone.addEventListener('drop', e => { e.preventDefault(); uploadZone.classList.remove('dragover'); if (e.dataTransfer.files[0]) handleUpload(e.dataTransfer.files[0]) });
fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleUpload(fileInput.files[0]) });

async function handleUpload(file) {
    const progDiv = document.getElementById('upload-progress');
    const progFill = document.getElementById('upload-progress-fill');
    const statusEl = document.getElementById('upload-status');
    progDiv.classList.remove('hidden'); progFill.style.width = '10%'; statusEl.textContent = i18n.t('upload.parsing');
    try {
        const fd = new FormData(); fd.append('image', file); fd.append('deviceType', currentDevice);
        progFill.style.width = '40%';
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        progFill.style.width = '80%';
        // Check if response is JSON
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok) {
            let errMsg = `HTTP ${res.status}`;
            if (contentType.includes('application/json')) {
                const errData = await res.json();
                errMsg = errData.error || errMsg;
            }
            throw new Error(errMsg);
        }
        if (!contentType.includes('application/json')) {
            throw new Error('Sunucu geçersiz yanıt döndürdü');
        }
        const data = await res.json();
        progFill.style.width = '100%'; statusEl.textContent = i18n.t('upload.complete');
        setTimeout(() => startViewer(data), 600);
    } catch (e) {
        progFill.style.width = '0%';
        statusEl.textContent = i18n.t('upload.error') + ': ' + e.message;
    }
}

// Demo data
document.getElementById('btn-demo-data').addEventListener('click', () => startViewer(null));

async function startViewer(uploadResult) {
    // Cancel previous animation loop
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    showScreen('app');
    await loadData(uploadResult);
    initScene();
    buildDeviceModel();
    buildFileTree(); buildAnalysis();
    // Only attach event listeners ONCE
    if (!initialized) {
        initInteraction(); initPanelControls(); initTabSystem(); initKeyboard(); initPresentation();
        initialized = true;
    } else {
        // Re-attach canvas-specific listeners for new renderer
        initInteraction();
    }
    const chipDevice = document.getElementById('chip-device');
    const chipLabel = document.getElementById('chip-label');
    const chipFormat = document.getElementById('chip-format');
    const dNames = { cd: 'DVD-R', usb: 'USB 3.0', ssd: 'SATA SSD', hdd: 'SATA HDD', external: 'Ext. HDD', sdcard: 'SDXC' };
    const dFS = { cd: 'ISO 9660', usb: 'FAT32', ssd: 'NTFS', hdd: 'NTFS', external: 'exFAT', sdcard: 'FAT32' };
    chipDevice.textContent = dNames[currentDevice] || 'DVD-R';
    chipLabel.textContent = uploadResult ? uploadResult.fileName || 'UPLOADED' : 'FORENSIC_DEMO';
    chipFormat.textContent = dFS[currentDevice] || 'ISO 9660';
    document.getElementById('volume-label').textContent = chipLabel.textContent;
    document.getElementById('fs-format').textContent = chipFormat.textContent;
    G.from(diskGroup.scale, { x: 0, y: 0, z: 0, duration: 2, ease: 'elastic.out(1,0.6)' });
    G.from(diskGroup.rotation, { y: Math.PI * 3, duration: 2.5, ease: 'power3.out' });
    G.from(camera.position, { y: 140, z: 180, duration: 2.5, ease: 'power2.out' });
    animate();
}

// ═══ DATA ═══
async function loadData(uploadResult) {
    try {
        if (uploadResult?.jobId) {
            const res = await fetch(`/api/analysis/${uploadResult.jobId}`);
            if (res.ok) {
                const data = await res.json();
                diskModelData = data.diskModel; sectorsData = data.sectors; fsData = data.filesystem;
                return;
            }
        }
        const [dm, sec, fs] = await Promise.all([fetch('/api/disk-model').then(r => r.json()), fetch('/api/sectors').then(r => r.json()), fetch('/api/filesystem').then(r => r.json())]);
        diskModelData = dm; sectorsData = sec; fsData = fs;
    } catch (e) { diskModelData = { diskType: 'DVD-R', capacity: '4.7GB' }; sectorsData = { sectors: [] }; fsData = { root: { name: '/', type: 'directory', children: [] } }; }
}

// ═══ SCENE ═══
function initScene() {
    const c = document.getElementById('canvas-container'); c.innerHTML = '';
    // Remove old resize handler
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x060610, 0.003);
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000); camera.position.set(0, 70, 100);
    // Mobile detection for LOD (Sprint 5.4)
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile/i.test(navigator.userAgent) || window.innerWidth < 768;
    renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight); renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio, 2)); renderer.setClearColor(0x060610); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
    c.appendChild(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.06; controls.minDistance = 20; controls.maxDistance = 220; controls.maxPolarAngle = Math.PI / 2.05;
    scene.add(new THREE.AmbientLight(0x6060a0, 1.2));
    const d1 = new THREE.DirectionalLight(0xffffff, 1.8); d1.position.set(8, 15, 10); scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x8888ff, 0.8); d2.position.set(-10, 8, -5); scene.add(d2);
    const d3 = new THREE.DirectionalLight(0xffffff, 0.6); d3.position.set(0, -5, 10); scene.add(d3); // fill from below
    const sp = new THREE.SpotLight(0x0ff4c6, 0.8, 200, 0.5, 0.5); sp.position.set(0, 40, 0); scene.add(sp); scene.add(sp.target);
    const pl = new THREE.PointLight(0xff6b9d, 0.5, 100); pl.position.set(40, 10, -30); scene.add(pl);
    const pl2 = new THREE.PointLight(0x4dabf7, 0.4, 100); pl2.position.set(-40, 10, 30); scene.add(pl2);
    mkStars(); mkGrid();
    raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2(-999, -999); clock = new THREE.Clock();
    resizeHandler = () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight) };
    window.addEventListener('resize', resizeHandler);
}
function mkStars() { const n = 2500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 700; p[i * 3 + 1] = (Math.random() - .5) * 700; p[i * 3 + 2] = (Math.random() - .5) * 700 } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: .5, transparent: true, opacity: .4, color: 0xffffff }))) }
function mkGrid() { const g = new THREE.PlaneGeometry(300, 300, 40, 40), m = new THREE.MeshBasicMaterial({ color: 0x0a0a18, transparent: true, opacity: .25, wireframe: true }), mesh = new THREE.Mesh(g, m); mesh.rotation.x = -Math.PI / 2; mesh.position.y = -15; scene.add(mesh) }

// ═══ DEVICE MODELS ═══
function buildDeviceModel() {
    diskGroup = new THREE.Group(); diskGroup.name = 'DeviceModel'; scene.add(diskGroup);
    Object.keys(layerGroups).forEach(k => delete layerGroups[k]);
    layerDefs = []; layerState = {};
    const builders = { cd: buildCD, usb: buildUSB, ssd: buildSSD, hdd: buildHDD, external: buildExternal, sdcard: buildSDCard };
    (builders[currentDevice] || buildCD)();
    buildSectorGrid();
    buildLayerUI();
}

function buildLayerUI() {
    const list = document.getElementById('layer-list'); list.innerHTML = '';
    layerDefs.forEach(ld => {
        if (!layerState[ld.id]) layerState[ld.id] = { visible: true, opacity: 1 };
        const div = document.createElement('div'); div.className = 'layer-item'; div.dataset.layer = ld.id;
        div.innerHTML = `<div class="layer-color" style="background:${ld.color}"></div><span class="layer-name">${ld.name}</span><input type="range" class="layer-opacity" min="0" max="100" value="${Math.round((layerState[ld.id]?.opacity ?? 1) * 100)}" data-layer="${ld.id}"><button class="layer-toggle ${layerState[ld.id]?.visible !== false ? 'active' : ''}" data-layer="${ld.id}">👁</button>`;
        list.appendChild(div);
    });
}

// ── CD/DVD ──
function buildCD() {
    // Iridescent disc
    const shape = new THREE.Shape(); shape.absarc(0, 0, 55, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, 7.5, 0, Math.PI * 2, true); shape.holes.push(hole);
    iridUniforms = { uTime: { value: 0 }, uOpacity: { value: .92 } };
    const iMat = new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv;varying vec3 vN;varying vec3 vWP;varying vec3 vVD;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 wp=modelMatrix*vec4(position,1.);vWP=wp.xyz;vVD=normalize(cameraPosition-wp.xyz);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform float uTime;uniform float uOpacity;varying vec3 vN;varying vec3 vWP;varying vec3 vVD;vec3 rainbow(float t){return vec3(.5+.5*sin(6.283*t),.5+.5*sin(6.283*t+2.094),.5+.5*sin(6.283*t+4.189));}void main(){float d=length(vWP.xz);float a=atan(vWP.z,vWP.x);float rings=pow(sin(d*8.)*.5+.5,.3);float fresnel=pow(1.-max(dot(vN,vVD),0.),2.);vec3 irid=rainbow(d*.04+a*.15+fresnel*.8+uTime*.08);vec3 col=mix(vec3(.12,.12,.18),irid,.35+fresnel*.5)*(.7+rings*.3);vec3 ld=normalize(vec3(5.,15.,8.));vec3 hd=normalize(ld+vVD);col+=vec3(1.)*pow(max(dot(vN,hd),0.),80.)*.7;col+=rainbow(d*.04+a*.15+fresnel*.8+uTime*.08+.3)*sin(d*3.+a*5.+uTime*.15)*.5*.5*fresnel*.2;gl_FragColor=vec4(col,uOpacity);}`,
        uniforms: iridUniforms, transparent: true, side: THREE.DoubleSide
    });
    const disc = new THREE.Mesh(new THREE.ShapeGeometry(shape, 128), iMat); disc.rotation.x = -Math.PI / 2; diskGroup.add(disc);
    // Edge
    diskGroup.add(new THREE.Mesh(new THREE.TorusGeometry(55, .35, 12, 128), new THREE.MeshPhysicalMaterial({ color: 0x888899, metalness: .9, roughness: .1 })).rotateX(Math.PI / 2));
    // Hub
    const hub = new THREE.Mesh(new THREE.TorusGeometry(7.5, .5, 16, 64), new THREE.MeshPhysicalMaterial({ color: 0xaaaacc, metalness: .95, roughness: .05 })); hub.rotation.x = Math.PI / 2; diskGroup.add(hub);
    // Layers
    addRingLayer('leadIn', 8, 12, 0x0ff4c6, .55, .2, 'Lead-in', '#0ff4c6');
    addRingLayer('session', 12, 35, 0x6c5ce7, .28, .06, 'Sessions', '#6c5ce7');
    addRingLayer('track', 35, 53, 0x00b894, .28, .06, 'Tracks', '#00b894');
    buildFSLayer();
    layerDefs.push({ id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' });
}

// ── USB Flash (Realistic) ──
function buildUSB() {
    iridUniforms = null;
    const M = THREE.MeshPhysicalMaterial;
    // Translucent plastic shell (top half)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(13, 1.8, 32), new M({ color: 0x1e4d8c, metalness: 0, roughness: .35, transparent: true, opacity: .45, clearcoat: .8 }));
    shell.position.set(0, 2.2, 0); diskGroup.add(shell);
    // Bottom shell (opaque)
    const shellBot = new THREE.Mesh(new THREE.BoxGeometry(13, 1, 32), new M({ color: 0x0a2244, metalness: .05, roughness: .5 }));
    shellBot.position.set(0, .5, 0); diskGroup.add(shellBot);
    // PCB (green, with copper traces)
    const pcbGrp = new THREE.Group(); pcbGrp.name = 'PCB';
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(11, .3, 26), new M({ color: 0x0d6b23, metalness: .15, roughness: .75, emissive: 0x062f0f, emissiveIntensity: .12 }));
    pcb.position.y = 1.2; pcbGrp.add(pcb);
    // Copper traces on PCB
    for (let i = 0; i < 12; i++) { const tr = new THREE.Mesh(new THREE.BoxGeometry(.12, .02, 8 + Math.random() * 10), new M({ color: 0xc89032, metalness: .85, roughness: .15 })); tr.position.set(-4 + i * .75, 1.37, -2 + Math.random() * 4); pcbGrp.add(tr) }
    // Via holes  
    for (let i = 0; i < 8; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .35, 8), new M({ color: 0xc89032, metalness: .9, roughness: .1 })); v.position.set(-3 + Math.random() * 6, 1.2, -8 + Math.random() * 16); pcbGrp.add(v) }
    layerGroups.pcb = pcbGrp; diskGroup.add(pcbGrp);
    // USB-A metal housing
    const connShell = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 10), new M({ color: 0xc0c0cc, metalness: .92, roughness: .08 }));
    connShell.position.set(0, 1.5, 18); diskGroup.add(connShell);
    // USB inner tongue (white/blue for USB3)
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(5.5, .4, 8), new M({ color: 0x2266cc, metalness: .1, roughness: .6 }));
    tongue.position.set(0, .8, 18); diskGroup.add(tongue);
    // USB contact pins (4 pins top row)
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.35, .05, 4), new M({ color: 0xdaa520, metalness: .95, roughness: .05 })); p.position.set(-1.2 + i * .8, 1.05, 19); diskGroup.add(p) }
    // USB3 extra pins (5 pins bottom)
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.25, .05, 3), new M({ color: 0xdaa520, metalness: .95, roughness: .05 })); p.position.set(-1.5 + i * .7, .55, 19); diskGroup.add(p) }
    // Controller IC (QFP package with visible leads)
    const ctrlGrp = new THREE.Group(); ctrlGrp.name = 'Controller';
    const ctrlBody = new THREE.Mesh(new THREE.BoxGeometry(4.5, .9, 4.5), new M({ color: 0x1a1a1a, metalness: .35, roughness: .25 }));
    ctrlBody.position.set(-2, 1.9, -5); ctrlGrp.add(ctrlBody);
    // IC marking dot
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 8), new M({ color: 0x444444, metalness: .2, roughness: .5 }));
    dot.position.set(-3.5, 2.35, -6.5); ctrlGrp.add(dot);
    // QFP leads (all 4 sides)
    for (let s = 0; s < 4; s++)for (let i = 0; i < 8; i++) { const lead = new THREE.Mesh(new THREE.BoxGeometry(s % 2 === 0 ? .15 : .8, .05, s % 2 === 0 ? .8 : .15), new M({ color: 0xcccccc, metalness: .9, roughness: .1 })); const ox = -2, oz = -5; const d = s < 2 ? -2.6 + i * .6 : -2.6 + i * .6; lead.position.set(s === 0 ? ox - 2.6 : s === 1 ? ox + 2.6 : ox + d, 1.52, s === 2 ? oz - 2.6 : s === 3 ? oz + 2.6 : oz + d); ctrlGrp.add(lead) }
    layerGroups.controller = ctrlGrp; diskGroup.add(ctrlGrp);
    // NAND chip (TSOP48 package)
    const nandGrp = new THREE.Group(); nandGrp.name = 'NAND';
    const nandBody = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 9), new M({ color: 0x0e0e14, metalness: .4, roughness: .18, emissive: 0x6c5ce7, emissiveIntensity: .04 }));
    nandBody.position.set(1, 1.9, 4); nandGrp.add(nandBody);
    // TSOP leads (both sides)
    for (let side = 0; side < 2; side++)for (let i = 0; i < 24; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(.12, .04, .5), new M({ color: 0xcccccc, metalness: .9, roughness: .1 })); l.position.set(side === 0 ? -2.8 : 4.8, 1.42, -.5 + i * .4); nandGrp.add(l) }
    layerGroups.nand = nandGrp; diskGroup.add(nandGrp);
    // Crystal oscillator
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(1.2, .5, 2.2), new M({ color: 0xc0c0c0, metalness: .85, roughness: .1 }));
    crystal.position.set(3.5, 1.6, -7); diskGroup.add(crystal);
    // SMD capacitors (tiny rectangles)
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.6, .35, .3), new M({ color: 0x8b6914, metalness: .3, roughness: .4 })); c.position.set(-4 + i * 1.5, 1.5, -9 + Math.random() * 2); diskGroup.add(c) }
    // Activity LED (glowing)
    const ledG = new THREE.Mesh(new THREE.BoxGeometry(.8, .4, 1), new THREE.MeshBasicMaterial({ color: 0x00ff88 }));
    ledG.position.set(4, 1.6, 10); ledG.name = 'usbLED'; diskGroup.add(ledG);
    // LED glow sphere
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: .15 }));
    glow.position.copy(ledG.position); diskGroup.add(glow);
    buildFSLayer();
    layerDefs = [{ id: 'pcb', name: 'PCB Kartı', color: '#0d6b23' }, { id: 'controller', name: 'Kontrolcü IC', color: '#888' }, { id: 'nand', name: 'NAND Flash', color: '#6c5ce7' }, { id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' }, { id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' }];
}

// ── SSD (Realistic 2.5") ──
function buildSSD() {
    iridUniforms = null;
    const M = THREE.MeshPhysicalMaterial;
    // Metal enclosure (brushed aluminum, top)
    const encGrp = new THREE.Group(); encGrp.name = 'Enclosure';
    const top = new THREE.Mesh(new THREE.BoxGeometry(42, 0.5, 52), new M({ color: 0x3a3a4e, metalness: .85, roughness: .25, clearcoat: .3 }));
    top.position.y = 2.5; encGrp.add(top);
    // Bottom plate
    const bot = new THREE.Mesh(new THREE.BoxGeometry(42, 0.4, 52), new M({ color: 0x2a2a3e, metalness: .8, roughness: .3 }));
    bot.position.y = -0.5; encGrp.add(bot);
    // Side walls
    for (let s = 0; s < 4; s++) { const isLong = s < 2; const w = new THREE.Mesh(new THREE.BoxGeometry(isLong ? .4 : 42, 3, isLong ? 52 : .4), new M({ color: 0x333348, metalness: .8, roughness: .25 })); w.position.set(s === 0 ? -20.8 : s === 1 ? 20.8 : 0, 1, s === 2 ? -25.8 : s === 3 ? 25.8 : 0); if (s >= 2) w.visible = s === 3; encGrp.add(w) }
    // Product label (white sticker area on top)
    const label = new THREE.Mesh(new THREE.BoxGeometry(30, .02, 20), new M({ color: 0xe8e8e8, metalness: 0, roughness: .9, transparent: true, opacity: .6 }));
    label.position.set(-3, 2.76, 5); encGrp.add(label);
    // 4 corner screws
    [[-18, 2.52, -23], [18, 2.52, -23], [-18, 2.52, 23], [18, 2.52, 23]].forEach(p => { const s = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .2, 6), new M({ color: 0x888888, metalness: .9, roughness: .1 })); s.position.set(...p); encGrp.add(s); const slot = new THREE.Mesh(new THREE.BoxGeometry(.8, .05, .15), new M({ color: 0x444444, metalness: .5, roughness: .3 })); slot.position.set(p[0], p[1] + .1, p[2]); encGrp.add(slot) });
    layerGroups.enclosure = encGrp; diskGroup.add(encGrp);
    // PCB (black, multi-layer)
    const pcbGrp = new THREE.Group(); pcbGrp.name = 'PCB';
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(38, .5, 48), new M({ color: 0x0a0a10, metalness: .15, roughness: .8 }));
    pcb.position.y = 0; pcbGrp.add(pcb);
    // Copper ground plane (visible edges)
    const gnd = new THREE.Mesh(new THREE.BoxGeometry(38, .02, 48), new M({ color: 0x885522, metalness: .7, roughness: .3, transparent: true, opacity: .1 }));
    gnd.position.y = .27; pcbGrp.add(gnd);
    layerGroups.pcb = pcbGrp; diskGroup.add(pcbGrp);
    // Controller IC (BGA, large square)
    const ctrlGrp = new THREE.Group(); ctrlGrp.name = 'Controller';
    const ctrlDie = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 8), new M({ color: 0x16161e, metalness: .45, roughness: .2 }));
    ctrlDie.position.set(-12, 1.2, -12); ctrlGrp.add(ctrlDie);
    // IC heatspreader
    const hs = new THREE.Mesh(new THREE.BoxGeometry(7, .15, 7), new M({ color: 0x888899, metalness: .9, roughness: .1 }));
    hs.position.set(-12, 2, -12); ctrlGrp.add(hs);
    // Controller text marking  
    const mark = new THREE.Mesh(new THREE.BoxGeometry(4, .02, 1), new M({ color: 0x444444, transparent: true, opacity: .3 }));
    mark.position.set(-12, 2.1, -12); ctrlGrp.add(mark);
    layerGroups.controller = ctrlGrp; diskGroup.add(ctrlGrp);
    // DRAM cache chip
    const dram = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 10), new M({ color: 0x141420, metalness: .4, roughness: .25, emissive: 0x4dabf7, emissiveIntensity: .04 }));
    dram.position.set(-4, 1, -12); diskGroup.add(dram);
    // DRAM BGA balls
    for (let x = 0; x < 4; x++)for (let z = 0; z < 6; z++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 4, 4), new M({ color: 0xcccccc, metalness: .9, roughness: .1 })); b.position.set(-5.5 + x * 1, -0.1, -15 + z * 1.2); diskGroup.add(b) }
    // NAND array (8 chips in 2 rows of 4)
    const nandGrp = new THREE.Group(); nandGrp.name = 'NAND';
    for (let i = 0; i < 8; i++) {
        const col = i % 4, row = Math.floor(i / 4);
        const x = -14 + col * 9.5, z = row === 0 ? 5 : 17;
        const chip = new THREE.Mesh(new THREE.BoxGeometry(8, 1, 10), new M({ color: 0x0c0c14, metalness: .42, roughness: .18, emissive: 0x6c5ce7, emissiveIntensity: .03 }));
        chip.position.set(x, 1, z); nandGrp.add(chip);
        // BGA ball grid under each NAND
        for (let bx = 0; bx < 5; bx++)for (let bz = 0; bz < 6; bz++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.1, 4, 4), new M({ color: 0xcccccc, metalness: .9, roughness: .1 })); b.position.set(x - 2 + bx, -.05, z - 2.5 + bz); nandGrp.add(b) }
    }
    layerGroups.nand = nandGrp; diskGroup.add(nandGrp);
    // SATA data connector (7 pin, L-shaped)
    const sataD = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 2), new M({ color: 0x1a1a1a, metalness: .3, roughness: .5 }));
    sataD.position.set(-8, 0.5, -25); diskGroup.add(sataD);
    for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.15, .8, .5), new M({ color: 0xdaa520, metalness: .95, roughness: .05 })); p.position.set(-10 + i * .6, .5, -25.5); diskGroup.add(p) }
    // SATA power connector (15 pin)
    const sataP = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 2), new M({ color: 0x1a1a1a, metalness: .3, roughness: .5 }));
    sataP.position.set(6, 0.5, -25); diskGroup.add(sataP);
    for (let i = 0; i < 15; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.12, .8, .5), new M({ color: 0xdaa520, metalness: .95, roughness: .05 })); p.position.set(1 + i * .7, .5, -25.5); diskGroup.add(p) }
    // SMD resistors & capacitors
    for (let i = 0; i < 15; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .25), new M({ color: i % 3 === 0 ? 0x8b6914 : 0x333333, metalness: .3, roughness: .4 })); c.position.set(-16 + Math.random() * 32, .4, -20 + Math.random() * 8); diskGroup.add(c) }
    buildFSLayer();
    layerDefs = [{ id: 'enclosure', name: 'Metal Kasa', color: '#3a3a4e' }, { id: 'pcb', name: 'PCB', color: '#0a0a10' }, { id: 'controller', name: 'Kontrolcü', color: '#888' }, { id: 'nand', name: 'NAND Array', color: '#6c5ce7' }, { id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' }, { id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' }];
}

// ── HDD (Realistic 3.5") ──
function buildHDD() {
    iridUniforms = null;
    const M = THREE.MeshPhysicalMaterial;
    // Cast aluminum enclosure
    const encGrp = new THREE.Group(); encGrp.name = 'Enclosure';
    const base = new THREE.Mesh(new THREE.BoxGeometry(50, 1.5, 60), new M({ color: 0x404050, metalness: .75, roughness: .35 }));
    base.position.y = -2; encGrp.add(base);
    // Top cover (with cutouts for labels)
    const cover = new THREE.Mesh(new THREE.BoxGeometry(50, .6, 60), new M({ color: 0x484858, metalness: .8, roughness: .25, transparent: true, opacity: .45 }));
    cover.position.y = 4; encGrp.add(cover);
    // 6 mounting screws
    [[-22, 4.3, -27], [22, 4.3, -27], [-22, 4.3, 27], [22, 4.3, 27], [-22, 4.3, 0], [22, 4.3, 0]].forEach(p => {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .2, 6), new M({ color: 0x999999, metalness: .9, roughness: .1 })); s.position.set(...p); encGrp.add(s)
    });
    // Side mounting holes
    for (let z = -20; z <= 20; z += 20)for (let side = -1; side <= 1; side += 2) {
        const h = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, 1.5, 8), new M({ color: 0x333333, metalness: .5, roughness: .3 })); h.rotation.z = Math.PI / 2; h.position.set(side * 25.2, 0, z); encGrp.add(h)
    }
    layerGroups.enclosure = encGrp; diskGroup.add(encGrp);
    // Platters (3 disks, mirror-polished)
    const platGrp = new THREE.Group(); platGrp.name = 'Platter';
    for (let i = 0; i < 3; i++) {
        // Main platter (highly reflective)
        const plat = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, .12, 96), new M({ color: 0xe4e4e8, metalness: .99, roughness: .01, clearcoat: 1, clearcoatRoughness: .02, reflectivity: 1 }));
        plat.position.set(-6, i * 1.8 - .5, 0); platGrp.add(plat);
        // Spacer ring between platters
        if (i < 2) { const sp = new THREE.Mesh(new THREE.TorusGeometry(4, .3, 8, 32), new M({ color: 0xaaaaaa, metalness: .8, roughness: .15 })); sp.rotation.x = Math.PI / 2; sp.position.set(-6, i * 1.8 + .6, 0); platGrp.add(sp) }
        // Concentric data zones (visual)
        for (let r = 5; r < 20; r += 3) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .02, 4, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .03 })); ring.rotation.x = Math.PI / 2; ring.position.set(-6, i * 1.8 - .43, 0); platGrp.add(ring) }
    }
    layerGroups.platter = platGrp; diskGroup.add(platGrp);
    // Spindle motor hub
    const spindleHub = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, .4, 32), new M({ color: 0x999988, metalness: .9, roughness: .1 }));
    spindleHub.position.set(-6, -1.3, 0); diskGroup.add(spindleHub);
    const spindleCore = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6, 16), new M({ color: 0x777777, metalness: .8, roughness: .2 }));
    spindleCore.position.set(-6, -1, 0); diskGroup.add(spindleCore);
    // Actuator assembly
    const armGrp = new THREE.Group(); armGrp.name = 'Arm';
    // Pivot bearing
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 6, 24), new M({ color: 0x555566, metalness: .75, roughness: .25 }));
    pivot.position.set(16, 1, 20); armGrp.add(pivot);
    // Voice coil magnet housing
    const vcHousing = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 6), new M({ color: 0x444455, metalness: .7, roughness: .3 }));
    vcHousing.position.set(16, 1, 26); armGrp.add(vcHousing);
    // Arm stack (3 arms for 3 platters)
    for (let i = 0; i < 3; i++) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.8, .2, 22), new M({ color: 0xbbbbc0, metalness: .85, roughness: .15 }));
        arm.position.set(6, i * 1.8, 8); arm.rotation.y = -.25; armGrp.add(arm);
        // Suspension at end of arm  
        const susp = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, 4), new M({ color: 0xdddddd, metalness: .9, roughness: .1 }));
        susp.position.set(-2, i * 1.8 + .05, -2); susp.rotation.y = -.1; armGrp.add(susp);
        // Slider (R/W head, tiny triangle)
        const head = new THREE.Mesh(new THREE.BoxGeometry(.8, .06, .5), new M({ color: 0xeeeeee, metalness: .95, roughness: .05 }));
        head.position.set(-4, i * 1.8 + .03, -3.5); armGrp.add(head);
    }
    // Flex cable (from arm to PCB)
    const flex = new THREE.Mesh(new THREE.BoxGeometry(1, .05, 10), new M({ color: 0xcc8833, metalness: .3, roughness: .5, transparent: true, opacity: .7 }));
    flex.position.set(16, -.5, 14); armGrp.add(flex);
    layerGroups.arm = armGrp; diskGroup.add(armGrp);
    // Breather filter
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, .3, 16), new M({ color: 0xddddcc, metalness: 0, roughness: .9 }));
    filter.position.set(16, 3.7, -18); diskGroup.add(filter);
    // PCB on bottom (visible through translucent cover)
    const hddPcb = new THREE.Mesh(new THREE.BoxGeometry(44, .4, 30), new M({ color: 0x0a5c1a, metalness: .15, roughness: .8 }));
    hddPcb.position.set(0, -2.5, 12); diskGroup.add(hddPcb);
    buildFSLayer();
    layerDefs = [{ id: 'enclosure', name: 'Alüminyum Kasa', color: '#404050' }, { id: 'platter', name: 'Platter Diskleri', color: '#e4e4e8' }, { id: 'arm', name: 'Okuyucu Kol', color: '#bbbbcc' }, { id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' }, { id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' }];
}

// ── External Drive (Realistic) ──
function buildExternal() {
    iridUniforms = null;
    const M = THREE.MeshPhysicalMaterial;
    // Outer enclosure (rounded plastic/metal)
    const encGrp = new THREE.Group(); encGrp.name = 'Enclosure';
    const shell = new THREE.Mesh(new THREE.BoxGeometry(50, 6, 62), new M({ color: 0x141420, metalness: .15, roughness: .55, clearcoat: .4 }));
    encGrp.add(shell);
    // Top surface texture strip
    const strip = new THREE.Mesh(new THREE.BoxGeometry(48, .05, 58), new M({ color: 0x1a1a2e, metalness: .2, roughness: .3 }));
    strip.position.y = 3.05; encGrp.add(strip);
    // Rubber bumper pads (4 corners bottom)
    [[-22, -3.2, -28], [22, -3.2, -28], [-22, -3.2, 28], [22, -3.2, 28]].forEach(p => {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4, .4, 4), new M({ color: 0x222222, metalness: 0, roughness: .9 })); pad.position.set(...p); encGrp.add(pad)
    });
    // Activity LED
    const led = new THREE.Mesh(new THREE.BoxGeometry(1, .3, .5), new THREE.MeshBasicMaterial({ color: 0x00aaff }));
    led.position.set(0, 3.1, -31); led.name = 'extLED'; encGrp.add(led);
    const ledGlow = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: .1 }));
    ledGlow.position.copy(led.position); encGrp.add(ledGlow);
    layerGroups.enclosure = encGrp; diskGroup.add(encGrp);
    // Inner HDD chassis
    const inner = new THREE.Mesh(new THREE.BoxGeometry(42, 3.5, 54), new M({ color: 0x3a3a4a, metalness: .7, roughness: .3, transparent: true, opacity: .55 }));
    diskGroup.add(inner);
    // Platter inside
    const platGrp = new THREE.Group(); platGrp.name = 'Platter';
    for (let i = 0; i < 2; i++) {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, .12, 80), new M({ color: 0xe0e0e4, metalness: .98, roughness: .01, clearcoat: 1 }));
        pl.position.set(-5, i * 1.5 - .5, 0); platGrp.add(pl);
        for (let r = 4; r < 17; r += 2.5) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .015, 4, 80), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .03 })); ring.rotation.x = Math.PI / 2; ring.position.set(-5, i * 1.5 - .43, 0); platGrp.add(ring) }
    }
    layerGroups.platter = platGrp; diskGroup.add(platGrp);
    // Actuator arm
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.6, .15, 18), new M({ color: 0xbbbbcc, metalness: .85, roughness: .15 }));
    arm.position.set(4, 1, 6); arm.rotation.y = -.2; diskGroup.add(arm);
    // USB-C port
    const port = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1, 1.5), new M({ color: 0xc0c0cc, metalness: .92, roughness: .08 }));
    port.position.set(0, 0, -31.5); diskGroup.add(port);
    // USB bridge chip (inside)
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(4, .8, 4), new M({ color: 0x1a1a20, metalness: .4, roughness: .25 }));
    bridge.position.set(12, 0, -24); diskGroup.add(bridge);
    buildFSLayer();
    layerDefs = [{ id: 'enclosure', name: 'Harici Kasa', color: '#141420' }, { id: 'platter', name: 'İç Platter', color: '#e0e0e4' }, { id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' }, { id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' }];
}

// ── SD Card (Realistic) ──
function buildSDCard() {
    iridUniforms = null;
    const M = THREE.MeshPhysicalMaterial;
    // Card body (proper SD proportions: 32x24x2.1mm → scaled)
    const body = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 24), new M({ color: 0x1a1a30, metalness: .05, roughness: .6 }));
    diskGroup.add(body);
    // Top label area (white printed region)
    const label = new THREE.Mesh(new THREE.BoxGeometry(16, .02, 14), new M({ color: 0xeeeeee, metalness: 0, roughness: .85, transparent: true, opacity: .15 }));
    label.position.set(0, .62, 2); diskGroup.add(label);
    // Speed class marking (circle)
    const classRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, .1, 8, 32), new M({ color: 0xffffff, transparent: true, opacity: .12 }));
    classRing.rotation.x = -Math.PI / 2; classRing.position.set(5, .63, 6); diskGroup.add(classRing);
    // Notch (write-protect corner cut)
    const notch = new THREE.Mesh(new THREE.BoxGeometry(3, .5, 3), new M({ color: 0x060610, metalness: .1, roughness: .8 }));
    notch.position.set(-9, .3, 12); notch.rotation.y = Math.PI / 4; diskGroup.add(notch);
    // Write-protect switch rail
    const wpRail = new THREE.Mesh(new THREE.BoxGeometry(.6, .4, 4), new M({ color: 0x444455, metalness: .3, roughness: .5 }));
    wpRail.position.set(-9.2, .4, 5); diskGroup.add(wpRail);
    const wpSlider = new THREE.Mesh(new THREE.BoxGeometry(.7, .5, 1.5), new M({ color: 0x888899, metalness: .5, roughness: .3 }));
    wpSlider.position.set(-9.2, .4, 6); diskGroup.add(wpSlider);
    // Gold contact pads (9 pads)
    for (let i = 0; i < 9; i++) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.4, .08, 2.8), new M({ color: 0xd4a843, metalness: .96, roughness: .04 }));
        pad.position.set(-6.3 + i * 1.6, -.62, -10); diskGroup.add(pad);
        // Each pad has fine grooves
        for (let g = 0; g < 3; g++) { const groove = new THREE.Mesh(new THREE.BoxGeometry(1.2, .01, .08), new M({ color: 0xb89030, metalness: .9, roughness: .1 })); groove.position.set(-6.3 + i * 1.6, -.56, -11 + g * 1); diskGroup.add(groove) }
    }
    // Internal NAND die (visible through translucent body)
    const nandGrp = new THREE.Group(); nandGrp.name = 'NAND';
    const nand = new THREE.Mesh(new THREE.BoxGeometry(12, .35, 14), new M({ color: 0x0c0c16, metalness: .4, roughness: .2, emissive: 0x6c5ce7, emissiveIntensity: .05, transparent: true, opacity: .85 }));
    nandGrp.add(nand);
    // Wire bonding (gold wires from die to contact)
    for (let i = 0; i < 6; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2, 4), new M({ color: 0xdaa520, metalness: .9, roughness: .1 })); w.rotation.z = Math.PI / 4; w.position.set(-4 + i * 1.8, .2, -6); nandGrp.add(w) }
    layerGroups.nand = nandGrp; diskGroup.add(nandGrp);
    // Controller die
    const ctrlGrp = new THREE.Group(); ctrlGrp.name = 'Controller';
    const ctrl = new THREE.Mesh(new THREE.BoxGeometry(4, .5, 4), new M({ color: 0x18181e, metalness: .5, roughness: .2 }));
    ctrl.position.set(-5, 0, -4); ctrlGrp.add(ctrl);
    // Bond wires
    for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 4), new M({ color: 0xdaa520, metalness: .9, roughness: .1 })); w.rotation.z = Math.PI / 3; w.position.set(-4 + i, .3, -4); ctrlGrp.add(w) }
    layerGroups.controller = ctrlGrp; diskGroup.add(ctrlGrp);
    // Passive components
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.4, .25, .2), new M({ color: 0x8b6914, metalness: .3, roughness: .4 })); c.position.set(5, .2, -2 + i * 2); diskGroup.add(c) }
    buildFSLayer();
    layerDefs = [{ id: 'nand', name: 'NAND Bellek', color: '#6c5ce7' }, { id: 'controller', name: 'Kontrolcü', color: '#888' }, { id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' }, { id: 'sectorGrid', name: 'Sektör Izgarası', color: '#00ff88' }];
}

// ═══ SHARED BUILDERS ═══
function addRingLayer(id, innerR, outerR, color, opacity, emInt, name, colorHex) {
    const g = new THREE.Group(); g.name = id;
    const m = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 128, 3), new THREE.MeshPhysicalMaterial({ color, metalness: .4, roughness: .4, transparent: true, opacity, emissive: color, emissiveIntensity: emInt, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.y = .1; g.add(m);
    layerGroups[id] = g; diskGroup.add(g);
    layerDefs.push({ id, name, color: colorHex });
}

function buildFSLayer() {
    const g = new THREE.Group(); g.name = 'FileSystem';
    const tc = { video: 0xe17055, audio: 0x6c5ce7, data: 0x0984e3, image: 0x00b894 };
    if (fsData?.root?.children) {
        const isDisc = currentDevice === 'cd';
        const baseR = isDisc ? 14 : 3;
        const ringGap = isDisc ? 4 : 1.8;
        const posY = isDisc ? .6 : (currentDevice === 'hdd' ? 3 : 2.2);
        const maxSegW = isDisc ? 1.5 : 0.6; // MAX segment width
        const segH = isDisc ? 0.3 : 0.2;
        const segD = isDisc ? 0.8 : 0.4;
        fsData.root.children.forEach((dir, di) => {
            if (!dir.children || dir.children.length === 0) return;
            const ringR = baseR + di * ringGap;
            const fileCount = dir.children.length;
            dir.children.forEach((f, fi) => {
                const angle = (fi / fileCount) * Math.PI * 2;
                const c = tc[f.fileType] || 0x636e72;
                const w = Math.min(maxSegW, Math.max(0.3, (2 * Math.PI * ringR / fileCount) * 0.6));
                const geo = new THREE.BoxGeometry(w, segH, segD);
                const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
                    color: c, metalness: .2, roughness: .5, transparent: true, opacity: .75,
                    emissive: c, emissiveIntensity: .15
                }));
                mesh.position.set(Math.cos(angle) * ringR, posY, Math.sin(angle) * ringR);
                mesh.rotation.y = -angle + Math.PI / 2;
                mesh.userData = { layerType: 'fileSystem', fileName: f.name, filePath: `/${dir.name}/${f.name}`, fileType: f.fileType, lba: f.lba, size: f.size };
                g.add(mesh);
            });
        });
    }
    layerGroups.fileSystem = g; diskGroup.add(g);
    if (!layerDefs.find(l => l.id === 'fileSystem')) layerDefs.push({ id: 'fileSystem', name: 'Dosya Sistemi', color: '#e17055' });
}

function buildSectorGrid() {
    const g = new THREE.Group(); g.name = 'SectorGrid';
    const rDiv = 24, aDiv = 48, total = rDiv * aDiv;
    let innerR = 12, outerR = 53, yPos = .3;
    if (currentDevice !== 'cd') { innerR = 1; outerR = currentDevice === 'sdcard' ? 8 : currentDevice === 'usb' ? 12 : 20; yPos = currentDevice === 'hdd' ? 2.5 : 1.8; }
    const sColors = { read: new THREE.Color(0x00ff88), damaged: new THREE.Color(0xff4444), partial: new THREE.Color(0xffaa00), empty: new THREE.Color(0x181828), system: new THREE.Color(0x4dabf7), allocated: new THREE.Color(0x00ff88), deleted: new THREE.Color(0xff6666), encrypted: new THREE.Color(0xe056fd) };
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .18, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(geo, mat, total); inst.name = 'SectorGrid';
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    const sMap = new Map(); sectorsData?.sectors?.forEach(s => sMap.set(s.id % total, s));
    damagedSectorIndices = []; // Reset
    for (let r = 0; r < rDiv; r++)for (let a = 0; a < aDiv; a++) {
        const idx = r * aDiv + a, t = r / rDiv, angle = (a / aDiv) * Math.PI * 2, radius = innerR + t * (outerR - innerR);
        const cw = ((outerR - innerR) / rDiv) * .82, ch = (2 * Math.PI * radius / aDiv) * .82;
        dummy.position.set(Math.cos(angle) * radius, yPos, Math.sin(angle) * radius);
        dummy.rotation.set(-Math.PI / 2, 0, -angle + Math.PI / 2); dummy.scale.set(cw, ch, 1); dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        const si = sMap.get(idx);
        let status = 'read';
        if (si) { status = si.status; color.copy(sColors[si.status] || sColors.empty); }
        else { const rnd = Math.random(); if (rnd < .65) { status = 'read'; color.copy(sColors.read); } else if (rnd < .72) { status = 'damaged'; color.copy(sColors.damaged); } else if (rnd < .78) { status = 'deleted'; color.copy(sColors.deleted); } else if (rnd < .85) { status = 'partial'; color.copy(sColors.partial); } else if (rnd < .9) { status = 'system'; color.copy(sColors.system); } else { status = 'empty'; color.copy(sColors.empty); } }
        // Track damaged/deleted for pulse animation (Sprint 4.2)
        if (status === 'damaged' || status === 'deleted') damagedSectorIndices.push(idx);
        inst.setColorAt(idx, color);
    }
    inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true;
    inst.userData = { type: 'sectorGrid', rDiv, aDiv, innerR, outerR };
    sectorGridMesh = inst; g.add(inst); layerGroups.sectorGrid = g; diskGroup.add(g);
}

// ═══ FILE TREE ═══
function buildFileTree() {
    const c = document.getElementById('filetree-container'), s = document.getElementById('filetree-stats');
    if (!fsData?.root) return; let tf = 0, td = 0, ts = 0;
    function cnt(n) { if (n.type === 'directory') { td++; (n.children || []).forEach(cnt) } else { tf++; ts += n.size || 0 } }
    cnt(fsData.root); s.innerHTML = `<span>📁 ${td} dizin</span><span>📄 ${tf} dosya</span><span>💾 ${fmtB(ts)}</span>`;
    c.innerHTML = ''; (fsData.root.children || []).forEach(ch => c.appendChild(mkTreeNode(ch, '/')));
}
function mkTreeNode(n, pp) {
    const el = document.createElement('div'); el.className = 'tree-node';
    const fp = pp + n.name + (n.type === 'directory' ? '/' : ''), isDir = n.type === 'directory', hasC = isDir && n.children?.length > 0;
    const h = document.createElement('div'); h.className = 'tree-node-header';
    const tog = document.createElement('span'); tog.className = 'tree-toggle' + (hasC ? '' : ' empty'); tog.textContent = hasC ? '▶' : ''; h.appendChild(tog);
    const ico = document.createElement('span'); ico.className = 'tree-icon'; ico.textContent = isDir ? '📁' : ({ video: '🎬', audio: '🎵', image: '🖼️' }[n.fileType] || '📄'); h.appendChild(ico);
    const lbl = document.createElement('span'); lbl.className = 'tree-label'; lbl.textContent = n.name; h.appendChild(lbl);
    if (!isDir && n.fileType) { const b = document.createElement('span'); b.className = 'tree-type-badge ' + n.fileType; b.textContent = n.fileType; h.appendChild(b) }
    if (!isDir && n.size) { const sz = document.createElement('span'); sz.className = 'tree-size'; sz.textContent = fmtB(n.size); h.appendChild(sz) }
    el.appendChild(h);
    if (hasC) {
        const cc = document.createElement('div'); cc.className = 'tree-children collapsed'; n.children.forEach(c => cc.appendChild(mkTreeNode(c, fp))); el.appendChild(cc);
        h.addEventListener('click', e => { e.stopPropagation(); cc.classList.toggle('collapsed'); tog.classList.toggle('open') })
    }
    if (!isDir) h.addEventListener('click', e => { e.stopPropagation(); document.querySelectorAll('.tree-node-header.selected').forEach(x => x.classList.remove('selected')); h.classList.add('selected'); showInfo({ fileName: n.name, filePath: fp, fileType: n.fileType || 'data', lba: n.lba, size: n.size }) });
    return el;
}

// ═══ ANALYSIS ═══
function buildAnalysis() {
    const dNames = { cd: 'DVD-R', usb: 'USB Flash', ssd: 'SSD', hdd: 'HDD', external: 'Harici Disk', sdcard: 'SD Kart' };
    const dCap = { cd: '4.7GB', usb: '32GB', ssd: '256GB', hdd: '1TB', external: '2TB', sdcard: '64GB' };
    const dFS = { cd: 'ISO 9660 + UDF', usb: 'FAT32', ssd: 'NTFS', hdd: 'NTFS', external: 'exFAT', sdcard: 'FAT32' };
    document.getElementById('analysis-overview').innerHTML = `
    <div class="analysis-row"><span class="analysis-label">${i18n.t('analysis.type')}</span><span class="analysis-value">${dNames[currentDevice]}</span></div>
    <div class="analysis-row"><span class="analysis-label">${i18n.t('analysis.capacity')}</span><span class="analysis-value">${diskModelData?.capacity || dCap[currentDevice]}</span></div>
    <div class="analysis-row"><span class="analysis-label">${i18n.t('analysis.format')}</span><span class="analysis-value">${dFS[currentDevice]}</span></div>`;
    // File types
    const tc = {}; let tfs = 0; function cntT(n) { if (n.type === 'file') { tc[n.fileType || 'data'] = (tc[n.fileType || 'data'] || 0) + (n.size || 0); tfs += n.size || 0 } (n.children || []).forEach(cntT) }
    if (fsData?.root) cntT(fsData.root);
    const tColors = { video: '#e17055', audio: '#6c5ce7', data: '#0984e3', image: '#00b894' };
    let bar = '<div class="analysis-bar">', rows = '';
    Object.entries(tc).sort((a, b) => b[1] - a[1]).forEach(([t, s]) => { const p = tfs > 0 ? (s / tfs * 100) : 0; const c = tColors[t] || '#636e72'; bar += `<div class="analysis-bar-segment" style="width:${p}%;background:${c}"></div>`; rows += `<div class="analysis-row"><span class="analysis-label"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c};margin-right:5px"></span>${t}</span><span class="analysis-value">${fmtB(s)} (${p.toFixed(1)}%)</span></div>` });
    document.getElementById('analysis-filetypes').innerHTML = bar + '</div>' + rows;
    // Sector health
    const total = 24 * 48, sh = { read: Math.floor(total * .65), damaged: Math.floor(total * .07), partial: Math.floor(total * .08), system: Math.floor(total * .07) }; sh.empty = total - sh.read - sh.damaged - sh.partial - sh.system;
    const sc = { read: '#00ff88', damaged: '#ff4444', partial: '#ffaa00', system: '#4dabf7', empty: '#333' };
    let sb = '<div class="analysis-bar">', sr = '';
    Object.entries(sh).forEach(([k, v]) => { const p = v / total * 100; sb += `<div class="analysis-bar-segment" style="width:${p}%;background:${sc[k]}"></div>`; sr += `<div class="analysis-row"><span class="analysis-label"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${sc[k]};margin-right:5px"></span>${i18n.t('sector.status.' + k) || k}</span><span class="analysis-value">${v} (${p.toFixed(1)}%)</span></div>` });
    document.getElementById('analysis-sectors').innerHTML = sb + '</div>' + sr;
    const anomTitle1 = i18n.t('sector.status.damaged');
    const anomTitle2 = i18n.t('sector.status.deleted');
    document.getElementById('analysis-anomalies').innerHTML = `<div class="anomaly-item"><div class="anomaly-title">${anomTitle1} Sektörler</div><div class="anomaly-desc">LBA 4096-4098: ${anomTitle1} sektörler tespit edildi.</div></div><div class="anomaly-item warning"><div class="anomaly-title">${anomTitle2} Veri İzleri</div><div class="anomaly-desc">${anomTitle2} dosya kalıntıları tespit edildi.</div></div>`;
}

// ═══ TABS ═══
function initTabSystem() { document.querySelectorAll('.panel-tab').forEach(t => t.addEventListener('click', () => { document.querySelectorAll('.panel-tab').forEach(x => x.classList.remove('active')); document.querySelectorAll('.tab-content').forEach(x => x.classList.remove('active')); t.classList.add('active'); document.getElementById('tab-' + t.dataset.tab).classList.add('active') })) }

// ═══ INTERACTION ═══
function initInteraction() { const cv = renderer.domElement; cv.addEventListener('mousemove', e => { mouse.x = (e.clientX / window.innerWidth) * 2 - 1; mouse.y = -(e.clientY / window.innerHeight) * 2 + 1; handleHover(e.clientX, e.clientY) }); cv.addEventListener('click', handleClick) }
function handleHover(sx, sy) {
    raycaster.setFromCamera(mouse, camera); const tt = document.getElementById('tooltip');
    if (layerState.fileSystem?.visible !== false) { const h = raycaster.intersectObjects(layerGroups.fileSystem?.children || [], false); if (h.length > 0) { const u = h[0].object.userData; tt.textContent = `📁 ${u.filePath} (${fmtB(u.size)})`; tt.style.left = sx + 14 + 'px'; tt.style.top = sy - 8 + 'px'; tt.classList.remove('hidden'); document.body.style.cursor = 'pointer'; return } }
    if (sectorGridMesh && layerState.sectorGrid?.visible !== false) { const h = raycaster.intersectObject(sectorGridMesh, false); if (h.length > 0 && h[0].instanceId !== undefined) { tt.textContent = `Sektör #${h[0].instanceId}`; tt.style.left = sx + 14 + 'px'; tt.style.top = sy - 8 + 'px'; tt.classList.remove('hidden'); document.body.style.cursor = 'pointer'; return } }
    tt.classList.add('hidden'); document.body.style.cursor = 'default'
}
function handleClick() {
    raycaster.setFromCamera(mouse, camera);
    if (layerState.fileSystem?.visible !== false) { const h = raycaster.intersectObjects(layerGroups.fileSystem?.children || [], false); if (h.length > 0) { showInfo(h[0].object.userData); return } }
    if (sectorGridMesh && layerState.sectorGrid?.visible !== false) { const h = raycaster.intersectObject(sectorGridMesh, false); if (h.length > 0 && h[0].instanceId !== undefined) { showSectorInfo(h[0].instanceId); openHex(h[0].instanceId); return } }
}

// ═══ PANELS ═══
function showInfo(d) { document.getElementById('info-content').innerHTML = `<div class="info-item"><span class="info-label">Dosya</span><span class="info-value">${d.fileName}</span></div><div class="info-item"><span class="info-label">Yol</span><span class="info-value">${d.filePath}</span></div><div class="info-item"><span class="info-label">Tür</span><span class="info-value">${d.fileType}</span></div><div class="info-item"><span class="info-label">Boyut</span><span class="info-value">${fmtB(d.size)}</span></div><div class="info-item"><span class="info-label">LBA</span><span class="info-value">${d.lba}</span></div>` }
function showSectorInfo(id) { const si = sectorsData?.sectors?.find(s => (s.id % (24 * 48)) === id); const st = si?.status || 'read'; document.getElementById('info-content').innerHTML = `<div class="info-item"><span class="info-label">Sektör</span><span class="info-value">#${id}</span></div><div class="info-item"><span class="info-label">LBA</span><span class="info-value">${si?.lba || id * 16}</span></div><div class="info-item"><span class="info-label">Durum</span><span class="info-value status-${st}">${st.toUpperCase()}</span></div><div class="info-item"><span class="info-label">Boyut</span><span class="info-value">2048 bytes</span></div>` }

async function openHex(instId) {
    const knownIds = ['0', '1', '2', '3', '100', '200', '300', '800', '1000', '1200', '1800', '3500']; const mid = knownIds[instId % knownIds.length];
    let data = hexCache[mid]; if (!data) { try { data = await fetch(`/api/hex/${mid}`).then(r => r.json()); hexCache[mid] = data } catch { data = null } }
    document.getElementById('hex-sector-title').textContent = `Sektör #${instId}`;
    const st = data?.status || 'read'; const stEl = document.getElementById('hex-status'); stEl.textContent = `● ${st.toUpperCase()}`; stEl.style.color = { read: '#00ff88', damaged: '#ff4444', partial: '#ffaa00', system: '#4dabf7' }[st] || '#555';
    document.getElementById('hex-size').textContent = `${data?.size || 2048} bytes`; document.getElementById('hex-lba').textContent = `LBA: ${data?.lba || instId * 16}`;
    document.getElementById('hex-description').textContent = data?.description || ''; document.getElementById('hex-file').textContent = data?.file ? `📁 ${data.file}` : '';
    const bytes = (data?.hex || Array.from({ length: 96 }, () => Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0')).join(' ')).split(' ');
    const tb = document.getElementById('hex-table-body'); tb.innerHTML = '';
    for (let row = 0; row < Math.ceil(bytes.length / 16); row++) {
        const tr = document.createElement('tr'); const off = document.createElement('td'); off.className = 'hex-offset'; off.textContent = '0x' + (row * 16).toString(16).toUpperCase().padStart(4, '0'); tr.appendChild(off); let asc = '';
        for (let c = 0; c < 16; c++) { const td = document.createElement('td'); const b = bytes[row * 16 + c] || '--'; td.textContent = b; td.className = 'hex-byte'; if (b === '00') td.classList.add('zero'); if (b === 'FF') td.classList.add('ff'); tr.appendChild(td); const cc = parseInt(b, 16); asc += (cc >= 32 && cc < 127) ? String.fromCharCode(cc) : '.' }
        const at = document.createElement('td'); at.className = 'hex-ascii'; at.textContent = asc; tr.appendChild(at); tb.appendChild(tr)
    }
    document.getElementById('hex-panel').classList.add('open');
}

// ═══ LAYER CONTROLS ═══
function initPanelControls() {
    document.getElementById('layer-list').addEventListener('click', e => { const btn = e.target.closest('.layer-toggle'); if (btn) { toggleLayer(btn.dataset.layer); btn.classList.toggle('active') } });
    document.getElementById('layer-list').addEventListener('input', e => { if (e.target.classList.contains('layer-opacity')) setOpacity(e.target.dataset.layer, e.target.value / 100) });
    document.getElementById('btn-show-all').addEventListener('click', showAll);
    document.getElementById('btn-reset').addEventListener('click', resetView);
    document.getElementById('hex-close').addEventListener('click', () => document.getElementById('hex-panel').classList.remove('open'));
    document.getElementById('btn-presentation').addEventListener('click', startPres);
}
function toggleLayer(n) { if (!layerState[n]) return; layerState[n].visible = !layerState[n].visible; G.to(layerState[n], { opacity: layerState[n].visible ? 1 : 0, duration: .5, onUpdate: () => updMat(n) }) }
function setOpacity(n, v) { if (!layerState[n]) return; layerState[n].opacity = v; updMat(n) }
function updMat(n) { const g = layerGroups[n]; if (!g) return; const o = layerState[n]?.opacity ?? 1; g.traverse(c => { if ((c.isMesh || c.isLine) && c.material) { c.material.opacity = c.isInstancedMesh ? o * .18 : o; c.material.needsUpdate = true } }); g.visible = o > .01 }
function showAll() { Object.keys(layerState).forEach(n => { layerState[n] = { visible: true, opacity: 1 }; updMat(n); const b = document.querySelector(`.layer-toggle[data-layer="${n}"]`); if (b) b.classList.add('active'); const s = document.querySelector(`.layer-opacity[data-layer="${n}"]`); if (s) s.value = 100 }) }
function resetView() { if (!camera || !controls) return; G.to(camera.position, { x: 0, y: 70, z: 100, duration: 1.2, ease: 'power2.inOut' }); G.to(controls.target, { x: 0, y: 0, z: 0, duration: 1.2, ease: 'power2.inOut' }); showAll(); document.getElementById('hex-panel').classList.remove('open') }

// ═══ KEYBOARD ═══
function initKeyboard() { document.addEventListener('keydown', e => { if (document.getElementById('app').classList.contains('hidden')) return; if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return; if (e.key === 'r' || e.key === 'R') resetView(); if (e.key === 'p' || e.key === 'P') { presentationMode ? stopPres() : startPres() } if (e.key === 'Escape') { document.getElementById('hex-panel').classList.remove('open'); if (presentationMode) stopPres() } }) }

// ═══ PRESENTATION ═══
function initPresentation() {
    document.getElementById('pres-play').addEventListener('click', () => { if (!presTimeline) return; presTimeline.paused() ? (presTimeline.play(), document.getElementById('pres-play').textContent = '⏸') : (presTimeline.pause(), document.getElementById('pres-play').textContent = '▶') });
    document.getElementById('pres-exit').addEventListener('click', stopPres);
    document.getElementById('pres-speed').addEventListener('change', e => { if (presTimeline) presTimeline.timeScale(+e.target.value) });
}
function startPres() { if (!diskGroup || !camera) return; presentationMode = true; document.getElementById('presentation-controls').classList.remove('hidden'); document.getElementById('pres-play').textContent = '⏸'; resetView(); setTimeout(() => { if (diskGroup) { presTimeline = mkPresTL(); presTimeline.play() } }, 600) }
function stopPres() { presentationMode = false; document.getElementById('presentation-controls').classList.add('hidden'); if (presTimeline) { presTimeline.kill(); presTimeline = null } resetView() }
function mkPresTL() {
    const tl = G.timeline({ paused: true, onUpdate: () => { document.getElementById('pres-progress-bar').style.width = (tl.progress() * 100) + '%' }, onComplete: () => { document.getElementById('pres-play').textContent = '▶' } });
    tl.add('reveal'); tl.set(diskGroup.scale, { x: 0, y: 0, z: 0 }); tl.to(diskGroup.scale, { x: 1, y: 1, z: 1, duration: 2, ease: 'elastic.out(1,.6)' });
    tl.add('explode', '+=.5'); const keys = Object.keys(layerGroups); keys.forEach((k, i) => { const g = layerGroups[k]; if (g) tl.to(g.position, { y: (i - Math.floor(keys.length / 2)) * 5, duration: 1.5, ease: 'power2.out' }, 'explode+=' + (i * .1)) });
    tl.add('zoom', '+=.8'); tl.to(camera.position, { x: 15, y: 10, z: 20, duration: 2, ease: 'power2.inOut' }, 'zoom');
    tl.add('reassemble', '+=2'); keys.forEach(k => { const g = layerGroups[k]; if (g) tl.to(g.position, { y: 0, duration: 1.5, ease: 'power2.inOut' }, 'reassemble+=.1') });
    tl.to(camera.position, { x: 0, y: 70, z: 100, duration: 2, ease: 'power2.inOut' }, 'reassemble');
    tl.to(diskGroup.rotation, { y: Math.PI * 2, duration: 3, ease: 'none' }, 'reassemble+=1');
    return tl;
}

// ═══ RENDER ═══
function animate() {
    animId = requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;
    const dt = clock.getDelta(), el = clock.getElapsedTime();
    controls.update();
    if (iridUniforms) iridUniforms.uTime.value = el;
    if (!presentationMode && diskGroup) diskGroup.rotation.y += dt * .04;
    // LED pulse animation
    if (diskGroup) {
        const led = diskGroup.getObjectByName('usbLED') || diskGroup.getObjectByName('extLED');
        if (led && led.material) led.material.opacity = .5 + .5 * Math.sin(el * 6);
    }
    // Damaged/deleted sector pulse (Sprint 4.2) — reuse _pulseColor to avoid GC
    if (sectorGridMesh && damagedSectorIndices.length > 0 && layerState.sectorGrid?.visible !== false && _pulseColor) {
        const pulse = .4 + .6 * Math.abs(Math.sin(el * 3));
        _pulseColor.setRGB(pulse, pulse * .15, pulse * .15);
        for (let i = 0; i < damagedSectorIndices.length; i++) {
            sectorGridMesh.setColorAt(damagedSectorIndices[i], _pulseColor);
        }
        sectorGridMesh.instanceColor.needsUpdate = true;
    }
    frameCount++;
    if (el - lastFps >= .5) {
        const fps = Math.round(frameCount / (el - lastFps));
        frameCount = 0; lastFps = el;
        const fe = document.getElementById('fps-counter');
        if (fe) { fe.textContent = fps + ' FPS'; fe.style.color = fps >= 55 ? '#0ff4c6' : fps >= 30 ? '#ffaa00' : '#ff4444' }
    }
    renderer.render(scene, camera);
}

function fmtB(b) { if (!b) return '0 B'; const k = 1024, s = ['B', 'KB', 'MB', 'GB']; const i = Math.floor(Math.log(b) / Math.log(k)); return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + s[i] }
