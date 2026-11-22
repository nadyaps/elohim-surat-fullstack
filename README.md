# Sistem Manajemen Surat Masuk & Keluar — Elohim Group

Aplikasi full-stack React + Node.js (Express + SQLite) dengan sistem login dan keamanan web.

## Fitur Utama
- **Login Web & Autentikasi JWT**: Mendukung login dengan token JWT bertanda tangan (`HS256`) dan masa berlaku sesi.
- **Role-Based Access Control (RBAC)**:
  - **Admin** (`admin@elohimgroup.co.id` / `Admin@2026`): Dapat menambah, mengubah, dan menghapus Surat Masuk & Surat Keluar.
  - **Karyawan** (`karyawan@elohimgroup.co.id` / `Karyawan@2026`): Hanya dapat melihat dan mencari daftar Surat Masuk & Surat Keluar.
- **Keamanan Web**:
  - Hashing kata sandi menggunakan `bcryptjs`.
  - HTTP Security Headers dengan `helmet`.
  - Proteksi brute-force login & API menggunakan `express-rate-limit`.
  - Pembatasan origin `CORS` dan validasi/sanitasi input anti-XSS.
  - Validasi hak akses di sisi server (`requireRole('admin')`).

## Cara Menjalankan
### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm start
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
