/* ============================================================
   OPTICAL MEDIA FORENSIC VISUALIZER v2
   Realistic CD/DVD 3D model + File Tree + Analysis
   ============================================================ */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const gsapLib = window.gsap;

// ─── GLOBALS ──────────────────────────────────────────────
let scene, camera, renderer, controls;
let diskGroup;
const layerGroups = {};
let raycaster, mouse;
let diskModelData = null, sectorsData = null, fsData = null;
const hexDataCache = {};
let clock, selectedSectorId = null, hoveredInstanceId = -1;
let sectorGridMesh = null;
let presentationMode = false, presentationTimeline = null;
let frameCount = 0, lastFpsUpdate = 0;
let iridescenceUniforms = null;

const LAYER_NAMES = ['leadIn', 'session', 'track', 'fileSystem', 'sectorGrid'];
const layerState = {};
LAYER_NAMES.forEach(n => { layerState[n] = { visible: true, opacity: 1.0 }; });

// ─── LOADING ──────────────────────────────────────────────
const loadingScreen = document.getElementById('loading-screen');
const loaderProgress = document.querySelector('.loader-progress');
const loaderStatus = document.querySelector('.loader-status');
function updateLoading(pct, msg) {
    loaderProgress.style.width = pct + '%';
    loaderStatus.textContent = msg;
}

// ─── INIT ─────────────────────────────────────────────────
async function init() {
    try {
        updateLoading(5, 'Loading forensic data...');
        await loadAllData();
        updateLoading(25, 'Creating 3D scene...');
        initScene();
        updateLoading(45, 'Building realistic disk model...');
        buildDiskModel();
        updateLoading(65, 'Building file tree...');
        buildFileTree();
        buildAnalysis();
        updateLoading(80, 'Setting up interactions...');
        initInteraction();
        initPanelControls();
        initTabSystem();
        initKeyboard();
        updateLoading(92, 'Initializing presentation engine...');
        initPresentation();
        updateLoading(100, 'Ready');
        setTimeout(() => {
            loadingScreen.classList.add('hidden');
            animateEntrance();
        }, 500);
        animate();
    } catch (err) {
        console.error('Init error:', err);
        loaderStatus.textContent = 'Error: ' + err.message;
    }
}

// ─── DATA ─────────────────────────────────────────────────
async function loadAllData() {
    try {
        const [dm, sec, fs] = await Promise.all([
            fetch('/api/disk-model').then(r => r.json()),
            fetch('/api/sectors').then(r => r.json()),
            fetch('/api/filesystem').then(r => r.json()),
        ]);
        diskModelData = dm; sectorsData = sec; fsData = fs;
    } catch (e) {
        console.warn('Data fallback:', e);
        diskModelData = { diskType: 'DVD-R', capacity: '4.7GB', layers: {} };
        sectorsData = { sectors: [] };
        fsData = { root: { name: '/', type: 'directory', children: [] } };
    }
}

async function loadHexData(sectorId) {
    if (hexDataCache[sectorId]) return hexDataCache[sectorId];
    try {
        const r = await fetch(`/api/hex/${sectorId}`);
        if (!r.ok) return null;
        const data = await r.json();
        hexDataCache[sectorId] = data;
        return data;
    } catch { return null; }
}

// ─── SCENE ────────────────────────────────────────────────
function initScene() {
    const container = document.getElementById('canvas-container');
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060610, 0.003);

    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 70, 100);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x060610, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    container.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 25;
    controls.maxDistance = 220;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.target.set(0, 0, 0);

    // Lights
    scene.add(new THREE.AmbientLight(0x303050, 0.4));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(8, 15, 10);
    scene.add(dirLight);
    const dirLight2 = new THREE.DirectionalLight(0x8888ff, 0.3);
    dirLight2.position.set(-10, 8, -5);
    scene.add(dirLight2);

    const spotLight = new THREE.SpotLight(0x0ff4c6, 0.6, 150, 0.4, 0.5);
    spotLight.position.set(0, 30, 0);
    spotLight.target.position.set(0, 0, 0);
    scene.add(spotLight);
    scene.add(spotLight.target);

    const pointLight = new THREE.PointLight(0xff6b9d, 0.3, 80);
    pointLight.position.set(40, 10, -30);
    scene.add(pointLight);

    createStarField();
    createGridFloor();

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2(-999, -999);
    clock = new THREE.Clock();
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function createStarField() {
    const count = 3000;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 800;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 800;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 800;
        const c = 0.3 + Math.random() * 0.7;
        cols[i * 3] = c; cols[i * 3 + 1] = c; cols[i * 3 + 2] = c + Math.random() * 0.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, transparent: true, opacity: 0.5, vertexColors: true })));
}

function createGridFloor() {
    const gridGeo = new THREE.PlaneGeometry(300, 300, 50, 50);
    const gridMat = new THREE.MeshBasicMaterial({ color: 0x0a0a18, transparent: true, opacity: 0.3, wireframe: true });
    const grid = new THREE.Mesh(gridGeo, gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -15;
    scene.add(grid);
}

// ─── REALISTIC DISK MODEL ─────────────────────────────────
function buildDiskModel() {
    diskGroup = new THREE.Group();
    diskGroup.name = 'DiskAssembly';
    scene.add(diskGroup);

    buildRealisticDiskBody();
    buildLeadInLayer();
    buildSessionLayer();
    buildTrackLayer();
    buildFileSystemLayer();
    buildSectorGrid();
}

function buildRealisticDiskBody() {
    // Main disc — iridescent/holographic CD/DVD surface
    const discRadius = 55;
    const holeRadius = 7.5;
    const thickness = 0.6;

    // Polycarbonate substrate (bottom)
    const subGeo = new THREE.CylinderGeometry(discRadius, discRadius, thickness, 128);
    const subMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a1a2e,
        metalness: 0.1,
        roughness: 0.6,
        transparent: true,
        opacity: 0.5,
    });
    const substrate = new THREE.Mesh(subGeo, subMat);
    substrate.position.y = -thickness;
    diskGroup.add(substrate);

    // Reflective data layer — iridescent rainbow surface (the main CD look)
    const iridVert = `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vViewDir = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
    const iridFrag = `
    uniform float uTime;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec3 vViewDir;

    vec3 rainbow(float t) {
      return vec3(
        0.5 + 0.5 * sin(6.2832 * t + 0.0),
        0.5 + 0.5 * sin(6.2832 * t + 2.094),
        0.5 + 0.5 * sin(6.2832 * t + 4.189)
      );
    }

    void main() {
      float dist = length(vWorldPos.xz);
      float angle = atan(vWorldPos.z, vWorldPos.x);

      // Concentric ring pattern (micro-grooves)
      float rings = sin(dist * 8.0) * 0.5 + 0.5;
      rings = pow(rings, 0.3);

      // Fresnel iridescence
      float fresnel = 1.0 - max(dot(vNormal, vViewDir), 0.0);
      fresnel = pow(fresnel, 2.0);

      // Rainbow based on angle + distance + time
      float rainbowT = dist * 0.04 + angle * 0.15 + fresnel * 0.8 + uTime * 0.08;
      vec3 iridColor = rainbow(rainbowT);

      // Metallic base
      vec3 baseColor = vec3(0.12, 0.12, 0.18);

      // Combine: base + rainbow reflection
      vec3 col = mix(baseColor, iridColor, 0.35 + fresnel * 0.5);

      // Groove darkening
      col *= 0.7 + rings * 0.3;

      // Specular highlight
      vec3 lightDir = normalize(vec3(5.0, 15.0, 8.0));
      vec3 halfDir = normalize(lightDir + vViewDir);
      float spec = pow(max(dot(vNormal, halfDir), 0.0), 80.0);
      col += vec3(1.0) * spec * 0.7;

      // Second rainbow scatter
      float scatter = sin(dist * 3.0 + angle * 5.0 + uTime * 0.15) * 0.5 + 0.5;
      col += rainbow(rainbowT + 0.3) * scatter * fresnel * 0.2;

      gl_FragColor = vec4(col, uOpacity);
    }
  `;

    iridescenceUniforms = {
        uTime: { value: 0.0 },
        uOpacity: { value: 0.92 },
    };

    const iridMat = new THREE.ShaderMaterial({
        vertexShader: iridVert,
        fragmentShader: iridFrag,
        uniforms: iridescenceUniforms,
        transparent: true,
        side: THREE.DoubleSide,
    });

    // Create disc with hole using Shape
    const shape = new THREE.Shape();
    shape.absarc(0, 0, discRadius, 0, Math.PI * 2, false);
    const holePath = new THREE.Path();
    holePath.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(holePath);

    const discGeo = new THREE.ShapeGeometry(shape, 128);
    const disc = new THREE.Mesh(discGeo, iridMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0;
    disc.name = 'IridescentSurface';
    diskGroup.add(disc);

    // Edge ring (disc rim)
    const edgeGeo = new THREE.TorusGeometry(discRadius, 0.35, 12, 128);
    const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0x888899, metalness: 0.9, roughness: 0.1 });
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    edge.rotation.x = Math.PI / 2;
    edge.position.y = -thickness / 2;
    diskGroup.add(edge);

    // Center hub ring
    const hubGeo = new THREE.TorusGeometry(holeRadius, 0.5, 16, 64);
    const hubMat = new THREE.MeshPhysicalMaterial({ color: 0xaaaacc, metalness: 0.95, roughness: 0.05, clearcoat: 1.0 });
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.y = 0;
    diskGroup.add(hub);

    // Label area (opaque, printed top)
    const labelGeo = new THREE.RingGeometry(holeRadius + 1, 20, 64, 1);
    const labelMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.0,
        roughness: 0.8,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
    });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.rotation.x = -Math.PI / 2;
    label.position.y = 0.02;
    diskGroup.add(label);

    // Concentric track rings (visual detail)
    for (let i = 0; i < 8; i++) {
        const r = 12 + i * 5.5;
        const ringGeo = new THREE.TorusGeometry(r, 0.03, 4, 128);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x0ff4c6, transparent: true, opacity: 0.06 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.01;
        diskGroup.add(ring);
    }
}

function buildLeadInLayer() {
    const group = new THREE.Group();
    group.name = 'LeadInLayer';

    const geo = new THREE.RingGeometry(8, 12, 128, 4);
    const mat = new THREE.MeshPhysicalMaterial({
        color: 0x0ff4c6, metalness: 0.5, roughness: 0.3,
        transparent: true, opacity: 0.55,
        emissive: 0x0ff4c6, emissiveIntensity: 0.2,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.08;
    group.add(mesh);

    // Pulsing glow ring
    const glowGeo = new THREE.RingGeometry(7.5, 12.5, 128, 1);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x0ff4c6, transparent: true, opacity: 0.06, side: THREE.DoubleSide });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.07;
    group.add(glow);

    layerGroups.leadIn = group;
    diskGroup.add(group);
}

function buildSessionLayer() {
    const group = new THREE.Group();
    group.name = 'SessionLayer';

    const sessions = [
        { innerR: 12, outerR: 35, color: 0x6c5ce7, label: 'Session 1' },
        { innerR: 35, outerR: 53, color: 0x00b894, label: 'Session 2' }
    ];

    sessions.forEach((s, i) => {
        const geo = new THREE.RingGeometry(s.innerR, s.outerR, 128, 3);
        const mat = new THREE.MeshPhysicalMaterial({
            color: s.color, metalness: 0.4, roughness: 0.5,
            transparent: true, opacity: 0.28,
            emissive: s.color, emissiveIntensity: 0.06,
            side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.12 + i * 0.01;
        mesh.userData = { layerType: 'session', sessionId: i, label: s.label };
        group.add(mesh);
    });

    layerGroups.session = group;
    diskGroup.add(group);
}

function buildTrackLayer() {
    const group = new THREE.Group();
    group.name = 'TrackLayer';

    const points = [];
    const totalTurns = 600;
    const samples = 20;
    for (let i = 0; i < totalTurns * samples; i++) {
        const t = i / (totalTurns * samples);
        const angle = t * totalTurns * Math.PI * 2;
        const radius = 12 + t * 41;
        points.push(new THREE.Vector3(Math.cos(angle) * radius, 0.18, Math.sin(angle) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0xfdcb6e, transparent: true, opacity: 0.18 });
    group.add(new THREE.Line(geo, mat));

    layerGroups.track = group;
    diskGroup.add(group);
}

function buildFileSystemLayer() {
    const group = new THREE.Group();
    group.name = 'FileSystemLayer';

    const blockGeo = new THREE.BoxGeometry(1.6, 0.6, 1.1);
    const typeColors = { video: 0xe17055, audio: 0x6c5ce7, data: 0x0984e3, image: 0x00b894 };

    if (fsData?.root?.children) {
        let idx = 0;
        fsData.root.children.forEach((dir, di) => {
            if (!dir.children) return;
            dir.children.forEach(file => {
                const angle = (idx / 25) * Math.PI * 2 + di * 0.6;
                const radius = 16 + (idx % 7) * 5;
                const color = typeColors[file.fileType] || 0x636e72;
                const mat = new THREE.MeshPhysicalMaterial({
                    color, metalness: 0.3, roughness: 0.5,
                    transparent: true, opacity: 0.7,
                    emissive: color, emissiveIntensity: 0.08,
                });
                const mesh = new THREE.Mesh(blockGeo, mat);
                mesh.position.set(Math.cos(angle) * radius, 0.5, Math.sin(angle) * radius);
                mesh.rotation.y = angle;
                mesh.userData = { layerType: 'fileSystem', fileName: file.name, filePath: `/${dir.name}/${file.name}`, fileType: file.fileType, lba: file.lba, size: file.size };
                group.add(mesh);
                idx++;
            });
        });
    }

    layerGroups.fileSystem = group;
    diskGroup.add(group);
}

function buildSectorGrid() {
    const group = new THREE.Group();
    group.name = 'SectorGrid';

    const rDiv = 28, aDiv = 56;
    const innerR = 12, outerR = 53;
    const total = rDiv * aDiv;

    const statusColors = {
        read: new THREE.Color(0x00ff88), damaged: new THREE.Color(0xff4444),
        partial: new THREE.Color(0xffaa00), empty: new THREE.Color(0x181828),
        system: new THREE.Color(0x4dabf7),
    };

    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.18, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(geo, mat, total);
    inst.name = 'SectorGridInstanced';

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const sectorMap = new Map();
    sectorsData?.sectors?.forEach(s => sectorMap.set(s.id % total, s));

    for (let r = 0; r < rDiv; r++) {
        for (let a = 0; a < aDiv; a++) {
            const idx = r * aDiv + a;
            const t = r / rDiv;
            const angle = (a / aDiv) * Math.PI * 2;
            const radius = innerR + t * (outerR - innerR);
            const cw = ((outerR - innerR) / rDiv) * 0.82;
            const ch = (2 * Math.PI * radius / aDiv) * 0.82;
            dummy.position.set(Math.cos(angle) * radius, 0.32, Math.sin(angle) * radius);
            dummy.rotation.set(-Math.PI / 2, 0, -angle + Math.PI / 2);
            dummy.scale.set(cw, ch, 1);
            dummy.updateMatrix();
            inst.setMatrixAt(idx, dummy.matrix);

            const si = sectorMap.get(idx);
            if (si) { color.copy(statusColors[si.status] || statusColors.empty); }
            else {
                const rnd = Math.random();
                if (rnd < 0.65) color.copy(statusColors.read);
                else if (rnd < 0.72) color.copy(statusColors.damaged);
                else if (rnd < 0.80) color.copy(statusColors.partial);
                else if (rnd < 0.87) color.copy(statusColors.system);
                else color.copy(statusColors.empty);
            }
            inst.setColorAt(idx, color);
        }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.userData = { type: 'sectorGrid', rDiv, aDiv, innerR, outerR };
    sectorGridMesh = inst;
    group.add(inst);
    layerGroups.sectorGrid = group;
    diskGroup.add(group);
}

// ─── FILE TREE ────────────────────────────────────────────
function buildFileTree() {
    const container = document.getElementById('filetree-container');
    const statsEl = document.getElementById('filetree-stats');
    if (!fsData?.root) return;

    let totalFiles = 0, totalDirs = 0, totalSize = 0;
    function countStats(node) {
        if (node.type === 'directory') { totalDirs++; (node.children || []).forEach(countStats); }
        else { totalFiles++; totalSize += node.size || 0; }
    }
    countStats(fsData.root);

    statsEl.innerHTML = `<span>📁 ${totalDirs} dirs</span><span>📄 ${totalFiles} files</span><span>💾 ${formatBytes(totalSize)}</span>`;
    container.innerHTML = '';
    (fsData.root.children || []).forEach(child => container.appendChild(createTreeNode(child, '/')));
}

function createTreeNode(node, parentPath) {
    const el = document.createElement('div');
    el.className = 'tree-node';
    const fullPath = parentPath + node.name + (node.type === 'directory' ? '/' : '');
    const isDir = node.type === 'directory';
    const hasChildren = isDir && node.children && node.children.length > 0;

    const header = document.createElement('div');
    header.className = 'tree-node-header';

    // Toggle arrow
    const toggle = document.createElement('span');
    toggle.className = 'tree-toggle' + (hasChildren ? '' : ' empty');
    toggle.textContent = hasChildren ? '▶' : '';
    header.appendChild(toggle);

    // Icon
    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    icon.textContent = isDir ? '📁' : getFileIcon(node.fileType);
    header.appendChild(icon);

    // Label
    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = node.name;
    header.appendChild(label);

    // File type badge
    if (!isDir && node.fileType) {
        const badge = document.createElement('span');
        badge.className = 'tree-type-badge ' + node.fileType;
        badge.textContent = node.fileType;
        header.appendChild(badge);
    }

    // Size
    if (!isDir && node.size) {
        const size = document.createElement('span');
        size.className = 'tree-size';
        size.textContent = formatBytes(node.size);
        header.appendChild(size);
    }

    el.appendChild(header);

    // Children
    if (hasChildren) {
        const childrenEl = document.createElement('div');
        childrenEl.className = 'tree-children collapsed';
        node.children.forEach(child => childrenEl.appendChild(createTreeNode(child, fullPath)));
        el.appendChild(childrenEl);

        header.addEventListener('click', (e) => {
            e.stopPropagation();
            childrenEl.classList.toggle('collapsed');
            toggle.classList.toggle('open');
        });
    }

    // Click on file → show info
    if (!isDir) {
        header.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.tree-node-header.selected').forEach(el => el.classList.remove('selected'));
            header.classList.add('selected');
            showInfoPanel({ fileName: node.name, filePath: fullPath, fileType: node.fileType || 'data', lba: node.lba, size: node.size });
        });
    }

    return el;
}

function getFileIcon(type) {
    const icons = { video: '🎬', audio: '🎵', data: '📄', image: '🖼️' };
    return icons[type] || '📄';
}

// ─── ANALYSIS ─────────────────────────────────────────────
function buildAnalysis() {
    const overviewEl = document.getElementById('analysis-overview');
    const filetypesEl = document.getElementById('analysis-filetypes');
    const sectorsEl = document.getElementById('analysis-sectors');
    const anomaliesEl = document.getElementById('analysis-anomalies');

    // Overview
    overviewEl.innerHTML = `
    <div class="analysis-row"><span class="analysis-label">Disk Type</span><span class="analysis-value">${diskModelData?.diskType || 'DVD-R'}</span></div>
    <div class="analysis-row"><span class="analysis-label">Capacity</span><span class="analysis-value">${diskModelData?.capacity || '4.7GB'}</span></div>
    <div class="analysis-row"><span class="analysis-label">Format</span><span class="analysis-value">${diskModelData?.format || 'ISO 9660'}</span></div>
    <div class="analysis-row"><span class="analysis-label">Sessions</span><span class="analysis-value">${diskModelData?.sessions || 2}</span></div>
    <div class="analysis-row"><span class="analysis-label">Tracks</span><span class="analysis-value">${diskModelData?.tracks || 3}</span></div>
    <div class="analysis-row"><span class="analysis-label">Created</span><span class="analysis-value">${diskModelData?.creationDate ? new Date(diskModelData.creationDate).toLocaleDateString() : 'N/A'}</span></div>
  `;

    // File types
    const typeCount = {};
    let totalFileSize = 0;
    function countTypes(node) {
        if (node.type === 'file') { typeCount[node.fileType || 'data'] = (typeCount[node.fileType || 'data'] || 0) + (node.size || 0); totalFileSize += node.size || 0; }
        (node.children || []).forEach(countTypes);
    }
    if (fsData?.root) countTypes(fsData.root);

    const typeColors = { video: '#e17055', audio: '#6c5ce7', data: '#0984e3', image: '#00b894' };
    let barHtml = '<div class="analysis-bar">';
    let typesHtml = '';
    Object.entries(typeCount).sort((a, b) => b[1] - a[1]).forEach(([type, size]) => {
        const pct = totalFileSize > 0 ? (size / totalFileSize * 100) : 0;
        const color = typeColors[type] || '#636e72';
        barHtml += `<div class="analysis-bar-segment" style="width:${pct}%;background:${color};" title="${type}: ${pct.toFixed(1)}%"></div>`;
        typesHtml += `<div class="analysis-row"><span class="analysis-label"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;"></span>${type}</span><span class="analysis-value">${formatBytes(size)} (${pct.toFixed(1)}%)</span></div>`;
    });
    barHtml += '</div>';
    filetypesEl.innerHTML = barHtml + typesHtml;

    // Sector health
    const sectorStats = { read: 0, damaged: 0, partial: 0, system: 0, empty: 0 };
    const totalSectors = 28 * 56;
    sectorsData?.sectors?.forEach(s => { if (sectorStats[s.status] !== undefined) sectorStats[s.status]++; });
    // Fill remaining
    const mapped = Object.values(sectorStats).reduce((a, b) => a + b, 0);
    sectorStats.read += Math.max(0, Math.floor(totalSectors * 0.65) - sectorStats.read);
    sectorStats.damaged += Math.max(0, Math.floor(totalSectors * 0.07) - sectorStats.damaged);
    sectorStats.partial += Math.max(0, Math.floor(totalSectors * 0.08) - sectorStats.partial);
    sectorStats.system += Math.max(0, Math.floor(totalSectors * 0.07) - sectorStats.system);
    sectorStats.empty = totalSectors - sectorStats.read - sectorStats.damaged - sectorStats.partial - sectorStats.system;

    const sColors = { read: '#00ff88', damaged: '#ff4444', partial: '#ffaa00', system: '#4dabf7', empty: '#333' };
    let sBarHtml = '<div class="analysis-bar">';
    let sHtml = '';
    Object.entries(sectorStats).forEach(([status, count]) => {
        const pct = count / totalSectors * 100;
        sBarHtml += `<div class="analysis-bar-segment" style="width:${pct}%;background:${sColors[status]};"></div>`;
        sHtml += `<div class="analysis-row"><span class="analysis-label"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${sColors[status]};margin-right:6px;"></span>${status}</span><span class="analysis-value">${count} (${pct.toFixed(1)}%)</span></div>`;
    });
    sBarHtml += '</div>';
    sectorsEl.innerHTML = sBarHtml + sHtml;

    // Anomalies
    anomaliesEl.innerHTML = `
    <div class="anomaly-item">
      <div class="anomaly-title">Damaged Sectors Detected</div>
      <div class="anomaly-desc">LBA 4096-4098: Read errors in /VIDEO_TS/VTS_01_3.VOB region. Possible physical damage.</div>
    </div>
    <div class="anomaly-item warning">
      <div class="anomaly-title">Partial Read Sectors</div>
      <div class="anomaly-desc">LBA 40960: Recovery image has partial read sectors — may indicate interrupted write.</div>
    </div>
    <div class="anomaly-item warning">
      <div class="anomaly-title">AutoRun Detected</div>
      <div class="anomaly-desc">/SYSTEM/autorun.inf found — references setup.exe. Potential autorun vector.</div>
    </div>
  `;
}

// ─── TAB SYSTEM ───────────────────────────────────────────
function initTabSystem() {
    document.querySelectorAll('.panel-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
        });
    });
}

// ─── ENTRANCE ─────────────────────────────────────────────
function animateEntrance() {
    diskGroup.scale.set(0, 0, 0);
    diskGroup.rotation.y = Math.PI * 3;
    gsapLib.to(diskGroup.scale, { x: 1, y: 1, z: 1, duration: 2.2, ease: 'elastic.out(1, 0.6)' });
    gsapLib.to(diskGroup.rotation, { y: 0, duration: 2.8, ease: 'power3.out' });
    gsapLib.from(camera.position, { y: 140, z: 180, duration: 2.8, ease: 'power2.out' });
}

// ─── INTERACTION ──────────────────────────────────────────
function initInteraction() {
    const canvas = renderer.domElement;
    canvas.addEventListener('mousemove', e => {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        handleHover(e.clientX, e.clientY);
    });
    canvas.addEventListener('click', () => handleClick());
    canvas.addEventListener('dblclick', () => handleDoubleClick());
}

function handleHover(sx, sy) {
    raycaster.setFromCamera(mouse, camera);
    const tooltip = document.getElementById('tooltip');

    if (layerState.fileSystem.visible) {
        const hits = raycaster.intersectObjects(layerGroups.fileSystem?.children || [], false);
        if (hits.length > 0) {
            const ud = hits[0].object.userData;
            tooltip.textContent = `📁 ${ud.filePath} (${formatBytes(ud.size)})`;
            tooltip.style.left = sx + 16 + 'px'; tooltip.style.top = sy - 10 + 'px';
            tooltip.classList.remove('hidden');
            document.body.style.cursor = 'pointer';
            return;
        }
    }
    if (sectorGridMesh && layerState.sectorGrid.visible) {
        const hits = raycaster.intersectObject(sectorGridMesh, false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
            hoveredInstanceId = hits[0].instanceId;
            const si = getSectorInfo(hoveredInstanceId);
            tooltip.innerHTML = `Sector #${hoveredInstanceId} | LBA: ${si ? si.lba : hoveredInstanceId * 16} | ${si ? si.status.toUpperCase() : 'READ'}`;
            tooltip.style.left = sx + 16 + 'px'; tooltip.style.top = sy - 10 + 'px';
            tooltip.classList.remove('hidden');
            document.body.style.cursor = 'pointer';
            return;
        }
    }
    hoveredInstanceId = -1;
    tooltip.classList.add('hidden');
    document.body.style.cursor = 'default';
}

function handleClick() {
    raycaster.setFromCamera(mouse, camera);
    if (layerState.fileSystem.visible) {
        const hits = raycaster.intersectObjects(layerGroups.fileSystem?.children || [], false);
        if (hits.length > 0) { showInfoPanel(hits[0].object.userData); highlightMesh(hits[0].object); return; }
    }
    if (sectorGridMesh && layerState.sectorGrid.visible) {
        const hits = raycaster.intersectObject(sectorGridMesh, false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
            const id = hits[0].instanceId; selectedSectorId = id;
            const si = getSectorInfo(id); showInfoPanelForSector(id, si); openHexPanel(id, si); return;
        }
    }
}

function handleDoubleClick() {
    raycaster.setFromCamera(mouse, camera);
    for (const ln of LAYER_NAMES) {
        const g = layerGroups[ln]; if (!g) continue;
        if (raycaster.intersectObjects(g.children, true).length > 0) { isolateLayer(ln); return; }
    }
}

function getSectorInfo(id) { return sectorsData?.sectors?.find(s => (s.id % (28 * 56)) === id) || null; }

function highlightMesh(mesh) {
    const orig = mesh.material.emissiveIntensity || 0;
    gsapLib.to(mesh.material, { emissiveIntensity: 0.7, duration: 0.3, yoyo: true, repeat: 3, onComplete: () => { mesh.material.emissiveIntensity = orig; } });
    gsapLib.to(mesh.scale, { x: 1.2, y: 1.6, z: 1.2, duration: 0.3, yoyo: true, repeat: 1, ease: 'back.out(2)' });
}

// ─── PANELS ───────────────────────────────────────────────
function showInfoPanel(d) {
    document.getElementById('info-content').innerHTML = `
    <div class="info-item"><span class="info-label">File</span><span class="info-value">${d.fileName}</span></div>
    <div class="info-item"><span class="info-label">Path</span><span class="info-value">${d.filePath}</span></div>
    <div class="info-item"><span class="info-label">Type</span><span class="info-value">${d.fileType}</span></div>
    <div class="info-item"><span class="info-label">Size</span><span class="info-value">${formatBytes(d.size)}</span></div>
    <div class="info-item"><span class="info-label">LBA</span><span class="info-value">${d.lba}</span></div>`;
}

function showInfoPanelForSector(id, si) {
    const st = si?.status || 'read', lba = si?.lba || id * 16, file = si?.file, type = si?.type || 'data';
    document.getElementById('info-content').innerHTML = `
    <div class="info-item"><span class="info-label">Sector</span><span class="info-value">#${id}</span></div>
    <div class="info-item"><span class="info-label">LBA</span><span class="info-value">${lba}</span></div>
    <div class="info-item"><span class="info-label">Status</span><span class="info-value status-${st}">${st.toUpperCase()}</span></div>
    <div class="info-item"><span class="info-label">Type</span><span class="info-value">${type}</span></div>
    ${file ? `<div class="info-item"><span class="info-label">File</span><span class="info-value">${file}</span></div>` : ''}
    <div class="info-item"><span class="info-label">Size</span><span class="info-value">2048 bytes</span></div>`;
}

async function openHexPanel(instId, si) {
    const knownIds = ['0', '1', '2', '3', '100', '200', '300', '800', '1000', '1200', '1800', '3500'];
    let matchId = si ? String(si.id) : null;
    if (!matchId || !knownIds.includes(matchId)) matchId = knownIds[instId % knownIds.length];
    const data = await loadHexData(matchId);

    document.getElementById('hex-sector-title').textContent = `Sector #${si ? si.id : instId}`;
    const st = data?.status || si?.status || 'read';
    const statusEl = document.getElementById('hex-status');
    statusEl.textContent = `● ${st.toUpperCase()}`;
    statusEl.style.color = { read: '#00ff88', damaged: '#ff4444', partial: '#ffaa00', system: '#4dabf7' }[st] || '#555';
    document.getElementById('hex-size').textContent = `${data?.size || 2048} bytes`;
    document.getElementById('hex-lba').textContent = `LBA: ${data?.lba || si?.lba || instId * 16}`;
    document.getElementById('hex-description').textContent = data?.description || '';
    document.getElementById('hex-file').textContent = data?.file ? `📁 ${data.file}` : '';

    const bytes = (data?.hex || genHex()).split(' ');
    const tbody = document.getElementById('hex-table-body');
    tbody.innerHTML = '';
    for (let row = 0; row < Math.ceil(bytes.length / 16); row++) {
        const tr = document.createElement('tr');
        const off = document.createElement('td'); off.className = 'hex-offset';
        off.textContent = '0x' + (row * 16).toString(16).toUpperCase().padStart(4, '0'); tr.appendChild(off);
        let ascii = '';
        for (let c = 0; c < 16; c++) {
            const td = document.createElement('td');
            const b = bytes[row * 16 + c] || '--'; td.textContent = b; td.className = 'hex-byte';
            if (b === '00') td.classList.add('zero'); if (b === 'FF') td.classList.add('ff');
            tr.appendChild(td);
            const cc = parseInt(b, 16); ascii += (cc >= 32 && cc < 127) ? String.fromCharCode(cc) : '.';
        }
        const asc = document.createElement('td'); asc.className = 'hex-ascii'; asc.textContent = ascii;
        tr.appendChild(asc); tbody.appendChild(tr);
    }
    document.getElementById('hex-panel').classList.add('open');
}

function closeHexPanel() { document.getElementById('hex-panel').classList.remove('open'); }
function genHex() { return Array.from({ length: 96 }, () => Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0')).join(' '); }

// ─── LAYER CONTROLS ──────────────────────────────────────
function initPanelControls() {
    document.querySelectorAll('.layer-toggle').forEach(btn => btn.addEventListener('click', () => { toggleLayer(btn.dataset.layer); btn.classList.toggle('active'); }));
    document.querySelectorAll('.layer-opacity').forEach(s => s.addEventListener('input', () => { setLayerOpacity(s.dataset.layer, s.value / 100); }));
    document.getElementById('btn-isolate-reset').addEventListener('click', showAllLayers);
    document.getElementById('btn-reset').addEventListener('click', resetView);
    document.getElementById('hex-close').addEventListener('click', closeHexPanel);
    document.getElementById('btn-presentation').addEventListener('click', startPresentation);
}

function toggleLayer(n) {
    layerState[n].visible = !layerState[n].visible;
    gsapLib.to(layerState[n], { opacity: layerState[n].visible ? 1 : 0, duration: 0.6, ease: 'power2.inOut', onUpdate: () => updateLayerMats(n) });
}
function setLayerOpacity(n, v) { layerState[n].opacity = v; updateLayerMats(n); }
function updateLayerMats(n) {
    const g = layerGroups[n]; if (!g) return;
    const o = layerState[n].opacity;
    g.traverse(c => {
        if ((c.isMesh || c.isLine) && c.material) { c.material.opacity = c.isInstancedMesh ? o * 0.18 : o; c.material.needsUpdate = true; }
    });
    g.visible = o > 0.01;
}
function isolateLayer(n) {
    LAYER_NAMES.forEach(ln => {
        if (ln !== n && layerState[ln].visible) {
            layerState[ln].visible = false;
            document.querySelector(`.layer-toggle[data-layer="${ln}"]`)?.classList.remove('active');
            gsapLib.to(layerState[ln], { opacity: 0, duration: 0.6, ease: 'power2.inOut', onUpdate: () => updateLayerMats(ln) });
        }
    });
}
function showAllLayers() {
    LAYER_NAMES.forEach(n => {
        layerState[n].visible = true;
        document.querySelector(`.layer-toggle[data-layer="${n}"]`)?.classList.add('active');
        const s = document.querySelector(`.layer-opacity[data-layer="${n}"]`); if (s) s.value = 100;
        gsapLib.to(layerState[n], { opacity: 1, duration: 0.6, ease: 'power2.inOut', onUpdate: () => updateLayerMats(n) });
    });
}
function resetView() {
    gsapLib.to(camera.position, { x: 0, y: 70, z: 100, duration: 1.5, ease: 'power2.inOut' });
    gsapLib.to(controls.target, { x: 0, y: 0, z: 0, duration: 1.5, ease: 'power2.inOut' });
    gsapLib.to(diskGroup.rotation, { x: 0, y: 0, z: 0, duration: 1.2, ease: 'power2.inOut' });
    LAYER_NAMES.forEach(n => { const g = layerGroups[n]; if (g) gsapLib.to(g.position, { x: 0, y: 0, z: 0, duration: 1, ease: 'power2.inOut' }); });
    showAllLayers(); closeHexPanel();
}

// ─── KEYBOARD ─────────────────────────────────────────────
function initKeyboard() {
    document.addEventListener('keydown', e => {
        if (e.key === 'r' || e.key === 'R') resetView();
        if (e.key === 'p' || e.key === 'P') { presentationMode ? stopPresentation() : startPresentation(); }
        if (e.key === 'Escape') { closeHexPanel(); if (presentationMode) stopPresentation(); }
        if (e.key >= '1' && e.key <= '5') { const idx = +e.key - 1; if (LAYER_NAMES[idx]) { toggleLayer(LAYER_NAMES[idx]); document.querySelector(`.layer-toggle[data-layer="${LAYER_NAMES[idx]}"]`)?.classList.toggle('active'); } }
    });
}

// ─── PRESENTATION ─────────────────────────────────────────
function initPresentation() {
    document.getElementById('pres-play').addEventListener('click', () => {
        if (!presentationTimeline) return;
        if (presentationTimeline.paused()) { presentationTimeline.play(); document.getElementById('pres-play').textContent = '⏸'; }
        else { presentationTimeline.pause(); document.getElementById('pres-play').textContent = '▶'; }
    });
    document.getElementById('pres-prev').addEventListener('click', () => {
        if (!presentationTimeline) return;
        const labels = Object.keys(presentationTimeline.labels), t = presentationTimeline.time();
        for (let i = labels.length - 1; i >= 0; i--) { if (presentationTimeline.labels[labels[i]] < t - 0.5) { presentationTimeline.seek(labels[i]); break; } }
    });
    document.getElementById('pres-next').addEventListener('click', () => {
        if (!presentationTimeline) return;
        const labels = Object.keys(presentationTimeline.labels), t = presentationTimeline.time();
        for (let i = 0; i < labels.length; i++) { if (presentationTimeline.labels[labels[i]] > t + 0.1) { presentationTimeline.seek(labels[i]); break; } }
    });
    document.getElementById('pres-exit').addEventListener('click', stopPresentation);
    document.getElementById('pres-speed').addEventListener('change', e => { if (presentationTimeline) presentationTimeline.timeScale(+e.target.value); });
}

function startPresentation() {
    presentationMode = true;
    document.getElementById('presentation-controls').classList.remove('hidden');
    document.getElementById('pres-play').textContent = '⏸';
    document.getElementById('shortcuts-hint').style.display = 'none';
    resetView();
    setTimeout(() => { presentationTimeline = buildPresTimeline(); presentationTimeline.play(); }, 800);
}
function stopPresentation() {
    presentationMode = false;
    document.getElementById('presentation-controls').classList.add('hidden');
    document.getElementById('shortcuts-hint').style.display = '';
    if (presentationTimeline) { presentationTimeline.kill(); presentationTimeline = null; }
    resetView();
}

function buildPresTimeline() {
    const tl = gsapLib.timeline({ paused: true, onUpdate: () => updatePresUI(tl), onComplete: () => { document.getElementById('pres-play').textContent = '▶'; } });
    tl.add('diskReveal');
    tl.set(diskGroup.scale, { x: 0, y: 0, z: 0 });
    tl.to(diskGroup.scale, { x: 1, y: 1, z: 1, duration: 2.2, ease: 'elastic.out(1, 0.6)' });
    tl.from(diskGroup.rotation, { y: Math.PI * 4, duration: 2.5, ease: 'power3.out' }, '<0.2');

    tl.add('layerExplode', '+=0.8');
    const offsets = [10, 5, 0, -5, -10];
    LAYER_NAMES.forEach((n, i) => { const g = layerGroups[n]; if (g) tl.to(g.position, { y: offsets[i], duration: 1.5, ease: 'power2.out' }, 'layerExplode+=' + (i * 0.15)); });

    tl.add('sectorZoom', '+=1');
    tl.to(camera.position, { x: 20, y: 12, z: 22, duration: 2.5, ease: 'power2.inOut' }, 'sectorZoom');
    tl.to(controls.target, { x: 15, y: -10, z: 0, duration: 2.5, ease: 'power2.inOut' }, 'sectorZoom');

    tl.add('dataHighlight', '+=0.5');
    tl.call(() => { openHexPanel(100, sectorsData?.sectors?.[4] || null); });
    tl.to({}, { duration: 3 });

    tl.add('reassemble', '+=0.5');
    tl.call(() => closeHexPanel());
    LAYER_NAMES.forEach(n => { const g = layerGroups[n]; if (g) tl.to(g.position, { y: 0, duration: 2, ease: 'power2.inOut' }, 'reassemble+=0.1'); });
    tl.to(camera.position, { x: 0, y: 70, z: 100, duration: 2.5, ease: 'power2.inOut' }, 'reassemble');
    tl.to(controls.target, { x: 0, y: 0, z: 0, duration: 2.5, ease: 'power2.inOut' }, 'reassemble');
    tl.to(diskGroup.rotation, { y: Math.PI * 2, duration: 4, ease: 'none' }, 'reassemble+=1');
    return tl;
}

function updatePresUI(tl) {
    document.getElementById('pres-progress-bar').style.width = (tl.progress() * 100) + '%';
    const labels = Object.keys(tl.labels), t = tl.time();
    let step = 1; for (let i = 0; i < labels.length; i++) { if (t >= tl.labels[labels[i]]) step = i + 1; }
    document.getElementById('pres-step-label').textContent = `Step ${step}/${labels.length}`;
}

// ─── RENDER LOOP ──────────────────────────────────────────
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsed = clock.getElapsedTime();
    controls.update();

    // Update iridescence shader time
    if (iridescenceUniforms) iridescenceUniforms.uTime.value = elapsed;

    // Idle rotation
    if (!presentationMode && diskGroup) diskGroup.rotation.y += delta * 0.04;

    // Lead-in glow pulse
    if (layerGroups.leadIn?.children[0]?.material?.emissiveIntensity !== undefined) {
        layerGroups.leadIn.children[0].material.emissiveIntensity = 0.2 + Math.sin(elapsed * 2.5) * 0.1;
    }

    // FPS
    frameCount++;
    if (elapsed - lastFpsUpdate >= 0.5) {
        const fps = Math.round(frameCount / (elapsed - lastFpsUpdate));
        frameCount = 0; lastFpsUpdate = elapsed;
        const el = document.getElementById('fps-counter');
        el.textContent = fps + ' FPS';
        el.style.color = fps >= 55 ? '#0ff4c6' : fps >= 30 ? '#ffaa00' : '#ff4444';
    }

    renderer.render(scene, camera);
}

function formatBytes(b) {
    if (!b) return '0 B';
    const k = 1024, s = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(b) / Math.log(k));
    return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + s[i];
}

// ─── BOOT ─────────────────────────────────────────────────
init();
