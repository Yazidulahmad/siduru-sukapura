/**
 * =========================================================================
 * BERKAS: js/admin.js
 * FUNGSI: Logika penuh Panel Admin SIDURU Desa Sukapura (12 Tab).
 *         Selaras 100% dengan admin.html, js/app.js, js/data.js, dan
 *         js/firebase-config.js:
 *           - 12 Tab: ringkasan, laporan, lapak, darurat, berita,
 *             billboard, formulir, online, layanan, keuangan,
 *             struktur, pengaturan.
 *           - Auth Firebase Email/Password (menolak sesi anonim warga)
 *             serta Mode Demo Lokal aman (tanpa kata sandi hardcoded).
 *           - Multi-foto (0–5) dengan Cloudinary CDN & fallback base64
 *             terkompresi yang menghormati batas 1 MiB dokumen Firestore.
 *           - Sinkronisasi penuh LocalStorage (`siduru_sukapura_local_v1`)
 *             tanpa menimpa kunci milik portal publik.
 *           - Bebas alert() & confirm() (memakai modal dialog & toast).
 * =========================================================================
 */

import * as DataModule from "./data.js";
import * as FirebaseConfigModule from "./firebase-config.js";

import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// A. DATA DEFAULT & KONFIGURASI AMAN
// -------------------------------------------------------------------------
const BASE_IDENTITAS = DataModule.IDENTITAS_DESA || {};
const BASE_PENGATURAN = DataModule.DEFAULT_PENGATURAN || {};
const BASE_STRUKTUR = Array.isArray(DataModule.DATA_STRUKTUR) ? DataModule.DATA_STRUKTUR : [];
const BASE_DARURAT = Array.isArray(DataModule.DATA_DARURAT) ? DataModule.DATA_DARURAT : [];
const BASE_BERITA = Array.isArray(DataModule.SEED_BERITA) ? DataModule.SEED_BERITA : [];
const BASE_BILLBOARD = Array.isArray(DataModule.SEED_BILLBOARD) ? DataModule.SEED_BILLBOARD : [];
const BASE_KEUANGAN = DataModule.DATA_KEUANGAN && typeof DataModule.DATA_KEUANGAN === "object"
  ? DataModule.DATA_KEUANGAN
  : {};
const BASE_LAYANAN = Array.isArray(DataModule.DATA_LAYANAN) ? DataModule.DATA_LAYANAN : [];
const BASE_FORMULIR = Array.isArray(DataModule.DATA_FORMULIR) ? DataModule.DATA_FORMULIR : [];
const BASE_ONLINE = Array.isArray(DataModule.DATA_LAYANAN_ONLINE) ? DataModule.DATA_LAYANAN_ONLINE : [];
const BASE_LAPORAN = Array.isArray(DataModule.SEED_LAPORAN) ? DataModule.SEED_LAPORAN : [];
const BASE_LAPAK = Array.isArray(DataModule.SEED_LAPAK) ? DataModule.SEED_LAPAK : [];

const FIREBASE_CONFIG = FirebaseConfigModule.FIREBASE_CONFIG || {};
const COL = FirebaseConfigModule.FIRESTORE_COLLECTIONS || {};
const ADMIN_CONFIG = FirebaseConfigModule.ADMIN_CONFIG || {
  allowedEmails: [],
  enableLocalDemoLogin: true,
  demoEmailHint: "admin@sukapura.desa.id"
};

const isFirebaseConfigured = () =>
  typeof FirebaseConfigModule.isFirebaseConfigured === "function"
    ? Boolean(FirebaseConfigModule.isFirebaseConfigured())
    : false;

const isCloudinaryConfigured = () =>
  typeof FirebaseConfigModule.isCloudinaryConfigured === "function"
    ? Boolean(FirebaseConfigModule.isCloudinaryConfigured())
    : false;

const uploadImageToCloudinary = (dataUrl, folder) => {
  if (typeof FirebaseConfigModule.uploadImageToCloudinary !== "function") {
    throw new Error("Fungsi unggah Cloudinary belum tersedia di js/firebase-config.js.");
  }
  return FirebaseConfigModule.uploadImageToCloudinary(dataUrl, folder);
};

// -------------------------------------------------------------------------
// B. KONSTANTA, FALLBACK LOGO, & METADATA TAB
// -------------------------------------------------------------------------
const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";
const DEMO_SESSION_KEY = "siduru_admin_demo_session_v1";
const MAX_MULTI_PHOTOS = 5;
const MAX_BASE64_TOTAL_CHARS = 720000; // Ruang aman di bawah batas 1 MiB dokumen Firestore

const FALLBACK_KEMENDES_SVG = `
  <svg viewBox="0 0 100 100" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-label="Kemendes PDT">
    <circle cx="50" cy="50" r="46" fill="#047857" stroke="#f59e0b" stroke-width="4"/>
    <path d="M50 20 L74 42 H67 V66 H33 V42 H26 Z" fill="#f59e0b"/>
    <text x="50" y="88" font-size="8.5" font-weight="800" fill="#fef3c7" text-anchor="middle">KEMENDES</text>
  </svg>`;

const FALLBACK_KARAWANG_SVG = `
  <svg viewBox="0 0 100 120" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-label="Kabupaten Karawang">
    <path d="M50 4 L92 18 V62 C92 92 68 108 50 116 C32 108 8 92 8 62 V18 Z" fill="#065f46" stroke="#f59e0b" stroke-width="5"/>
    <rect x="20" y="84" width="60" height="16" rx="4" fill="#f59e0b"/>
    <text x="50" y="95" font-size="8.5" font-weight="900" fill="#022c22" text-anchor="middle">KARAWANG</text>
  </svg>`;

const TAB_META = {
  ringkasan: {
    title: "Ringkasan Panel Admin",
    sub: "Pantau aktivitas warga, statistik konten, dan status sinkronisasi database"
  },
  laporan: {
    title: "Kelola Laporan Warga",
    sub: "Verifikasi foto bukti, perbarui status penanganan, dan tulis tanggapan resmi desa"
  },
  lapak: {
    title: "Kelola Lapak UMKM & Jasa",
    sub: "Kurasi, verifikasi usaha warga, serta kelola galeri produk hingga 5 foto"
  },
  darurat: {
    title: "Pos Darurat & Kontak Siaga",
    sub: "Respon permintaan bantuan masuk dan atur kartu nomor siaga 24 jam"
  },
  berita: {
    title: "Berita & Pengumuman Resmi",
    sub: "Tulis kabar desa multi-foto dan sematkan pengumuman penting di urutan teratas"
  },
  billboard: {
    title: "Billboard / Spanduk Beranda",
    sub: "Kelola banner unggulan, sambutan, dan tautan penting yang tampil di Beranda"
  },
  formulir: {
    title: "Unduh Formulir Kependudukan",
    sub: "Kelola kode, deskripsi, dan tautan PDF formulir resmi siap cetak untuk warga"
  },
  online: {
    title: "Pelayanan Online Karawang",
    sub: "Atur tautan portal digital resmi kabupaten dan 5 pintasan cepat di Beranda"
  },
  layanan: {
    title: "Alur Keperluan & Syarat Surat",
    sub: "Perbarui daftar persyaratan, estimasi waktu, biaya, dan tahapan pengurusan"
  },
  keuangan: {
    title: "Data Keuangan Desa (APBDes)",
    sub: "Kelola tahun anggaran, rincian pendapatan, belanja, dan realisasi serapan"
  },
  struktur: {
    title: "Struktur Organisasi Desa",
    sub: "Kelola perangkat desa, BPD, Kadus, RT/RW, kader posyandu, dan foto profil"
  },
  pengaturan: {
    title: "Pengaturan, Statistik & WA Admin",
    sub: "Identitas resmi desa, nomor WA notifikasi admin, statistik hero, dan backup JSON"
  }
};

const KATEGORI_LAPORAN = [
  "Penerangan Jalan (PJU)",
  "Perbaikan Jalan",
  "Pengerukan / Irigasi",
  "Kebersihan & Sampah",
  "Keamanan & Sosial",
  "Aspirasi Lainnya"
];

const STATUS_LAPORAN = [
  "Menunggu Verifikasi",
  "Sedang Diproses",
  "Selesai Ditangani"
];

const JENIS_LAPAK = [
  "Kuliner & Makanan",
  "Jasa & Bengkel",
  "Pertanian & Hasil Bumi",
  "Warung & Fashion",
  "Kerajinan & Lainnya"
];

const STATUS_DARURAT = [
  "Menunggu Respon",
  "Armada Berangkat",
  "Selesai Ditangani"
];

const KATEGORI_BERITA = [
  "Pengumuman",
  "Pemerintahan",
  "Pembangunan",
  "Kesehatan",
  "Ekonomi & UMKM"
];

const KATEGORI_STRUKTUR = [
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];

const ONLINE_THEMES = [
  { key: "sky", label: "Biru Langit (Disnaker)", bg: "bg-sky-50 text-sky-700 border-sky-200", ikon: "bg-sky-600 text-white" },
  { key: "emerald", label: "Hijau Desa (Adminduk)", bg: "bg-emerald-50 text-emerald-700 border-emerald-200", ikon: "bg-emerald-600 text-white" },
  { key: "amber", label: "Kuning Emas (Pajak)", bg: "bg-amber-50 text-amber-700 border-amber-200", ikon: "bg-amber-500 text-white" },
  { key: "indigo", label: "Indigo (Perizinan / MPP)", bg: "bg-indigo-50 text-indigo-700 border-indigo-200", ikon: "bg-indigo-600 text-white" },
  { key: "teal", label: "Teal (Ekonomi / Pasar)", bg: "bg-teal-50 text-teal-700 border-teal-200", ikon: "bg-teal-600 text-white" }
];

const DARURAT_THEMES = [
  { key: "red", label: "Merah (Ambulance / Medis)", warna: "border-red-500 bg-red-50/40", btnWarna: "bg-red-600 hover:bg-red-700" },
  { key: "orange", label: "Oranye (Damkar / Kebakaran)", warna: "border-orange-500 bg-orange-50/40", btnWarna: "bg-orange-600 hover:bg-orange-700" },
  { key: "slate", label: "Abu Gelap (Polsek / Keamanan)", warna: "border-slate-600 bg-slate-50", btnWarna: "bg-slate-800 hover:bg-slate-900" },
  { key: "rose", label: "Rose (Call Center 112)", warna: "border-rose-600 bg-rose-50/40", btnWarna: "bg-rose-700 hover:bg-rose-800" },
  { key: "emerald", label: "Hijau (Pos Desa / Kades)", warna: "border-emerald-600 bg-emerald-50/40", btnWarna: "bg-desa-700 hover:bg-desa-800" }
];

const STRUKTUR_GRADIENTS = [
  { label: "Hijau Desa Tua", c1: "#064e3b", c2: "#047857" },
  { label: "Hijau Emerald", c1: "#047857", c2: "#10b981" },
  { label: "Teal Layanan", c1: "#0f766e", c2: "#0d9488" },
  { label: "Emas Keuangan", c1: "#b45309", c2: "#d97706" },
  { label: "Biru Perencanaan", c1: "#0369a1", c2: "#0284c7" },
  { label: "Indigo BPD", c1: "#4338ca", c2: "#6366f1" },
  { label: "Slate Keamanan", c1: "#334155", c2: "#475569" },
  { label: "Pink Posyandu", c1: "#be185d", c2: "#ec4899" }
];

// -------------------------------------------------------------------------
// C. UTILITAS UMUM (XSS, FORMAT, CSV, KOMPRESI, TOAST)
// -------------------------------------------------------------------------
const clone = (val) => {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
};

const escapeHtml = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const jsAttr = (val = "") =>
  escapeHtml(String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, " "));

const toMillisSafe = (val) => {
  if (!val) return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "object") {
    if (typeof val.toMillis === "function") return val.toMillis();
    if (typeof val.seconds === "number") return val.seconds * 1000;
  }
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeImageSrc = (raw = "") => {
  if (raw && typeof raw === "object") {
    return normalizeImageSrc(raw.secure_url || raw.url || raw.src || raw.foto || "");
  }
  let s = String(raw || "").trim();
  if (!s) return "";
  if (/^data:image\//i.test(s)) return s.replace(/\s+/g, "");
  if (s.startsWith("//")) s = "https:" + s;
  if (/^http:\/\/res\.cloudinary\.com\//i.test(s)) s = s.replace(/^http:\/\//i, "https://");
  const gd =
    s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    s.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (gd && gd[1]) return `https://drive.google.com/thumbnail?id=${gd[1]}&sz=w1000`;
  if (/^(javascript|vbscript|file):/i.test(s)) return "";
  if (s.startsWith("https://") || s.startsWith("http://") || s.startsWith("./") || s.startsWith("/")) {
    return s;
  }
  if (/^(assets|images|img|foto)\//i.test(s)) return "./" + s.replace(/^\.?\//, "");
  return "";
};

const getItemPhotos = (item) => {
  if (!item || typeof item !== "object") return [];
  const out = [];
  const push = (v) => {
    if (Array.isArray(v)) {
      v.forEach(push);
      return;
    }
    const n = normalizeImageSrc(v);
    if (n && !out.includes(n)) out.push(n);
  };
  if (item.fotos) push(item.fotos);
  if (item.foto) push(item.foto);
  if (item.fotoUrl) push(item.fotoUrl);
  if (item.image) push(item.image);
  if (item.gambar) push(item.gambar);
  return out;
};

const isSafeUrl = (url = "") => {
  const s = String(url || "").trim();
  if (!s) return false;
  return (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("./") ||
    s.startsWith("/") ||
    s.startsWith("assets/")
  );
};

const normalizeWA = (phone = "") => {
  let c = String(phone || "").replace(/\D/g, "");
  if (c.startsWith("0")) c = "62" + c.slice(1);
  else if (c.startsWith("8")) c = "62" + c;
  return c;
};

const makeWaUrl = (phone, msg = "") =>
  `https://wa.me/${normalizeWA(phone)}?text=${encodeURIComponent(msg)}`;

const formatRupiah = (val = 0) =>
  "Rp " + Math.round(Number(val) || 0).toLocaleString("id-ID");

const formatRupiahSingkat = (val = 0) => {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toFixed(2).replace(".", ",")} M`;
  if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toFixed(1).replace(".", ",")} Jt`;
  if (abs >= 1e3) return `${sign}Rp ${(abs / 1e3).toFixed(0)} Rb`;
  return `${sign}Rp ${abs}`;
};

const formatTanggal = (ms) => {
  const t = toMillisSafe(ms);
  if (!t) return "-";
  try {
    return new Date(t).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "-";
  }
};

const getInitials = (name = "") => {
  const skip = new Set(["h.", "hj.", "bd.", "dr.", "drs.", "ir.", "kh.", "bpk.", "ibu"]);
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !skip.has(w.toLowerCase()));
  const pool = words.length ? words : String(name || "DS").trim().split(/\s+/);
  return pool.slice(0, 2).map((w) => (w[0] || "").toUpperCase()).join("") || "DS";
};

const csvCell = (val) =>
  `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;

const downloadFile = (filename, content, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const buildPublicShareUrl = (type, id) => {
  try {
    const u = new URL("./", window.location.href);
    u.hash = `${encodeURIComponent(type)}=${encodeURIComponent(id)}`;
    return u.toString();
  } catch {
    return `./#${encodeURIComponent(type)}=${encodeURIComponent(id)}`;
  }
};

const makeSlugId = (prefix = "item") =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const getDomainLabel = (url = "") => {
  try {
    const u = new URL(url, window.location.origin);
    if (u.origin === window.location.origin) return "Berkas Lokal Desa";
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "Tautan Resmi";
  }
};

const compressImageFile = (file, maxWidth = 800, quality = 0.72, forCloud = false, maxChars = 160000) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("Berkas harus berupa gambar (JPG/PNG/WEBP)."));
    }
    if (file.size > 12 * 1024 * 1024) {
      return reject(new Error("Ukuran berkas gambar maksimal 12 MB."));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Gambar tidak dapat dimuat."));
      img.onload = () => {
        let w = Math.min(img.width, maxWidth);
        let q = quality;
        const draw = (tw, tq) => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, tw);
          canvas.height = Math.max(1, Math.round((img.height * canvas.width) / img.width));
          const ctx = canvas.getContext("2d");
          if (!ctx) return null;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL("image/jpeg", tq);
        };
        let out = draw(w, q);
        if (!out) return reject(new Error("Browser tidak mendukung kompresi gambar."));
        if (!forCloud) {
          let tries = 0;
          while (out.length > maxChars && tries < 5) {
            tries += 1;
            w = Math.max(320, Math.round(w * 0.78));
            q = Math.max(0.35, q - 0.1);
            const next = draw(w, q);
            if (next) out = next;
          }
        }
        resolve(out);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

const showToast = (msg, type = "success") => {
  const wrap = document.getElementById("adminToastContainer");
  if (!wrap) return;
  const cls = {
    success: "bg-desa-900 border-emerald-500 text-white",
    error: "bg-red-700 border-red-400 text-white",
    info: "bg-slate-800 border-sky-400 text-white"
  };
  const icon = {
    success: "fa-circle-check text-emerald-400",
    error: "fa-circle-exclamation text-red-200",
    info: "fa-circle-info text-sky-300"
  };
  const el = document.createElement("div");
  el.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold transition-all duration-300 translate-x-4 opacity-0 ${cls[type] || cls.info}`;
  el.innerHTML = `<i class="fa-solid ${icon[type] || icon.info} mt-0.5 shrink-0"></i><span>${escapeHtml(msg)}</span>`;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.remove("translate-x-4", "opacity-0"));
  setTimeout(() => {
    el.classList.add("opacity-0", "translate-x-4");
    setTimeout(() => el.remove(), 300);
  }, 3800);
};

const readLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

/**
 * Menyimpan perubahan lokal secara aman sambil MEMPERTAHANKAN seluruh properti
 * lain milik Portal Publik (`...existing`) agar tidak ada data yang tertimpa.
 */
const patchLocalStore = (patch = {}) => {
  try {
    const existing = readLocalStore() || {};
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ ...existing, ...patch }));
  } catch {
    showToast("Memori lokal browser penuh. Kurangi ukuran foto atau hapus data lama.", "error");
  }
};

// -------------------------------------------------------------------------
// D. STATE TUNGGAL PANEL ADMIN
// -------------------------------------------------------------------------
const state = {
  mode: "local", // "firebase" | "local"
  firebaseReady: false,
  auth: null,
  db: null,
  user: null,
  unsubs: [],
  activeTab: "ringkasan",

  // Status sinkronisasi per koleksi
  colStatus: {},
  liveHasDocs: {
    kontakDarurat: false,
    formulir: false,
    online: false,
    layanan: false,
    struktur: false,
    keuangan: false
  },

  // Data dinamis dari Firestore / LocalStorage
  liveLaporan: [],
  liveLapak: [],
  liveBerita: [],
  liveDarurat: [],
  liveBillboard: [],
  liveKontakDarurat: null,
  liveFormulir: null,
  liveOnline: null,
  liveLayanan: null,
  liveStruktur: null,
  liveKeuangan: null,
  livePengaturan: null,

  // Filter & pencarian per tab
  filterLaporanStatus: "Semua",
  filterLaporanKategori: "Semua",
  searchLaporan: "",

  filterLapakJenis: "Semua",
  filterLapakVerified: "Semua",
  searchLapak: "",

  filterDaruratStatus: "Semua",

  filterBeritaKategori: "Semua",
  searchBerita: "",

  searchFormulir: "",
  searchStruktur: "",
  filterStrukturKategori: "Semua",

  selectedKeuanganYear: "",
  filterKeuanganTipe: "Semua",
  searchKeuangan: "",

  // Penampung sementara foto di modal form (mendukung multi-foto & 1 foto)
  modalPhotos: [],
  modalMaxPhotos: 5,
  modalPhotoFolder: "umum",

  // Galeri pratinjau lightbox aman (tanpa menyisipkan base64 di onclick)
  previewGallery: { photos: [], index: 0, caption: "" }
};

// -------------------------------------------------------------------------
// E. GETTER DATA TERPADU (LIVE > LOCAL OVERRIDE > BASE data.js)
// -------------------------------------------------------------------------
const getPengaturan = () => ({
  ...BASE_PENGATURAN,
  ...(state.livePengaturan || {})
});

const getLaporanList = () =>
  [...state.liveLaporan].sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));

const getLapakList = () =>
  [...state.liveLapak].sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));

const getBeritaList = () =>
  [...state.liveBerita].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      toMillisSafe(b.tanggal || b.createdAt) - toMillisSafe(a.tanggal || a.createdAt)
  );

const getDaruratLogList = () =>
  [...state.liveDarurat].sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));

const getBillboardList = () =>
  [...state.liveBillboard].sort(
    (a, b) =>
      (Number(a.urutan) || 0) - (Number(b.urutan) || 0) ||
      toMillisSafe(b.updatedAt || b.tanggal || b.createdAt) -
        toMillisSafe(a.updatedAt || a.tanggal || a.createdAt)
  );

const getKontakDaruratList = () => {
  const src = Array.isArray(state.liveKontakDarurat) ? state.liveKontakDarurat : BASE_DARURAT;
  return [...src].sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
};

const getFormulirList = () => {
  const src = Array.isArray(state.liveFormulir) ? state.liveFormulir : BASE_FORMULIR;
  return [...src].sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
};

const getOnlineList = () => {
  const src = Array.isArray(state.liveOnline) ? state.liveOnline : BASE_ONLINE;
  return [...src].sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
};

const getLayananList = () => {
  const src = Array.isArray(state.liveLayanan) ? state.liveLayanan : BASE_LAYANAN;
  return [...src].sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
};

const getStrukturList = () => {
  const base = BASE_STRUKTUR.map((b, i) => ({ ...b, urutan: b.urutan ?? i + 1 }));
  if (!Array.isArray(state.liveStruktur) || !state.liveStruktur.length) return base;

  const baseMap = new Map(base.map((b) => [String(b.id), b]));
  const hasIncomplete = state.liveStruktur.some((r) => !r.nama && !r.jabatan && !r.deleted);
  const allInBase = state.liveStruktur.every((r) => baseMap.has(String(r.id)));
  const isPartial = hasIncomplete || (state.liveStruktur.length <= 4 && allInBase);

  let rows = [];
  if (isPartial) {
    const liveMap = new Map(state.liveStruktur.map((r) => [String(r.id), r]));
    rows = base
      .map((b) => {
        const patch = liveMap.get(String(b.id));
        return patch ? { ...b, ...patch } : b;
      })
      .filter((r) => r.deleted !== true);
    state.liveStruktur.forEach((r) => {
      if (!baseMap.has(String(r.id)) && r.deleted !== true && (r.nama || r.jabatan)) {
        rows.push(r);
      }
    });
  } else {
    rows = state.liveStruktur
      .filter((r) => r && r.deleted !== true && (r.nama || r.jabatan))
      .map((r, i) => {
        const match = baseMap.get(String(r.id));
        return {
          ...(match ? { color: match.color, baganSlot: match.baganSlot } : {}),
          ...r,
          urutan: Number(r.urutan) || i + 1
        };
      });
  }
  return rows.sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
};

const getKeuanganMap = () =>
  state.liveKeuangan && Object.keys(state.liveKeuangan).length
    ? state.liveKeuangan
    : clone(BASE_KEUANGAN);

const getSortedKeuanganYears = () =>
  Object.keys(getKeuanganMap()).sort((a, b) => Number(b) - Number(a));

const ensureActiveKeuanganYear = () => {
  const years = getSortedKeuanganYears();
  if (!years.length) {
    state.selectedKeuanganYear = "";
    return "";
  }
  if (!years.includes(state.selectedKeuanganYear)) {
    state.selectedKeuanganYear = years[0];
  }
  return state.selectedKeuanganYear;
};

// -------------------------------------------------------------------------
// F. HELPER PERSISTENSI LOCAL & FIRESTORE (SELARAS 100% DENGAN app.js)
// -------------------------------------------------------------------------
const loadLocalState = () => {
  const local = readLocalStore() || {};
  state.liveLaporan = Array.isArray(local.liveLaporan) ? local.liveLaporan : clone(BASE_LAPORAN);
  state.liveLapak = Array.isArray(local.liveLapak) ? local.liveLapak : clone(BASE_LAPAK);
  state.liveBerita = Array.isArray(local.liveBerita) ? local.liveBerita : clone(BASE_BERITA);
  state.liveDarurat = Array.isArray(local.liveDarurat) ? local.liveDarurat : [];
  state.liveBillboard = Array.isArray(local.customBillboard)
    ? local.customBillboard
    : clone(BASE_BILLBOARD);
  state.liveKontakDarurat = Array.isArray(local.customDarurat) ? local.customDarurat : null;
  state.liveFormulir = Array.isArray(local.customFormulir) ? local.customFormulir : null;
  state.liveOnline = Array.isArray(local.customOnline) ? local.customOnline : null;
  state.liveLayanan = Array.isArray(local.customLayanan) ? local.customLayanan : null;
  state.liveStruktur = Array.isArray(local.customStruktur) ? local.customStruktur : null;
  state.liveKeuangan =
    local.customKeuangan && typeof local.customKeuangan === "object"
      ? local.customKeuangan
      : null;
  state.livePengaturan =
    local.customPengaturan && typeof local.customPengaturan === "object"
      ? local.customPengaturan
      : null;
  ensureActiveKeuanganYear();
};

const clearListeners = () => {
  state.unsubs.forEach((fn) => {
    try { fn(); } catch { /* abaikan */ }
  });
  state.unsubs = [];
};

const setAdminConnBadge = (mode, text) => {
  const dot = document.getElementById("adminConnDot");
  const txt = document.getElementById("adminConnText");
  const loginBadge = document.getElementById("loginConnBadge");
  if (dot) {
    dot.className =
      mode === "online"
        ? "w-2 h-2 rounded-full bg-emerald-500"
        : mode === "error"
          ? "w-2 h-2 rounded-full bg-red-500"
          : "w-2 h-2 rounded-full bg-amber-400 animate-pulse";
  }
  if (txt) txt.textContent = text;
  if (loginBadge) {
    const dotCls =
      mode === "online"
        ? "bg-emerald-500"
        : mode === "error"
          ? "bg-red-500"
          : "bg-amber-400";
    loginBadge.innerHTML = `<span class="w-2 h-2 rounded-full ${dotCls}"></span> ${escapeHtml(text)}`;
  }
};

const attachAdminListeners = () => {
  if (!state.db) return;
  clearListeners();
  state.colStatus = {};

  const track = (key, colName, status, count = 0, err = "") => {
    state.colStatus[key] = { colName, status, count, err };
  };

  const listenCol = (key, colName, onData) => {
    if (!colName) return;
    state.unsubs.push(
      onSnapshot(
        collection(state.db, colName),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...(d.data() || {}) }));
          track(key, colName, rows.length ? "ok" : "empty", rows.length);
          onData(rows, snap);
          updateNavBadges();
          if (state.activeTab === "ringkasan") renderRingkasan();
        },
        (err) => {
          const code = String(err?.code || err?.message || "error");
          console.warn(`Admin listener (${key} -> ${colName}):`, code);
          track(key, colName, code === "permission-denied" ? "denied" : "error", 0, code);
          if (code === "permission-denied") {
            setAdminConnBadge("error", "Cek Rules Firestore");
          }
          if (state.activeTab === "ringkasan") renderRingkasan();
        }
      )
    );
  };

  listenCol("laporan", COL.laporan, (rows) => {
    state.liveLaporan = rows;
    if (state.activeTab === "laporan") renderLaporanTab();
  });

  listenCol("lapak", COL.lapak, (rows) => {
    state.liveLapak = rows;
    if (state.activeTab === "lapak") renderLapakTab();
  });

  listenCol("darurat", COL.darurat, (rows) => {
    state.liveDarurat = rows;
    if (state.activeTab === "darurat") renderDaruratTab();
  });

  listenCol("berita", COL.berita, (rows) => {
    state.liveBerita = rows;
    if (state.activeTab === "berita") renderBeritaTab();
  });

  listenCol("billboard", COL.billboard, (rows) => {
    state.liveBillboard = rows;
    if (state.activeTab === "billboard") renderBillboardTab();
  });

  listenCol("kontakDarurat", COL.kontakDarurat, (rows) => {
    state.liveHasDocs.kontakDarurat = rows.length > 0;
    state.liveKontakDarurat = rows.length ? rows : null;
    if (state.activeTab === "darurat") renderDaruratTab();
  });

  listenCol("formulir", COL.formulir, (rows) => {
    state.liveHasDocs.formulir = rows.length > 0;
    state.liveFormulir = rows.length ? rows : null;
    if (state.activeTab === "formulir") renderFormulirTab();
  });

  listenCol("online", COL.online, (rows) => {
    state.liveHasDocs.online = rows.length > 0;
    state.liveOnline = rows.length ? rows : null;
    if (state.activeTab === "online") renderOnlineTab();
  });

  listenCol("layanan", COL.layanan, (rows) => {
    state.liveHasDocs.layanan = rows.length > 0;
    state.liveLayanan = rows.length ? rows : null;
    if (state.activeTab === "layanan") renderLayananTab();
  });

  listenCol("struktur", COL.struktur, (rows) => {
    state.liveHasDocs.struktur = rows.length > 0;
    state.liveStruktur = rows.length ? rows : null;
    if (state.activeTab === "struktur") renderStrukturTab();
  });

  listenCol("keuangan", COL.keuangan, (rows) => {
    const map = {};
    rows.forEach((d) => {
      const list = Array.isArray(d.items)
        ? d.items
        : Array.isArray(d.rows)
          ? d.rows
          : Array.isArray(d.data)
            ? d.data
            : null;
      if (list) map[String(d.id)] = list;
    });
    state.liveHasDocs.keuangan = Object.keys(map).length > 0;
    state.liveKeuangan = Object.keys(map).length ? map : null;
    ensureActiveKeuanganYear();
    if (state.activeTab === "keuangan") renderKeuanganTab();
  });

  listenCol("pengaturan", COL.pengaturan, (rows) => {
    const utama = rows.find((r) => String(r.id).toLowerCase() === "utama") ||
      rows.find((r) => r.namaDesa || r.waAdmin || r.teleponKantor);
    if (utama) {
      const clean = { ...utama };
      delete clean.id;
      state.livePengaturan = clean;
      if (state.activeTab === "pengaturan") renderPengaturanTab();
    }
  });
};

/**
 * Menyimpan array CMS secara utuh (1 doc per item) via batch Firestore
 * saat koleksi di Firestore masih kosong agar data bawaan `data.js` tidak hilang.
 */
const batchSaveFullCollection = async (colName, items = []) => {
  const batch = writeBatch(state.db);
  items.forEach((item, idx) => {
    const id = String(item.id || makeSlugId("item"));
    const payload = { ...item, id, urutan: item.urutan ?? idx + 1, updatedAt: Date.now() };
    batch.set(doc(state.db, colName, id), payload, { merge: false });
  });
  await batch.commit();
};

/**
 * Helper unggah foto modal (Cloudinary CDN jika aktif, atau base64 terkompresi
 * dengan proteksi batas dokumen Firestore).
 */
const resolveModalPhotos = async (folder, statusBtnEl = null) => {
  const raw = state.modalPhotos.slice(0, state.modalMaxPhotos);
  const useCloud = state.mode === "firebase" && isCloudinaryConfigured();
  const out = [];
  let totalBase64 = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const src = raw[i];
    if (src.startsWith("data:image/") && useCloud) {
      if (statusBtnEl) {
        statusBtnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto (${i + 1}/${raw.length})...`;
      }
      const url = await uploadImageToCloudinary(src, folder);
      out.push(url);
    } else {
      if (src.startsWith("data:image/")) {
        totalBase64 += src.length;
        if (state.mode === "firebase" && totalBase64 > MAX_BASE64_TOTAL_CHARS) {
          throw new Error(
            "Total ukuran foto melebihi batas dokumen Firestore (Cloudinary belum aktif). Kurangi jumlah foto atau aktifkan Cloudinary."
          );
        }
      }
      out.push(src);
    }
  }
  return out;
};

// -------------------------------------------------------------------------
// G. LOGIN, LOGOUT, & NAVIGASI DASHBOARD
// -------------------------------------------------------------------------
const populateLogoFallbacks = () => {
  const k = document.getElementById("admKemendesFb");
  const kr = document.getElementById("admKarawangFb");
  if (k) k.innerHTML = FALLBACK_KEMENDES_SVG;
  if (kr) kr.innerHTML = FALLBACK_KARAWANG_SVG;
};

const showLoginError = (msg = "") => {
  const box = document.getElementById("loginErrorBox");
  const txt = document.getElementById("loginErrorText");
  if (!box || !txt) return;
  if (!msg) {
    box.classList.add("hidden");
    txt.textContent = "";
    return;
  }
  txt.textContent = msg;
  box.classList.remove("hidden");
};

const showDashboardUI = (emailLabel) => {
  document.getElementById("adminLoginScreen")?.classList.add("hidden");
  document.getElementById("adminDashboard")?.classList.remove("hidden");
  const emailEl = document.getElementById("sidebarAdminEmail");
  if (emailEl) emailEl.textContent = emailLabel || "admin@siduru.desa";
  updateNavBadges();
  switchTab(state.activeTab || "ringkasan");
};

const showLoginUI = () => {
  document.getElementById("adminDashboard")?.classList.add("hidden");
  document.getElementById("adminLoginScreen")?.classList.remove("hidden");
};

const mapAuthError = (err) => {
  const code = String(err?.code || "");
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email atau kata sandi admin tidak sesuai.";
  }
  if (code === "auth/invalid-email") return "Format email tidak valid.";
  if (code === "auth/too-many-requests") {
    return "Terlalu banyak percobaan login gagal. Tunggu beberapa saat lalu coba lagi.";
  }
  if (code === "auth/network-request-failed") {
    return "Gagal terhubung ke server Firebase. Periksa koneksi internet Anda.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Metode login Email/Password belum diaktifkan di Firebase Console.";
  }
  if (code === "auth/unauthorized-domain") {
    return `Domain "${window.location.hostname}" belum terdaftar di Authorized domains Firebase Auth.`;
  }
  return err?.message || "Gagal masuk ke Panel Admin.";
};

const initAuthAndBackend = () => {
  populateLogoFallbacks();
  const banner = document.getElementById("loginModeBanner");
  const emailInput = document.getElementById("loginEmail");

  if (!isFirebaseConfigured()) {
    state.mode = "local";
    state.firebaseReady = false;
    setAdminConnBadge("local", "Mode Demo Lokal");
    if (emailInput && !emailInput.value) emailInput.value = ADMIN_CONFIG.demoEmailHint || "";
    if (banner && ADMIN_CONFIG.enableLocalDemoLogin !== false) {
      banner.classList.remove("hidden");
      banner.innerHTML = `
        <div class="space-y-2">
          <p class="font-bold"><i class="fa-solid fa-flask mr-1"></i> Mode Demo Lokal Aktif</p>
          <p>Firebase belum dikonfigurasi pada <code>js/firebase-config.js</code>. Perubahan disimpan di browser ini (LocalStorage) untuk uji coba bersama Portal Publik.</p>
          <button type="button" id="btnEnterDemoDirect"
                  class="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition">
            Masuk Langsung ke Mode Demo Lokal
          </button>
        </div>`;
      document.getElementById("btnEnterDemoDirect")?.addEventListener("click", () => {
        enterLocalDemo(ADMIN_CONFIG.demoEmailHint || "demo@siduru.local");
      });
    }

    loadLocalState();
    try {
      const savedDemo = sessionStorage.getItem(DEMO_SESSION_KEY);
      if (savedDemo) showDashboardUI(savedDemo);
      else showLoginUI();
    } catch {
      showLoginUI();
    }
    return;
  }

  state.mode = "firebase";
  setAdminConnBadge("connecting", "Menghubungkan...");
  if (banner) banner.classList.add("hidden");

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(app);
    state.db = getFirestore(app);
    state.firebaseReady = true;

    onAuthStateChanged(state.auth, async (user) => {
      // Tolak sesi anonim milik warga dari portal publik!
      if (!user || user.isAnonymous) {
        clearListeners();
        state.user = null;
        setAdminConnBadge("online", "Firebase Siap");
        showLoginUI();
        return;
      }

      const email = String(user.email || "").toLowerCase();
      const allowed = Array.isArray(ADMIN_CONFIG.allowedEmails)
        ? ADMIN_CONFIG.allowedEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
        : [];
      if (allowed.length && !allowed.includes(email)) {
        try { await signOut(state.auth); } catch { /* abaikan */ }
        showLoginError("Akun email ini tidak terdaftar sebagai admin resmi SIDURU.");
        showLoginUI();
        return;
      }

      state.user = user;
      setAdminConnBadge("online", "Online Real-Time");
      attachAdminListeners();
      showDashboardUI(user.email || user.uid);
    });
  } catch (err) {
    console.error("Admin Firebase init error:", err);
    setAdminConnBadge("error", "Gagal Koneksi");
    showLoginError(mapAuthError(err));
    showLoginUI();
  }
};

const enterLocalDemo = (email) => {
  const label = `${email} (Demo Lokal)`;
  try {
    sessionStorage.setItem(DEMO_SESSION_KEY, label);
  } catch { /* abaikan */ }
  loadLocalState();
  showDashboardUI(label);
  showToast("Masuk ke Panel Admin dalam Mode Demo Lokal.", "info");
};

const toggleSidebar = (open) => {
  const sb = document.getElementById("adminSidebar");
  const bd = document.getElementById("adminSidebarBackdrop");
  if (!sb || !bd) return;
  if (open) {
    sb.classList.remove("-translate-x-full");
    bd.classList.remove("hidden");
  } else {
    sb.classList.add("-translate-x-full");
    bd.classList.add("hidden");
  }
};

const switchTab = (tab = "ringkasan") => {
  const target = TAB_META[tab] ? tab : "ringkasan";
  state.activeTab = target;

  document.querySelectorAll(".adm-tab-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`tab-${target}`)?.classList.remove("hidden");

  document.querySelectorAll(".adm-tab-btn").forEach((btn) => {
    const active = btn.dataset.adminTab === target;
    btn.classList.toggle("bg-desa-800", active);
    btn.classList.toggle("text-padi-400", active);
    btn.classList.toggle("shadow-sm", active);
    btn.classList.toggle("text-desa-100", !active);
    btn.classList.toggle("hover:bg-desa-900", !active);
  });

  const meta = TAB_META[target];
  const tEl = document.getElementById("adminHeaderTitle");
  const sEl = document.getElementById("adminHeaderSub");
  if (tEl) tEl.textContent = meta.title;
  if (sEl) sEl.textContent = meta.sub;

  toggleSidebar(false);
  renderActiveTab();
};

const renderActiveTab = () => {
  switch (state.activeTab) {
    case "ringkasan": return renderRingkasan();
    case "laporan": return renderLaporanTab();
    case "lapak": return renderLapakTab();
    case "darurat": return renderDaruratTab();
    case "berita": return renderBeritaTab();
    case "billboard": return renderBillboardTab();
    case "formulir": return renderFormulirTab();
    case "online": return renderOnlineTab();
    case "layanan": return renderLayananTab();
    case "keuangan": return renderKeuanganTab();
    case "struktur": return renderStrukturTab();
    case "pengaturan": return renderPengaturanTab();
    default: return renderRingkasan();
  }
};

const updateNavBadges = () => {
  const setBadge = (id, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
      el.textContent = String(count);
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  };
  setBadge("badgeNavLaporan", state.liveLaporan.filter((x) => (x.status || "Menunggu Verifikasi") === "Menunggu Verifikasi").length);
  setBadge("badgeNavLapak", state.liveLapak.filter((x) => !x.verified).length);
  setBadge("badgeNavDarurat", state.liveDarurat.filter((x) => (x.status || "Menunggu Respon") === "Menunggu Respon").length);
};

// -------------------------------------------------------------------------
// H. MODAL FORM, DIALOG KONFIRMASI, & MULTI-FOTO MANAGER
// -------------------------------------------------------------------------
const syncBodyLock = () => {
  const fOpen = !document.getElementById("adminFormModal")?.classList.contains("hidden");
  const dOpen = !document.getElementById("adminDialogModal")?.classList.contains("hidden");
  document.body.style.overflow = fOpen || dOpen ? "hidden" : "";
};

const openFormModal = (html) => {
  const m = document.getElementById("adminFormModal");
  const box = document.getElementById("adminFormModalBox");
  if (!m || !box) return;
  box.innerHTML = html;
  m.classList.remove("hidden");
  m.classList.add("flex");
  syncBodyLock();
};

const closeFormModal = () => {
  const m = document.getElementById("adminFormModal");
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  state.modalPhotos = [];
  syncBodyLock();
};

const openDialog = (html) => {
  const m = document.getElementById("adminDialogModal");
  const box = document.getElementById("adminDialogModalBox");
  if (!m || !box) return;
  box.innerHTML = html;
  m.classList.remove("hidden");
  m.classList.add("flex");
  syncBodyLock();
};

const closeDialog = () => {
  const m = document.getElementById("adminDialogModal");
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  syncBodyLock();
};

const confirmAction = ({ title, message, confirmLabel = "Ya, Lanjutkan", danger = true, onConfirm }) => {
  window.__siduruAdminPendingConfirm = onConfirm;
  openDialog(`
    <div class="text-center space-y-3">
      <div class="w-12 h-12 mx-auto rounded-2xl ${danger ? "bg-red-100 text-red-600" : "bg-desa-100 text-desa-700"} flex items-center justify-center text-xl">
        <i class="fa-solid ${danger ? "fa-triangle-exclamation" : "fa-circle-question"}"></i>
      </div>
      <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(title)}</h3>
      <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(message)}</p>
      <div class="flex gap-2 pt-2">
        <button type="button" onclick="siduruAdmin.closeDialog()" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Batal</button>
        <button type="button" onclick="siduruAdmin.runPendingConfirm()" class="flex-1 py-2.5 rounded-xl ${danger ? "bg-red-600 hover:bg-red-700" : "bg-desa-800 hover:bg-desa-900"} text-xs font-extrabold text-white">${escapeHtml(confirmLabel)}</button>
      </div>
    </div>`);
};

const renderModalPhotoUploader = () => {
  const grid = document.getElementById("modalPhotoGrid");
  const count = document.getElementById("modalPhotoCount");
  if (count) count.textContent = `${state.modalPhotos.length}/${state.modalMaxPhotos} foto`;
  if (!grid) return;
  if (!state.modalPhotos.length) {
    grid.innerHTML = "";
    return;
  }
  grid.innerHTML = state.modalPhotos
    .map(
      (src, idx) => `
      <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group">
        <img src="${escapeHtml(src)}" alt="Foto ${idx + 1}" class="w-full h-full object-cover" />
        <button type="button" onclick="siduruAdmin.removeModalPhoto(${idx})" title="Hapus foto"
                class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white text-[10px] flex items-center justify-center shadow">
          <i class="fa-solid fa-xmark"></i>
        </button>
        ${
          idx === 0
            ? `<span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[8px] font-bold">UTAMA</span>`
            : `<button type="button" onclick="siduruAdmin.setModalPhotoPrimary(${idx})" title="Jadikan foto utama"
                       class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-white/90 hover:bg-white text-slate-800 text-[8px] font-bold shadow">
                 Utama
               </button>`
        }
      </div>`
    )
    .join("");
};

const buildPhotoUploaderHtml = (label, maxPhotos = 5, folder = "umum") => {
  state.modalMaxPhotos = maxPhotos;
  state.modalPhotoFolder = folder;
  const cloudTip =
    state.mode === "firebase" && isCloudinaryConfigured()
      ? "Diunggah otomatis ke Cloudinary CDN (resolusi tinggi & ringan)."
      : "Cloudinary belum aktif — gambar dikompresi otomatis sebagai base64.";
  return `
    <div class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <label class="block text-xs font-bold text-slate-700">${escapeHtml(label)}</label>
        <span id="modalPhotoCount" class="text-[11px] font-bold text-desa-700">0/${maxPhotos} foto</span>
      </div>
      <label class="flex flex-col items-center justify-center w-full border-2 border-dashed border-desa-300 hover:border-desa-600 rounded-2xl p-4 cursor-pointer bg-desa-50/40 transition">
        <input id="modalPhotoInput" type="file" accept="image/*" ${maxPhotos > 1 ? "multiple" : ""} class="hidden" />
        <i class="fa-solid fa-cloud-arrow-up text-2xl text-desa-600 mb-1"></i>
        <p class="text-xs font-bold text-slate-800">Ketuk untuk pilih gambar (JPG/PNG/WEBP)</p>
        <p class="text-[10px] text-slate-500 text-center mt-0.5">${escapeHtml(cloudTip)}</p>
      </label>
      <div id="modalPhotoGrid" class="grid ${maxPhotos === 1 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3 sm:grid-cols-5"} gap-2"></div>
    </div>`;
};

const bindModalPhotoInput = () => {
  renderModalPhotoUploader();
  const input = document.getElementById("modalPhotoInput");
  if (!input) return;
  input.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const useCloud = state.mode === "firebase" && isCloudinaryConfigured();

    let toTake = files;
    if (state.modalMaxPhotos === 1) {
      state.modalPhotos = [];
      toTake = files.slice(0, 1);
    } else {
      const remain = state.modalMaxPhotos - state.modalPhotos.length;
      if (remain <= 0) {
        showToast(`Maksimal ${state.modalMaxPhotos} foto telah tercapai.`, "info");
        input.value = "";
        return;
      }
      toTake = files.slice(0, remain);
    }

    showToast(`Memproses ${toTake.length} gambar...`, "info");
    for (const file of toTake) {
      try {
        const dataUrl = await compressImageFile(
          file,
          useCloud ? 1280 : state.modalMaxPhotos === 1 ? 600 : 680,
          useCloud ? 0.82 : 0.6,
          useCloud,
          state.modalMaxPhotos === 1 ? 140000 : 120000
        );
        state.modalPhotos.push(dataUrl);
      } catch (err) {
        showToast(err?.message || "Gagal memproses satu gambar.", "error");
      }
    }
    input.value = "";
    renderModalPhotoUploader();
  });
};

const openGalleryDialog = (photos = [], startIndex = 0, caption = "") => {
  if (!photos.length) return;
  state.previewGallery = {
    photos,
    index: Math.max(0, Math.min(photos.length - 1, Number(startIndex) || 0)),
    caption
  };
  const { index } = state.previewGallery;
  const multi = photos.length > 1;
  openDialog(`
    <div class="space-y-3">
      <div class="relative rounded-2xl overflow-hidden bg-slate-900">
        <img id="admPreviewImg" src="${escapeHtml(photos[index])}" alt="${escapeHtml(caption)}" class="w-full max-h-[65vh] object-contain mx-auto" />
        ${
          multi
            ? `<span id="admPreviewCounter" class="absolute top-2 right-2 px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">${index + 1} / ${photos.length}</span>
               <button type="button" onclick="siduruAdmin.stepPreviewGallery(-1)" class="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow"><i class="fa-solid fa-chevron-left text-xs"></i></button>
               <button type="button" onclick="siduruAdmin.stepPreviewGallery(1)" class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow"><i class="fa-solid fa-chevron-right text-xs"></i></button>`
            : ""
        }
      </div>
      ${caption ? `<p class="text-xs font-semibold text-slate-700 text-center">${escapeHtml(caption)}</p>` : ""}
      <button type="button" onclick="siduruAdmin.closeDialog()" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">Tutup</button>
    </div>`);
};

const modalHeaderHtml = (title, sub = "") => `
  <div class="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
    <div>
      <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(title)}</h3>
      ${sub ? `<p class="text-xs text-slate-500">${escapeHtml(sub)}</p>` : ""}
    </div>
    <button type="button" onclick="siduruAdmin.closeFormModal()" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
      <i class="fa-solid fa-xmark"></i>
    </button>
  </div>`;

// -------------------------------------------------------------------------
// I. RENDERER 12 TAB DASHBOARD ADMIN
// -------------------------------------------------------------------------

// --- TAB 1: RINGKASAN ---
const renderRingkasan = () => {
  const sec = document.getElementById("tab-ringkasan");
  if (!sec) return;

  const p = getPengaturan();
  const laporan = getLaporanList();
  const lapak = getLapakList();
  const darurat = getDaruratLogList();
  const berita = getBeritaList();
  const billboard = getBillboardList();
  const formulir = getFormulirList();
  const online = getOnlineList();
  const layanan = getLayananList();
  const struktur = getStrukturList();

  const lapPending = laporan.filter((x) => (x.status || "Menunggu Verifikasi") === "Menunggu Verifikasi").length;
  const lapakUnver = lapak.filter((x) => !x.verified).length;
  const darPending = darurat.filter((x) => (x.status || "Menunggu Respon") === "Menunggu Respon").length;

  const year = ensureActiveKeuanganYear();
  const keuItems = Array.isArray(getKeuanganMap()[year]) ? getKeuanganMap()[year] : [];
  const belPagu = keuItems.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = keuItems.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;

  const cloudOn = state.mode === "firebase" && isCloudinaryConfigured();
  const diagEntries = Object.entries(state.colStatus || {});

  sec.innerHTML = `
    <div class="hero-pattern bg-desa-900 bg-gradient-to-br from-desa-950 via-desa-800 to-desa-700 text-white rounded-3xl p-6 sm:p-7 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span class="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20">
            ${state.mode === "firebase" ? "Online Real-Time Firestore" : "Mode Demo Lokal"}
          </span>
          <span class="px-2.5 py-0.5 rounded-full ${cloudOn ? "bg-emerald-400/20 text-emerald-100 border border-emerald-300/30" : "bg-amber-400/20 text-amber-100 border border-amber-300/30"}">
            <i class="fa-solid ${cloudOn ? "fa-cloud-arrow-up" : "fa-hard-drive"} mr-1"></i>
            ${cloudOn ? "Cloudinary CDN Aktif" : "Foto Kompresi Lokal"}
          </span>
        </div>
        <h2 class="text-xl sm:text-2xl font-black">Selamat Bertugas, Admin ${escapeHtml(p.namaDesa)}</h2>
        <p class="text-xs sm:text-sm text-desa-100 max-w-2xl">Kelola laporan warga, verifikasi UMKM, siaga darurat, berita multi-foto, spanduk beranda, formulir, dan APBDes dari satu panel terpadu.</p>
      </div>
      <div class="flex flex-wrap gap-2 shrink-0">
        <button type="button" onclick="siduruAdmin.switchTab('berita'); siduruAdmin.openBeritaModal('');"
                class="px-4 py-2.5 rounded-xl bg-padi-500 hover:bg-padi-400 text-desa-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-plus"></i> Tulis Berita
        </button>
        <button type="button" onclick="siduruAdmin.switchTab('billboard'); siduruAdmin.openBillboardModal('');"
                class="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-rectangle-ad"></i> Billboard
        </button>
      </div>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <button type="button" onclick="siduruAdmin.switchTab('laporan')" class="card-hover text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-soft space-y-2">
        <div class="flex items-center justify-between">
          <span class="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center"><i class="fa-solid fa-bullhorn"></i></span>
          ${lapPending ? `<span class="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black">${lapPending} baru</span>` : ""}
        </div>
        <p class="text-2xl font-black text-slate-900 tabular-nums">${laporan.length}</p>
        <p class="text-[11px] font-semibold text-slate-500">Laporan Warga</p>
      </button>

      <button type="button" onclick="siduruAdmin.switchTab('lapak')" class="card-hover text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-soft space-y-2">
        <div class="flex items-center justify-between">
          <span class="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center"><i class="fa-solid fa-store"></i></span>
          ${lapakUnver ? `<span class="px-2 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-black">${lapakUnver} tunggu</span>` : ""}
        </div>
        <p class="text-2xl font-black text-slate-900 tabular-nums">${lapak.length}</p>
        <p class="text-[11px] font-semibold text-slate-500">Lapak UMKM &amp; Jasa</p>
      </button>

      <button type="button" onclick="siduruAdmin.switchTab('darurat')" class="card-hover text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-soft space-y-2">
        <div class="flex items-center justify-between">
          <span class="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center"><i class="fa-solid fa-truck-medical"></i></span>
          ${darPending ? `<span class="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black animate-pulse">${darPending} aktif</span>` : ""}
        </div>
        <p class="text-2xl font-black text-slate-900 tabular-nums">${darurat.length}</p>
        <p class="text-[11px] font-semibold text-slate-500">Log Pos Darurat</p>
      </button>

      <button type="button" onclick="siduruAdmin.switchTab('keuangan')" class="card-hover text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-soft space-y-2">
        <div class="flex items-center justify-between">
          <span class="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center"><i class="fa-solid fa-chart-pie"></i></span>
          <span class="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">${belPct}%</span>
        </div>
        <p class="text-xl font-black text-slate-900 tabular-nums truncate">${formatRupiahSingkat(belPagu)}</p>
        <p class="text-[11px] font-semibold text-slate-500">Belanja APBDes ${escapeHtml(year || "-")}</p>
      </button>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      ${[
        ["berita", "Berita", berita.length, "fa-newspaper text-sky-600"],
        ["billboard", "Billboard", billboard.length, "fa-rectangle-ad text-amber-600"],
        ["formulir", "Formulir", formulir.length, "fa-file-arrow-down text-indigo-600"],
        ["online", "Online", online.length, "fa-globe text-cyan-600"],
        ["layanan", "Alur", layanan.length, "fa-list-check text-violet-600"],
        ["struktur", "Struktur", struktur.length, "fa-sitemap text-emerald-600"]
      ]
        .map(
          ([tab, lbl, cnt, ic]) => `
          <button type="button" onclick="siduruAdmin.switchTab('${tab}')"
                  class="bg-white hover:bg-slate-50 rounded-2xl p-3.5 border border-slate-200 flex items-center gap-3 transition">
            <i class="fa-solid ${ic} text-lg"></i>
            <div class="text-left">
              <p class="font-black text-base text-slate-900 leading-none tabular-nums">${cnt}</p>
              <p class="text-[10px] font-semibold text-slate-500 mt-1">${lbl}</p>
            </div>
          </button>`
        )
        .join("")}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-6 bg-white rounded-3xl p-5 border border-slate-200 shadow-soft space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-bullhorn text-orange-600 mr-1.5"></i>Laporan Warga Terbaru</h3>
          <button type="button" onclick="siduruAdmin.switchTab('laporan')" class="text-xs font-bold text-desa-700 hover:underline">Kelola Semua</button>
        </div>
        ${
          laporan.length
            ? laporan.slice(0, 4).map((l) => `
              <button type="button" onclick="siduruAdmin.openLaporanModal('${jsAttr(l.id)}')"
                      class="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-orange-50/70 border border-slate-200/70 flex items-center justify-between gap-3 transition">
                <div class="min-w-0">
                  <p class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(l.alamat)}</p>
                  <p class="text-[11px] text-slate-500 truncate">${escapeHtml(l.pelapor)} • ${escapeHtml(l.kategori)}</p>
                </div>
                <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  l.status === "Selesai Ditangani"
                    ? "bg-emerald-100 text-emerald-800"
                    : l.status === "Sedang Diproses"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-orange-100 text-orange-800"
                }">${escapeHtml(l.status || "Menunggu Verifikasi")}</span>
              </button>`).join("")
            : `<p class="text-xs text-slate-400 text-center py-6">Belum ada laporan warga masuk.</p>`
        }
      </div>

      <div class="lg:col-span-6 bg-white rounded-3xl p-5 border border-slate-200 shadow-soft space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-database text-desa-700 mr-1.5"></i>Status Sinkronisasi Koleksi</h3>
          <span class="text-[10px] font-mono text-slate-400">${state.mode === "firebase" ? "Firestore" : "LocalStorage"}</span>
        </div>
        ${
          state.mode === "firebase" && diagEntries.length
            ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                ${diagEntries.map(([key, info]) => {
                  const badgeCls =
                    info.status === "ok"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : info.status === "empty"
                        ? "bg-slate-50 text-slate-500 border-slate-200"
                        : "bg-red-50 text-red-700 border-red-200 font-bold";
                  const txt =
                    info.status === "ok"
                      ? `${info.count} doc`
                      : info.status === "empty"
                        ? "0 doc"
                        : info.status === "denied"
                          ? "DITOLAK"
                          : "ERR";
                  return `<div class="px-3 py-2 rounded-xl border ${badgeCls} flex items-center justify-between gap-2">
                    <span class="truncate">${escapeHtml(key)}</span>
                    <span class="shrink-0">${escapeHtml(txt)}</span>
                  </div>`;
                }).join("")}
              </div>`
            : `<div class="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
                 Panel berjalan dalam <strong>Mode Demo Lokal</strong>. Isi <code>js/firebase-config.js</code> dengan kunci proyek Firebase asli untuk mengaktifkan sinkronisasi real-time antar perangkat.
               </div>`
        }
      </div>
    </div>`;
};

// --- TAB 2: LAPORAN WARGA ---
const renderLaporanTab = () => {
  const sec = document.getElementById("tab-laporan");
  if (!sec) return;
  const q = state.searchLaporan.trim().toLowerCase();
  const list = getLaporanList().filter((l) => {
    const mS = state.filterLaporanStatus === "Semua" || (l.status || "Menunggu Verifikasi") === state.filterLaporanStatus;
    const mK = state.filterLaporanKategori === "Semua" || l.kategori === state.filterLaporanKategori;
    const mQ = !q || [l.pelapor, l.alamat, l.keterangan, l.kategori, l.tanggapanAdmin].some((v) => String(v || "").toLowerCase().includes(q));
    return mS && mK && mQ;
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">
        <select onchange="siduruAdmin.setFilterLaporanStatus(this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua" ${state.filterLaporanStatus === "Semua" ? "selected" : ""}>Semua Status</option>
          ${STATUS_LAPORAN.map((s) => `<option value="${escapeHtml(s)}" ${state.filterLaporanStatus === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
        <select onchange="siduruAdmin.setFilterLaporanKategori(this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua" ${state.filterLaporanKategori === "Semua" ? "selected" : ""}>Semua Kategori</option>
          ${KATEGORI_LAPORAN.map((k) => `<option value="${escapeHtml(k)}" ${state.filterLaporanKategori === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
        </select>
      </div>
      <div class="flex flex-wrap gap-2">
        <input type="search" value="${escapeHtml(state.searchLaporan)}" oninput="siduruAdmin.setSearch('laporan', this.value)"
               placeholder="Cari lokasi / pelapor..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-desa-600" />
        <button type="button" onclick="siduruAdmin.exportLaporanCSV()" class="px-3.5 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-solid fa-file-csv"></i> CSV
        </button>
      </div>
    </div>

    ${
      list.length
        ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            ${list.map((l) => {
              const photos = getItemPhotos(l);
              const st = l.status || "Menunggu Verifikasi";
              const stCls =
                st === "Selesai Ditangani"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : st === "Sedang Diproses"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-orange-50 text-orange-800 border-orange-200";
              return `
                <article class="bg-white rounded-3xl border border-slate-200 shadow-soft overflow-hidden flex flex-col">
                  <div class="relative aspect-[16/9] bg-orange-50 flex items-center justify-center overflow-hidden ${photos.length ? "cursor-pointer" : ""}"
                       ${photos.length ? `onclick="siduruAdmin.openItemPhoto('laporan', '${jsAttr(l.id)}', 0)"` : ""}>
                    ${
                      photos.length
                        ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(l.alamat)}" class="w-full h-full object-cover" />`
                        : `<i class="fa-solid fa-bullhorn text-3xl text-orange-300"></i>`
                    }
                    <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-white/95 ${stCls}">${escapeHtml(st)}</span>
                    ${photos.length > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">${photos.length} Foto</span>` : ""}
                  </div>
                  <div class="p-4 flex-1 flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2 text-[10px]">
                      <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold truncate">${escapeHtml(l.kategori)}</span>
                      <span class="text-slate-400 shrink-0">${formatTanggal(l.createdAt)}</span>
                    </div>
                    <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(l.alamat)}</h3>
                    <p class="text-[11px] font-semibold text-slate-500"><i class="fa-solid fa-user mr-1"></i>${escapeHtml(l.pelapor)} • <i class="fa-solid fa-thumbs-up text-orange-400 ml-1 mr-0.5"></i>${Number(l.dukungan || 0)}</p>
                    <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(l.keterangan)}</p>
                    ${l.tanggapanAdmin ? `<div class="mt-auto rounded-xl bg-desa-50 border border-desa-200 p-2.5 text-[11px] text-desa-950 line-clamp-2"><strong>Tanggapan:</strong> ${escapeHtml(l.tanggapanAdmin)}</div>` : ""}
                  </div>
                  <div class="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center gap-2 mt-auto">
                    <button type="button" onclick="siduruAdmin.openLaporanModal('${jsAttr(l.id)}')"
                            class="flex-1 py-2 px-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold transition">
                      <i class="fa-solid fa-pen-to-square mr-1"></i> Tindak Lanjut
                    </button>
                    <button type="button" onclick="siduruAdmin.confirmDeleteDoc('laporan', '${jsAttr(l.id)}', 'Laporan di ${jsAttr(l.alamat)}')"
                            class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
                      <i class="fa-solid fa-trash-can text-xs"></i>
                    </button>
                  </div>
                </article>`;
            }).join("")}
          </div>`
        : `<div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-dashed border-slate-200">Tidak ada laporan warga yang cocok dengan filter.</div>`
    }`;
};

const openLaporanModal = (id) => {
  const item = state.liveLaporan.find((x) => x.id === id);
  if (!item) return;
  const photos = getItemPhotos(item);
  const waAdmin = getPengaturan().waAdmin;
  const shareUrl = buildPublicShareUrl("laporan", item.id);
  const waText = [
    `*UPDATE LAPORAN WARGA — SIDURU ${getPengaturan().namaDesa}*`,
    `Pelapor: ${item.pelapor}`,
    `Lokasi: ${item.alamat}`,
    `Status: ${item.status || "Menunggu Verifikasi"}`,
    `Tanggapan: ${item.tanggapanAdmin || "-"}`,
    `Tautan: ${shareUrl}`
  ].join("\n");

  openFormModal(`
    ${modalHeaderHtml("Tindak Lanjut Laporan Warga", item.pelapor + " • " + item.kategori)}
    <form id="admFormLaporan" class="p-6 space-y-4">
      ${
        photos.length
          ? `<div class="grid grid-cols-3 sm:grid-cols-5 gap-2">
               ${photos.map((src, i) => `
                 <button type="button" onclick="siduruAdmin.openItemPhoto('laporan', '${jsAttr(item.id)}', ${i})"
                         class="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                   <img src="${escapeHtml(src)}" alt="Bukti ${i + 1}" class="w-full h-full object-cover" />
                 </button>`).join("")}
             </div>`
          : `<p class="text-xs text-slate-400 italic">Tidak ada foto terlampir.</p>`
      }
      <div class="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
        <p class="font-extrabold text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(item.alamat)}</p>
        <p class="text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(item.keterangan)}</p>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Status Penanganan *</label>
        <select name="status" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-bold">
          ${STATUS_LAPORAN.map((s) => `<option value="${escapeHtml(s)}" ${(item.status || "Menunggu Verifikasi") === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Tanggapan Resmi Pemerintah Desa</label>
        <textarea name="tanggapanAdmin" rows="3" placeholder="Tulis progres atau penjelasan resmi yang tampil ke publik..."
                  class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm">${escapeHtml(item.tanggapanAdmin || "")}</textarea>
      </div>
      <div class="flex flex-wrap gap-2 pt-2">
        ${
          normalizeWA(waAdmin).length >= 8
            ? `<a href="${makeWaUrl(waAdmin, waText)}" target="_blank" rel="noopener noreferrer"
                  class="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5">
                 <i class="fa-brands fa-whatsapp"></i> Bagikan ke WA
               </a>`
            : ""
        }
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="ml-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Perubahan</button>
      </div>
    </form>`);

  document.getElementById("admFormLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const status = String(fd.get("status") || "Menunggu Verifikasi");
    const tanggapanAdmin = String(fd.get("tanggapanAdmin") || "").trim();
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const patch = { status, tanggapanAdmin, updatedAt: Date.now() };
      if (state.mode === "firebase") {
        await updateDoc(doc(state.db, COL.laporan, item.id), patch);
      } else {
        Object.assign(item, patch);
        patchLocalStore({ liveLaporan: state.liveLaporan });
        updateNavBadges();
        renderLaporanTab();
      }
      closeFormModal();
      showToast("Status & tanggapan laporan berhasil disimpan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal memperbarui laporan.", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });
};

// --- TAB 3: LAPAK UMKM ---
const renderLapakTab = () => {
  const sec = document.getElementById("tab-lapak");
  if (!sec) return;
  const q = state.searchLapak.trim().toLowerCase();
  const list = getLapakList().filter((u) => {
    const mJ = state.filterLapakJenis === "Semua" || u.jenis === state.filterLapakJenis;
    const mV =
      state.filterLapakVerified === "Semua" ||
      (state.filterLapakVerified === "Resmi" ? Boolean(u.verified) : !u.verified);
    const mQ = !q || [u.namaUsaha, u.pemilik, u.alamat, u.deskripsi, u.harga].some((v) => String(v || "").toLowerCase().includes(q));
    return mJ && mV && mQ;
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">
        <select onchange="siduruAdmin.setFilter('lapakJenis', this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua">Semua Jenis</option>
          ${JENIS_LAPAK.map((j) => `<option value="${escapeHtml(j)}" ${state.filterLapakJenis === j ? "selected" : ""}>${escapeHtml(j)}</option>`).join("")}
        </select>
        <select onchange="siduruAdmin.setFilter('lapakVerified', this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua" ${state.filterLapakVerified === "Semua" ? "selected" : ""}>Semua Status</option>
          <option value="Resmi" ${state.filterLapakVerified === "Resmi" ? "selected" : ""}>Terverifikasi</option>
          <option value="Belum" ${state.filterLapakVerified === "Belum" ? "selected" : ""}>Belum Verifikasi</option>
        </select>
      </div>
      <div class="flex flex-wrap gap-2">
        <input type="search" value="${escapeHtml(state.searchLapak)}" oninput="siduruAdmin.setSearch('lapak', this.value)"
               placeholder="Cari usaha / pemilik..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-desa-600" />
        <button type="button" onclick="siduruAdmin.exportLapakCSV()" class="px-3 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold">
          <i class="fa-solid fa-file-csv mr-1"></i> CSV
        </button>
        <button type="button" onclick="siduruAdmin.openLapakModal('')" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">
          <i class="fa-solid fa-plus mr-1"></i> Tambah Lapak
        </button>
      </div>
    </div>

    ${
      list.length
        ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            ${list.map((u) => {
              const photos = getItemPhotos(u);
              return `
                <article class="bg-white rounded-3xl border border-slate-200 shadow-soft overflow-hidden flex flex-col">
                  <div class="relative aspect-[16/9] bg-teal-50 flex items-center justify-center overflow-hidden ${photos.length ? "cursor-pointer" : ""}"
                       ${photos.length ? `onclick="siduruAdmin.openItemPhoto('lapak', '${jsAttr(u.id)}', 0)"` : ""}>
                    ${photos.length ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-store text-3xl text-teal-300"></i>`}
                    <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-slate-800 text-[10px] font-bold">${escapeHtml(u.jenis)}</span>
                    ${u.verified ? `<span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black"><i class="fa-solid fa-circle-check mr-0.5"></i>Resmi</span>` : ""}
                    ${photos.length > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">${photos.length} Foto</span>` : ""}
                  </div>
                  <div class="p-4 flex-1 flex flex-col gap-1.5">
                    <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(u.namaUsaha)}</h3>
                    <p class="text-[11px] font-semibold text-desa-700">${escapeHtml(u.pemilik)} • <span class="text-slate-500">${escapeHtml(u.alamat)}</span></p>
                    ${u.harga ? `<p class="text-xs font-extrabold text-amber-700">${escapeHtml(u.harga)}</p>` : ""}
                    <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(u.deskripsi)}</p>
                  </div>
                  <div class="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5 mt-auto">
                    <button type="button" onclick="siduruAdmin.toggleLapakVerified('${jsAttr(u.id)}')"
                            class="px-2.5 py-2 rounded-xl text-[11px] font-bold border transition ${u.verified ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"}">
                      <i class="fa-solid fa-circle-check mr-1"></i>${u.verified ? "Resmi" : "Verifikasi"}
                    </button>
                    <button type="button" onclick="siduruAdmin.openLapakModal('${jsAttr(u.id)}')"
                            class="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Edit</button>
                    <a href="${makeWaUrl(u.whatsapp, `Halo ${u.pemilik}, admin SIDURU ingin konfirmasi lapak "${u.namaUsaha}".`)}" target="_blank" rel="noopener noreferrer"
                       class="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0"><i class="fa-brands fa-whatsapp"></i></a>
                    <button type="button" onclick="siduruAdmin.confirmDeleteDoc('lapak', '${jsAttr(u.id)}', '${jsAttr(u.namaUsaha)}')"
                            class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center shrink-0"><i class="fa-solid fa-trash-can text-xs"></i></button>
                  </div>
                </article>`;
            }).join("")}
          </div>`
        : `<div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-dashed border-slate-200">Belum ada lapak UMKM sesuai filter.</div>`
    }`;
};

const openLapakModal = (id = "") => {
  const item = id ? state.liveLapak.find((x) => x.id === id) : null;
  state.modalPhotos = item ? getItemPhotos(item) : [];

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Lapak UMKM" : "Tambah Lapak UMKM", "Mendukung 0 hingga 5 foto produk")}
    <form id="admFormLapak" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Jenis Usaha *</label>
          <select name="jenis" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            ${JENIS_LAPAK.map((j) => `<option value="${escapeHtml(j)}" ${item?.jenis === j ? "selected" : ""}>${escapeHtml(j)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Usaha *</label>
          <input name="namaUsaha" required value="${escapeHtml(item?.namaUsaha || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Pemilik *</label>
          <input name="pemilik" required value="${escapeHtml(item?.pemilik || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">No. WhatsApp *</label>
          <input name="whatsapp" required type="tel" value="${escapeHtml(item?.whatsapp || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Alamat / Dusun *</label>
          <input name="alamat" required value="${escapeHtml(item?.alamat || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kisaran Harga</label>
          <input name="harga" value="${escapeHtml(item?.harga || "")}" placeholder="Mulai Rp 10.000" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Deskripsi Produk / Jasa *</label>
        <textarea name="deskripsi" required rows="3" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.deskripsi || "")}</textarea>
      </div>
      <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer">
        <input type="checkbox" name="verified" ${item?.verified ? "checked" : ""} class="w-4 h-4 rounded accent-emerald-600" />
        Tandai sebagai Usaha Resmi / Terverifikasi Desa
      </label>
      ${buildPhotoUploaderHtml("Foto Produk / Usaha (Opsional, Maks 5)", MAX_MULTI_PHOTOS, "lapak")}
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Lapak</button>
      </div>
    </form>`);
  bindModalPhotoInput();

  document.getElementById("admFormLapak")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    const orig = btn?.innerHTML || "Simpan Lapak";
    if (btn) btn.disabled = true;
    try {
      const fd = new FormData(form);
      const urls = await resolveModalPhotos("lapak", btn);
      const payload = {
        jenis: String(fd.get("jenis") || ""),
        namaUsaha: String(fd.get("namaUsaha") || "").trim(),
        pemilik: String(fd.get("pemilik") || "").trim(),
        whatsapp: String(fd.get("whatsapp") || "").trim(),
        alamat: String(fd.get("alamat") || "").trim(),
        harga: String(fd.get("harga") || "").trim(),
        deskripsi: String(fd.get("deskripsi") || "").trim(),
        verified: Boolean(form.querySelector('[name="verified"]')?.checked),
        foto: urls[0] || "",
        fotos: urls,
        updatedAt: Date.now()
      };
      if (state.mode === "firebase") {
        if (item) {
          await updateDoc(doc(state.db, COL.lapak, item.id), payload);
        } else {
          await addDoc(collection(state.db, COL.lapak), { ...payload, authorUid: state.user?.uid || "admin", createdAt: Date.now() });
        }
      } else {
        if (item) Object.assign(item, payload);
        else state.liveLapak.unshift({ id: makeSlugId("lapak"), ...payload, createdAt: Date.now() });
        patchLocalStore({ liveLapak: state.liveLapak });
        updateNavBadges();
        renderLapakTab();
      }
      closeFormModal();
      showToast(item ? "Lapak berhasil diperbarui." : "Lapak baru berhasil ditambahkan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan lapak.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  });
};

// --- TAB 4: POS DARURAT (LOG + KONTAK SIAGA) ---
const renderDaruratTab = () => {
  const sec = document.getElementById("tab-darurat");
  if (!sec) return;
  const logs = getDaruratLogList().filter(
    (d) => state.filterDaruratStatus === "Semua" || (d.status || "Menunggu Respon") === state.filterDaruratStatus
  );
  const contacts = getKontakDaruratList();
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.kontakDarurat;

  sec.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-extrabold text-base text-slate-900"><i class="fa-solid fa-bell text-red-600 mr-1.5"></i>Log Permintaan Pos Siaga</h2>
          <p class="text-xs text-slate-500">Daftar permintaan bantuan Ambulance / Damkar dari warga</p>
        </div>
        <select onchange="siduruAdmin.setFilter('daruratStatus', this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold">
          <option value="Semua">Semua Status</option>
          ${STATUS_DARURAT.map((s) => `<option value="${escapeHtml(s)}" ${state.filterDaruratStatus === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
      </div>

      ${
        logs.length
          ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${logs.map((d) => {
                const st = d.status || "Menunggu Respon";
                const cls =
                  st === "Selesai Ditangani"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                    : st === "Armada Berangkat"
                      ? "bg-amber-100 text-amber-800 border-amber-200"
                      : "bg-red-600 text-white border-red-600";
                return `
                  <article class="bg-white rounded-3xl p-5 border border-slate-200 shadow-soft space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cls}">${escapeHtml(st)}</span>
                      <span class="text-[10px] text-slate-400">${formatTanggal(d.createdAt)}</span>
                    </div>
                    <p class="font-extrabold text-sm text-red-700">${escapeHtml(d.jenis)}</p>
                    <div class="text-xs text-slate-700 space-y-0.5">
                      <p><strong>Pemohon:</strong> ${escapeHtml(d.nama)} (${escapeHtml(d.kontak)})</p>
                      <p><strong>Lokasi:</strong> ${escapeHtml(d.lokasi)}</p>
                      <p class="text-slate-600">${escapeHtml(d.keterangan)}</p>
                    </div>
                    ${d.catatanAdmin ? `<div class="rounded-xl bg-desa-50 border border-desa-200 p-2.5 text-[11px] text-desa-950"><strong>Catatan Pos:</strong> ${escapeHtml(d.catatanAdmin)}</div>` : ""}
                    <div class="flex flex-wrap gap-2 pt-1">
                      <a href="tel:${escapeHtml(String(d.kontak || "").replace(/\D/g, ""))}" class="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"><i class="fa-solid fa-phone mr-1"></i>Telp</a>
                      <a href="${makeWaUrl(d.kontak, `Halo ${d.nama}, menindaklanjuti permintaan darurat: ${d.jenis} di ${d.lokasi}.`)}" target="_blank" rel="noopener noreferrer"
                         class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"><i class="fa-brands fa-whatsapp mr-1"></i>WA</a>
                      <button type="button" onclick="siduruAdmin.openDaruratLogModal('${jsAttr(d.id)}')" class="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Update Status</button>
                      <button type="button" onclick="siduruAdmin.confirmDeleteDoc('darurat', '${jsAttr(d.id)}', 'Log darurat ${jsAttr(d.nama)}')"
                              class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
                    </div>
                  </article>`;
              }).join("")}
            </div>`
          : `<div class="bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200">Tidak ada log permintaan darurat pada filter ini.</div>`
      }
    </div>

    <div class="space-y-4 pt-4 border-t border-slate-200">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-extrabold text-base text-slate-900"><i class="fa-solid fa-phone-volume text-desa-700 mr-1.5"></i>Kartu Kontak Siaga Pos Darurat</h2>
          <p class="text-xs text-slate-500">${isDefault ? "Menampilkan data bawaan dari <code>js/data.js</code>. Edit atau sinkronkan untuk menyimpan ke Firestore." : "Kartu kontak aktif yang tampil di halaman Pos Darurat publik."}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('kontakDarurat')" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
          <button type="button" onclick="siduruAdmin.openKontakDaruratModal('')" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Kontak</button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        ${contacts.map((c) => `
          <article class="bg-white rounded-3xl p-4 border border-slate-200 shadow-soft flex flex-col gap-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0"><i class="fa-solid ${escapeHtml(c.icon || "fa-phone")}"></i></span>
                <div class="min-w-0">
                  <p class="font-extrabold text-sm text-slate-900 truncate">${escapeHtml(c.nama)}</p>
                  <p class="text-[10px] font-bold text-slate-500">${escapeHtml(c.badge || "SIAGA")}</p>
                </div>
              </div>
            </div>
            <p class="font-mono text-xs font-black text-desa-900 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">${escapeHtml(c.tampilNomor || c.nomor)}</p>
            <p class="text-[11px] text-slate-500 line-clamp-2">${escapeHtml(c.deskripsi || "")}</p>
            <div class="flex gap-2 mt-auto pt-1">
              <button type="button" onclick="siduruAdmin.openKontakDaruratModal('${jsAttr(c.id)}')" class="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Edit</button>
              <button type="button" onclick="siduruAdmin.confirmDeleteItem('kontakDarurat', '${jsAttr(c.id)}', '${jsAttr(c.nama)}')"
                      class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          </article>`).join("")}
      </div>
    </div>`;
};

const openDaruratLogModal = (id) => {
  const d = state.liveDarurat.find((x) => x.id === id);
  if (!d) return;
  openFormModal(`
    ${modalHeaderHtml("Update Status Pos Darurat", d.jenis)}
    <form id="admFormDaruratLog" class="p-6 space-y-4">
      <div class="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs space-y-1">
        <p><strong>${escapeHtml(d.nama)}</strong> • ${escapeHtml(d.kontak)}</p>
        <p>${escapeHtml(d.lokasi)}</p>
        <p class="text-slate-600">${escapeHtml(d.keterangan)}</p>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Status Respon *</label>
        <select name="status" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold">
          ${STATUS_DARURAT.map((s) => `<option value="${escapeHtml(s)}" ${(d.status || "Menunggu Respon") === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Catatan Pos Siaga</label>
        <textarea name="catatanAdmin" rows="3" placeholder="Contoh: Armada ambulance berangkat pukul 14.10 WIB bersama sopir Pak Wahyu."
                  class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(d.catatanAdmin || "")}</textarea>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold">Simpan Status</button>
      </div>
    </form>`);

  document.getElementById("admFormDaruratLog")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const patch = {
      status: String(fd.get("status") || "Menunggu Respon"),
      catatanAdmin: String(fd.get("catatanAdmin") || "").trim(),
      updatedAt: Date.now()
    };
    try {
      if (state.mode === "firebase") {
        await updateDoc(doc(state.db, COL.darurat, d.id), patch);
      } else {
        Object.assign(d, patch);
        patchLocalStore({ liveDarurat: state.liveDarurat });
        updateNavBadges();
        renderDaruratTab();
      }
      closeFormModal();
      showToast("Status permintaan darurat diperbarui.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal memperbarui log darurat.", "error");
    }
  });
};

const openKontakDaruratModal = (id = "") => {
  const list = getKontakDaruratList();
  const item = id ? list.find((x) => x.id === id) : null;
  const activeTheme = DARURAT_THEMES.find((t) => item?.btnWarna && item.btnWarna.includes(t.key))?.key || "red";

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Kontak Siaga" : "Tambah Kontak Siaga", "Tampil di halaman Pos Darurat publik")}
    <form id="admFormKontakDarurat" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Layanan *</label>
          <input name="nama" required value="${escapeHtml(item?.nama || "")}" placeholder="Ambulance Desa Sukapura" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Badge *</label>
          <input name="badge" required value="${escapeHtml(item?.badge || "SIAGA 24 JAM")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nomor Telepon / WA (Angka) *</label>
          <input name="nomor" required value="${escapeHtml(item?.nomor || "")}" placeholder="081200000911" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Teks Nomor Tampil</label>
          <input name="tampilNomor" value="${escapeHtml(item?.tampilNomor || "")}" placeholder="0812-0000-0911" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nomor Alternatif</label>
          <input name="altTel" value="${escapeHtml(item?.altTel || "")}" placeholder="113" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Ikon Font Awesome</label>
          <input name="icon" value="${escapeHtml(item?.icon || "fa-truck-medical")}" placeholder="fa-truck-medical" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Urutan</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? list.length + 1)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Penanggung Jawab</label>
          <input name="pj" value="${escapeHtml(item?.pj || "")}" placeholder="PJ: Sopir Siaga Desa" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tema Warna Kartu</label>
          <select name="theme" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            ${DARURAT_THEMES.map((t) => `<option value="${t.key}" ${activeTheme === t.key ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Deskripsi</label>
        <textarea name="deskripsi" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.deskripsi || "")}</textarea>
      </div>
      <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer">
        <input type="checkbox" name="isWA" ${item ? (item.isWA ? "checked" : "") : "checked"} class="w-4 h-4 rounded accent-emerald-600" />
        Tampilkan tombol WhatsApp pada kartu ini
      </label>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Kontak</button>
      </div>
    </form>`);

  document.getElementById("admFormKontakDarurat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const th = DARURAT_THEMES.find((t) => t.key === fd.get("theme")) || DARURAT_THEMES[0];
    const nomor = String(fd.get("nomor") || "").trim();
    const record = {
      id: item?.id || makeSlugId("d"),
      nama: String(fd.get("nama") || "").trim(),
      badge: String(fd.get("badge") || "").trim(),
      pj: String(fd.get("pj") || "").trim(),
      nomor,
      tampilNomor: String(fd.get("tampilNomor") || "").trim() || nomor,
      altTel: String(fd.get("altTel") || "").trim(),
      deskripsi: String(fd.get("deskripsi") || "").trim(),
      icon: String(fd.get("icon") || "fa-phone-volume").trim(),
      warna: th.warna,
      btnWarna: th.btnWarna,
      isWA: Boolean(form.querySelector('[name="isWA"]')?.checked),
      urutan: Number(fd.get("urutan")) || list.length + 1,
      updatedAt: Date.now()
    };
    await saveCmsItem("kontakDarurat", record, Boolean(item));
  });
};

// --- TAB 5: BERITA & PENGUMUMAN ---
const renderBeritaTab = () => {
  const sec = document.getElementById("tab-berita");
  if (!sec) return;
  const q = state.searchBerita.trim().toLowerCase();
  const list = getBeritaList().filter((b) => {
    const mK = state.filterBeritaKategori === "Semua" || b.kategori === state.filterBeritaKategori;
    const mQ = !q || [b.judul, b.isi, b.penulis].some((v) => String(v || "").toLowerCase().includes(q));
    return mK && mQ;
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">
        <select onchange="siduruAdmin.setFilter('beritaKategori', this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua">Semua Kategori</option>
          ${KATEGORI_BERITA.map((k) => `<option value="${escapeHtml(k)}" ${state.filterBeritaKategori === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
        </select>
        <input type="search" value="${escapeHtml(state.searchBerita)}" oninput="siduruAdmin.setSearch('berita', this.value)"
               placeholder="Cari judul / isi berita..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-desa-600" />
      </div>
      <button type="button" onclick="siduruAdmin.openBeritaModal('')" class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">
        <i class="fa-solid fa-plus mr-1"></i> Tulis Berita Baru
      </button>
    </div>

    ${
      list.length
        ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            ${list.map((b) => {
              const photos = getItemPhotos(b);
              return `
                <article class="bg-white rounded-3xl border ${b.pinned ? "border-padi-400" : "border-slate-200"} shadow-soft overflow-hidden flex flex-col">
                  <div class="relative aspect-[16/9] bg-sky-900/10 flex items-center justify-center overflow-hidden ${photos.length ? "cursor-pointer" : ""}"
                       ${photos.length ? `onclick="siduruAdmin.openItemPhoto('berita', '${jsAttr(b.id)}', 0)"` : ""}>
                    ${photos.length ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(b.judul)}" class="w-full h-full object-cover" />` : `<i class="fa-regular fa-newspaper text-3xl text-slate-300"></i>`}
                    <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-sky-800 text-[10px] font-bold">${escapeHtml(b.kategori || "Info")}</span>
                    ${b.pinned ? `<span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-padi-400 text-desa-950 text-[10px] font-black"><i class="fa-solid fa-thumbtack mr-0.5"></i>PENTING</span>` : ""}
                    ${photos.length > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">${photos.length} Foto</span>` : ""}
                  </div>
                  <div class="p-4 flex-1 flex flex-col gap-1.5">
                    <p class="text-[10px] text-slate-400 font-semibold">${formatTanggal(b.tanggal || b.createdAt)} • ${escapeHtml(b.penulis || getPengaturan().namaPemdes)}</p>
                    <h3 class="font-extrabold text-sm text-slate-900 line-clamp-2 leading-snug">${escapeHtml(b.judul)}</h3>
                    <p class="text-xs text-slate-600 line-clamp-3">${escapeHtml(b.isi)}</p>
                  </div>
                  <div class="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5 mt-auto">
                    <button type="button" onclick="siduruAdmin.toggleBeritaPin('${jsAttr(b.id)}')" title="Sematkan di atas"
                            class="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${b.pinned ? "bg-padi-100 text-padi-700 border-padi-400" : "bg-white text-slate-500 border-slate-200"}">
                      <i class="fa-solid fa-thumbtack text-xs"></i>
                    </button>
                    <button type="button" onclick="siduruAdmin.openBeritaModal('${jsAttr(b.id)}')" class="flex-1 py-2 px-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold">Edit</button>
                    <button type="button" onclick="siduruAdmin.confirmDeleteDoc('berita', '${jsAttr(b.id)}', '${jsAttr(b.judul)}')"
                            class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center shrink-0"><i class="fa-solid fa-trash-can text-xs"></i></button>
                  </div>
                </article>`;
            }).join("")}
          </div>`
        : `<div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-dashed border-slate-200">Belum ada berita atau pengumuman yang ditulis.</div>`
    }`;
};

const openBeritaModal = (id = "") => {
  const item = id ? state.liveBerita.find((x) => x.id === id) : null;
  state.modalPhotos = item ? getItemPhotos(item) : [];

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Berita / Pengumuman" : "Tulis Berita / Pengumuman Baru", "Mendukung 0 hingga 5 foto galeri")}
    <form id="admFormBerita" class="p-6 space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Judul Berita *</label>
        <input name="judul" required value="${escapeHtml(item?.judul || "")}" placeholder="Contoh: Jadwal Posyandu Bulan Januari 2027" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori *</label>
          <select name="kategori" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            ${KATEGORI_BERITA.map((k) => `<option value="${escapeHtml(k)}" ${item?.kategori === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Penulis / Sumber</label>
          <input name="penulis" value="${escapeHtml(item?.penulis || getPengaturan().namaPemdes)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Isi Lengkap Berita *</label>
        <textarea name="isi" required rows="6" placeholder="Tulis informasi resmi dengan jelas..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.isi || "")}</textarea>
      </div>
      <label class="inline-flex items-center gap-2 text-xs font-bold text-padi-700 cursor-pointer">
        <input type="checkbox" name="pinned" ${item?.pinned ? "checked" : ""} class="w-4 h-4 rounded accent-amber-500" />
        Sematkan sebagai Pengumuman Penting (tampil paling atas)
      </label>
      ${buildPhotoUploaderHtml("Galeri Foto Berita (Opsional, Maks 5)", MAX_MULTI_PHOTOS, "berita")}
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Terbitkan Berita</button>
      </div>
    </form>`);
  bindModalPhotoInput();

  document.getElementById("admFormBerita")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    const orig = btn?.innerHTML || "Terbitkan Berita";
    if (btn) btn.disabled = true;
    try {
      const fd = new FormData(form);
      const urls = await resolveModalPhotos("berita", btn);
      const now = Date.now();
      const payload = {
        judul: String(fd.get("judul") || "").trim(),
        kategori: String(fd.get("kategori") || "Pengumuman"),
        penulis: String(fd.get("penulis") || "").trim() || getPengaturan().namaPemdes,
        isi: String(fd.get("isi") || "").trim(),
        pinned: Boolean(form.querySelector('[name="pinned"]')?.checked),
        foto: urls[0] || "",
        fotos: urls,
        tanggal: item?.tanggal || now,
        updatedAt: now
      };
      if (state.mode === "firebase") {
        if (item) await updateDoc(doc(state.db, COL.berita, item.id), payload);
        else await addDoc(collection(state.db, COL.berita), { ...payload, createdAt: now });
      } else {
        if (item) Object.assign(item, payload);
        else state.liveBerita.unshift({ id: makeSlugId("berita"), ...payload, createdAt: now });
        patchLocalStore({ liveBerita: state.liveBerita });
        renderBeritaTab();
      }
      closeFormModal();
      showToast(item ? "Berita berhasil diperbarui." : "Berita baru berhasil diterbitkan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan berita.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  });
};

// --- TAB 6: BILLBOARD BERANDA ---
const renderBillboardTab = () => {
  const sec = document.getElementById("tab-billboard");
  if (!sec) return;
  const list = getBillboardList();

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="font-extrabold text-sm sm:text-base text-slate-900">Spanduk &amp; Sambutan Beranda</h2>
        <p class="text-xs text-slate-500">Jika lebih dari 1 slide aktif, Beranda otomatis memutar carousel setiap 8 detik.</p>
      </div>
      <button type="button" onclick="siduruAdmin.openBillboardModal('')" class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">
        <i class="fa-solid fa-plus mr-1"></i> Tambah Billboard
      </button>
    </div>

    ${
      list.length
        ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            ${list.map((b) => {
              const photos = getItemPhotos(b);
              const aktif = b.aktif !== false;
              return `
                <article class="bg-white rounded-3xl border ${aktif ? "border-emerald-300" : "border-slate-200 opacity-80"} shadow-soft overflow-hidden flex flex-col sm:flex-row">
                  <div class="sm:w-44 shrink-0 bg-desa-900/10 aspect-[16/10] sm:aspect-auto flex items-center justify-center overflow-hidden ${photos.length ? "cursor-pointer" : ""}"
                       ${photos.length ? `onclick="siduruAdmin.openItemPhoto('billboard', '${jsAttr(b.id)}', 0)"` : ""}>
                    ${photos.length ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(b.judul)}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-rectangle-ad text-3xl text-slate-300"></i>`}
                  </div>
                  <div class="p-4 flex-1 flex flex-col gap-2 min-w-0">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${aktif ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}">${aktif ? "AKTIF" : "NONAKTIF"}</span>
                      <span class="text-[10px] font-bold text-slate-400">Urutan #${Number(b.urutan || 1)}</span>
                    </div>
                    <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(b.judul)}</h3>
                    ${b.subjudul ? `<p class="text-[11px] font-semibold text-desa-700 line-clamp-1">${escapeHtml(b.subjudul)}</p>` : ""}
                    <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(b.isi || "")}</p>
                    <div class="flex items-center gap-1.5 mt-auto pt-2">
                      <button type="button" onclick="siduruAdmin.toggleItemAktif('billboard', '${jsAttr(b.id)}')"
                              class="px-3 py-1.5 rounded-xl text-[11px] font-bold border ${aktif ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}">
                        ${aktif ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                      <button type="button" onclick="siduruAdmin.openBillboardModal('${jsAttr(b.id)}')" class="flex-1 py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Edit</button>
                      <button type="button" onclick="siduruAdmin.confirmDeleteItem('billboard', '${jsAttr(b.id)}', '${jsAttr(b.judul)}')"
                              class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
                    </div>
                  </div>
                </article>`;
            }).join("")}
          </div>`
        : `<div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-dashed border-slate-200">Belum ada billboard beranda. Klik <strong>Tambah Billboard</strong> untuk menampilkan spanduk atau sambutan Kepala Desa.</div>`
    }`;
};

const openBillboardModal = (id = "") => {
  const item = id ? state.liveBillboard.find((x) => x.id === id) : null;
  state.modalPhotos = item ? getItemPhotos(item) : [];

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Billboard Beranda" : "Tambah Billboard Beranda", "Tampil tepat di bawah Hero halaman Beranda")}
    <form id="admFormBillboard" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Judul Utama *</label>
          <input name="judul" required value="${escapeHtml(item?.judul || "")}" placeholder="Contoh: Selamat Datang di Portal SIDURU" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Badge</label>
          <input name="badge" value="${escapeHtml(item?.badge || "Informasi Resmi")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Subjudul (Opsional)</label>
          <input name="subjudul" value="${escapeHtml(item?.subjudul || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Penulis / Jabatan</label>
          <input name="penulis" value="${escapeHtml(item?.penulis || getPengaturan().namaPemdes)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Isi Artikel / Sambutan</label>
        <textarea name="isi" rows="4" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.isi || "")}</textarea>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Tautan Tombol CTA (Opsional)</label>
          <input name="linkUrl" value="${escapeHtml(item?.linkUrl || "")}" placeholder="https://..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Label Tombol</label>
          <input name="linkLabel" value="${escapeHtml(item?.linkLabel || "Selengkapnya")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <label class="text-xs font-bold text-slate-700">Urutan:</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? state.liveBillboard.length + 1)}" class="w-20 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" />
        </div>
        <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer">
          <input type="checkbox" name="aktif" ${item ? (item.aktif !== false ? "checked" : "") : "checked"} class="w-4 h-4 rounded accent-emerald-600" />
          Tampilkan Aktif di Beranda
        </label>
      </div>
      ${buildPhotoUploaderHtml("Foto Billboard / Spanduk (Opsional, Maks 5)", MAX_MULTI_PHOTOS, "billboard")}
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Billboard</button>
      </div>
    </form>`);
  bindModalPhotoInput();

  document.getElementById("admFormBillboard")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    const orig = btn?.innerHTML || "Simpan Billboard";
    if (btn) btn.disabled = true;
    try {
      const fd = new FormData(form);
      const urls = await resolveModalPhotos("billboard", btn);
      const now = Date.now();
      const payload = {
        judul: String(fd.get("judul") || "").trim(),
        badge: String(fd.get("badge") || "").trim() || "Informasi Resmi",
        subjudul: String(fd.get("subjudul") || "").trim(),
        penulis: String(fd.get("penulis") || "").trim(),
        isi: String(fd.get("isi") || "").trim(),
        linkUrl: String(fd.get("linkUrl") || "").trim(),
        linkLabel: String(fd.get("linkLabel") || "").trim() || "Selengkapnya",
        urutan: Number(fd.get("urutan")) || 1,
        aktif: Boolean(form.querySelector('[name="aktif"]')?.checked),
        foto: urls[0] || "",
        fotos: urls,
        tanggal: item?.tanggal || now,
        updatedAt: now
      };
      if (payload.linkUrl && !isSafeUrl(payload.linkUrl)) {
        throw new Error("URL tombol harus diawali https://, http://, atau ./");
      }
      if (state.mode === "firebase") {
        if (item) await updateDoc(doc(state.db, COL.billboard, item.id), payload);
        else await setDoc(doc(state.db, COL.billboard, makeSlugId("bb")), { ...payload, createdAt: now });
      } else {
        if (item) Object.assign(item, payload);
        else state.liveBillboard.push({ id: makeSlugId("bb"), ...payload, createdAt: now });
        patchLocalStore({ customBillboard: state.liveBillboard });
        renderBillboardTab();
      }
      closeFormModal();
      showToast("Billboard beranda berhasil disimpan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan billboard.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  });
};

// --- TAB 7: UNDUH FORMULIR ---
const renderFormulirTab = () => {
  const sec = document.getElementById("tab-formulir");
  if (!sec) return;
  const q = state.searchFormulir.trim().toLowerCase();
  const list = getFormulirList().filter(
    (f) => !q || [f.kode, f.nama, f.kategori, f.sumber].some((v) => String(v || "").toLowerCase().includes(q))
  );
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.formulir;

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <input type="search" value="${escapeHtml(state.searchFormulir)}" oninput="siduruAdmin.setSearch('formulir', this.value)"
               placeholder="Cari kode / formulir..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-desa-600" />
        ${isDefault ? `<span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">Data bawaan js/data.js</span>` : ""}
      </div>
      <div class="flex flex-wrap gap-2">
        ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('formulir')" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
        <button type="button" onclick="siduruAdmin.openFormulirModal('')" class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Formulir</button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      ${list.map((f) => {
        const aktif = f.aktif !== false;
        return `
          <article class="bg-white rounded-3xl p-5 border ${aktif ? "border-slate-200" : "border-slate-200 opacity-70"} shadow-soft flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2.5 py-1 rounded-xl bg-desa-900 text-padi-400 font-mono font-black text-xs">${escapeHtml(f.kode)}</span>
              <div class="flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${escapeHtml(f.format || "PDF")}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${aktif ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}">${aktif ? "Aktif" : "Nonaktif"}</span>
              </div>
            </div>
            <div>
              <p class="text-[10px] font-bold uppercase text-desa-700">${escapeHtml(f.kategori || "Umum")}</p>
              <h3 class="font-extrabold text-sm text-slate-900 mt-0.5">${escapeHtml(f.nama)}</h3>
              <p class="text-xs text-slate-600 line-clamp-2 mt-1">${escapeHtml(f.deskripsi || "")}</p>
            </div>
            <p class="text-[11px] text-slate-400 font-mono truncate">${escapeHtml(getDomainLabel(f.url))}</p>
            <div class="flex items-center gap-1.5 mt-auto pt-2 border-t border-slate-100">
              <a href="${escapeHtml(isSafeUrl(f.url) ? f.url : "#")}" target="_blank" rel="noopener noreferrer"
                 class="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 flex items-center justify-center"><i class="fa-solid fa-arrow-up-right-from-square text-xs"></i></a>
              <button type="button" onclick="siduruAdmin.toggleItemAktif('formulir', '${jsAttr(f.id)}')" class="px-2.5 py-2 rounded-xl text-[11px] font-bold border bg-slate-50 border-slate-200">${aktif ? "Matikan" : "Aktifkan"}</button>
              <button type="button" onclick="siduruAdmin.openFormulirModal('${jsAttr(f.id)}')" class="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Edit</button>
              <button type="button" onclick="siduruAdmin.confirmDeleteItem('formulir', '${jsAttr(f.id)}', '${jsAttr(f.kode)}')"
                      class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          </article>`;
      }).join("")}
    </div>`;
};

const openFormulirModal = (id = "") => {
  const list = getFormulirList();
  const item = id ? list.find((x) => x.id === id) : null;
  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Formulir" : "Tambah Formulir Kependudukan", "Tautan PDF eksternal atau ./assets/formulir/nama.pdf")}
    <form id="admFormFormulir" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kode *</label>
          <input name="kode" required value="${escapeHtml(item?.kode || "")}" placeholder="F-1.01" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Formulir *</label>
          <input name="nama" required value="${escapeHtml(item?.nama || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori *</label>
          <input name="kategori" required value="${escapeHtml(item?.kategori || "Kartu Keluarga")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Format</label>
          <input name="format" value="${escapeHtml(item?.format || "PDF")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Urutan</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? list.length + 1)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Sumber / Instansi</label>
        <input name="sumber" value="${escapeHtml(item?.sumber || "Disdukcapil Karawang (INSAN)")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">URL Unduh *</label>
        <input name="url" required value="${escapeHtml(item?.url || "")}" placeholder="https://... atau ./assets/formulir/F-1.01.pdf" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Deskripsi</label>
        <textarea name="deskripsi" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.deskripsi || "")}</textarea>
      </div>
      <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer">
        <input type="checkbox" name="aktif" ${item ? (item.aktif !== false ? "checked" : "") : "checked"} class="w-4 h-4 rounded accent-emerald-600" />
        Tampilkan di Portal Publik
      </label>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Formulir</button>
      </div>
    </form>`);

  document.getElementById("admFormFormulir")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const url = String(fd.get("url") || "").trim();
    if (!isSafeUrl(url)) return showToast("URL unduh harus diawali https://, http://, atau ./", "error");
    const record = {
      id: item?.id || makeSlugId("f"),
      kode: String(fd.get("kode") || "").trim(),
      nama: String(fd.get("nama") || "").trim(),
      kategori: String(fd.get("kategori") || "").trim(),
      format: String(fd.get("format") || "PDF").trim().toUpperCase(),
      sumber: String(fd.get("sumber") || "").trim(),
      url,
      deskripsi: String(fd.get("deskripsi") || "").trim(),
      urutan: Number(fd.get("urutan")) || list.length + 1,
      aktif: Boolean(form.querySelector('[name="aktif"]')?.checked),
      updatedAt: Date.now()
    };
    await saveCmsItem("formulir", record, Boolean(item));
  });
};

// --- TAB 8: PELAYANAN ONLINE KARAWANG ---
const renderOnlineTab = () => {
  const sec = document.getElementById("tab-online");
  if (!sec) return;
  const list = getOnlineList();
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.online;

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="font-extrabold text-sm sm:text-base text-slate-900">Portal Pelayanan Online Kabupaten Karawang</h2>
        <p class="text-xs text-slate-500">Maksimal 5 layanan bertanda <strong>Beranda</strong> ditampilkan sebagai pintasan cepat di halaman Beranda.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('online')" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
        <button type="button" onclick="siduruAdmin.openOnlineModal('')" class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Layanan</button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      ${list.map((o) => {
        const aktif = o.aktif !== false;
        const beranda = o.tampilBeranda !== false;
        return `
          <article class="bg-white rounded-3xl p-5 border ${aktif ? "border-slate-200" : "border-slate-200 opacity-70"} shadow-soft flex flex-col gap-3">
            <div class="flex items-start justify-between gap-2">
              <div class="w-11 h-11 rounded-2xl ${escapeHtml(o.warnaIkon || "bg-teal-600 text-white")} flex items-center justify-center text-lg shrink-0">
                <i class="fa-solid ${escapeHtml(o.icon || "fa-globe")}"></i>
              </div>
              <div class="flex flex-wrap justify-end gap-1">
                ${beranda ? `<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 text-[10px] font-black">Beranda</span>` : ""}
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${aktif ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}">${aktif ? "Aktif" : "Nonaktif"}</span>
              </div>
            </div>
            <div>
              <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(o.nama)}</h3>
              <p class="text-[11px] font-semibold text-desa-700">${escapeHtml(o.badge || "")} • ${escapeHtml(o.kategori || "")}</p>
              <p class="text-xs text-slate-600 line-clamp-2 mt-1">${escapeHtml(o.deskripsi || "")}</p>
            </div>
            <div class="flex items-center gap-1.5 mt-auto pt-2 border-t border-slate-100">
              <button type="button" onclick="siduruAdmin.toggleOnlineBeranda('${jsAttr(o.id)}')" class="px-2.5 py-2 rounded-xl text-[11px] font-bold border ${beranda ? "bg-padi-50 text-padi-700 border-padi-400/50" : "bg-white text-slate-500 border-slate-200"}" title="Tampil di strip Beranda">
                <i class="fa-solid fa-house text-[10px]"></i>
              </button>
              <button type="button" onclick="siduruAdmin.toggleItemAktif('online', '${jsAttr(o.id)}')" class="px-2.5 py-2 rounded-xl text-[11px] font-bold border bg-slate-50 border-slate-200">${aktif ? "Matikan" : "Aktifkan"}</button>
              <button type="button" onclick="siduruAdmin.openOnlineModal('${jsAttr(o.id)}')" class="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">Edit</button>
              <button type="button" onclick="siduruAdmin.confirmDeleteItem('online', '${jsAttr(o.id)}', '${jsAttr(o.nama)}')"
                      class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          </article>`;
      }).join("")}
    </div>`;
};

const openOnlineModal = (id = "") => {
  const list = getOnlineList();
  const item = id ? list.find((x) => x.id === id) : null;
  const activeKey = ONLINE_THEMES.find((t) => item?.warnaIkon && item.warnaIkon.includes(t.key))?.key || "teal";

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Layanan Online" : "Tambah Layanan Online", "Tautan portal resmi Kabupaten Karawang / Jawa Barat")}
    <form id="admFormOnline" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap *</label>
          <input name="nama" required value="${escapeHtml(item?.nama || "")}" placeholder="e-Dukcapil Karawang" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Label Singkat (Beranda)</label>
          <input name="singkat" value="${escapeHtml(item?.singkat || "")}" placeholder="e-Dukcapil" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Badge Instansi</label>
          <input name="badge" value="${escapeHtml(item?.badge || "")}" placeholder="Disdukcapil" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
          <input name="kategori" value="${escapeHtml(item?.kategori || "")}" placeholder="Adminduk" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Urutan</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? list.length + 1)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">URL Portal Resmi *</label>
        <input name="url" required value="${escapeHtml(item?.url || "")}" placeholder="https://..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Ikon Font Awesome</label>
          <input name="icon" value="${escapeHtml(item?.icon || "fa-globe")}" placeholder="fa-id-card" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tema Warna Kartu</label>
          <select name="theme" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            ${ONLINE_THEMES.map((t) => `<option value="${t.key}" ${activeKey === t.key ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Deskripsi</label>
        <textarea name="deskripsi" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.deskripsi || "")}</textarea>
      </div>
      <div class="flex flex-wrap gap-5">
        <label class="inline-flex items-center gap-2 text-xs font-bold text-padi-700 cursor-pointer">
          <input type="checkbox" name="tampilBeranda" ${item ? (item.tampilBeranda !== false ? "checked" : "") : "checked"} class="w-4 h-4 rounded accent-amber-500" />
          Tampilkan di Strip Beranda
        </label>
        <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer">
          <input type="checkbox" name="aktif" ${item ? (item.aktif !== false ? "checked" : "") : "checked"} class="w-4 h-4 rounded accent-emerald-600" />
          Aktif di Portal Publik
        </label>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Layanan</button>
      </div>
    </form>`);

  document.getElementById("admFormOnline")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const url = String(fd.get("url") || "").trim();
    if (!isSafeUrl(url)) return showToast("URL layanan harus diawali https:// atau http://", "error");
    const th = ONLINE_THEMES.find((t) => t.key === fd.get("theme")) || ONLINE_THEMES[4];
    const nama = String(fd.get("nama") || "").trim();
    const record = {
      id: item?.id || makeSlugId("on"),
      nama,
      singkat: String(fd.get("singkat") || "").trim() || nama,
      badge: String(fd.get("badge") || "").trim(),
      kategori: String(fd.get("kategori") || "").trim(),
      deskripsi: String(fd.get("deskripsi") || "").trim(),
      url,
      icon: String(fd.get("icon") || "fa-globe").trim(),
      warnaBg: th.bg,
      warnaIkon: th.ikon,
      urutan: Number(fd.get("urutan")) || list.length + 1,
      tampilBeranda: Boolean(form.querySelector('[name="tampilBeranda"]')?.checked),
      aktif: Boolean(form.querySelector('[name="aktif"]')?.checked),
      updatedAt: Date.now()
    };
    await saveCmsItem("online", record, Boolean(item));
  });
};

// --- TAB 9: ALUR KEPERLUAN WARGA ---
const renderLayananTab = () => {
  const sec = document.getElementById("tab-layanan");
  if (!sec) return;
  const list = getLayananList();
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.layanan;

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="font-extrabold text-sm sm:text-base text-slate-900">Panduan Syarat &amp; Alur Pengurusan Surat</h2>
        <p class="text-xs text-slate-500">${isDefault ? "Menampilkan data bawaan dari <code>js/data.js</code>." : "Tampil pada halaman Layanan & Unduh Formulir publik."}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('layanan')" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
        <button type="button" onclick="siduruAdmin.openLayananModal('')" class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Layanan</button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      ${list.map((l) => `
        <article class="bg-white rounded-3xl p-5 border border-slate-200 shadow-soft flex flex-col gap-3">
          <div class="flex items-start gap-3">
            <span class="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid ${escapeHtml(l.icon || "fa-file-lines")}"></i></span>
            <div class="min-w-0 flex-1">
              <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(l.judul || l.nama)}</h3>
              <p class="text-xs text-slate-500 line-clamp-1">${escapeHtml(l.sub || "")}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 text-[11px]">
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">${escapeHtml(l.biaya || "GRATIS")}</span>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">${(l.syarat || []).length} syarat</span>
            <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">${(l.alur || []).length} langkah</span>
          </div>
          <p class="text-[11px] text-slate-500"><i class="fa-solid fa-user-tie mr-1"></i>${escapeHtml(l.petugas || "-")}</p>
          <div class="flex gap-2 mt-auto pt-2 border-t border-slate-100">
            <button type="button" onclick="siduruAdmin.openLayananModal('${jsAttr(l.id)}')" class="flex-1 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold">Edit Syarat &amp; Alur</button>
            <button type="button" onclick="siduruAdmin.confirmDeleteItem('layanan', '${jsAttr(l.id)}', '${jsAttr(l.judul || l.nama)}')"
                    class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
          </div>
        </article>`).join("")}
    </div>`;
};

const openLayananModal = (id = "") => {
  const list = getLayananList();
  const item = id ? list.find((x) => x.id === id) : null;

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Alur Layanan" : "Tambah Alur Layanan", "Pisahkan setiap syarat atau langkah dengan baris baru (Enter)")}
    <form id="admFormLayanan" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Judul Layanan *</label>
          <input name="judul" required value="${escapeHtml(item?.judul || item?.nama || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Ikon FA</label>
          <input name="icon" value="${escapeHtml(item?.icon || "fa-file-lines")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Subjudul / Ringkasan</label>
        <input name="sub" value="${escapeHtml(item?.sub || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Estimasi Waktu</label>
          <input name="estimasi" value="${escapeHtml(item?.estimasi || "1 Hari Kerja")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Biaya</label>
          <input name="biaya" value="${escapeHtml(item?.biaya || "GRATIS (Rp 0)")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Petugas / Penanggung Jawab</label>
          <input name="petugas" value="${escapeHtml(item?.petugas || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">No. WA Petugas</label>
          <input name="wa" value="${escapeHtml(item?.wa || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Daftar Persyaratan (1 baris = 1 berkas) *</label>
        <textarea name="syarat" required rows="5" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs">${escapeHtml((item?.syarat || []).join("\n"))}</textarea>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Alur Tahapan (1 baris = 1 langkah) *</label>
        <textarea name="alur" required rows="5" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs">${escapeHtml((item?.alur || []).join("\n"))}</textarea>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div class="sm:col-span-3">
          <label class="block text-xs font-bold text-slate-700 mb-1">Catatan Tambahan (Opsional)</label>
          <input name="catatan" value="${escapeHtml(item?.catatan || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Urutan</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? list.length + 1)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Layanan</button>
      </div>
    </form>`);

  document.getElementById("admFormLayanan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const lines = (txt) => String(txt || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const record = {
      id: item?.id || makeSlugId("lay"),
      judul: String(fd.get("judul") || "").trim(),
      icon: String(fd.get("icon") || "fa-file-lines").trim(),
      sub: String(fd.get("sub") || "").trim(),
      estimasi: String(fd.get("estimasi") || "").trim(),
      biaya: String(fd.get("biaya") || "").trim(),
      petugas: String(fd.get("petugas") || "").trim(),
      wa: String(fd.get("wa") || "").trim(),
      syarat: lines(fd.get("syarat")),
      alur: lines(fd.get("alur")),
      catatan: String(fd.get("catatan") || "").trim(),
      urutan: Number(fd.get("urutan")) || list.length + 1,
      updatedAt: Date.now()
    };
    await saveCmsItem("layanan", record, Boolean(item));
  });
};

// --- TAB 10: KEUANGAN (APBDes) ---
const renderKeuanganTab = () => {
  const sec = document.getElementById("tab-keuangan");
  if (!sec) return;
  const years = getSortedKeuanganYears();
  const year = ensureActiveKeuanganYear();
  const map = getKeuanganMap();
  const allRows = Array.isArray(map[year]) ? map[year] : [];
  const q = state.searchKeuangan.trim().toLowerCase();
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.keuangan;

  const pend = allRows.filter((x) => x.tipe === "Pendapatan");
  const bel = allRows.filter((x) => x.tipe === "Belanja");
  const pendReal = pend.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPagu = bel.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = bel.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;

  const indexedRows = allRows
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      const mT = state.filterKeuanganTipe === "Semua" || row.tipe === state.filterKeuanganTipe;
      const mQ = !q || [row.kode, row.bidang, row.uraian].some((v) => String(v || "").toLowerCase().includes(q));
      return mT && mQ;
    });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <select onchange="siduruAdmin.setKeuanganYear(this.value)" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold">
          ${years.map((y) => `<option value="${escapeHtml(y)}" ${y === year ? "selected" : ""}>TA ${escapeHtml(y)}</option>`).join("")}
        </select>
        <button type="button" onclick="siduruAdmin.openAddTahunModal()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">+ Tahun</button>
        ${year ? `<button type="button" onclick="siduruAdmin.confirmDeleteKeuanganYear('${jsAttr(year)}')" class="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold" title="Hapus tahun ini"><i class="fa-solid fa-trash-can"></i></button>` : ""}
        ${isDefault ? `<span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">Data bawaan js/data.js</span>` : ""}
      </div>
      <div class="flex flex-wrap gap-2">
        ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('keuangan')" class="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
        <button type="button" onclick="siduruAdmin.exportKeuanganCSV()" class="px-3 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold"><i class="fa-solid fa-file-csv mr-1"></i>CSV</button>
        <button type="button" onclick="siduruAdmin.openKeuanganItemModal(-1)" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Pos</button>
      </div>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white rounded-2xl p-4 border border-slate-200"><p class="text-[10px] font-bold text-slate-500 uppercase">Realisasi Pendapatan</p><p class="text-base sm:text-lg font-black text-emerald-700 mt-1 tabular-nums">${formatRupiahSingkat(pendReal)}</p></div>
      <div class="bg-white rounded-2xl p-4 border border-slate-200"><p class="text-[10px] font-bold text-slate-500 uppercase">Pagu Belanja</p><p class="text-base sm:text-lg font-black text-amber-700 mt-1 tabular-nums">${formatRupiahSingkat(belPagu)}</p></div>
      <div class="bg-white rounded-2xl p-4 border border-slate-200"><p class="text-[10px] font-bold text-slate-500 uppercase">Realisasi Belanja</p><p class="text-base sm:text-lg font-black text-teal-700 mt-1 tabular-nums">${belPct}%</p></div>
      <div class="bg-white rounded-2xl p-4 border border-slate-200"><p class="text-[10px] font-bold text-slate-500 uppercase">SILPA Sementara</p><p class="text-base sm:text-lg font-black text-sky-700 mt-1 tabular-nums">${formatRupiahSingkat(pendReal - belReal)}</p></div>
    </div>

    <div class="bg-white rounded-3xl border border-slate-200 shadow-soft overflow-hidden">
      <div class="p-4 border-b border-slate-100 flex flex-wrap gap-2 justify-between items-center">
        <select onchange="siduruAdmin.setFilter('keuanganTipe', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua">Semua Jenis</option>
          <option value="Pendapatan" ${state.filterKeuanganTipe === "Pendapatan" ? "selected" : ""}>Pendapatan</option>
          <option value="Belanja" ${state.filterKeuanganTipe === "Belanja" ? "selected" : ""}>Belanja</option>
        </select>
        <input type="search" value="${escapeHtml(state.searchKeuangan)}" oninput="siduruAdmin.setSearch('keuangan', this.value)"
               placeholder="Cari kode / uraian..." class="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr class="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600 border-b border-slate-200">
              <th class="py-3 px-4 font-bold">Kode</th>
              <th class="py-3 px-4 font-bold">Jenis / Bidang</th>
              <th class="py-3 px-4 font-bold">Uraian</th>
              <th class="py-3 px-4 font-bold text-right">Pagu</th>
              <th class="py-3 px-4 font-bold text-right">Realisasi</th>
              <th class="py-3 px-4 font-bold text-center w-28">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-xs">
            ${
              indexedRows.length
                ? indexedRows.map(({ row, idx }) => `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 px-4 font-mono font-bold">${escapeHtml(row.kode)}</td>
                    <td class="py-3 px-4">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${row.tipe === "Pendapatan" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}">${escapeHtml(row.tipe)}</span>
                      <p class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(row.bidang)}</p>
                    </td>
                    <td class="py-3 px-4 font-medium text-slate-800">${escapeHtml(row.uraian)}</td>
                    <td class="py-3 px-4 text-right font-mono">${formatRupiah(row.pagu)}</td>
                    <td class="py-3 px-4 text-right font-mono font-bold text-desa-800">${formatRupiah(row.realisasi)}</td>
                    <td class="py-3 px-4 text-center">
                      <div class="inline-flex gap-1">
                        <button type="button" onclick="siduruAdmin.openKeuanganItemModal(${idx})" class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-900 text-white"><i class="fa-solid fa-pen text-[10px]"></i></button>
                        <button type="button" onclick="siduruAdmin.confirmDeleteKeuanganItem(${idx})" class="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                      </div>
                    </td>
                  </tr>`).join("")
                : `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada pos anggaran pada tahun ini.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>`;
};

const saveKeuanganYearItems = async (year, items) => {
  const y = String(year);
  if (state.mode === "firebase") {
    if (!state.liveHasDocs.keuangan) {
      // Seed semua tahun bawaan terlebih dahulu agar tahun lain tidak hilang
      const allMap = clone(getKeuanganMap());
      allMap[y] = items;
      const batch = writeBatch(state.db);
      Object.entries(allMap).forEach(([yr, list]) => {
        batch.set(doc(state.db, COL.keuangan, String(yr)), { tahun: String(yr), items: list, updatedAt: Date.now() });
      });
      await batch.commit();
    } else {
      await setDoc(doc(state.db, COL.keuangan, y), { tahun: y, items, updatedAt: Date.now() });
    }
  } else {
    const map = clone(getKeuanganMap());
    map[y] = items;
    state.liveKeuangan = map;
    patchLocalStore({ customKeuangan: map });
    renderKeuanganTab();
  }
};

const openAddTahunModal = () => {
  openFormModal(`
    ${modalHeaderHtml("Tambah Tahun Anggaran Baru")}
    <form id="admFormTahunBaru" class="p-6 space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Tahun Anggaran (4 digit) *</label>
        <input name="tahun" required type="number" min="2020" max="2099" value="${new Date().getFullYear() + 1}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" />
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 text-white text-xs font-extrabold">Buat Tahun</button>
      </div>
    </form>`);
  document.getElementById("admFormTahunBaru")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const yr = String(new FormData(e.currentTarget).get("tahun") || "").trim();
    if (!/^\d{4}$/.test(yr)) return showToast("Masukkan 4 digit tahun yang valid.", "error");
    if (getKeuanganMap()[yr]) return showToast(`Tahun Anggaran ${yr} sudah ada.`, "info");
    try {
      await saveKeuanganYearItems(yr, []);
      state.selectedKeuanganYear = yr;
      closeFormModal();
      showToast(`Tahun Anggaran ${yr} berhasil dibuat.`, "success");
      renderKeuanganTab();
    } catch (err) {
      showToast(err?.message || "Gagal menambah tahun.", "error");
    }
  });
};

const openKeuanganItemModal = (idx = -1) => {
  const year = ensureActiveKeuanganYear();
  if (!year) return openAddTahunModal();
  const items = clone(getKeuanganMap()[year] || []);
  const item = idx >= 0 ? items[idx] : null;

  openFormModal(`
    ${modalHeaderHtml(item ? `Edit Pos Anggaran ${year}` : `Tambah Pos Anggaran ${year}`)}
    <form id="admFormKeuItem" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kode Rekening *</label>
          <input name="kode" required value="${escapeHtml(item?.kode || "")}" placeholder="5.2.1" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Jenis *</label>
          <select name="tipe" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold">
            <option value="Pendapatan" ${item?.tipe === "Pendapatan" ? "selected" : ""}>Pendapatan</option>
            <option value="Belanja" ${!item || item?.tipe === "Belanja" ? "selected" : ""}>Belanja</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Bidang / Sumber *</label>
        <input name="bidang" required value="${escapeHtml(item?.bidang || "")}" placeholder="Pembangunan Desa / Dana Desa (DD)" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Uraian Kegiatan / Pendapatan *</label>
        <textarea name="uraian" required rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.uraian || "")}</textarea>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Anggaran / Pagu (Rp) *</label>
          <input name="pagu" required type="number" min="0" value="${escapeHtml(item?.pagu ?? 0)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Realisasi (Rp) *</label>
          <input name="realisasi" required type="number" min="0" value="${escapeHtml(item?.realisasi ?? 0)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" />
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 text-white text-xs font-extrabold">Simpan Pos</button>
      </div>
    </form>`);

  document.getElementById("admFormKeuItem")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const row = {
      kode: String(fd.get("kode") || "").trim(),
      tipe: String(fd.get("tipe") || "Belanja"),
      bidang: String(fd.get("bidang") || "").trim(),
      uraian: String(fd.get("uraian") || "").trim(),
      pagu: Math.max(0, Number(fd.get("pagu")) || 0),
      realisasi: Math.max(0, Number(fd.get("realisasi")) || 0)
    };
    if (idx >= 0) items[idx] = row;
    else items.push(row);
    try {
      await saveKeuanganYearItems(year, items);
      closeFormModal();
      showToast("Pos anggaran berhasil disimpan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan pos anggaran.", "error");
    }
  });
};

// --- TAB 11: STRUKTUR ORGANISASI ---
const renderStrukturTab = () => {
  const sec = document.getElementById("tab-struktur");
  if (!sec) return;
  const q = state.searchStruktur.trim().toLowerCase();
  const list = getStrukturList().filter((m) => {
    const mK = state.filterStrukturKategori === "Semua" || m.kategori === state.filterStrukturKategori;
    const mQ = !q || [m.nama, m.jabatan, m.wilayah, m.tugas].some((v) => String(v || "").toLowerCase().includes(q));
    return mK && mQ;
  });
  const isDefault = state.mode === "firebase" && !state.liveHasDocs.struktur;

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">
        <select onchange="siduruAdmin.setFilter('strukturKategori', this.value)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="Semua">Semua Kategori</option>
          ${KATEGORI_STRUKTUR.map((k) => `<option value="${escapeHtml(k)}" ${state.filterStrukturKategori === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
        </select>
        <input type="search" value="${escapeHtml(state.searchStruktur)}" oninput="siduruAdmin.setSearch('struktur', this.value)"
               placeholder="Cari nama / jabatan..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs" />
      </div>
      <div class="flex flex-wrap gap-2">
        ${isDefault ? `<button type="button" onclick="siduruAdmin.seedDefaultCollection('struktur')" class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Impor Default</button>` : ""}
        <button type="button" onclick="siduruAdmin.openStrukturModal('')" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>Tambah Anggota</button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      ${list.map((m) => {
        const foto = getItemPhotos(m)[0] || "";
        const c1 = m?.color?.[0] || "#064e3b";
        const c2 = m?.color?.[1] || "#047857";
        return `
          <article class="bg-white rounded-3xl p-4 border border-slate-200 shadow-soft flex flex-col gap-3">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center text-white font-black text-sm"
                   style="background:linear-gradient(135deg, ${escapeHtml(c1)}, ${escapeHtml(c2)});">
                ${foto ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(m.nama)}" class="w-full h-full foto-pegawai-cover" />` : escapeHtml(getInitials(m.nama))}
              </div>
              <div class="min-w-0 flex-1">
                <p class="font-extrabold text-xs text-slate-900 line-clamp-1">${escapeHtml(m.nama)}</p>
                <p class="text-[11px] font-semibold text-desa-700 line-clamp-1">${escapeHtml(m.jabatan)}</p>
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5 text-[10px]">
              <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">${escapeHtml(m.kategori)}</span>
              ${m.baganSlot ? `<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 font-black uppercase">${escapeHtml(m.baganSlot)}</span>` : ""}
            </div>
            <p class="text-[11px] text-slate-500 line-clamp-1">${escapeHtml(m.wilayah || "-")}</p>
            <div class="flex gap-1.5 mt-auto pt-2 border-t border-slate-100">
              <button type="button" onclick="siduruAdmin.openStrukturModal('${jsAttr(m.id)}')" class="flex-1 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold">Edit &amp; Foto</button>
              <button type="button" onclick="siduruAdmin.confirmDeleteStruktur('${jsAttr(m.id)}', '${jsAttr(m.nama)}')"
                      class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          </article>`;
      }).join("")}
    </div>`;
};

const openStrukturModal = (id = "") => {
  const list = getStrukturList();
  const item = id ? list.find((x) => x.id === id) : null;
  state.modalPhotos = item ? getItemPhotos(item).slice(0, 1) : [];
  const curGrad = STRUKTUR_GRADIENTS.findIndex((g) => item?.color?.[0] === g.c1);

  openFormModal(`
    ${modalHeaderHtml(item ? "Edit Perangkat / Kader" : "Tambah Perangkat / Kader", "Foto profil tampil di Bagan & Kartu Struktur")}
    <form id="admFormStruktur" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap *</label>
          <input name="nama" required value="${escapeHtml(item?.nama || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Jabatan *</label>
          <input name="jabatan" required value="${escapeHtml(item?.jabatan || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori *</label>
          <select name="kategori" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            ${KATEGORI_STRUKTUR.map((k) => `<option value="${escapeHtml(k)}" ${item?.kategori === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Slot Bagan Pimpinan</label>
          <select name="baganSlot" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
            <option value="">Tidak di Bagan Atas</option>
            ${["kades", "sekdes", "staf1", "staf2", "staf3", "staf4"].map((sl) => `<option value="${sl}" ${item?.baganSlot === sl ? "selected" : ""}>${sl.toUpperCase()}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Urutan</label>
          <input name="urutan" type="number" value="${escapeHtml(item?.urutan ?? list.length + 1)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Wilayah / Unit Kerja</label>
          <input name="wilayah" value="${escapeHtml(item?.wilayah || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">No. WhatsApp</label>
          <input name="wa" type="tel" value="${escapeHtml(item?.wa || "")}" placeholder="0812xxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Tugas Singkat</label>
        <textarea name="tugas" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(item?.tugas || "")}</textarea>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Warna Avatar Fallback (bila tanpa foto)</label>
        <select name="gradIdx" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium">
          ${STRUKTUR_GRADIENTS.map((g, i) => `<option value="${i}" ${(curGrad >= 0 ? curGrad : 0) === i ? "selected" : ""}>${escapeHtml(g.label)}</option>`).join("")}
        </select>
      </div>
      ${buildPhotoUploaderHtml("Foto Profil Pegawai (Opsional, 1 Foto)", 1, "struktur")}
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="siduruAdmin.closeFormModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold">Simpan Anggota</button>
      </div>
    </form>`);
  bindModalPhotoInput();

  document.getElementById("admFormStruktur")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    const orig = btn?.innerHTML || "Simpan Anggota";
    if (btn) btn.disabled = true;
    try {
      const fd = new FormData(form);
      const urls = await resolveModalPhotos("struktur", btn);
      const grad = STRUKTUR_GRADIENTS[Number(fd.get("gradIdx")) || 0] || STRUKTUR_GRADIENTS[0];
      const record = {
        id: item?.id || makeSlugId("s"),
        nama: String(fd.get("nama") || "").trim(),
        jabatan: String(fd.get("jabatan") || "").trim(),
        kategori: String(fd.get("kategori") || "Pimpinan & Perangkat"),
        baganSlot: String(fd.get("baganSlot") || ""),
        urutan: Number(fd.get("urutan")) || list.length + 1,
        wilayah: String(fd.get("wilayah") || "").trim(),
        wa: String(fd.get("wa") || "").trim(),
        tugas: String(fd.get("tugas") || "").trim(),
        foto: urls[0] || "",
        color: [grad.c1, grad.c2],
        deleted: false,
        updatedAt: Date.now()
      };
      await saveCmsItem("struktur", record, Boolean(item));
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan anggota struktur.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  });
};

// --- TAB 12: PENGATURAN, STATISTIK HERO, WA ADMIN, & BACKUP ---
const renderPengaturanTab = () => {
  const sec = document.getElementById("tab-pengaturan");
  if (!sec) return;
  const p = getPengaturan();

  sec.innerHTML = `
    <form id="admFormPengaturan" class="space-y-6">
      <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-soft space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 class="font-extrabold text-base text-slate-900">Identitas Resmi, Alamat &amp; WhatsApp Admin</h2>
            <p class="text-xs text-slate-500">Disimpan ke <code>${escapeHtml(COL.pengaturan)}/utama</code> dan langsung tampil di seluruh Portal Publik.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Nama Desa *</label><input name="namaDesa" required value="${escapeHtml(p.namaDesa)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Nama Pemerintah Desa *</label><input name="namaPemdes" required value="${escapeHtml(p.namaPemdes)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div class="md:col-span-2"><label class="block text-xs font-bold text-slate-700 mb-1">Akronim Panjang SIDURU</label><input name="akronimPanjang" value="${escapeHtml(p.akronimPanjang)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">No. WhatsApp Admin (Notifikasi Laporan) *</label><input name="waAdmin" required value="${escapeHtml(p.waAdmin)}" placeholder="085885380809" class="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm font-mono font-bold" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Telepon / WA Kantor *</label><input name="teleponKantor" required value="${escapeHtml(p.teleponKantor)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Email Resmi Desa</label><input name="emailResmi" type="email" value="${escapeHtml(p.emailResmi)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Tahun Copyright Footer</label><input name="tahunCopyright" value="${escapeHtml(p.tahunCopyright)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Alamat Singkat (Topbar)</label><input name="alamatSingkat" value="${escapeHtml(p.alamatSingkat)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Wilayah Ringkas (Kartu Peta)</label><input name="wilayahRingkas" value="${escapeHtml(p.wilayahRingkas)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div class="md:col-span-2"><label class="block text-xs font-bold text-slate-700 mb-1">Alamat Lengkap Kantor Desa</label><textarea name="alamatLengkap" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${escapeHtml(p.alamatLengkap)}</textarea></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jam Layanan (Topbar)</label><input name="jamLayananTopbar" value="${escapeHtml(p.jamLayananTopbar)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jam Layanan (Detail Kantor)</label><input name="jamLayananDetail" value="${escapeHtml(p.jamLayananDetail)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
          <div class="md:col-span-2"><label class="block text-xs font-bold text-slate-700 mb-1">Tautan Google Maps Kantor Desa</label><input name="googleMapsUrl" value="${escapeHtml(p.googleMapsUrl)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
        </div>
      </div>

      <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-soft space-y-4">
        <div class="pb-3 border-b border-slate-100">
          <h2 class="font-extrabold text-base text-slate-900">Statistik Hero Beranda</h2>
          <p class="text-xs text-slate-500">Ditampilkan pada kartu “Sekilas ${escapeHtml(p.namaDesa)}” di halaman utama portal publik.</p>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jumlah Penduduk</label><input name="penduduk" value="${escapeHtml(p.penduduk)}" placeholder="4.628" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jumlah KK</label><input name="kk" value="${escapeHtml(p.kk)}" placeholder="±1.410 KK" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jumlah Dusun</label><input name="dusun" value="${escapeHtml(p.dusun)}" placeholder="3 Dusun" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Jumlah RW • RT</label><input name="rwRt" value="${escapeHtml(p.rwRt)}" placeholder="6 RW • 18 RT" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
        </div>
        <div class="flex justify-end pt-2">
          <button type="submit" class="px-6 py-3 rounded-2xl bg-desa-800 hover:bg-desa-900 text-white text-xs sm:text-sm font-extrabold shadow-md">
            <i class="fa-solid fa-floppy-disk mr-1.5"></i> Simpan Pengaturan &amp; Statistik
          </button>
        </div>
      </div>
    </form>

    <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-soft space-y-4">
      <div class="pb-3 border-b border-slate-100">
        <h2 class="font-extrabold text-base text-slate-900">Cadangan (Backup), Pulihkan &amp; Utilitas</h2>
        <p class="text-xs text-slate-500">Ekspor seluruh data portal ke berkas JSON untuk arsip desa atau pindahkan antar perangkat.</p>
      </div>
      <div class="flex flex-wrap gap-3">
        <button type="button" onclick="siduruAdmin.exportBackupJSON()" class="px-4 py-2.5 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold inline-flex items-center gap-2">
          <i class="fa-solid fa-download"></i> Unduh Backup JSON
        </button>
        <label class="px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
          <i class="fa-solid fa-upload"></i> Pulihkan dari JSON
          <input id="inputRestoreJSON" type="file" accept="application/json,.json" class="hidden" />
        </label>
        <button type="button" onclick="siduruAdmin.confirmResetLocalCache()" class="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center gap-2">
          <i class="fa-solid fa-rotate-left"></i> Reset Cache Demo Lokal
        </button>
      </div>
    </div>`;

  document.getElementById("admFormPengaturan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const fd = new FormData(form);
      const payload = {
        namaDesa: String(fd.get("namaDesa") || "").trim(),
        namaPemdes: String(fd.get("namaPemdes") || "").trim(),
        akronimPanjang: String(fd.get("akronimPanjang") || "").trim(),
        waAdmin: String(fd.get("waAdmin") || "").trim(),
        teleponKantor: String(fd.get("teleponKantor") || "").trim(),
        emailResmi: String(fd.get("emailResmi") || "").trim(),
        tahunCopyright: String(fd.get("tahunCopyright") || "2026").trim(),
        alamatSingkat: String(fd.get("alamatSingkat") || "").trim(),
        wilayahRingkas: String(fd.get("wilayahRingkas") || "").trim(),
        alamatLengkap: String(fd.get("alamatLengkap") || "").trim(),
        jamLayananTopbar: String(fd.get("jamLayananTopbar") || "").trim(),
        jamLayananDetail: String(fd.get("jamLayananDetail") || "").trim(),
        googleMapsUrl: String(fd.get("googleMapsUrl") || "").trim(),
        penduduk: String(fd.get("penduduk") || "").trim(),
        kk: String(fd.get("kk") || "").trim(),
        dusun: String(fd.get("dusun") || "").trim(),
        rwRt: String(fd.get("rwRt") || "").trim(),
        updatedAt: Date.now()
      };
      if (payload.googleMapsUrl && !isSafeUrl(payload.googleMapsUrl)) {
        throw new Error("URL Google Maps harus diawali https:// atau http://");
      }
      if (state.mode === "firebase") {
        await setDoc(doc(state.db, COL.pengaturan, "utama"), payload, { merge: true });
      } else {
        state.livePengaturan = payload;
        patchLocalStore({ customPengaturan: payload });
      }
      showToast("Pengaturan desa, WA Admin & statistik berhasil disimpan.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan pengaturan.", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  document.getElementById("inputRestoreJSON")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object") throw new Error("Format berkas JSON tidak valid.");
      confirmAction({
        title: "Pulihkan Data dari Backup?",
        message: "Data pengaturan dan daftar CMS pada berkas JSON akan menimpa state saat ini.",
        confirmLabel: "Ya, Pulihkan",
        danger: false,
        onConfirm: async () => {
          closeDialog();
          await applyBackupRestore(parsed);
        }
      });
    } catch (err) {
      showToast(err?.message || "Berkas JSON tidak dapat dibaca.", "error");
    }
  });
};

// -------------------------------------------------------------------------
// J. HELPER OPERASI CRUD CMS & EKSPOR DATA
// -------------------------------------------------------------------------
const CMS_CONFIG = {
  kontakDarurat: { colKey: "kontakDarurat", localKey: "customDarurat", stateKey: "liveKontakDarurat", getList: getKontakDaruratList, base: BASE_DARURAT, render: renderDaruratTab },
  formulir: { colKey: "formulir", localKey: "customFormulir", stateKey: "liveFormulir", getList: getFormulirList, base: BASE_FORMULIR, render: renderFormulirTab },
  online: { colKey: "online", localKey: "customOnline", stateKey: "liveOnline", getList: getOnlineList, base: BASE_ONLINE, render: renderOnlineTab },
  layanan: { colKey: "layanan", localKey: "customLayanan", stateKey: "liveLayanan", getList: getLayananList, base: BASE_LAYANAN, render: renderLayananTab },
  struktur: { colKey: "struktur", localKey: "customStruktur", stateKey: "liveStruktur", getList: getStrukturList, base: BASE_STRUKTUR, render: renderStrukturTab },
  billboard: { colKey: "billboard", localKey: "customBillboard", stateKey: "liveBillboard", getList: getBillboardList, base: BASE_BILLBOARD, render: renderBillboardTab }
};

const saveCmsItem = async (key, record, isEdit) => {
  const cfg = CMS_CONFIG[key];
  if (!cfg) return;
  try {
    if (state.mode === "firebase") {
      if (key !== "billboard" && !state.liveHasDocs[key]) {
        const merged = cfg.getList().map((x) => (x.id === record.id ? record : x));
        if (!isEdit && !merged.some((x) => x.id === record.id)) merged.push(record);
        await batchSaveFullCollection(COL[cfg.colKey], merged);
      } else {
        await setDoc(doc(state.db, COL[cfg.colKey], String(record.id)), record, { merge: true });
      }
    } else {
      const list = clone(cfg.getList());
      const idx = list.findIndex((x) => String(x.id) === String(record.id));
      if (idx >= 0) list[idx] = record;
      else list.push(record);
      state[cfg.stateKey] = list;
      patchLocalStore({ [cfg.localKey]: list });
      cfg.render();
    }
    closeFormModal();
    showToast("Data berhasil disimpan dan disinkronkan.", "success");
  } catch (err) {
    showToast(err?.message || "Gagal menyimpan data.", "error");
  }
};

const seedDefaultCollection = async (key) => {
  try {
    if (key === "keuangan") {
      if (state.mode === "firebase") {
        const batch = writeBatch(state.db);
        Object.entries(BASE_KEUANGAN).forEach(([yr, items]) => {
          batch.set(doc(state.db, COL.keuangan, String(yr)), {
            tahun: String(yr),
            items: clone(items),
            updatedAt: Date.now()
          });
        });
        await batch.commit();
      } else {
        state.liveKeuangan = clone(BASE_KEUANGAN);
        patchLocalStore({ customKeuangan: state.liveKeuangan });
        renderKeuanganTab();
      }
      showToast("Data default APBDes berhasil diimpor.", "success");
      return;
    }

    const cfg = CMS_CONFIG[key];
    if (!cfg) return;
    const seed = clone(cfg.base).map((item, i) => ({
      ...item,
      id: item.id || makeSlugId(key),
      urutan: item.urutan ?? i + 1,
      updatedAt: Date.now()
    }));
    if (state.mode === "firebase") {
      await batchSaveFullCollection(COL[cfg.colKey], seed);
    } else {
      state[cfg.stateKey] = seed;
      patchLocalStore({ [cfg.localKey]: seed });
      cfg.render();
    }
    showToast(`Data awal ${key} berhasil disinkronkan.`, "success");
  } catch (err) {
    showToast(err?.message || "Gagal mengimpor data default.", "error");
  }
};

const applyBackupRestore = async (data) => {
  try {
    if (state.mode === "firebase") {
      if (data.pengaturan && typeof data.pengaturan === "object") {
        await setDoc(doc(state.db, COL.pengaturan, "utama"), { ...data.pengaturan, updatedAt: Date.now() }, { merge: true });
      }
      for (const key of ["kontakDarurat", "formulir", "online", "layanan", "struktur", "billboard"]) {
        if (Array.isArray(data[key])) {
          await batchSaveFullCollection(COL[CMS_CONFIG[key].colKey], data[key]);
        }
      }
      if (data.keuangan && typeof data.keuangan === "object") {
        const batch = writeBatch(state.db);
        Object.entries(data.keuangan).forEach(([yr, items]) => {
          if (Array.isArray(items)) {
            batch.set(doc(state.db, COL.keuangan, String(yr)), { tahun: String(yr), items, updatedAt: Date.now() });
          }
        });
        await batch.commit();
      }
    } else {
      const patch = {};
      if (data.pengaturan) { state.livePengaturan = data.pengaturan; patch.customPengaturan = data.pengaturan; }
      if (Array.isArray(data.billboard)) { state.liveBillboard = data.billboard; patch.customBillboard = data.billboard; }
      if (Array.isArray(data.kontakDarurat)) { state.liveKontakDarurat = data.kontakDarurat; patch.customDarurat = data.kontakDarurat; }
      if (Array.isArray(data.formulir)) { state.liveFormulir = data.formulir; patch.customFormulir = data.formulir; }
      if (Array.isArray(data.online)) { state.liveOnline = data.online; patch.customOnline = data.online; }
      if (Array.isArray(data.layanan)) { state.liveLayanan = data.layanan; patch.customLayanan = data.layanan; }
      if (Array.isArray(data.struktur)) { state.liveStruktur = data.struktur; patch.customStruktur = data.struktur; }
      if (data.keuangan && typeof data.keuangan === "object") { state.liveKeuangan = data.keuangan; patch.customKeuangan = data.keuangan; }
      if (Array.isArray(data.berita)) { state.liveBerita = data.berita; patch.liveBerita = data.berita; }
      if (Array.isArray(data.laporan)) { state.liveLaporan = data.laporan; patch.liveLaporan = data.laporan; }
      if (Array.isArray(data.lapak)) { state.liveLapak = data.lapak; patch.liveLapak = data.lapak; }
      if (Array.isArray(data.darurat)) { state.liveDarurat = data.darurat; patch.liveDarurat = data.darurat; }
      patchLocalStore(patch);
      updateNavBadges();
      renderActiveTab();
    }
    showToast("Backup JSON berhasil dipulihkan.", "success");
  } catch (err) {
    showToast(err?.message || "Gagal memulihkan cadangan JSON.", "error");
  }
};

// -------------------------------------------------------------------------
// K. PENGIKATAN EVENT STATIS & PUBLIC API (window.siduruAdmin)
// -------------------------------------------------------------------------
const bindStaticEvents = () => {
  // Toggle visibilitas kata sandi
  document.getElementById("btnTogglePassword")?.addEventListener("click", () => {
    const inp = document.getElementById("loginPassword");
    const ico = document.querySelector("#btnTogglePassword i");
    if (!inp) return;
    const isPwd = inp.type === "password";
    inp.type = isPwd ? "text" : "password";
    if (ico) ico.className = isPwd ? "fa-regular fa-eye-slash text-sm" : "fa-regular fa-eye text-sm";
  });

  // Form Login Admin
  document.getElementById("formAdminLogin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showLoginError("");
    const email = String(document.getElementById("loginEmail")?.value || "").trim();
    const password = String(document.getElementById("loginPassword")?.value || "");
    const btn = document.getElementById("btnLoginSubmit");
    const orig = btn?.innerHTML || "Masuk ke Dashboard";

    if (state.mode === "local") {
      if (!email || password.length < 4) {
        showLoginError("Pada Mode Demo Lokal, masukkan email dan minimal 4 karakter sandi (atau gunakan tombol demo di atas).");
        return;
      }
      enterLocalDemo(email);
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Memverifikasi...</span>';
    }
    try {
      await signInWithEmailAndPassword(state.auth, email, password);
    } catch (err) {
      showLoginError(mapAuthError(err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }
  });

  // Logout
  document.getElementById("btnAdminLogout")?.addEventListener("click", async () => {
    confirmAction({
      title: "Keluar dari Panel Admin?",
      message: "Anda perlu login kembali untuk mengelola data desa.",
      confirmLabel: "Ya, Keluar",
      danger: false,
      onConfirm: async () => {
        closeDialog();
        clearListeners();
        if (state.mode === "firebase" && state.auth) {
          try { await signOut(state.auth); } catch { /* abaikan */ }
        } else {
          try { sessionStorage.removeItem(DEMO_SESSION_KEY); } catch { /* abaikan */ }
          showLoginUI();
        }
        showToast("Anda telah keluar dari Panel Admin.", "info");
      }
    });
  });

  // Sidebar mobile & tabs
  document.getElementById("btnOpenSidebar")?.addEventListener("click", () => toggleSidebar(true));
  document.getElementById("btnCloseSidebar")?.addEventListener("click", () => toggleSidebar(false));
  document.getElementById("adminSidebarBackdrop")?.addEventListener("click", () => toggleSidebar(false));

  document.querySelectorAll(".adm-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.adminTab || "ringkasan"));
  });

  // Tutup modal klik backdrop & Escape
  document.getElementById("adminFormModal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeFormModal();
  });
  document.getElementById("adminDialogModal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeDialog();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!document.getElementById("adminDialogModal")?.classList.contains("hidden")) closeDialog();
      else if (!document.getElementById("adminFormModal")?.classList.contains("hidden")) closeFormModal();
      else toggleSidebar(false);
    }
  });
};

window.siduruAdmin = {
  switchTab,
  closeFormModal,
  closeDialog,
  runPendingConfirm: () => {
    const fn = window.__siduruAdminPendingConfirm;
    window.__siduruAdminPendingConfirm = null;
    if (typeof fn === "function") fn();
  },
  removeModalPhoto: (idx) => {
    state.modalPhotos.splice(idx, 1);
    renderModalPhotoUploader();
  },
  setModalPhotoPrimary: (idx) => {
    if (idx <= 0 || idx >= state.modalPhotos.length) return;
    const [picked] = state.modalPhotos.splice(idx, 1);
    state.modalPhotos.unshift(picked);
    renderModalPhotoUploader();
  },
  openItemPhoto: (type, id, idx = 0) => {
    const listMap = {
      laporan: state.liveLaporan,
      lapak: state.liveLapak,
      berita: state.liveBerita,
      billboard: state.liveBillboard
    };
    const item = (listMap[type] || []).find((x) => x.id === id);
    if (!item) return;
    openGalleryDialog(getItemPhotos(item), idx, item.judul || item.namaUsaha || item.alamat || "");
  },
  stepPreviewGallery: (delta) => {
    const g = state.previewGallery;
    if (!g.photos.length) return;
    g.index = (g.index + delta + g.photos.length) % g.photos.length;
    const img = document.getElementById("admPreviewImg");
    const cnt = document.getElementById("admPreviewCounter");
    if (img) img.src = g.photos[g.index];
    if (cnt) cnt.textContent = `${g.index + 1} / ${g.photos.length}`;
  },
  setSearch: (tab, val) => {
    if (tab === "laporan") { state.searchLaporan = val; renderLaporanTab(); }
    else if (tab === "lapak") { state.searchLapak = val; renderLapakTab(); }
    else if (tab === "berita") { state.searchBerita = val; renderBeritaTab(); }
    else if (tab === "formulir") { state.searchFormulir = val; renderFormulirTab(); }
    else if (tab === "keuangan") { state.searchKeuangan = val; renderKeuanganTab(); }
    else if (tab === "struktur") { state.searchStruktur = val; renderStrukturTab(); }
  },
  setFilter: (key, val) => {
    if (key === "lapakJenis") { state.filterLapakJenis = val; renderLapakTab(); }
    else if (key === "lapakVerified") { state.filterLapakVerified = val; renderLapakTab(); }
    else if (key === "daruratStatus") { state.filterDaruratStatus = val; renderDaruratTab(); }
    else if (key === "beritaKategori") { state.filterBeritaKategori = val; renderBeritaTab(); }
    else if (key === "keuanganTipe") { state.filterKeuanganTipe = val; renderKeuanganTab(); }
    else if (key === "strukturKategori") { state.filterStrukturKategori = val; renderStrukturTab(); }
  },
  setFilterLaporanStatus: (v) => { state.filterLaporanStatus = v; renderLaporanTab(); },
  setFilterLaporanKategori: (v) => { state.filterLaporanKategori = v; renderLaporanTab(); },

  openLaporanModal,
  openLapakModal,
  openDaruratLogModal,
  openKontakDaruratModal,
  openBeritaModal,
  openBillboardModal,
  openFormulirModal,
  openOnlineModal,
  openLayananModal,
  openAddTahunModal,
  openKeuanganItemModal,
  openStrukturModal,

  setKeuanganYear: (y) => { state.selectedKeuanganYear = String(y); renderKeuanganTab(); },
  seedDefaultCollection,

  toggleLapakVerified: async (id) => {
    const item = state.liveLapak.find((x) => x.id === id);
    if (!item) return;
    const next = !item.verified;
    try {
      if (state.mode === "firebase") await updateDoc(doc(state.db, COL.lapak, id), { verified: next, updatedAt: Date.now() });
      else { item.verified = next; patchLocalStore({ liveLapak: state.liveLapak }); updateNavBadges(); renderLapakTab(); }
      showToast(next ? "Lapak ditandai Resmi / Terverifikasi." : "Tanda verifikasi lapak dilepas.", "success");
    } catch (err) {
      showToast(err?.message || "Gagal memperbarui verifikasi.", "error");
    }
  },
  toggleBeritaPin: async (id) => {
    const item = state.liveBerita.find((x) => x.id === id);
    if (!item) return;
    const next = !item.pinned;
    try {
      if (state.mode === "firebase") await updateDoc(doc(state.db, COL.berita, id), { pinned: next, updatedAt: Date.now() });
      else { item.pinned = next; patchLocalStore({ liveBerita: state.liveBerita }); renderBeritaTab(); }
      showToast(next ? "Berita disematkan di atas." : "Semat berita dilepas.", "info");
    } catch (err) {
      showToast(err?.message || "Gagal mengubah semat berita.", "error");
    }
  },
  toggleItemAktif: async (key, id) => {
    const cfg = CMS_CONFIG[key];
    if (!cfg) return;
    const item = cfg.getList().find((x) => String(x.id) === String(id));
    if (!item) return;
    const updated = { ...item, aktif: item.aktif === false, updatedAt: Date.now() };
    await saveCmsItem(key, updated, true);
  },
  toggleOnlineBeranda: async (id) => {
    const item = getOnlineList().find((x) => String(x.id) === String(id));
    if (!item) return;
    const updated = { ...item, tampilBeranda: item.tampilBeranda === false, updatedAt: Date.now() };
    await saveCmsItem("online", updated, true);
  },

  confirmDeleteDoc: (type, id, label = "data ini") => {
    confirmAction({
      title: "Hapus Data?",
      message: `Hapus "${label}" secara permanen? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Ya, Hapus",
      onConfirm: async () => {
        closeDialog();
        try {
          if (state.mode === "firebase") {
            await deleteDoc(doc(state.db, COL[type], id));
          } else {
            if (type === "laporan") { state.liveLaporan = state.liveLaporan.filter((x) => x.id !== id); patchLocalStore({ liveLaporan: state.liveLaporan }); renderLaporanTab(); }
            if (type === "lapak") { state.liveLapak = state.liveLapak.filter((x) => x.id !== id); patchLocalStore({ liveLapak: state.liveLapak }); renderLapakTab(); }
            if (type === "berita") { state.liveBerita = state.liveBerita.filter((x) => x.id !== id); patchLocalStore({ liveBerita: state.liveBerita }); renderBeritaTab(); }
            if (type === "darurat") { state.liveDarurat = state.liveDarurat.filter((x) => x.id !== id); patchLocalStore({ liveDarurat: state.liveDarurat }); renderDaruratTab(); }
            updateNavBadges();
          }
          showToast("Data berhasil dihapus.", "success");
        } catch (err) {
          showToast(err?.message || "Gagal menghapus data.", "error");
        }
      }
    });
  },
  confirmDeleteItem: (key, id, label = "item ini") => {
    const cfg = CMS_CONFIG[key];
    if (!cfg) return;
    confirmAction({
      title: "Hapus Item?",
      message: `Hapus "${label}" dari daftar?`,
      confirmLabel: "Ya, Hapus",
      onConfirm: async () => {
        closeDialog();
        try {
          if (state.mode === "firebase") {
            if (key !== "billboard" && !state.liveHasDocs[key]) {
              const remaining = cfg.getList().filter((x) => String(x.id) !== String(id));
              await batchSaveFullCollection(COL[cfg.colKey], remaining);
            } else {
              await deleteDoc(doc(state.db, COL[cfg.colKey], String(id)));
            }
          } else {
            const remaining = cfg.getList().filter((x) => String(x.id) !== String(id));
            state[cfg.stateKey] = remaining;
            patchLocalStore({ [cfg.localKey]: remaining });
            cfg.render();
          }
          showToast("Item berhasil dihapus.", "success");
        } catch (err) {
          showToast(err?.message || "Gagal menghapus item.", "error");
        }
      }
    });
  },
  confirmDeleteStruktur: (id, nama) => {
    confirmAction({
      title: "Hapus Anggota Struktur?",
      message: `Hapus "${nama}" dari Struktur Organisasi Desa?`,
      confirmLabel: "Ya, Hapus",
      onConfirm: async () => {
        closeDialog();
        try {
          const remaining = getStrukturList().filter((x) => String(x.id) !== String(id));
          if (state.mode === "firebase") {
            if (!state.liveHasDocs.struktur) {
              await batchSaveFullCollection(COL.struktur, remaining);
            } else {
              // Soft delete agar item bawaan data.js tidak muncul kembali saat mode partial patch
              await setDoc(doc(state.db, COL.struktur, String(id)), { id: String(id), deleted: true, nama: "", jabatan: "", updatedAt: Date.now() }, { merge: true });
            }
          } else {
            state.liveStruktur = remaining;
            patchLocalStore({ customStruktur: remaining });
            renderStrukturTab();
          }
          showToast("Anggota struktur berhasil dihapus.", "success");
        } catch (err) {
          showToast(err?.message || "Gagal menghapus anggota.", "error");
        }
      }
    });
  },
  confirmDeleteKeuanganItem: (idx) => {
    const year = ensureActiveKeuanganYear();
    const items = clone(getKeuanganMap()[year] || []);
    const target = items[idx];
    if (!target) return;
    confirmAction({
      title: "Hapus Pos Anggaran?",
      message: `Hapus "${target.kode} — ${target.uraian}" dari TA ${year}?`,
      confirmLabel: "Ya, Hapus",
      onConfirm: async () => {
        closeDialog();
        items.splice(idx, 1);
        try {
          await saveKeuanganYearItems(year, items);
          showToast("Pos anggaran berhasil dihapus.", "success");
        } catch (err) {
          showToast(err?.message || "Gagal menghapus pos.", "error");
        }
      }
    });
  },
  confirmDeleteKeuanganYear: (yr) => {
    confirmAction({
      title: `Hapus Tahun Anggaran ${yr}?`,
      message: `Seluruh rincian APBDes tahun ${yr} akan dihapus.`,
      confirmLabel: "Ya, Hapus Tahun",
      onConfirm: async () => {
        closeDialog();
        try {
          if (state.mode === "firebase") {
            if (!state.liveHasDocs.keuangan) {
              const allMap = clone(getKeuanganMap());
              delete allMap[yr];
              const batch = writeBatch(state.db);
              Object.entries(allMap).forEach(([y, list]) => {
                batch.set(doc(state.db, COL.keuangan, String(y)), { tahun: String(y), items: list, updatedAt: Date.now() });
              });
              await batch.commit();
            } else {
              await deleteDoc(doc(state.db, COL.keuangan, String(yr)));
            }
          } else {
            const allMap = clone(getKeuanganMap());
            delete allMap[yr];
            state.liveKeuangan = allMap;
            patchLocalStore({ customKeuangan: allMap });
          }
          state.selectedKeuanganYear = "";
          ensureActiveKeuanganYear();
          renderKeuanganTab();
          showToast(`Tahun Anggaran ${yr} dihapus.`, "success");
        } catch (err) {
          showToast(err?.message || "Gagal menghapus tahun.", "error");
        }
      }
    });
  },

  exportLaporanCSV: () => {
    const rows = getLaporanList();
    if (!rows.length) return showToast("Belum ada laporan untuk diekspor.", "info");
    const lines = [["Waktu", "Status", "Kategori", "Pelapor", "Alamat", "Keterangan", "Dukungan", "Tanggapan Admin"].map(csvCell).join(",")];
    rows.forEach((l) => lines.push([formatTanggal(l.createdAt), l.status, l.kategori, l.pelapor, l.alamat, l.keterangan, l.dukungan || 0, l.tanggapanAdmin || ""].map(csvCell).join(",")));
    downloadFile("Laporan-Warga-SIDURU.csv", "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
    showToast("CSV Laporan Warga berhasil diunduh.", "success");
  },
  exportLapakCSV: () => {
    const rows = getLapakList();
    if (!rows.length) return showToast("Belum ada lapak untuk diekspor.", "info");
    const lines = [["Nama Usaha", "Jenis", "Pemilik", "WhatsApp", "Alamat", "Harga", "Verifikasi", "Deskripsi"].map(csvCell).join(",")];
    rows.forEach((u) => lines.push([u.namaUsaha, u.jenis, u.pemilik, u.whatsapp, u.alamat, u.harga || "", u.verified ? "Resmi" : "Belum", u.deskripsi].map(csvCell).join(",")));
    downloadFile("Lapak-UMKM-SIDURU.csv", "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
    showToast("CSV Lapak UMKM berhasil diunduh.", "success");
  },
  exportKeuanganCSV: () => {
    const yr = ensureActiveKeuanganYear();
    const rows = getKeuanganMap()[yr] || [];
    if (!rows.length) return showToast("Tidak ada data APBDes pada tahun ini.", "info");
    const lines = [["Tahun", "Kode", "Jenis", "Bidang", "Uraian", "Pagu", "Realisasi"].map(csvCell).join(",")];
    rows.forEach((r) => lines.push([yr, r.kode, r.tipe, r.bidang, r.uraian, r.pagu, r.realisasi].map(csvCell).join(",")));
    downloadFile(`APBDes-${yr}-SIDURU.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
    showToast(`CSV APBDes ${yr} berhasil diunduh.`, "success");
  },
  exportBackupJSON: () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: "siduru-v2",
      pengaturan: getPengaturan(),
      billboard: getBillboardList(),
      kontakDarurat: getKontakDaruratList(),
      formulir: getFormulirList(),
      online: getOnlineList(),
      layanan: getLayananList(),
      struktur: getStrukturList(),
      keuangan: getKeuanganMap(),
      berita: getBeritaList(),
      laporan: getLaporanList(),
      lapak: getLapakList(),
      darurat: getDaruratLogList()
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`backup-siduru-${stamp}.json`, JSON.stringify(payload, null, 2), "application/json");
    showToast("Berkas cadangan JSON berhasil diunduh.", "success");
  },
  confirmResetLocalCache: () => {
    confirmAction({
      title: "Reset Cache Demo Lokal?",
      message: "Menghapus seluruh data LocalStorage di browser ini (tidak memengaruhi data Firebase di server).",
      confirmLabel: "Ya, Reset Lokal",
      onConfirm: () => {
        closeDialog();
        try { localStorage.removeItem(LOCAL_STORAGE_KEY); } catch { /* abaikan */ }
        if (state.mode === "local") {
          loadLocalState();
          updateNavBadges();
          renderActiveTab();
        }
        showToast("Cache lokal browser berhasil dibersihkan.", "info");
      }
    });
  }
};

// -------------------------------------------------------------------------
// L. INISIALISASI PANEL ADMIN
// -------------------------------------------------------------------------
const bootstrapAdmin = () => {
  bindStaticEvents();
  initAuthAndBackend();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapAdmin);
} else {
  bootstrapAdmin();
}