const express = require('express');
const path = require('path');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const app = express();
const PORT = 3000;

// ── Rate Limiter (Sprint 5.1) ──
const uploadLimits = new Map();
function rateLimiter(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const windowMs = 60000; // 1 minute
  const max = 5;
  if (!uploadLimits.has(ip)) uploadLimits.set(ip, []);
  const timestamps = uploadLimits.get(ip).filter(t => now - t < windowMs);
  if (timestamps.length >= max) {
    return res.status(429).json({ error: 'Rate limit exceeded. Max 5 uploads per minute.' });
  }
  timestamps.push(now);
  uploadLimits.set(ip, timestamps);
  next();
}
// Cleanup old entries every 5 min
setInterval(() => {
  const now = Date.now();
  for (const [ip, ts] of uploadLimits) {
    const filtered = ts.filter(t => now - t < 60000);
    if (filtered.length === 0) uploadLimits.delete(ip);
    else uploadLimits.set(ip, filtered);
  }
}, 300000);

// ── Magic Bytes Validation (Sprint 5.2) ──
const MAGIC_BYTES = {
  iso: { offset: 0x8001, bytes: Buffer.from('CD001') },
  vhd: { offset: 0, bytes: Buffer.from('conectix') },
  vmdk: { offset: 0, bytes: Buffer.from('KDMV') },
  e01: { offset: 0, bytes: Buffer.from('EVF') },
};
function validateMagicBytes(filePath, ext) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(64);
    fs.readSync(fd, buf, 0, 64, 0);
    // Also read at ISO offset
    const isoBuf = Buffer.alloc(8);
    try { fs.readSync(fd, isoBuf, 0, 8, 0x8001); } catch { }
    fs.closeSync(fd);
    // Known formats
    if (ext === '.iso' && isoBuf.slice(0, 5).toString() === 'CD001') return true;
    if (ext === '.vhd' && buf.slice(0, 8).toString() === 'conectix') return true;
    if (ext === '.vmdk' && buf.slice(0, 4).toString() === 'KDMV') return true;
    if (ext === '.e01' && buf.slice(0, 3).toString() === 'EVF') return true;
    // Generic binary formats (.img, .dd, .raw, .bin) — accept if they have data
    if (['.img', '.dd', '.raw', '.bin'].includes(ext)) return true;
    return false;
  } catch { return false; }
}

// ── Upload config ──
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});

const ALLOWED_EXTENSIONS = ['.iso', '.img', '.dd', '.raw', '.bin', '.e01', '.vhd', '.vmdk'];
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2GB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) cb(null, true);
    else cb(new Error('Desteklenmeyen dosya formatı'), false);
  }
});

// Job store (in-memory)
const jobs = new Map();

// ── Static files ──
app.use(express.static(path.join(__dirname, 'public')));
app.use('/build/', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use('/jsm/', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
app.use('/libs/', express.static(path.join(__dirname, 'public/libs')));

// ── Demo data API ──
app.get('/api/disk-model', (req, res) => res.json(require('./data/disk-model.json')));
app.get('/api/sectors', (req, res) => res.json(require('./data/sectors.json')));
app.get('/api/filesystem', (req, res) => res.json(require('./data/filesystem.json')));
app.get('/api/hex/:sectorId', (req, res) => {
  const hexData = require('./data/hex-dumps.json');
  const sector = hexData[req.params.sectorId];
  res.json(sector || { error: 'Sector not found' });
});

// ── Upload & Analysis API (with rate limit + magic bytes) ──
app.post('/api/upload', rateLimiter, (req, res, next) => {
  // Wrap multer to catch errors and return JSON
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Dosya boyutu çok büyük. Maks. 2GB' });
      return res.status(400).json({ error: err.message || 'Dosya yükleme hatası' });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Dosya yüklenmedi' });

    const jobId = crypto.randomUUID();
    const filePath = req.file.path;
    const deviceType = req.body.deviceType || 'cd';
    const fileSize = req.file.size;

    // Validate magic bytes (Sprint 5.2)
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!validateMagicBytes(filePath, ext)) {
      fs.unlinkSync(filePath);
      return res.status(400).json({ error: 'Invalid file format: magic bytes mismatch' });
    }

    // Path traversal protection (Sprint 5.3)
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(uploadDir))) {
      fs.unlinkSync(filePath);
      return res.status(400).json({ error: 'Invalid file path' });
    }

    // Calculate SHA256 + MD5 (Sprint 3.6)
    const hashSHA = crypto.createHash('sha256');
    const hashMD5 = crypto.createHash('md5');
    const stream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 }); // Stream-based (Sprint 3.1)
    for await (const chunk of stream) { hashSHA.update(chunk); hashMD5.update(chunk); }
    const sha256 = hashSHA.digest('hex');
    const md5 = hashMD5.digest('hex');

    // Parse sectors (simplified — read first N sectors)
    const sectorSize = deviceType === 'cd' ? 2048 : 512;
    const totalSectors = Math.ceil(fileSize / sectorSize);
    const sectors = [];
    const fd = fs.openSync(filePath, 'r');
    const sectorBuf = Buffer.alloc(sectorSize);
    const maxSectors = Math.min(totalSectors, 10000);

    for (let i = 0; i < maxSectors; i++) {
      const bytesRead = fs.readSync(fd, sectorBuf, 0, sectorSize, i * sectorSize);
      if (bytesRead === 0) break;
      const isZero = sectorBuf.every(b => b === 0);
      const entropy = calcEntropy(sectorBuf.slice(0, bytesRead));
      sectors.push({
        index: i,
        status: isZero ? 'empty' : entropy > 7.5 ? 'encrypted' : 'allocated',
        entropy: Math.round(entropy * 100) / 100
      });
    }
    fs.closeSync(fd);

    // Parse partitions — MBR/GPT (Sprint 3.2)
    const partitions = parsePartitions(filePath, fileSize);

    // Detect deleted files (Sprint 3.7)
    const deletedFiles = detectDeletedFiles(filePath, sectorSize);

    // Store job result
    const job = {
      jobId, deviceType, fileSize, sha256, md5, totalSectors, sectorSize,
      fileName: req.file.originalname,
      sectors, partitions, deletedFiles,
      createdAt: new Date().toISOString(),
    };
    jobs.set(jobId, job);

    // Cleanup file after 10 min
    setTimeout(() => {
      try { fs.unlinkSync(filePath); } catch { }
      jobs.delete(jobId);
    }, 10 * 60 * 1000);

    res.json({ jobId, sha256, md5, totalSectors, sectorSize, fileSize, partitions: partitions.length, deletedFiles: deletedFiles.length, status: 'complete' });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/structure/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ deviceType: job.deviceType, fileSize: job.fileSize, totalSectors: job.totalSectors, sha256: job.sha256 });
});

app.get('/api/sector/:jobId/:index', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  const idx = parseInt(req.params.index);
  const sector = job.sectors[idx];
  if (!sector) return res.status(404).json({ error: 'Sector not found' });
  res.json(sector);
});

app.get('/api/hash/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ sha256: job.sha256, md5: job.md5, fileSize: job.fileSize, fileName: job.fileName });
});

app.get('/api/partitions/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ partitions: job.partitions || [] });
});

app.get('/api/deleted/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ deletedFiles: job.deletedFiles || [] });
});

app.get('/api/analysis/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const fmtB = (b) => { if (!b) return '0 B'; const k = 1024, s = ['B', 'KB', 'MB', 'GB']; const i = Math.floor(Math.log(b) / Math.log(k)); return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + s[i] };

  const diskModel = {
    diskType: job.deviceType,
    capacity: fmtB(job.fileSize)
  };

  const sectors = {
    sectors: job.sectors.map(s => ({ id: s.index, status: s.status, lba: s.index * Math.floor(job.sectorSize / 512) }))
  };

  const children = job.deletedFiles.map(f => ({
    name: f.name,
    type: 'file',
    fileType: 'data',
    size: f.size || 0,
    lba: f.sector
  }));

  const filesystem = {
    root: {
      name: '/',
      type: 'directory',
      children: children.length ? children : [{ name: 'boş_disk_alanı.raw', type: 'file', fileType: 'data', size: job.fileSize, lba: 0 }]
    }
  };

  res.json({ diskModel, sectors, filesystem });
});

// Entropy calculator
// ── MBR/GPT Partition Parser (Sprint 3.2) ──
function parsePartitions(filePath, fileSize) {
  const partitions = [];
  try {
    const fd = fs.openSync(filePath, 'r');
    const mbr = Buffer.alloc(512);
    fs.readSync(fd, mbr, 0, 512, 0);
    // Check MBR signature
    if (mbr[510] === 0x55 && mbr[511] === 0xAA) {
      // Parse 4 MBR partition entries (offset 446, 16 bytes each)
      for (let i = 0; i < 4; i++) {
        const off = 446 + i * 16;
        const type = mbr[off + 4];
        if (type === 0) continue; // Empty
        const lbaStart = mbr.readUInt32LE(off + 8);
        const sectors = mbr.readUInt32LE(off + 12);
        const typeNames = { 0x01: 'FAT12', 0x04: 'FAT16', 0x06: 'FAT16B', 0x07: 'NTFS/exFAT', 0x0B: 'FAT32', 0x0C: 'FAT32-LBA', 0x0E: 'FAT16-LBA', 0x0F: 'Extended', 0x82: 'Linux Swap', 0x83: 'Linux', 0xEE: 'GPT Protective', 0xEF: 'EFI System' };
        partitions.push({
          index: i, type: `0x${type.toString(16).padStart(2, '0')}`,
          typeName: typeNames[type] || 'Unknown',
          lbaStart, sectors, sizeBytes: sectors * 512,
          bootable: mbr[off] === 0x80
        });
      }
      // Check if GPT (type 0xEE)
      if (partitions.some(p => p.type === '0xee')) {
        const gptHeader = Buffer.alloc(512);
        fs.readSync(fd, gptHeader, 0, 512, 512);
        if (gptHeader.slice(0, 8).toString() === 'EFI PART') {
          const numEntries = gptHeader.readUInt32LE(80);
          const entrySize = gptHeader.readUInt32LE(84);
          const entriesLBA = Number(gptHeader.readBigUInt64LE(72));
          const gptBuf = Buffer.alloc(Math.min(numEntries * entrySize, 16384));
          fs.readSync(fd, gptBuf, 0, gptBuf.length, entriesLBA * 512);
          partitions.length = 0; // Replace MBR entries
          for (let i = 0; i < Math.min(numEntries, 128); i++) {
            const eOff = i * entrySize;
            const typeGuid = gptBuf.slice(eOff, eOff + 16);
            if (typeGuid.every(b => b === 0)) continue;
            const firstLBA = Number(gptBuf.readBigUInt64LE(eOff + 32));
            const lastLBA = Number(gptBuf.readBigUInt64LE(eOff + 40));
            const name = gptBuf.slice(eOff + 56, eOff + 128).toString('utf16le').replace(/\0/g, '');
            partitions.push({
              index: i, type: 'GPT', typeName: name || 'GPT Partition',
              lbaStart: firstLBA, sectors: lastLBA - firstLBA + 1,
              sizeBytes: (lastLBA - firstLBA + 1) * 512
            });
          }
        }
      }
    }
    fs.closeSync(fd);
  } catch { }
  return partitions;
}

// ── Deleted File Detection (Sprint 3.7) ──
function detectDeletedFiles(filePath, sectorSize) {
  const deleted = [];
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(sectorSize);
    // Check first 2000 sectors for deleted FAT entries (0xE5 marker)
    const maxCheck = 2000;
    for (let i = 0; i < maxCheck; i++) {
      const bytesRead = fs.readSync(fd, buf, 0, sectorSize, i * sectorSize);
      if (bytesRead === 0) break;
      // FAT deleted entry marker
      for (let off = 0; off < bytesRead - 32; off += 32) {
        if (buf[off] === 0xE5 && buf[off + 11] !== 0x0F) { // Deleted, not LFN
          const ext = buf.slice(off + 8, off + 11).toString().trim();
          const name = buf.slice(off + 1, off + 8).toString().trim();
          if (name.length > 0 && /^[\x20-\x7E]+$/.test(name)) {
            const size = buf.readUInt32LE(off + 28);
            const cluster = buf.readUInt16LE(off + 26);
            deleted.push({
              name: `_${name}.${ext}`, sector: i, offset: off,
              size, cluster, recoverable: size > 0 && size < 100 * 1024 * 1024
            });
          }
        }
        // NTFS deleted: check for FILE record with delete flag
        if (buf[off] === 0x46 && buf[off + 1] === 0x49 && buf[off + 2] === 0x4C && buf[off + 3] === 0x45) {
          if (bytesRead > off + 22) {
            const flags = buf.readUInt16LE(off + 22);
            if ((flags & 0x01) === 0) { // Not in use = deleted
              deleted.push({
                name: `MFT_Record_${i}_${off}`, sector: i, offset: off,
                size: 0, cluster: 0, recoverable: true, type: 'NTFS'
              });
            }
          }
        }
      }
    }
    fs.closeSync(fd);
  } catch { }
  return deleted.slice(0, 100); // Max 100 results
}

// Entropy calculator
function calcEntropy(buf) {
  const freq = new Array(256).fill(0);
  for (let i = 0; i < buf.length; i++) freq[buf[i]]++;
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / buf.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

app.listen(PORT, () => {
  console.log(`\n  🔬 Digital Storage Forensic Visualizer v2.0`);
  console.log(`  ──────────────────────────────────────────`);
  console.log(`  Server running at http://localhost:${PORT}\n`);
});
