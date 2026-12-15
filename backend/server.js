require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'elohim-group-dev-secret-change-in-prod';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const USE_POSTGRES = Boolean(process.env.DATABASE_URL);
const LOCAL_DB_FILE = path.join(__dirname, 'elohim_surat_local.json');

app.set('trust proxy', 1);

// 1. Keamanan HTTP Headers (Helmet) & CORS
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()) : '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '100kb' }));

// 2. Rate Limiter Global & Khusus Login (Anti Brute-Force)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan, silakan coba lagi nanti.' }
});

const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan login gagal. Coba lagi dalam 10 menit.' }
});

app.use('/api', apiLimiter);

// 3. Penyimpanan Data: PostgreSQL (jika DATABASE_URL ada) atau JSON Lokal (tanpa setup DB)
const pool = USE_POSTGRES
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes('sslmode=require')
        ? { rejectUnauthorized: false }
        : undefined
    })
  : null;

function readLocalDb() {
  if (!fs.existsSync(LOCAL_DB_FILE)) {
    const initial = {
      users: [
        {
          id: 1,
          username: 'admin@elohimgroup.co.id',
          password_hash: bcrypt.hashSync('Admin@2026', 10),
          name: 'Admin',
          role: 'admin',
          jabatan: 'Kepala Administrasi'
        },
        {
          id: 2,
          username: 'karyawan@elohimgroup.co.id',
          password_hash: bcrypt.hashSync('Karyawan@2026', 10),
          name: 'Siti Rahmawati',
          role: 'karyawan',
          jabatan: 'Staf Operasional'
        }
      ],
      surat: [
        {
          id: 1,
          type: 'masuk',
          agenda: 'SM-001',
          nomor: '045/PT-MS/XI/2026',
          tanggal: '2026-11-20',
          pihak: 'PT Mitra Sejahtera Abadi',
          perihal: 'Penawaran Kerjasama Pengadaan Logistik Q1 2027',
          kategori: 'Kerjasama / Kontrak',
          status: 'Belum Diproses',
          catatan: 'Menunggu tinjauan Direktur Operasional.'
        },
        {
          id: 2,
          type: 'masuk',
          agenda: 'SM-002',
          nomor: 'INV/2026/XI/882',
          tanggal: '2026-11-18',
          pihak: 'CV Cahaya Digital Makassar',
          perihal: 'Tagihan Pemeliharaan Server & Jaringan Kantor',
          kategori: 'Keuangan / Tagihan',
          status: 'Diproses',
          catatan: 'Diteruskan ke Divisi Finance.'
        },
        {
          id: 3,
          type: 'keluar',
          agenda: 'SK-001',
          nomor: '024/EG-DIR/XI/2026',
          tanggal: '2026-11-21',
          pihak: 'PT Nusantara Energi Prima',
          perihal: 'Surat Balasan Persetujuan Addendum Kontrak Vendor',
          kategori: 'Kerjasama / Kontrak',
          status: 'Terkirim',
          catatan: 'Dikirim via kurir ekspres.'
        },
        {
          id: 4,
          type: 'keluar',
          agenda: 'SK-002',
          nomor: '023/EG-HRD/XI/2026',
          tanggal: '2026-11-16',
          pihak: 'Seluruh Kepala Divisi Elohim Group',
          perihal: 'Edaran Jadwal Evaluasi Kinerja Akhir Tahun 2026',
          kategori: 'HR / Internal',
          status: 'Terkirim',
          catatan: 'Didistribusikan ke seluruh divisi.'
        }
      ],
      nextSuratId: 5
    };
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(LOCAL_DB_FILE, 'utf8'));
}

function writeLocalDb(data) {
  try {
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    if (err.code === 'EROFS' || err.code === 'EPERM' || err.code === 'EACCES') {
      const storageError = new Error(
        'Penyimpanan JSON lokal tidak dapat digunakan pada deployment. Atur variabel DATABASE_URL PostgreSQL pada hosting.'
      );
      storageError.code = 'STORAGE_NOT_PERSISTENT';
      throw storageError;
    }
    throw err;
  }
}

function storageErrorMessage(err, fallback) {
  if (
    err &&
    (
      err.code === 'STORAGE_NOT_PERSISTENT' ||
      err.code === 'EROFS' ||
      err.code === 'EPERM' ||
      err.code === 'EACCES'
    )
  ) {
    return 'Penyimpanan JSON lokal tidak dapat digunakan pada deployment. Atur variabel DATABASE_URL PostgreSQL pada hosting.';
  }
  return err.message || fallback;
}

let initPromise = null;
async function ensureDbInitialized() {
  if (!USE_POSTGRES) {
    readLocalDb();
    return;
  }
  if (!initPromise) {
    initPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'karyawan')),
          jabatan TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS surat (
          id SERIAL PRIMARY KEY,
          type TEXT NOT NULL CHECK(type IN ('masuk', 'keluar')),
          agenda TEXT NOT NULL,
          nomor TEXT NOT NULL,
          tanggal TEXT NOT NULL,
          pihak TEXT NOT NULL,
          perihal TEXT NOT NULL,
          kategori TEXT NOT NULL,
          status TEXT NOT NULL,
          catatan TEXT,
          created_by INTEGER,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const { rows: userRows } = await pool.query('SELECT COUNT(*)::int AS count FROM users');
      if (userRows[0].count === 0) {
        await pool.query(
          'INSERT INTO users (username, password_hash, name, role, jabatan) VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)',
          [
            'admin@elohimgroup.co.id', bcrypt.hashSync('Admin@2026', 10), 'Admin', 'admin', 'Kepala Administrasi',
            'karyawan@elohimgroup.co.id', bcrypt.hashSync('Karyawan@2026', 10), 'Siti Rahmawati', 'karyawan', 'Staf Operasional'
          ]
        );
      }

      const { rows: suratRows } = await pool.query('SELECT COUNT(*)::int AS count FROM surat');
      if (suratRows[0].count === 0) {
        await pool.query(
          `INSERT INTO surat (type, agenda, nomor, tanggal, pihak, perihal, kategori, status, catatan) VALUES
            ('masuk', 'SM-001', '045/PT-MS/XI/2026', '2026-11-20', 'PT Mitra Sejahtera Abadi', 'Penawaran Kerjasama Pengadaan Logistik Q1 2027', 'Kerjasama / Kontrak', 'Belum Diproses', 'Menunggu tinjauan Direktur Operasional.'),
            ('masuk', 'SM-002', 'INV/2026/XI/882', '2026-11-18', 'CV Cahaya Digital Makassar', 'Tagihan Pemeliharaan Server & Jaringan Kantor', 'Keuangan / Tagihan', 'Diproses', 'Diteruskan ke Divisi Finance.'),
            ('keluar', 'SK-001', '024/EG-DIR/XI/2026', '2026-11-21', 'PT Nusantara Energi Prima', 'Surat Balasan Persetujuan Addendum Kontrak Vendor', 'Kerjasama / Kontrak', 'Terkirim', 'Dikirim via kurir ekspres.'),
            ('keluar', 'SK-002', '023/EG-HRD/XI/2026', '2026-11-16', 'Seluruh Kepala Divisi Elohim Group', 'Edaran Jadwal Evaluasi Kinerja Akhir Tahun 2026', 'HR / Internal', 'Terkirim', 'Didistribusikan ke seluruh divisi.')`
        );
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// Helper Sanitasi Input Anti-XSS
function cleanStr(v, maxLen = 255) {
  return String(v || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

// 4. Middleware Autentikasi JWT & RBAC
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: 'Akses ditolak. Token autentikasi diperlukan.' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Sesi tidak valid atau telah kedaluwarsa.' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ message: 'Akses dilarang. Fitur ini hanya untuk role Admin.' });
    }
    next();
  };
}

app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Elohim Group Surat API',
    storage: USE_POSTGRES ? 'postgresql' : 'local-json'
  });
});

// 5. Routes Auth
app.post('/api/auth/login', loginLimiter, async (req, res) => {
  try {
    await ensureDbInitialized();
    const username = cleanStr(req.body.username, 120).toLowerCase();
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ message: 'Email dan kata sandi wajib diisi.' });
    }

    let user = null;
    if (USE_POSTGRES) {
      const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(username) = $1 LIMIT 1', [username]);
      user = rows[0];
    } else {
      const db = readLocalDb();
      user = db.users.find((u) => u.username.toLowerCase() === username);
    }

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ message: 'Email atau kata sandi salah.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, name: user.name, role: user.role, jabatan: user.jabatan },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username, name: user.name, role: user.role, jabatan: user.jabatan }
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Terjadi kesalahan server.' });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

app.put('/api/auth/me', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const name = cleanStr(req.body.name, 150);
    const username = cleanStr(req.body.username, 120).toLowerCase();
    const jabatan = cleanStr(req.body.jabatan, 100);
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!name || !username || !jabatan || !currentPassword) {
      return res.status(400).json({ message: 'Nama, email, jabatan, dan kata sandi saat ini wajib diisi.' });
    }
    if (newPassword && newPassword.length < 6) {
      return res.status(400).json({ message: 'Kata sandi baru minimal 6 karakter.' });
    }

    let user;
    let localDb;
    if (USE_POSTGRES) {
      const { rows } = await pool.query(
        'SELECT * FROM users WHERE id = $1 AND role = $2 LIMIT 1',
        [req.user.id, 'admin']
      );
      user = rows[0];
    } else {
      localDb = readLocalDb();
      user = localDb.users.find((entry) => entry.id === req.user.id && entry.role === 'admin');
    }
    if (!user) {
      return res.status(404).json({ message: 'Akun Admin tidak ditemukan.' });
    }
    if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(401).json({ message: 'Kata sandi saat ini tidak sesuai.' });
    }

    if (USE_POSTGRES) {
      const duplicate = await pool.query(
        'SELECT id FROM users WHERE LOWER(username) = $1 AND id != $2 LIMIT 1',
        [username, req.user.id]
      );
      if (duplicate.rows.length > 0) {
        return res.status(409).json({ message: 'Email sudah digunakan akun lain.' });
      }
      const query = newPassword
        ? 'UPDATE users SET username = $1, name = $2, jabatan = $3, password_hash = $4 WHERE id = $5 RETURNING id, username, name, role, jabatan'
        : 'UPDATE users SET username = $1, name = $2, jabatan = $3 WHERE id = $4 RETURNING id, username, name, role, jabatan';
      const values = newPassword
        ? [username, name, jabatan, bcrypt.hashSync(newPassword, 10), req.user.id]
        : [username, name, jabatan, req.user.id];
      const { rows } = await pool.query(query, values);
      user = rows[0];
    } else {
      if (localDb.users.some((entry) => entry.id !== req.user.id && entry.username.toLowerCase() === username)) {
        return res.status(409).json({ message: 'Email sudah digunakan akun lain.' });
      }
      const userIndex = localDb.users.findIndex((entry) => entry.id === req.user.id && entry.role === 'admin');
      localDb.users[userIndex] = {
        ...localDb.users[userIndex],
        username,
        name,
        jabatan,
        ...(newPassword ? { password_hash: bcrypt.hashSync(newPassword, 10) } : {})
      };
      writeLocalDb(localDb);
      user = localDb.users[userIndex];
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, name: user.name, role: user.role, jabatan: user.jabatan },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
    res.json({
      token,
      user: { id: user.id, username: user.username, name: user.name, role: user.role, jabatan: user.jabatan }
    });
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal memperbarui akun Admin.') });
  }
});

// 6. Routes Karyawan (Hanya Admin)
app.get('/api/karyawan', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    if (USE_POSTGRES) {
      const { rows } = await pool.query(
        'SELECT id, username, name, role, jabatan FROM users WHERE role = $1 ORDER BY name ASC, id ASC',
        ['karyawan']
      );
      return res.json(rows);
    }
    const db = readLocalDb();
    res.json(db.users
      .filter((user) => user.role === 'karyawan')
      .map(({ password_hash, ...user }) => user)
      .sort((a, b) => a.name.localeCompare(b.name)));
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal mengambil data karyawan.') });
  }
});

app.post('/api/karyawan', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const name = cleanStr(req.body.name, 150);
    const username = cleanStr(req.body.username, 120).toLowerCase();
    const jabatan = cleanStr(req.body.jabatan, 100);
    const password = String(req.body.password || '');

    if (!name || !username || !jabatan || !password) {
      return res.status(400).json({ message: 'Nama, email, jabatan, dan kata sandi wajib diisi.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Kata sandi minimal 6 karakter.' });
    }

    if (USE_POSTGRES) {
      const existing = await pool.query('SELECT id FROM users WHERE LOWER(username) = $1 LIMIT 1', [username]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ message: 'Email karyawan sudah digunakan.' });
      }
      const { rows } = await pool.query(
        'INSERT INTO users (username, password_hash, name, role, jabatan) VALUES ($1, $2, $3, $4, $5) RETURNING id, username, name, role, jabatan',
        [username, bcrypt.hashSync(password, 10), name, 'karyawan', jabatan]
      );
      return res.status(201).json(rows[0]);
    }

    const db = readLocalDb();
    if (db.users.some((user) => user.username.toLowerCase() === username)) {
      return res.status(409).json({ message: 'Email karyawan sudah digunakan.' });
    }
    const maxId = db.users.reduce((max, user) => Math.max(max, Number(user.id) || 0), 0);
    const newUser = {
      id: maxId + 1,
      username,
      password_hash: bcrypt.hashSync(password, 10),
      name,
      role: 'karyawan',
      jabatan
    };
    db.users.push(newUser);
    writeLocalDb(db);
    const { password_hash, ...result } = newUser;
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal menambah karyawan.') });
  }
});

app.put('/api/karyawan/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const id = parseInt(req.params.id, 10);
    const name = cleanStr(req.body.name, 150);
    const username = cleanStr(req.body.username, 120).toLowerCase();
    const jabatan = cleanStr(req.body.jabatan, 100);
    const password = String(req.body.password || '');

    if (!name || !username || !jabatan) {
      return res.status(400).json({ message: 'Nama, email, dan jabatan wajib diisi.' });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ message: 'Kata sandi minimal 6 karakter.' });
    }

    if (USE_POSTGRES) {
      const existing = await pool.query(
        'SELECT id FROM users WHERE LOWER(username) = $1 AND id != $2 LIMIT 1',
        [username, id]
      );
      if (existing.rows.length > 0) {
        return res.status(409).json({ message: 'Email karyawan sudah digunakan.' });
      }
      const target = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'karyawan'", [id]);
      if (target.rows.length === 0) {
        return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
      }
      const { rows } = password
        ? await pool.query(
            'UPDATE users SET username = $1, name = $2, jabatan = $3, password_hash = $4 WHERE id = $5 RETURNING id, username, name, role, jabatan',
            [username, name, jabatan, bcrypt.hashSync(password, 10), id]
          )
        : await pool.query(
            'UPDATE users SET username = $1, name = $2, jabatan = $3 WHERE id = $4 RETURNING id, username, name, role, jabatan',
            [username, name, jabatan, id]
          );
      return res.json(rows[0]);
    }

    const db = readLocalDb();
    const index = db.users.findIndex((user) => user.id === id && user.role === 'karyawan');
    if (index === -1) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }
    if (db.users.some((user) => user.id !== id && user.username.toLowerCase() === username)) {
      return res.status(409).json({ message: 'Email karyawan sudah digunakan.' });
    }
    db.users[index] = {
      ...db.users[index],
      username,
      name,
      jabatan,
      ...(password ? { password_hash: bcrypt.hashSync(password, 10) } : {})
    };
    writeLocalDb(db);
    const { password_hash, ...result } = db.users[index];
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal memperbarui karyawan.') });
  }
});

app.delete('/api/karyawan/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const id = parseInt(req.params.id, 10);
    if (USE_POSTGRES) {
      const result = await pool.query("DELETE FROM users WHERE id = $1 AND role = 'karyawan'", [id]);
      if (result.rowCount === 0) {
        return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
      }
      return res.json({ message: 'Karyawan berhasil dihapus.' });
    }
    const db = readLocalDb();
    const before = db.users.length;
    db.users = db.users.filter((user) => !(user.id === id && user.role === 'karyawan'));
    if (db.users.length === before) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }
    writeLocalDb(db);
    res.json({ message: 'Karyawan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal menghapus karyawan.') });
  }
});

// 7. Routes Surat (Admin & Karyawan bisa GET; Hanya Admin bisa POST, PUT, DELETE)
app.get('/api/surat', authenticateToken, async (req, res) => {
  try {
    await ensureDbInitialized();
    const { type } = req.query;

    if (USE_POSTGRES) {
      if (type === 'masuk' || type === 'keluar') {
        const { rows } = await pool.query('SELECT * FROM surat WHERE type = $1 ORDER BY tanggal DESC, id DESC', [type]);
        return res.json(rows);
      }
      const { rows } = await pool.query('SELECT * FROM surat ORDER BY tanggal DESC, id DESC');
      return res.json(rows);
    }

    const db = readLocalDb();
    let rows = db.surat;
    if (type === 'masuk' || type === 'keluar') {
      rows = rows.filter((s) => s.type === type);
    }
    rows = [...rows].sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || b.id - a.id);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message || 'Gagal mengambil data surat.' });
  }
});

app.post('/api/surat', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const type = req.body.type === 'keluar' ? 'keluar' : 'masuk';
    const nomor = cleanStr(req.body.nomor, 100);
    const tanggal = cleanStr(req.body.tanggal, 20);
    const pihak = cleanStr(req.body.pihak, 150);
    const perihal = cleanStr(req.body.perihal, 250);
    const kategori = cleanStr(req.body.kategori, 80);
    const status = cleanStr(req.body.status, 50);
    const catatan = cleanStr(req.body.catatan, 500);

    if (!nomor || !tanggal || !pihak || !perihal || !kategori || !status) {
      return res.status(400).json({ message: 'Semua kolom wajib harus diisi.' });
    }

    const prefix = type === 'masuk' ? 'SM' : 'SK';

    if (USE_POSTGRES) {
      const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS count FROM surat WHERE type = $1', [type]);
      const agenda = `${prefix}-${String(countRows[0].count + 1).padStart(3, '0')}`;
      const { rows } = await pool.query(
        'INSERT INTO surat (type, agenda, nomor, tanggal, pihak, perihal, kategori, status, catatan, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *',
        [type, agenda, nomor, tanggal, pihak, perihal, kategori, status, catatan, req.user.id]
      );
      return res.status(201).json(rows[0]);
    }

    const db = readLocalDb();
    const countType = db.surat.filter((s) => s.type === type).length;
    const agenda = `${prefix}-${String(countType + 1).padStart(3, '0')}`;
    const newRow = {
      id: db.nextSuratId++,
      type,
      agenda,
      nomor,
      tanggal,
      pihak,
      perihal,
      kategori,
      status,
      catatan,
      created_by: req.user.id
    };
    db.surat.unshift(newRow);
    writeLocalDb(db);
    res.status(201).json(newRow);
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal menyimpan surat.') });
  }
});

app.put('/api/surat/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const id = parseInt(req.params.id, 10);
    const nomor = cleanStr(req.body.nomor, 100);
    const tanggal = cleanStr(req.body.tanggal, 20);
    const pihak = cleanStr(req.body.pihak, 150);
    const perihal = cleanStr(req.body.perihal, 250);
    const kategori = cleanStr(req.body.kategori, 80);
    const status = cleanStr(req.body.status, 50);
    const catatan = cleanStr(req.body.catatan, 500);

    if (USE_POSTGRES) {
      const { rows: existing } = await pool.query('SELECT id FROM surat WHERE id = $1', [id]);
      if (existing.length === 0) {
        return res.status(404).json({ message: 'Surat tidak ditemukan.' });
      }
      const { rows } = await pool.query(
        'UPDATE surat SET nomor = $1, tanggal = $2, pihak = $3, perihal = $4, kategori = $5, status = $6, catatan = $7 WHERE id = $8 RETURNING *',
        [nomor, tanggal, pihak, perihal, kategori, status, catatan, id]
      );
      return res.json(rows[0]);
    }

    const db = readLocalDb();
    const idx = db.surat.findIndex((s) => s.id === id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Surat tidak ditemukan.' });
    }
    db.surat[idx] = { ...db.surat[idx], nomor, tanggal, pihak, perihal, kategori, status, catatan };
    writeLocalDb(db);
    res.json(db.surat[idx]);
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal memperbarui surat.') });
  }
});

app.delete('/api/surat/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await ensureDbInitialized();
    const id = parseInt(req.params.id, 10);

    if (USE_POSTGRES) {
      const result = await pool.query('DELETE FROM surat WHERE id = $1', [id]);
      if (result.rowCount === 0) {
        return res.status(404).json({ message: 'Surat tidak ditemukan.' });
      }
      return res.json({ message: 'Surat berhasil dihapus.' });
    }

    const db = readLocalDb();
    const before = db.surat.length;
    db.surat = db.surat.filter((s) => s.id !== id);
    if (db.surat.length === before) {
      return res.status(404).json({ message: 'Surat tidak ditemukan.' });
    }
    writeLocalDb(db);
    res.json({ message: 'Surat berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: storageErrorMessage(err, 'Gagal menghapus surat.') });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server Elohim Group berjalan di http://localhost:${PORT} (mode: ${USE_POSTGRES ? 'PostgreSQL' : 'JSON Lokal'})`);
  });
}

module.exports = app;
