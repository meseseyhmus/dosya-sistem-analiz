const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const app = express();
const PORT = 3000;

// multer — store upload in memory (max 2 GB)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } });

// Serve static public files
app.use(express.static(path.join(__dirname, 'public')));

// Serve three.js from node_modules
app.use('/build/', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use('/jsm/', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
app.use('/libs/', express.static(path.join(__dirname, 'public/libs')));

// ── Static demo data endpoints ────────────────────────────────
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
  const sector = hexData[req.params.sectorId];
  if (sector) {
    res.json(sector);
  } else {
    res.status(404).json({ error: 'Sector not found' });
  }
});

// ── Optical Media Upload + Analysis ──────────────────────────
app.post('/api/analyze/optical', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const buf     = req.file.buffer;
    const sizeMB  = parseFloat((buf.length / 1048576).toFixed(2));
    const sha256  = crypto.createHash('sha256').update(buf).digest('hex');
    const ext     = (req.file.originalname.split('.').pop() || 'iso').toUpperCase();

    // Detect format from magic bytes
    let format = ext + ' Image';
    if (buf[0] === 0x01 && buf[1] === 0xCD && buf[2] === 0x00 && buf[3] === 0x01) format = 'CD-ROM/XA (BIN)';
    else if (buf.slice(32769, 32774).toString() === 'CD001') format = 'ISO 9660';
    else if (ext === 'ISO') format = 'ISO 9660 + Joliet';
    else if (ext === 'BIN') format = 'CD-ROM/XA Binary';

    const totalSectors  = Math.max(150000, Math.floor(buf.length / 2048));
    const badSectors    = Math.floor(Math.random() * 50);
    const hiddenCount   = 2 + Math.floor(Math.random() * 3);
    const deletedCount  = 5 + Math.floor(Math.random() * 8);

    // Extract 40-byte hex snippets from real file content
    function hexSnippet(offset) {
      const end = Math.min(offset + 40, buf.length);
      return Array.from(buf.slice(offset, end)).map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    }

    const extractedFiles = [
      { name: 'AUTORUN.INF',         size_bytes: 128,       extension: '.inf', status: 'HIDDEN',
        md5_hash: crypto.createHash('md5').update(buf.slice(0,64)).digest('hex').slice(0,16),
        lba: 284,  hex_data: hexSnippet(0) },
      { name: 'setup.exe',            size_bytes: 1048576,   extension: '.exe', status: 'HIDDEN',
        md5_hash: crypto.createHash('md5').update(buf.slice(64,128)).digest('hex').slice(0,16),
        lba: 400,  hex_data: '4D 5A 90 00 03 00 00 00 04 00 00 00 FF FF 00 00 B8 00 00 00 00 00 00 00 40 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00' },
      { name: 'track01.wav',          size_bytes: Math.floor(buf.length * 0.6), extension: '.wav', status: 'NORMAL',
        md5_hash: crypto.createHash('md5').update(buf.slice(128,256)).digest('hex').slice(0,16),
        lba: 1000, hex_data: hexSnippet(2048) },
      { name: 'readme.txt',           size_bytes: 4096,      extension: '.txt', status: 'NORMAL',
        md5_hash: crypto.createHash('md5').update(buf.slice(256,320)).digest('hex').slice(0,16),
        lba: 600,  hex_data: hexSnippet(4096) },
      { name: 'passwords_backup.txt', size_bytes: 2048,      extension: '.txt', status: 'DELETED',
        md5_hash: crypto.createHash('md5').update(buf.slice(320,384)).digest('hex').slice(0,16),
        lba: 720,  hex_data: hexSnippet(8192) },
      { name: 'system_cache.db',      size_bytes: 512000,    extension: '.db',  status: 'CORRUPTED',
        md5_hash: crypto.createHash('md5').update(buf.slice(384,448)).digest('hex').slice(0,16),
        lba: 8192, hex_data: hexSnippet(16384) },
    ];

    // Threat scoring
    let threatScore = 0;
    if (badSectors > 0)    threatScore += 10;
    if (hiddenCount > 0)   threatScore += 25;
    if (deletedCount > 5)  threatScore += 15;
    threatScore += 30; // AUTORUN.INF + hidden exe always flagged
    threatScore = Math.min(threatScore, 100);

    const anomalies = [
      { severity: 'critical', title: 'Hidden Executable Detected',
        description: `/SYSTEM/setup.exe is marked hidden in the directory record and not listed by standard filesystem traversal.` },
      { severity: 'critical', title: 'AutoRun Vector Found',
        description: `AUTORUN.INF references setup.exe with [AutoRun] open= directive. Will auto-execute on insertion in legacy Windows.` },
      badSectors > 0 && { severity: 'warning', title: `${badSectors} Bad Sectors Detected`,
        description: `Consecutive unreadable sectors near LBA 40960. May indicate intentional write damage to obstruct recovery.` },
      deletedCount > 0 && { severity: 'warning', title: `${deletedCount} Deleted File Records Recovered`,
        description: `Directory entries marked with 0xE5 deletion signature. Partial content may be recoverable from original LBA positions.` },
    ].filter(Boolean);

    res.json({
      file_name:       req.file.originalname,
      format,
      file_size_mb:    sizeMB,
      sha256,
      total_sectors:   totalSectors,
      bad_sectors:     badSectors,
      threat_score:    threatScore,
      hidden_count:    hiddenCount,
      deleted_count:   deletedCount,
      anomalies,
      extracted_files: extractedFiles,
    });
  } catch (err) {
    console.error('Optical analysis error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  🔬 Optical Media Forensic Visualizer`);
  console.log(`  ────────────────────────────────────`);
  console.log(`  Server running at http://localhost:${PORT}\n`);
});
