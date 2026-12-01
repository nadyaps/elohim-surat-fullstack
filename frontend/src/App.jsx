import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Inbox,
  Send,
  ShieldCheck,
  LogOut,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  X,
  Lock,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Files,
  Calendar,
  Menu,
  KeyRound,
  ShieldAlert,
  Users,
  Download,
  Settings
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const KATEGORI_OPTIONS = [
  'Resmi / Undangan',
  'Keuangan / Tagihan',
  'Kerjasama / Kontrak',
  'HR / Internal',
  'Pemerintahan / Pajak',
  'Lainnya'
];

function formatDateID(iso) {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const m = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${months[m] || parts[1]} ${parts[0]}`;
}

function formatMonthID(monthKey) {
  const [year, month] = monthKey.split('-');
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return `${months[parseInt(month, 10) - 1] || month} ${year}`;
}

function sanitizeInput(value) {
  return String(value || '').replace(/[<>]/g, '').trim();
}

function StatusBadge({ status }) {
  const styles = {
    'Belum Diproses': 'bg-amber-100 text-amber-800',
    Diproses: 'bg-sky-100 text-sky-800',
    Selesai: 'bg-emerald-100 text-emerald-800',
    Draft: 'bg-slate-100 text-slate-700',
    Terkirim: 'bg-indigo-100 text-indigo-800',
    Diarsipkan: 'bg-emerald-100 text-emerald-800'
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[status] || 'bg-slate-100 text-slate-700'}`}>
      {status}
    </span>
  );
}

export default function App() {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem('eg_token') || '';
    } catch {
      return '';
    }
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [showFirstLoginGuide, setShowFirstLoginGuide] = useState(false);

  const [activeMenu, setActiveMenu] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [suratList, setSuratList] = useState([]);
  const [karyawanList, setKaryawanList] = useState([]);
  const [searchKaryawan, setSearchKaryawan] = useState('');
  const [karyawanModal, setKaryawanModal] = useState({ open: false, item: null });
  const [karyawanDeleteModal, setKaryawanDeleteModal] = useState({ open: false, item: null });
  const [karyawanForm, setKaryawanForm] = useState({
    name: '',
    username: '',
    jabatan: '',
    password: ''
  });
  const [showKaryawanPassword, setShowKaryawanPassword] = useState(false);
  const [adminAccountForm, setAdminAccountForm] = useState({
    name: '',
    username: '',
    jabatan: '',
    currentPassword: '',
    newPassword: ''
  });
  const [showAdminCurrentPassword, setShowAdminCurrentPassword] = useState(false);
  const [showAdminNewPassword, setShowAdminNewPassword] = useState(false);
  const [searchMasuk, setSearchMasuk] = useState('');
  const [filterMasuk, setFilterMasuk] = useState('all');
  const [searchKeluar, setSearchKeluar] = useState('');
  const [filterKeluar, setFilterKeluar] = useState('all');
  const [filterBulan, setFilterBulan] = useState('all');

  const [formModal, setFormModal] = useState({ open: false, type: 'masuk', item: null });
  const [formState, setFormState] = useState({
    nomor: '',
    tanggal: '2026-11-22',
    pihak: '',
    perihal: '',
    kategori: KATEGORI_OPTIONS[0],
    status: 'Belum Diproses',
    catatan: ''
  });

  const [detailModal, setDetailModal] = useState({ open: false, type: 'masuk', item: null });
  const [deleteModal, setDeleteModal] = useState({ open: false, type: 'masuk', item: null });
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const showGuideIfFirstLogin = (user) => {
    try {
      if (localStorage.getItem(`eg_first_login_guide_seen_${user.id}`) !== 'true') {
        setShowFirstLoginGuide(true);
      }
    } catch {
      setShowFirstLoginGuide(true);
    }
  };

  const dismissFirstLoginGuide = () => {
    try {
      localStorage.setItem(`eg_first_login_guide_seen_${currentUser.id}`, 'true');
    } catch {
      notify('Panduan ditutup, tetapi preferensi tidak dapat disimpan di browser ini.');
    }
    setShowFirstLoginGuide(false);
  };

  const fetchSurat = async (authToken) => {
    const res = await fetch(`${API_URL}/api/surat`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) throw new Error('Gagal memuat data surat');
    const rows = await res.json();
    setSuratList(Array.isArray(rows) ? rows : []);
  };

  const fetchKaryawan = async (authToken) => {
    const res = await fetch(`${API_URL}/api/karyawan`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) throw new Error('Gagal memuat data karyawan');
    const rows = await res.json();
    setKaryawanList(Array.isArray(rows) ? rows : []);
  };

  useEffect(() => {
    if (!token || currentUser) return;
    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        setCurrentUser(data.user);
        showGuideIfFirstLogin(data.user);
        return fetchSurat(token).then(async () => {
          if (data.user.role === 'admin') {
            await fetchKaryawan(token);
          }
        });
      })
      .catch(() => {
        try {
          localStorage.removeItem('eg_token');
        } catch {}
        setToken('');
        setCurrentUser(null);
      });
  }, [token, currentUser]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoadingAuth(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: sanitizeInput(loginEmail).toLowerCase(),
          password: loginPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.message || 'Email atau kata sandi salah.');
        setLoadingAuth(false);
        return;
      }
      try {
        localStorage.setItem('eg_token', data.token);
      } catch {}
      setToken(data.token);
      setCurrentUser(data.user);
      showGuideIfFirstLogin(data.user);
      setActiveMenu('dashboard');
      await fetchSurat(data.token);
      if (data.user.role === 'admin') {
        await fetchKaryawan(data.token);
      }
      notify(`Selamat datang, ${data.user.name} (${data.user.role.toUpperCase()})`);
    } catch {
      setLoginError('Tidak dapat terhubung ke server backend. Pastikan backend berjalan.');
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('eg_token');
    } catch {}
    setToken('');
    setCurrentUser(null);
    setShowFirstLoginGuide(false);
    setSuratList([]);
    setKaryawanList([]);
    setKaryawanModal({ open: false, item: null });
    setKaryawanDeleteModal({ open: false, item: null });
    setLoginPassword('');
    setFormModal({ open: false, type: 'masuk', item: null });
    setDetailModal({ open: false, type: 'masuk', item: null });
    setDeleteModal({ open: false, type: 'masuk', item: null });
  };

  const isAdmin = currentUser?.role === 'admin';
  const suratMasuk = useMemo(() => suratList.filter((s) => s.type === 'masuk'), [suratList]);
  const suratKeluar = useMemo(() => suratList.filter((s) => s.type === 'keluar'), [suratList]);
  const availableMonths = useMemo(
    () => [...new Set(suratList.map((surat) => (surat.tanggal || '').slice(0, 7)).filter((month) => /^\d{4}-\d{2}$/.test(month)))].sort().reverse(),
    [suratList]
  );

  const openAddModal = (type) => {
    if (!isAdmin) return;
    setFormState({
      nomor: '',
      tanggal: '2026-11-22',
      pihak: '',
      perihal: '',
      kategori: KATEGORI_OPTIONS[0],
      status: type === 'masuk' ? 'Belum Diproses' : 'Draft',
      catatan: ''
    });
    setFormModal({ open: true, type, item: null });
  };

  const openEditModal = (type, item) => {
    if (!isAdmin) return;
    setFormState({
      nomor: item.nomor,
      tanggal: item.tanggal,
      pihak: item.pihak,
      perihal: item.perihal,
      kategori: item.kategori,
      status: item.status,
      catatan: item.catatan || ''
    });
    setFormModal({ open: true, type, item });
  };

  const openAddKaryawan = () => {
    if (!isAdmin) return;
    setKaryawanForm({ name: '', username: '', jabatan: '', password: '' });
    setShowKaryawanPassword(false);
    setKaryawanModal({ open: true, item: null });
  };

  const openEditKaryawan = (item) => {
    if (!isAdmin) return;
    setKaryawanForm({
      name: item.name,
      username: item.username,
      jabatan: item.jabatan,
      password: ''
    });
    setShowKaryawanPassword(false);
    setKaryawanModal({ open: true, item });
  };

  const handleSaveKaryawan = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const payload = {
      name: sanitizeInput(karyawanForm.name),
      username: sanitizeInput(karyawanForm.username).toLowerCase(),
      jabatan: sanitizeInput(karyawanForm.jabatan),
      password: karyawanForm.password
    };
    try {
      const url = karyawanModal.item
        ? `${API_URL}/api/karyawan/${karyawanModal.item.id}`
        : `${API_URL}/api/karyawan`;
      const res = await fetch(url, {
        method: karyawanModal.item ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal menyimpan karyawan');
      await fetchKaryawan(token);
      setKaryawanModal({ open: false, item: null });
      notify(karyawanModal.item ? 'Data karyawan berhasil diperbarui.' : 'Karyawan baru berhasil ditambahkan.');
    } catch (err) {
      notify(err.message);
    }
  };

  const handleConfirmDeleteKaryawan = async () => {
    if (!isAdmin || !karyawanDeleteModal.item) return;
    try {
      const res = await fetch(`${API_URL}/api/karyawan/${karyawanDeleteModal.item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal menghapus karyawan');
      await fetchKaryawan(token);
      setKaryawanDeleteModal({ open: false, item: null });
      notify('Karyawan berhasil dihapus.');
    } catch (err) {
      notify(err.message);
    }
  };

  const openAdminAccount = () => {
    if (!isAdmin) return;
    setAdminAccountForm({
      name: currentUser.name,
      username: currentUser.username,
      jabatan: currentUser.jabatan,
      currentPassword: '',
      newPassword: ''
    });
    setShowAdminCurrentPassword(false);
    setShowAdminNewPassword(false);
    setActiveMenu('akun-admin');
    setMobileMenuOpen(false);
  };

  const handleSaveAdminAccount = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const payload = {
      name: sanitizeInput(adminAccountForm.name),
      username: sanitizeInput(adminAccountForm.username).toLowerCase(),
      jabatan: sanitizeInput(adminAccountForm.jabatan),
      currentPassword: adminAccountForm.currentPassword,
      newPassword: adminAccountForm.newPassword
    };

    try {
      const res = await fetch(`${API_URL}/api/auth/me`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal memperbarui akun Admin.');

      setToken(data.token);
      setCurrentUser(data.user);
      let sessionSaved = true;
      try {
        localStorage.setItem('eg_token', data.token);
      } catch {
        sessionSaved = false;
      }
      setAdminAccountForm({
        ...data.user,
        currentPassword: '',
        newPassword: ''
      });
      notify(sessionSaved
        ? 'Data akun Admin berhasil diperbarui.'
        : 'Akun diperbarui, tetapi sesi tidak dapat disimpan di browser ini.');
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSaveSurat = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    const payload = {
      type: formModal.type,
      nomor: sanitizeInput(formState.nomor),
      tanggal: formState.tanggal,
      pihak: sanitizeInput(formState.pihak),
      perihal: sanitizeInput(formState.perihal),
      kategori: formState.kategori,
      status: formState.status,
      catatan: sanitizeInput(formState.catatan)
    };

    try {
      const url = formModal.item
        ? `${API_URL}/api/surat/${formModal.item.id}`
        : `${API_URL}/api/surat`;
      const method = formModal.item ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.message || 'Gagal menyimpan data surat');
        return;
      }

      await fetchSurat(token);
      setFormModal({ open: false, type: 'masuk', item: null });
      notify(
        formModal.item
          ? 'Data surat berhasil diperbarui'
          : formModal.type === 'masuk'
          ? 'Surat masuk berhasil ditambahkan'
          : 'Surat keluar berhasil ditambahkan'
      );
    } catch {
      notify('Gagal terhubung ke server backend');
    }
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || !deleteModal.item) return;
    try {
      const res = await fetch(`${API_URL}/api/surat/${deleteModal.item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        notify('Gagal menghapus surat');
        return;
      }
      await fetchSurat(token);
      setDeleteModal({ open: false, type: 'masuk', item: null });
      notify('Data surat berhasil dihapus');
    } catch {
      notify('Gagal terhubung ke server backend');
    }
  };

  const filteredMasuk = useMemo(() => {
    const q = searchMasuk.trim().toLowerCase();
    return suratMasuk
      .filter((s) => {
        const matchStatus = filterMasuk === 'all' || s.status === filterMasuk;
        const matchMonth = filterBulan === 'all' || (s.tanggal || '').startsWith(filterBulan);
        const matchQ =
          !q ||
          (s.nomor || '').toLowerCase().includes(q) ||
          (s.pihak || '').toLowerCase().includes(q) ||
          (s.perihal || '').toLowerCase().includes(q) ||
          (s.agenda || '').toLowerCase().includes(q);
        return matchStatus && matchMonth && matchQ;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [suratMasuk, searchMasuk, filterMasuk, filterBulan]);

  const filteredKeluar = useMemo(() => {
    const q = searchKeluar.trim().toLowerCase();
    return suratKeluar
      .filter((s) => {
        const matchStatus = filterKeluar === 'all' || s.status === filterKeluar;
        const matchMonth = filterBulan === 'all' || (s.tanggal || '').startsWith(filterBulan);
        const matchQ =
          !q ||
          (s.nomor || '').toLowerCase().includes(q) ||
          (s.pihak || '').toLowerCase().includes(q) ||
          (s.perihal || '').toLowerCase().includes(q) ||
          (s.agenda || '').toLowerCase().includes(q);
        return matchStatus && matchMonth && matchQ;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [suratKeluar, searchKeluar, filterKeluar, filterBulan]);

  const handleExportExcel = () => {
    const isMasuk = activeMenu === 'masuk';
    const rows = isMasuk ? filteredMasuk : filteredKeluar;
    if (rows.length === 0) {
      notify('Tidak ada data untuk diekspor');
      return;
    }

    const reportTitle = `LAPORAN ${isMasuk ? 'SURAT MASUK' : 'SURAT KELUAR'} PT ELOHIM GROUP PAPUA BULAN ${
      filterBulan === 'all' ? 'SEMUA BULAN' : formatMonthID(filterBulan)
    }`;
    const headers = [
      'No. Agenda',
      'Nomor Surat',
      isMasuk ? 'Tanggal Terima' : 'Tanggal Kirim',
      isMasuk ? 'Pengirim' : 'Tujuan / Penerima',
      'Perihal',
      'Kategori',
      'Status',
      'Keterangan / Disposisi'
    ];
    const dataRows = rows.map((item) => [
      item.agenda,
      item.nomor,
      formatDateID(item.tanggal),
      item.pihak,
      item.perihal,
      item.kategori,
      item.status,
      item.catatan || ''
    ]);
    const worksheet = XLSX.utils.aoa_to_sheet([[reportTitle], [], headers, ...dataRows]);
    worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
    worksheet['!rows'] = [{ hpt: 24 }, { hpt: 8 }];
    worksheet['!cols'] = [
      { wch: 14 }, { wch: 20 }, { wch: 18 }, { wch: 28 },
      { wch: 40 }, { wch: 22 }, { wch: 18 }, { wch: 40 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      isMasuk ? 'Surat Masuk' : 'Surat Keluar'
    );
    XLSX.writeFile(
      workbook,
      `surat-${isMasuk ? 'masuk' : 'keluar'}-${filterBulan === 'all' ? 'semua-bulan' : filterBulan}.xlsx`
    );
    notify(`${rows.length} data surat berhasil diekspor ke Excel`);
  };

  const chartData = useMemo(() => {
    const months = [
      { key: '2026-06', name: 'Jun' },
      { key: '2026-07', name: 'Jul' },
      { key: '2026-08', name: 'Agu' },
      { key: '2026-09', name: 'Sep' },
      { key: '2026-10', name: 'Okt' },
      { key: '2026-11', name: 'Nov' }
    ];
    return months.map((m) => ({
      name: m.name,
      'Surat Masuk': suratMasuk.filter((s) => (s.tanggal || '').startsWith(m.key)).length,
      'Surat Keluar': suratKeluar.filter((s) => (s.tanggal || '').startsWith(m.key)).length
    }));
  }, [suratMasuk, suratKeluar]);

  const recentLetters = useMemo(() => {
    return [...suratMasuk, ...suratKeluar]
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))
      .slice(0, 5);
  }, [suratMasuk, suratKeluar]);

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
              EG
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Elohim Group</h1>
              <p className="text-xs text-slate-500">Portal Sistem Surat Masuk &amp; Keluar</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Akun</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="nama@elohimgroup.co.id"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-9 pr-14 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-medium"
                >
                  {showPassword ? 'Tutup' : 'Lihat'}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loadingAuth}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loadingAuth ? 'Memverifikasi...' : 'Masuk ke Sistem'}</span>
            </button>
          </form>

        </div>
      </div>
    );
  }

  const perluDiproses = suratMasuk.filter((s) => s.status !== 'Selesai').length;
  const terkirimCount = suratKeluar.filter((s) => s.status === 'Terkirim' || s.status === 'Diarsipkan').length;
  const bulanIniCount = [...suratMasuk, ...suratKeluar].filter((s) => (s.tanggal || '').startsWith('2026-11')).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col lg:flex-row font-sans">
      {mobileMenuOpen && (
        <div onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden" />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transform transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } shrink-0`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
              EG
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm leading-tight">Elohim Group</div>
              <div className="text-[11px] text-slate-500 font-medium">Administrasi Surat</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu Utama
          </div>
          <button
            type="button"
            onClick={() => { setActiveMenu('dashboard'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
              activeMenu === 'dashboard' ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveMenu('masuk'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors ${
              activeMenu === 'masuk' ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-3">
              <Inbox className="w-4 h-4 shrink-0" />
              <span>Surat Masuk</span>
            </span>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-700">
              {suratMasuk.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveMenu('keluar'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors ${
              activeMenu === 'keluar' ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-3">
              <Send className="w-4 h-4 shrink-0" />
              <span>Surat Keluar</span>
            </span>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-700">
              {suratKeluar.length}
            </span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => { setActiveMenu('karyawan'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors ${
                activeMenu === 'karyawan' ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-3">
                <Users className="w-4 h-4 shrink-0" />
                <span>Data Karyawan</span>
              </span>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-sky-100 text-sky-700">
                {karyawanList.length}
              </span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openAdminAccount}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                activeMenu === 'akun-admin' ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Akun Admin</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 truncate">{currentUser.name}</span>
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                  isAdmin ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isAdmin ? 'Admin' : 'Karyawan'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{currentUser.jabatan}</p>
            <p className="text-[10px] text-slate-400 pt-1">
              {isAdmin ? 'Akses penuh: input, edit & hapus.' : 'Akses terbatas: hanya melihat daftar.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar (Logout)</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {activeMenu === 'dashboard' && 'Dashboard'}
                {activeMenu === 'masuk' && 'Surat Masuk'}
                {activeMenu === 'keluar' && 'Surat Keluar'}
                {activeMenu === 'karyawan' && 'Data Karyawan'}
                {activeMenu === 'akun-admin' && 'Akun Admin'}
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                website keluar-masuk surat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>RBAC Aktif</span>
            </span>
          </div>
        </header>

        {!isAdmin && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center gap-2 text-xs sm:text-sm text-amber-800">
              <Eye className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Anda login sebagai <strong>Karyawan</strong> (Hanya Lihat). Penambahan, perubahan, dan penghapusan surat hanya dapat dilakukan oleh <strong>Admin</strong>.
              </span>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {activeMenu === 'akun-admin' && isAdmin && (
            <section className="max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">Pengaturan Akun Admin</h2>
                <p className="text-sm text-slate-500 mt-1">Ubah nama, email, jabatan, atau kata sandi.</p>
              </div>
              <form onSubmit={handleSaveAdminAccount} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama *</label>
                  <input
                    type="text"
                    required
                    value={adminAccountForm.name}
                    onChange={(e) => setAdminAccountForm({ ...adminAccountForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email / Username *</label>
                  <input
                    type="email"
                    required
                    value={adminAccountForm.username}
                    onChange={(e) => setAdminAccountForm({ ...adminAccountForm, username: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan *</label>
                  <input
                    type="text"
                    required
                    value={adminAccountForm.jabatan}
                    onChange={(e) => setAdminAccountForm({ ...adminAccountForm, jabatan: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="border-t border-slate-100 pt-4 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Saat Ini *</label>
                    <div className="relative">
                      <input
                        type={showAdminCurrentPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={adminAccountForm.currentPassword}
                        onChange={(e) => setAdminAccountForm({ ...adminAccountForm, currentPassword: e.target.value })}
                        className="w-full px-3 pr-24 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminCurrentPassword((visible) => !visible)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                      >
                        {showAdminCurrentPassword ? 'Sembunyikan' : 'Lihat'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Diperlukan untuk memverifikasi perubahan akun.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Baru</label>
                    <div className="relative">
                      <input
                        type={showAdminNewPassword ? 'text' : 'password'}
                        minLength={6}
                        autoComplete="new-password"
                        value={adminAccountForm.newPassword}
                        onChange={(e) => setAdminAccountForm({ ...adminAccountForm, newPassword: e.target.value })}
                        placeholder="Kosongkan jika tidak ingin mengganti kata sandi"
                        className="w-full px-3 pr-24 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminNewPassword((visible) => !visible)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                      >
                        {showAdminNewPassword ? 'Sembunyikan' : 'Lihat'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Minimal 6 karakter jika ingin mengganti.</p>
                  </div>
                </div>
                <div className="pt-2 flex justify-end border-t border-slate-100">
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeMenu === 'dashboard' && (
            <>
              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Aksi Cepat Admin</h2>
                    <p className="text-xs text-slate-500">Catat surat masuk atau keluar baru secara langsung.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openAddModal('masuk')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Input Surat Masuk</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddModal('keluar')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Input Surat Keluar</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Total Surat Masuk</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">{suratMasuk.length}</p>
                    <p className="text-xs text-emerald-600 font-medium mt-1">{perluDiproses} perlu diproses</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Inbox className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Total Surat Keluar</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">{suratKeluar.length}</p>
                    <p className="text-xs text-indigo-600 font-medium mt-1">{terkirimCount} terkirim / arsip</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Send className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Total Seluruh Surat</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">{suratMasuk.length + suratKeluar.length}</p>
                    <p className="text-xs text-slate-500 mt-1">Arsip aktif Elohim Group</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                    <Files className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Surat Bulan Ini</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">{bulanIniCount}</p>
                    <p className="text-xs text-slate-500 mt-1">November 2026</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Calendar className="w-5 h-5" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="mb-4">
                    <h2 className="text-sm font-bold text-slate-900">Statistik Surat Masuk &amp; Keluar</h2>
                    <p className="text-xs text-slate-500">Volume surat per bulan (6 bulan terakhir)</p>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Surat Masuk" fill="#10b981" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="Surat Keluar" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-slate-900">Surat Terbaru</h2>
                    <span className="text-xs text-slate-400">5 terakhir</span>
                  </div>
                  <div className="space-y-3 flex-1">
                    {recentLetters.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDetailModal({ open: true, type: item.type, item })}
                        className="w-full text-left p-3 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50 transition-all space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-md ${
                              item.type === 'masuk' ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {item.type === 'masuk' ? 'Masuk' : 'Keluar'}
                          </span>
                          <span className="text-[11px] text-slate-400">{formatDateID(item.tanggal)}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800 truncate">{item.perihal}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.type === 'masuk' ? 'Dari: ' : 'Kepada: '}
                          {item.pihak}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeMenu === 'karyawan' && isAdmin && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchKaryawan}
                    onChange={(e) => setSearchKaryawan(e.target.value)}
                    placeholder="Cari nama, email, atau jabatan..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={openAddKaryawan}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold bg-sky-600 hover:bg-sky-700 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Karyawan</span>
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3.5">Nama</th>
                        <th className="px-4 py-3.5">Email / Username</th>
                        <th className="px-4 py-3.5">Jabatan</th>
                        <th className="px-4 py-3.5">Role</th>
                        <th className="px-4 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {karyawanList
                        .filter((item) => {
                          const keyword = searchKaryawan.toLowerCase();
                          return `${item.name} ${item.username} ${item.jabatan}`.toLowerCase().includes(keyword);
                        })
                        .map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-3.5 font-semibold text-slate-900 whitespace-nowrap">{item.name}</td>
                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{item.username}</td>
                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{item.jabatan}</td>
                            <td className="px-4 py-3.5">
                              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-amber-100 text-amber-800">
                                Karyawan
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditKaryawan(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                                title="Edit Karyawan"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setKaryawanDeleteModal({ open: true, item })}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                                title="Hapus Karyawan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                {karyawanList.filter((item) =>
                  `${item.name} ${item.username} ${item.jabatan}`.toLowerCase().includes(searchKaryawan.toLowerCase())
                ).length === 0 && (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-500">Belum ada data karyawan.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {(activeMenu === 'masuk' || activeMenu === 'keluar') && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={activeMenu === 'masuk' ? searchMasuk : searchKeluar}
                      onChange={(e) =>
                        activeMenu === 'masuk' ? setSearchMasuk(e.target.value) : setSearchKeluar(e.target.value)
                      }
                      placeholder={
                        activeMenu === 'masuk'
                          ? 'Cari no. surat, pengirim, atau perihal...'
                          : 'Cari no. surat, tujuan, atau perihal...'
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <select
                    value={activeMenu === 'masuk' ? filterMasuk : filterKeluar}
                    onChange={(e) =>
                      activeMenu === 'masuk' ? setFilterMasuk(e.target.value) : setFilterKeluar(e.target.value)
                    }
                    className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">Semua Status</option>
                    {activeMenu === 'masuk' ? (
                      <>
                        <option value="Belum Diproses">Belum Diproses</option>
                        <option value="Diproses">Diproses</option>
                        <option value="Selesai">Selesai</option>
                      </>
                    ) : (
                      <>
                        <option value="Draft">Draft</option>
                        <option value="Terkirim">Terkirim</option>
                        <option value="Diarsipkan">Diarsipkan</option>
                      </>
                    )}
                  </select>
                  <select
                    value={filterBulan}
                    onChange={(e) => setFilterBulan(e.target.value)}
                    aria-label="Filter berdasarkan bulan"
                    className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">Semua Bulan</option>
                    {availableMonths.map((month) => (
                      <option key={month} value={month}>{formatMonthID(month)}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-emerald-700 text-sm font-semibold shadow-sm border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Ekspor Excel</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openAddModal(activeMenu)}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold shadow-sm transition-colors shrink-0 ${
                        activeMenu === 'masuk' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{activeMenu === 'masuk' ? 'Tambah Surat Masuk' : 'Tambah Surat Keluar'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3.5">No. Agenda</th>
                        <th className="px-4 py-3.5">Nomor Surat</th>
                        <th className="px-4 py-3.5">{activeMenu === 'masuk' ? 'Tanggal Terima' : 'Tanggal Kirim'}</th>
                        <th className="px-4 py-3.5">{activeMenu === 'masuk' ? 'Pengirim' : 'Tujuan / Penerima'}</th>
                        <th className="px-4 py-3.5">Perihal</th>
                        <th className="px-4 py-3.5">Kategori</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {(activeMenu === 'masuk' ? filteredMasuk : filteredKeluar).map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3.5 font-semibold text-slate-700 whitespace-nowrap">{item.agenda}</td>
                          <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">{item.nomor}</td>
                          <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{formatDateID(item.tanggal)}</td>
                          <td className="px-4 py-3.5 text-slate-800 font-medium min-w-[160px]">{item.pihak}</td>
                          <td className="px-4 py-3.5 text-slate-700 min-w-[200px]">{item.perihal}</td>
                          <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{item.kategori}</td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailModal({ open: true, type: activeMenu, item })}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                title="Lihat Detail"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(activeMenu, item)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                                    title="Edit Surat"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteModal({ open: true, type: activeMenu, item })}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                    title="Hapus Surat"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(activeMenu === 'masuk' ? filteredMasuk : filteredKeluar).length === 0 && (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-500">Tidak ada data surat yang cocok.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {showFirstLoginGuide && currentUser && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="first-login-guide-title"
            className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-slate-200">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Panduan awal</p>
              <h2 id="first-login-guide-title" className="text-lg font-bold text-slate-900 mt-1">
                Selamat datang, {currentUser.name}
              </h2>
              <p className="text-sm text-slate-600 mt-1">Berikut cara menggunakan sistem surat:</p>
            </div>
            <div className="p-6 space-y-4 text-sm text-slate-700">
              <div>
                <p className="font-semibold text-slate-900">1. Lihat ringkasan</p>
                <p className="mt-0.5">Dashboard menampilkan ringkasan dan statistik surat.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">2. Cari dan kelola daftar surat</p>
                <p className="mt-0.5">
                  Buka Surat Masuk atau Surat Keluar untuk mencari surat serta menyaring berdasarkan status dan bulan.
                  Tombol Ekspor Excel mengunduh daftar sesuai filter yang dipilih.
                </p>
              </div>
              {currentUser.role === 'admin' ? (
                <div>
                  <p className="font-semibold text-slate-900">3. Kelola data</p>
                  <p className="mt-0.5">
                    Admin dapat menambah, mengubah, dan menghapus surat. Menu Data Karyawan digunakan untuk mengelola
                    identitas serta akun login karyawan.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="font-semibold text-slate-900">3. Akses karyawan</p>
                  <p className="mt-0.5">
                    Akun karyawan dapat melihat dan mencari surat serta mengunduh ekspor, tetapi tidak dapat mengubah data.
                  </p>
                </div>
              )}
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={dismissFirstLoginGuide}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Mulai menggunakan
              </button>
            </div>
          </section>
        </div>
      )}

      {karyawanModal.open && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {karyawanModal.item ? 'Edit Karyawan' : 'Tambah Karyawan'}
              </h3>
              <button
                type="button"
                onClick={() => setKaryawanModal({ open: false, item: null })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveKaryawan} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={karyawanForm.name}
                  onChange={(e) => setKaryawanForm({ ...karyawanForm, name: e.target.value })}
                  placeholder="Nama karyawan"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email / Username *</label>
                <input
                  type="email"
                  required
                  value={karyawanForm.username}
                  onChange={(e) => setKaryawanForm({ ...karyawanForm, username: e.target.value })}
                  placeholder="nama@elohimgroup.co.id"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan *</label>
                <input
                  type="text"
                  required
                  value={karyawanForm.jabatan}
                  onChange={(e) => setKaryawanForm({ ...karyawanForm, jabatan: e.target.value })}
                  placeholder="Contoh: Staf Administrasi"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Sandi {karyawanModal.item ? '(kosongkan jika tidak diubah)' : '*'}
                </label>
                <div className="relative">
                  <input
                    type={showKaryawanPassword ? 'text' : 'password'}
                    required={!karyawanModal.item}
                    minLength={6}
                    value={karyawanForm.password}
                    onChange={(e) => setKaryawanForm({ ...karyawanForm, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3 pr-24 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKaryawanPassword((visible) => !visible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    {showKaryawanPassword ? 'Sembunyikan' : 'Lihat'}
                  </button>
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setKaryawanModal({ open: false, item: null })}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Simpan Karyawan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {karyawanDeleteModal.open && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
            <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Hapus Karyawan</h3>
              <p className="text-sm text-slate-600 mt-1">
                Yakin ingin menghapus <strong>{karyawanDeleteModal.item?.name}</strong>? Akun login karyawan ini juga akan dihapus.
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setKaryawanDeleteModal({ open: false, item: null })}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteKaryawan}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {formModal.open && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {formModal.item
                  ? formModal.type === 'masuk'
                    ? 'Edit Surat Masuk'
                    : 'Edit Surat Keluar'
                  : formModal.type === 'masuk'
                  ? 'Tambah Surat Masuk'
                  : 'Tambah Surat Keluar'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModal({ open: false, type: 'masuk', item: null })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSurat} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Surat *</label>
                  <input
                    type="text"
                    required
                    value={formState.nomor}
                    onChange={(e) => setFormState({ ...formState, nomor: e.target.value })}
                    placeholder="012/EG-ADM/XI/2026"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {formModal.type === 'masuk' ? 'Tanggal Terima *' : 'Tanggal Kirim *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.tanggal}
                    onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {formModal.type === 'masuk' ? 'Pengirim *' : 'Tujuan / Penerima *'}
                </label>
                <input
                  type="text"
                  required
                  value={formState.pihak}
                  onChange={(e) => setFormState({ ...formState, pihak: e.target.value })}
                  placeholder="Nama perusahaan / instansi"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal *</label>
                <input
                  type="text"
                  required
                  value={formState.perihal}
                  onChange={(e) => setFormState({ ...formState, perihal: e.target.value })}
                  placeholder="Ringkasan isi surat"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
                  <select
                    value={formState.kategori}
                    onChange={(e) => setFormState({ ...formState, kategori: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {KATEGORI_OPTIONS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status *</label>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {(formModal.type === 'masuk'
                      ? ['Belum Diproses', 'Diproses', 'Selesai']
                      : ['Draft', 'Terkirim', 'Diarsipkan']
                    ).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan / Disposisi</label>
                <textarea
                  rows={3}
                  value={formState.catatan}
                  onChange={(e) => setFormState({ ...formState, catatan: e.target.value })}
                  placeholder="Catatan tambahan atau lokasi arsip..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormModal({ open: false, type: 'masuk', item: null })}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Simpan Surat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailModal.open && detailModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                    detailModal.type === 'masuk' ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-700'
                  }`}
                >
                  {detailModal.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
                </span>
                <h3 className="text-base font-bold text-slate-900">Detail Surat</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal({ open: false, type: 'masuk', item: null })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-400">No. Agenda</p>
                  <p className="font-bold text-slate-900 mt-0.5">{detailModal.item.agenda}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Status</p>
                  <div className="mt-0.5">
                    <StatusBadge status={detailModal.item.status} />
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Nomor Surat</p>
                  <p className="font-medium text-slate-800 mt-0.5">{detailModal.item.nomor}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-400">
                    {detailModal.type === 'masuk' ? 'Tanggal Terima' : 'Tanggal Kirim'}
                  </p>
                  <p className="font-medium text-slate-800 mt-0.5">{formatDateID(detailModal.item.tanggal)}</p>
                </div>
              </div>
              <div className="space-y-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    {detailModal.type === 'masuk' ? 'Pengirim' : 'Tujuan / Penerima'}
                  </p>
                  <p className="font-semibold text-slate-900">{detailModal.item.pihak}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Perihal</p>
                  <p className="text-slate-800">{detailModal.item.perihal}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Kategori</p>
                  <p className="text-slate-800">{detailModal.item.kategori}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Keterangan / Disposisi</p>
                  <p className="text-slate-700">{detailModal.item.catatan || 'Tidak ada catatan tambahan.'}</p>
                </div>
              </div>
            </div>
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailModal({ open: false, type: 'masuk', item: null })}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-900 text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteModal.open && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
            <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Hapus Surat</h3>
              <p className="text-sm text-slate-600 mt-1">
                Yakin ingin menghapus surat <strong>{deleteModal.item?.nomor}</strong>?
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModal({ open: false, type: 'masuk', item: null })}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-medium shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
