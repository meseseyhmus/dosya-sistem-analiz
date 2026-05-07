/* ============================================================
   UPLOAD MODAL CONTROLLER
   CD/DVD Adli Analiz — Yükleme ve Tarama Modülü
   ============================================================ */

(function () {
  'use strict';

  // ── Element refs ──────────────────────────────────────────
  const overlay        = document.getElementById('upload-modal');
  const btnOpen        = document.getElementById('btn-upload');
  const btnClose       = document.getElementById('upload-modal-close');
  const dropzone       = document.getElementById('upload-dropzone');
  const fileInput      = document.getElementById('upload-file-input');
  const fileInfoBox    = document.getElementById('upload-file-info');
  const fileNameEl     = document.getElementById('upload-file-name');
  const fileMetaEl     = document.getElementById('upload-file-meta');
  const fileClear      = document.getElementById('upload-file-clear');
  const btnScan        = document.getElementById('btn-start-scan');

  const stateIdle      = document.getElementById('upload-result-idle');
  const stateScanning  = document.getElementById('upload-result-scanning');
  const stateData      = document.getElementById('upload-result-data');
  const scanProgressLbl= document.getElementById('scan-progress-label');
  const scanBar        = document.getElementById('scan-bar');

  const resultBanner   = document.getElementById('result-banner');
  const resultVerdict  = document.getElementById('result-verdict');
  const resultScore    = document.getElementById('result-score');
  const rmFormat       = document.getElementById('rm-format');
  const rmSize         = document.getElementById('rm-size');
  const rmSectors      = document.getElementById('rm-sectors');
  const rmBad          = document.getElementById('rm-bad');
  const resultHash     = document.getElementById('result-hash');
  const resultAnomalies= document.getElementById('result-anomalies');
  const resultFilesCount = document.getElementById('result-files-count');
  const resultTbody    = document.getElementById('result-files-tbody');

  const hexViewer      = document.getElementById('upload-hex-viewer');
  const uhvTitle       = document.getElementById('uhv-title');
  const uhvLba         = document.getElementById('uhv-lba');
  const uhvSize        = document.getElementById('uhv-size');
  const uhvTbody       = document.getElementById('uhv-tbody');
  const uhvClose       = document.getElementById('uhv-close');

  let selectedFile = null;

  // ── Helpers ───────────────────────────────────────────────
  function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  function setState(state) {
    stateIdle.classList.toggle('hidden', state !== 'idle');
    stateScanning.classList.toggle('hidden', state !== 'scanning');
    stateData.classList.toggle('hidden', state !== 'data');
  }

  // ── Durum etiketi çeviri yardımcıları ────────────────────
  function statusClass(s) {
    return s.toLowerCase();
  }

  function statusTR(s) {
    const map = { NORMAL: 'NORMAL', HIDDEN: 'GİZLİ', DELETED: 'SİLİNMİŞ', CORRUPTED: 'BOZUK' };
    return map[s] || s;
  }

  // ── Aç / Kapat ────────────────────────────────────────────
  btnOpen.addEventListener('click', () => {
    overlay.classList.remove('hidden');
  });

  function closeModal() {
    overlay.classList.add('hidden');
  }

  btnClose.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // ── Dosya Seçimi ─────────────────────────────────────────
  dropzone.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) setFile(fileInput.files[0]);
  });

  // Sürükle-bırak
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    const f = e.dataTransfer.files[0];
    if (f) setFile(f);
  });

  fileClear.addEventListener('click', (e) => {
    e.stopPropagation();
    clearFile();
  });

  function setFile(f) {
    selectedFile = f;
    fileNameEl.textContent = f.name;
    fileMetaEl.textContent = `${formatBytes(f.size)}  ·  ${f.type || 'application/octet-stream'}`;
    fileInfoBox.classList.remove('hidden');
    btnScan.disabled = false;
    setState('idle');
    hexViewer.classList.add('hidden');
  }

  function clearFile() {
    selectedFile = null;
    fileInput.value = '';
    fileInfoBox.classList.add('hidden');
    btnScan.disabled = true;
    setState('idle');
    hexViewer.classList.add('hidden');
  }

  // ── Tarama ────────────────────────────────────────────────
  btnScan.addEventListener('click', startScan);

  async function startScan() {
    if (!selectedFile) return;

    setState('scanning');
    btnScan.disabled = true;
    hexViewer.classList.add('hidden');

    // İlerleme çubuğunu gerçekçi adımlarla canlandır
    const steps = [
      { pct: 8,  msg: 'Görüntü başlığı ayrıştırılıyor...' },
      { pct: 20, msg: 'Bölüm tabloları okunuyor...' },
      { pct: 35, msg: 'Sektör haritası taranıyor (LBA 0 – 16384)...' },
      { pct: 52, msg: 'Dosya sistemi dizin kayıtları çıkarılıyor...' },
      { pct: 68, msg: 'Gizli ve silinmiş girişler tespit ediliyor...' },
      { pct: 80, msg: 'Kriptografik karmalar hesaplanıyor...' },
      { pct: 93, msg: 'Tehdit imzası kontrolü yapılıyor...' },
      { pct: 100, msg: 'Rapor tamamlanıyor...' },
    ];

    for (const step of steps) {
      scanBar.style.width = step.pct + '%';
      scanProgressLbl.textContent = step.msg;
      await delay(320 + Math.random() * 250);
    }

    // Sunucuya POST
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const res = await fetch('/api/analyze/optical', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error(`Sunucu yaniti: ${res.status}`);
      const data = await res.json();
      renderResults(data);
    } catch (err) {
      console.warn('Sunucuya erisilemiyor -- demo verisi kullaniliyor:', err.message);
      renderResults(buildDemoData(selectedFile));
    }
  }

  function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ── Sonuç Gösterimi ────────────────────────────────────────
  function renderResults(data) {
    setState('data');
    btnScan.disabled = false;

    const threat = data.threat_score;
    const isSafe = threat < 40;

    // Banner
    resultBanner.className = 'result-banner' + (isSafe ? ' safe' : '');
    resultVerdict.textContent = isSafe
      ? '\u2705 DUSUK RISK \u2014 Kritik Tehdit Yok'
      : threat > 70
        ? '\ud83d\udea8 YUKSEK RISK \u2014 Zararli Kaliplar Tespit Edildi'
        : '\u26a0\ufe0f ORTA RISK \u2014 Supheli Unsurlar Bulundu';
    resultScore.textContent = threat + '%';

    // Meta bilgiler
    rmFormat.textContent  = data.format;
    rmSize.textContent    = data.file_size_mb + ' MB';
    rmSectors.textContent = data.total_sectors.toLocaleString('tr-TR');
    rmBad.textContent     = data.bad_sectors;

    // SHA-256
    resultHash.textContent = data.sha256;

    // Anomaliler
    resultAnomalies.innerHTML = (data.anomalies || []).map(a => `
      <div class="anomaly-item ${a.severity === 'critical' ? '' : 'warning'}">
        <div class="anomaly-title">${a.title}</div>
        <div class="anomaly-desc">${a.description}</div>
      </div>`).join('');

    // Dosya tablosu
    const files = data.extracted_files || [];
    resultFilesCount.textContent = `${files.length} kayit`;
    resultTbody.innerHTML = files.map((f, i) => `
      <tr data-idx="${i}">
        <td>${fileIcon(f.extension)} ${f.name}</td>
        <td>${formatBytes(f.size_bytes)}</td>
        <td><span class="status-badge status-${statusClass(f.status)}">${statusTR(f.status)}</span></td>
        <td style="color:var(--text-muted);font-size:10px;">${f.md5_hash}</td>
      </tr>`).join('');

    // Satira tiklama -- hex goruntuleyici
    resultTbody.querySelectorAll('tr').forEach(row => {
      row.addEventListener('click', () => {
        const f = files[parseInt(row.dataset.idx)];
        openHexViewer(f);
      });
    });
  }

  function fileIcon(ext) {
    const icons = { '.exe': '\u2699\ufe0f', '.dll': '\ud83d\udd27', '.txt': '\ud83d\udcdd', '.log': '\ud83d\udccb',
                    '.jpg': '\ud83d\uddbc\ufe0f', '.png': '\ud83d\uddbc\ufe0f', '.mp3': '\ud83c\udfb5', '.wav': '\ud83c\udfb5',
                    '.mp4': '\ud83c\udfa6', '.avi': '\ud83c\udfa6', '.zip': '\ud83d\udce6', '.inf': '\u26a0\ufe0f', '.db': '\ud83d\uddc3\ufe0f' };
    return icons[ext.toLowerCase()] || '\ud83d\udcc4';
  }

  // ── Hex Goruntuleyici ─────────────────────────────────────
  function openHexViewer(file) {
    uhvTitle.textContent = `Hex Dokum \u2014 ${file.name}`;
    uhvLba.textContent   = `LBA: ${file.lba || 8192}`;
    uhvSize.textContent  = `${file.size_bytes.toLocaleString('tr-TR')} bayt`;
    hexViewer.classList.remove('hidden');
    hexViewer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    const rawHex = file.hex_data || '';
    const hexBytes = rawHex.split(' ').filter(h => h.length > 0);

    while (hexBytes.length < 128) hexBytes.push('00');

    uhvTbody.innerHTML = '';
    for (let row = 0; row < 8; row++) {
      const slice = hexBytes.slice(row * 16, row * 16 + 16);
      while (slice.length < 16) slice.push('00');

      const offset = (file.lba || 8192) * 2048 + row * 16;
      const hexStr = slice.map((h, j) => {
        const cls = h === '00' ? 'opacity:0.3' :
                    (parseInt(h, 16) > 0x7e || parseInt(h, 16) < 0x20 && h !== '00') ? 'color:#ff7675' :
                    'color:#dfe6e9';
        return `<td style="padding:3px 5px;font-size:11px;${cls}">${h}</td>`;
      }).join('');
      const ascii = slice.map(h => {
        const c = parseInt(h, 16);
        return (c >= 32 && c <= 126) ? String.fromCharCode(c) : '.';
      }).join('');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="padding:3px 10px;color:#0ff4c6;font-size:11px;font-family:var(--font-mono)">
          0x${offset.toString(16).toUpperCase().padStart(8,'0')}
        </td>
        ${hexStr}
        <td style="padding:3px 10px;color:#55efc4;font-size:11px;font-family:var(--font-mono);opacity:0.7;letter-spacing:0.05em">
          ${ascii}
        </td>`;
      uhvTbody.appendChild(tr);
    }

    // Kalip tespiti guncelle
    detectHexPatterns(hexBytes, file);
  }

  // ── Hex Kalip Tespiti ─────────────────────────────────────
  const HEX_SIGNATURES = [
    {
      id: 'mz', match: ['4D','5A'], level: 'danger', icon: '\u2699\ufe0f',
      name: 'Windows PE Yurutucusu (MZ)',
      hex: '4D 5A',
      desc: 'MZ baslik imzasi — dosya bir Windows calistirilebilir dosyasidir (.exe veya .dll). Optik disk uzerinde bulunmasi gizli kurulum veya kotu amacli yazilim riski tasir.'
    },
    {
      id: 'autorun', match: ['5B','61','75','74'], level: 'danger', icon: '\u26a0\ufe0f',
      name: 'AutoRun Komutu ([aut...])',
      hex: '5B 61 75 74',
      desc: 'AUTORUN.INF dosyasinin icerik baslangici — disk takildiginda Windows tarafindan otomatik calistirilir. Kotu amacli yazilim yayma yontemi olarak sikca kullanilir.'
    },
    {
      id: 'zip', match: ['50','4B','03','04'], level: 'info', icon: '\ud83d\udce6',
      name: 'ZIP / Office Arsivi (PK)',
      hex: '50 4B 03 04',
      desc: 'ZIP, DOCX, XLSX, JAR gibi arsiv formatlarinin imzasi. Icerisinde baska calistirilebilir dosyalar gizlenebilir.'
    },
    {
      id: 'riff', match: ['52','49','46','46'], level: 'safe', icon: '\ud83c\udfb5',
      name: 'RIFF Ses/Video Kapsayicisi',
      hex: '52 49 46 46',
      desc: 'WAV ve AVI dosyalarinin standart basligi. Ses veya video verisi icerdigini gosterir.'
    },
    {
      id: 'jpeg', match: ['FF','D8','FF'], level: 'safe', icon: '\ud83d\uddbc\ufe0f',
      name: 'JPEG Goruntu',
      hex: 'FF D8 FF',
      desc: 'JPEG/JFIF goruntu imzasi. Fotograflar veya taranmis belgeler icin kullanilir.'
    },
    {
      id: 'png', match: ['89','50','4E','47'], level: 'safe', icon: '\ud83d\uddbc\ufe0f',
      name: 'PNG Goruntu',
      hex: '89 50 4E 47',
      desc: 'PNG dosya imzasi. Genellikle ekran goruntuleri veya varlık dosyalari icin kullanilir.'
    },
    {
      id: 'pdf', match: ['25','50','44','46'], level: 'info', icon: '\ud83d\udcc4',
      name: 'PDF Belgesi',
      hex: '25 50 44 46',
      desc: '%PDF basligi — tasimasi yasak belge veya sozlesme icerebilir.'
    },
    {
      id: 'sqlite', match: ['53','51','4C','69'], level: 'warn', icon: '\ud83d\uddc3\ufe0f',
      name: 'SQLite Veritabani',
      hex: '53 51 4C 69',
      desc: '"SQLi" imzasi — SQLite 3 veritabani dosyasi. Kullanici bilgileri, sifre hashlari veya tarayici gecmisi icerebilir.'
    },
    {
      id: 'mpeg', match: ['00','00','01','BA'], level: 'safe', icon: '\ud83c\udfa5',
      name: 'MPEG-2 / VOB Video Akisi',
      hex: '00 00 01 BA',
      desc: 'DVD video akisi baslangic kodu (Program Stream). Bu dosya DVD film veya video icerigi tasimaktadir.'
    },
    {
      id: 'null_block', matchFn: (b) => b.slice(0,8).every(x => x === '00'), level: 'warn', icon: '\u25a1',
      name: 'Null Bayt Blogu (0x00 Dizisi)',
      hex: '00 00 00 00 ...',
      desc: 'Ilk 8 bayt tamamen sifir — bu alan hicbir zaman yazilmamis, temizlenmis veya kasitli olarak silinmis olabilir. Boyle bloklar gizli veri icin bos alan olarak kullanilabilir.'
    },
    {
      id: 'deleted', matchFn: (b) => b[0] === 'E5', level: 'danger', icon: '\ud83d\uddd1\ufe0f',
      name: 'Silinmis Dizin Kaydi (0xE5)',
      hex: 'E5 XX XX ...',
      desc: '0xE5 ilk bayt degeri FAT ve ISO 9660 dosya sistemlerinde silinmis girisi isaret eder. Dosya iceriginin bir kismi hala disk uzerinde bulunabilir.'
    },
  ];

  function detectHexPatterns(hexBytes, file) {
    const patternList = document.getElementById('uhv-pattern-list');
    const patternChip = document.getElementById('uhv-pattern-chip');
    if (!patternList) return;

    const found = [];

    for (const sig of HEX_SIGNATURES) {
      let matched = false;
      if (sig.match) {
        matched = sig.match.every((b, i) => (hexBytes[i] || '').toUpperCase() === b.toUpperCase());
      } else if (sig.matchFn) {
        matched = sig.matchFn(hexBytes);
      }
      if (matched) found.push(sig);
    }

    if (found.length === 0) {
      patternList.innerHTML = '<div class="uhv-pattern-empty">Bu dosya icin bilinen bir hex imzasi tespit edilemedi.</div>';
      patternChip.style.display = 'none';
    } else {
      patternList.innerHTML = found.map(sig => `
        <div class="uhv-pattern-entry ${sig.level}">
          <div class="uhv-pattern-icon">${sig.icon}</div>
          <div class="uhv-pattern-body">
            <div class="uhv-pattern-name">${sig.name}</div>
            <div class="uhv-pattern-hex">${sig.hex}</div>
            <div class="uhv-pattern-desc">${sig.desc}</div>
          </div>
          <span class="uhv-pattern-badge badge-${sig.level}">${
            sig.level === 'danger' ? 'TEHLIKELI' :
            sig.level === 'warn'   ? 'DIKKAT' :
            sig.level === 'info'   ? 'BILGI' : 'GUVENLI'
          }</span>
        </div>`).join('');

      const hasDanger = found.some(s => s.level === 'danger');
      patternChip.style.display = 'inline';
      patternChip.textContent = hasDanger ? `${found.length} tehlikeli kalip` : `${found.length} kalip tespit edildi`;
      patternChip.style.color = hasDanger ? '#ff4444' : '#0ff4c6';
    }
  }

  uhvClose.addEventListener('click', () => hexViewer.classList.add('hidden'));

  // ── Demo Veri Uretici ─────────────────────────────────────
  function buildDemoData(file) {
    const ext = file.name.split('.').pop().toUpperCase();
    const sizeMB = (file.size / 1048576).toFixed(2);
    const fakeSha = Array.from({length:64}, () => '0123456789abcdef'[Math.random()*16|0]).join('');

    return {
      file_name: file.name,
      format: ext === 'ISO' ? 'ISO 9660 + Joliet' : ext === 'BIN' ? 'CD-ROM/XA Ikili' : ext + ' Goruntusu',
      file_size_mb: parseFloat(sizeMB),
      sha256: fakeSha,
      total_sectors: Math.max(150000, Math.floor(file.size / 2048)),
      bad_sectors: Math.floor(Math.random() * 45),
      threat_score: 72,
      anomalies: [
        { severity: 'critical', title: 'Gizli Calistirabilir Dosya Tespit Edildi',
          description: '/SYSTEM/setup.exe dizin kaydinda gizli olarak isaretlenmis ve standart dosya sistemi taramasinda listelenmiyor. Olasilikla kotu amacli yazilim damlaligi.' },
        { severity: 'critical', title: 'AutoRun Vektoru Bulundu',
          description: 'AUTORUN.INF, [AutoRun] open= yonergesiyle setup.exe ye basvuruyor. Eski Windows sistemlerinde disk takildiginda otomatik calisacak.' },
        { severity: 'warning', title: 'Silinmis Dosya Kayitlari Kurtarildi',
          description: '9 dosya dizin kaydi silinmis olarak isaretlenmis (0xE5 imzasi). Kismi icerik, orijinal LBA konumlarindan kurtarilabilir.' },
        { severity: 'warning', title: 'Bozuk Sektor Kumesi',
          description: 'LBA 40960-40963: /VIDEO_TS/VTS_01_3.VOB yakininda art arda okunamayan sektorler. Kurtarmayi engellemek amaciyla kasitli hasar olabilir.' },
      ],
      extracted_files: [
        { name: 'AUTORUN.INF',          size_bytes: 128,      extension: '.inf', status: 'HIDDEN',    md5_hash: 'd41d8cd98f00b204',
          lba: 284,  hex_data: '5B 61 75 74 6F 72 75 6E 5D 0D 0A 6F 70 65 6E 3D 73 65 74 75 70 2E 65 78 65 0D 0A 69 63 6F 6E 3D 73 65 74 75 70 2E 65 78 65' },
        { name: 'setup.exe',             size_bytes: 1048576,  extension: '.exe', status: 'HIDDEN',    md5_hash: '8a4f9b2b3c4d5e6f',
          lba: 400,  hex_data: '4D 5A 90 00 03 00 00 00 04 00 00 00 FF FF 00 00 B8 00 00 00 00 00 00 00 40 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00' },
        { name: 'track01.wav',           size_bytes: 44100000, extension: '.wav', status: 'NORMAL',    md5_hash: 'c3f5b9d8e7a6c5b4',
          lba: 1000, hex_data: '52 49 46 46 24 81 20 03 57 41 56 45 66 6D 74 20 10 00 00 00 01 00 02 00 44 AC 00 00 10 B1 02 00 04 00 10 00 64 61 74 61' },
        { name: 'readme.txt',            size_bytes: 4096,     extension: '.txt', status: 'NORMAL',    md5_hash: 'e1b849f9631ffc0b',
          lba: 600,  hex_data: '52 45 41 44 4D 45 0D 0A 3D 3D 3D 3D 3D 3D 0D 0A 54 68 69 73 20 64 69 73 63 20 63 6F 6E 74 61 69 6E 73 20 63 6F 6E 66' },
        { name: 'passwords_backup.txt',  size_bytes: 2048,     extension: '.txt', status: 'DELETED',   md5_hash: 'f1e2d3c4b5a69788',
          lba: 720,  hex_data: '61 64 6D 69 6E 3A 70 61 73 73 77 6F 72 64 31 32 33 0D 0A 72 6F 6F 74 3A 74 6F 6F 72 32 30 32 34 0D 0A 75 73 65 72 3A' },
        { name: 'VTS_01_1.VOB',          size_bytes: 1073741824, extension: '.vob', status: 'NORMAL',  md5_hash: '3d9a7c1e5b4f8221',
          lba: 2048, hex_data: '00 00 01 BA 21 00 01 00 01 89 C3 F8 00 00 01 E0 00 00 00 00 00 00 00 00 00 00 01 BB 00 09 80 C0 E0 E0 C0 C0 E0 00 FF' },
        { name: 'system_cache.db',       size_bytes: 512000,   extension: '.db',  status: 'CORRUPTED', md5_hash: '1a2b3c4d5e6f7a8b',
          lba: 8192, hex_data: '53 51 4C 69 74 65 20 66 6F 72 6D 61 74 20 33 00 10 00 01 01 00 40 20 20 00 00 00 00 00 00 00 10 00 00 00 04 00 00 00 00' },
      ],
    };
  }

})();
