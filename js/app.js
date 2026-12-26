/**
 * =========================================================================
 * BERKAS: js/app.js
 * FUNGSI: Logika utama Portal Publik SIDURU Desa Sukapura.
 *         - Perbaikan & penyeragaman seluruh tampilan kartu (beranda,
 *           billboard, layanan online, struktur, berita, KPI APBDes,
 *           alur layanan, unduh formulir, pos darurat, laporan warga,
 *           dan lapak UMKM).
 *         - Dukungan multi-foto (1–5 foto Laporan, 0–5 foto Lapak,
 *           galeri Berita & Billboard), lightbox zoom, dan berbagi tautan
 *           (WhatsApp, Facebook, Instagram/Salin Caption, Email, Copy Link).
 *         - Visualisasi interaktif APBDes dengan D3.js v7.
 *         - Sinkronisasi real-time Firebase Firestore + Cloudinary CDN
 *           dengan fallback Mode Demo Lokal & kompatibilitas aman terhadap
 *           variasi js/data.js / js/firebase-config.js.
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
  signInAnonymously,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  increment
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// A. PEMBACAAN AMAN MODUL DATA & KONFIGURASI FIREBASE
//    (Mencegah crash bila versi data.js / firebase-config.js belum lengkap)
// -------------------------------------------------------------------------
const BASE_IDENTITAS = DataModule.IDENTITAS_DESA || {};
const BASE_PENGATURAN = DataModule.DEFAULT_PENGATURAN || {};
const BASE_STRUKTUR = Array.isArray(DataModule.DATA_STRUKTUR) ? DataModule.DATA_STRUKTUR : [];
const BASE_KONTAK_DARURAT = DataModule.KONTAK_TUJUAN_FORM_DARURAT || {};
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
const FIRESTORE_COLLECTIONS = FirebaseConfigModule.FIRESTORE_COLLECTIONS || {};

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
// B. SVG FALLBACK LOGO RESMI (Saat gambar eksternal gagal dimuat)
// -------------------------------------------------------------------------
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

// -------------------------------------------------------------------------
// C. KONSTANTA & UTILITAS UMUM
// -------------------------------------------------------------------------
const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";
const SUPPORTED_STORAGE_KEY = "siduru_supported_laporan_v1";
const CHECKLIST_STORAGE_KEY = "siduru_layanan_checklist_v1";
const LOCAL_UID_KEY = "siduru_local_uid";
const MAX_PHOTOS_LIMIT = 5;

const KATEGORI_STRUKTUR = [
  "Semua",
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];

const KATEGORI_BERITA = [
  "Semua",
  "Pengumuman",
  "Pemerintahan",
  "Pembangunan",
  "Kesehatan",
  "Ekonomi & UMKM"
];

const KATEGORI_LAPORAN = [
  "Semua",
  "Penerangan Jalan (PJU)",
  "Perbaikan Jalan",
  "Pengerukan / Irigasi",
  "Kebersihan & Sampah",
  "Keamanan & Sosial",
  "Aspirasi Lainnya"
];

const JENIS_LAPAK = [
  "Semua",
  "Kuliner & Makanan",
  "Jasa & Bengkel",
  "Pertanian & Hasil Bumi",
  "Warung & Fashion",
  "Kerajinan & Lainnya"
];

const DONUT_COLORS = [
  "#047857",
  "#f59e0b",
  "#0284c7",
  "#7c3aed",
  "#dc2626",
  "#0d9488",
  "#ea580c"
];

const VALID_PAGES = [
  "beranda",
  "struktur",
  "berita",
  "keuangan",
  "layanan",
  "online",
  "darurat",
  "laporan",
  "lapak"
];

/**
 * Mengamankan teks dinamis sebelum disisipkan ke innerHTML untuk mencegah XSS.
 */
const escapeHtml = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Mengamankan string untuk dipakai sebagai argumen dalam atribut onclick="fn('...')".
 */
const jsAttr = (val = "") =>
  escapeHtml(String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, " "));

/**
 * Daftar kunci properti foto yang umum digunakan pada objek Firestore/Admin.
 */
const PHOTO_KEYS = [
  "fotos",
  "foto",
  "fotoUrl",
  "fotoURL",
  "fotoPegawai",
  "photo",
  "photoUrl",
  "photoURL",
  "image",
  "imageUrl",
  "imageURL",
  "img",
  "gambar",
  "gambarUrl",
  "avatar",
  "avatarUrl",
  "cover",
  "coverUrl",
  "banner",
  "bannerUrl",
  "thumbnail",
  "thumb",
  "media"
];

/**
 * Mengubah Timestamp Firestore, angka epoch, maupun string tanggal menjadi milidetik.
 */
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

/**
 * Menormalkan berbagai format sumber gambar (Cloudinary, Google Drive,
 * protocol-relative, data URI base64, maupun path lokal) menjadi URL aman.
 */
const normalizeImageSrc = (raw = "") => {
  if (raw && typeof raw === "object") {
    return normalizeImageSrc(
      raw.secure_url || raw.url || raw.src || raw.foto || raw.image || raw.downloadURL || raw.href || ""
    );
  }
  let s = String(raw || "").trim();
  if (!s) return "";

  // Bersihkan spasi/newline tak sengaja pada base64 data URI
  if (/^data:image\//i.test(s)) {
    return s.replace(/\s+/g, "");
  }

  // Tangani URL tanpa protokol (//res.cloudinary.com/... atau res.cloudinary.com/...)
  if (s.startsWith("//")) {
    s = "https:" + s;
  } else if (/^(res\.cloudinary\.com|drive\.google\.com|lh3\.googleusercontent\.com|i\.imgur\.com)\//i.test(s)) {
    s = "https://" + s;
  }

  // Upgrade http:// Cloudinary ke https:// agar tidak terblokir di GitHub Pages (HTTPS)
  if (/^http:\/\/res\.cloudinary\.com\//i.test(s)) {
    s = s.replace(/^http:\/\//i, "https://");
  }

  // Konversi tautan berbagi Google Drive agar bisa langsung tampil di tag <img>
  const gdriveMatch =
    s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    s.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (gdriveMatch && gdriveMatch[1]) {
    return `https://drive.google.com/thumbnail?id=${gdriveMatch[1]}&sz=w1000`;
  }

  // Tolak skema berbahaya
  if (/^(javascript|vbscript|file):/i.test(s)) return "";
  if (/^data:/i.test(s)) return "";

  if (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("./") ||
    s.startsWith("/")
  ) {
    return s;
  }

  // Path relatif tanpa prefix "./" (misal: assets/foto/kades.jpg)
  if (/^(assets|images|img|foto)\//i.test(s)) {
    return "./" + s.replace(/^\.?\//, "");
  }
  if (/^[a-zA-Z0-9_./-]+\.(jpe?g|png|webp|gif|svg|avif)(\?.*)?$/i.test(s)) {
    return "./" + s.replace(/^\.?\//, "");
  }

  return "";
};

/**
 * Memastikan sumber gambar berasal dari skema URL/path yang aman.
 */
const isSafeImageSrc = (src = "") => Boolean(normalizeImageSrc(src));

/**
 * Memastikan tautan eksternal/internal memiliki skema URL yang aman.
 */
const isSafeExternalUrl = (url = "") => {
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

/**
 * Mengekstrak nama host singkat dari sebuah URL (mis: edukcapil.karawangkab.go.id).
 */
const getDomainLabel = (url = "") => {
  try {
    const u = new URL(url, window.location.origin);
    if (u.origin === window.location.origin) return "Berkas Resmi Desa";
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "Tautan Resmi";
  }
};

/**
 * Mengambil seluruh daftar foto valid dari objek item (mendukung array `fotos`,
 * properti tunggal `foto`, maupun variasi nama field gambar dari Panel Admin).
 */
const getItemPhotos = (item) => {
  if (!item || typeof item !== "object") return [];
  const unique = [];
  const pushVal = (val) => {
    if (Array.isArray(val)) {
      val.forEach(pushVal);
      return;
    }
    const normalized = normalizeImageSrc(val);
    if (normalized && !unique.includes(normalized)) unique.push(normalized);
  };
  PHOTO_KEYS.forEach((key) => {
    if (item[key] !== undefined && item[key] !== null && item[key] !== "") {
      pushVal(item[key]);
    }
  });
  return unique;
};

/**
 * Menormalkan nomor telepon Indonesia ke format internasional WhatsApp (62...).
 */
const normalizeWA = (phone = "") => {
  let clean = String(phone ?? "").replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "62" + clean.slice(1);
  else if (clean.startsWith("8")) clean = "62" + clean;
  return clean;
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
  if (!ms) return "-";
  try {
    const parsed = typeof ms === "object" && typeof ms.toMillis === "function" ? ms.toMillis() : ms;
    const d = new Date(parsed);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", {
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

const formatTanggalPendek = (ms) => {
  if (!ms) return "-";
  try {
    const parsed = typeof ms === "object" && typeof ms.toMillis === "function" ? ms.toMillis() : ms;
    const d = new Date(parsed);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  } catch {
    return "-";
  }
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

const getInitials = (name = "") => {
  const skip = new Set(["h.", "hj.", "bd.", "dr.", "drs.", "ir.", "kh.", "bpk.", "ibu"]);
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !skip.has(w.toLowerCase()));
  const pool = words.length ? words : String(name || "DS").trim().split(/\s+/);
  return (
    pool
      .slice(0, 2)
      .map((w) => (w[0] || "").toUpperCase())
      .join("") || "DS"
  );
};

const setElText = (id, val) => {
  const el = document.getElementById(id);
  if (el && val !== undefined && val !== null) el.textContent = String(val);
};

const setElHref = (id, val) => {
  const el = document.getElementById(id);
  if (el && val && isSafeExternalUrl(val)) el.href = val;
};

const readArrayProp = (obj, keys = []) => {
  if (!obj || typeof obj !== "object") return [];
  for (const k of keys) {
    if (Array.isArray(obj[k])) return obj[k];
  }
  return [];
};

/**
 * Membangun tautan deep-link berbagi untuk Berita / Laporan / Lapak.
 */
const buildShareUrl = (type, id) => {
  try {
    const u = new URL(window.location.href);
    u.hash = `${encodeURIComponent(type)}=${encodeURIComponent(id)}`;
    return u.toString();
  } catch {
    return `${window.location.origin}${window.location.pathname}#${encodeURIComponent(type)}=${encodeURIComponent(id)}`;
  }
};

/**
 * Mengembalikan ikon & gaya gradasi yang serasi berdasarkan jenis usaha UMKM.
 */
const getLapakVisual = (jenis = "") => {
  const j = String(jenis).toLowerCase();
  if (j.includes("kuliner") || j.includes("makan")) {
    return { icon: "fa-utensils", grad: "from-amber-500 to-orange-600", chip: "bg-amber-50 text-amber-800 border-amber-200" };
  }
  if (j.includes("jasa") || j.includes("bengkel")) {
    return { icon: "fa-screwdriver-wrench", grad: "from-sky-600 to-indigo-700", chip: "bg-sky-50 text-sky-800 border-sky-200" };
  }
  if (j.includes("tani") || j.includes("bumi")) {
    return { icon: "fa-wheat-awn", grad: "from-emerald-600 to-teal-700", chip: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }
  if (j.includes("warung") || j.includes("fashion")) {
    return { icon: "fa-bag-shopping", grad: "from-fuchsia-600 to-rose-600", chip: "bg-rose-50 text-rose-800 border-rose-200" };
  }
  return { icon: "fa-store", grad: "from-teal-600 to-desa-800", chip: "bg-teal-50 text-teal-800 border-teal-200" };
};

/**
 * Mengembalikan gaya semantik badge status untuk Laporan Warga.
 */
const getLaporanStatusStyle = (status = "") => {
  const s = String(status).toLowerCase();
  if (s.includes("selesai")) {
    return {
      pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-500",
      stripe: "bg-emerald-500",
      solid: "bg-emerald-600/95 text-white border-emerald-500"
    };
  }
  if (s.includes("proses")) {
    return {
      pill: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
      stripe: "bg-amber-500",
      solid: "bg-amber-500/95 text-slate-950 border-amber-400"
    };
  }
  return {
    pill: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
    stripe: "bg-orange-400",
    solid: "bg-slate-900/80 text-white border-white/20"
  };
};

/**
 * Mengembalikan gaya warna semantik berdasarkan kategori anggota Struktur Desa.
 */
const getStrukturAccent = (kategori = "") => {
  const k = String(kategori).toLowerCase();
  if (k.includes("pimpinan")) return { bar: "bg-emerald-700", pill: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  if (k.includes("bpd") || k.includes("lembaga")) return { bar: "bg-indigo-600", pill: "bg-indigo-50 text-indigo-800 border-indigo-200" };
  if (k.includes("kadus") || k.includes("rt")) return { bar: "bg-teal-600", pill: "bg-teal-50 text-teal-800 border-teal-200" };
  if (k.includes("kader") || k.includes("posyandu")) return { bar: "bg-pink-600", pill: "bg-pink-50 text-pink-800 border-pink-200" };
  return { bar: "bg-desa-700", pill: "bg-desa-50 text-desa-800 border-desa-200" };
};

/**
 * Mengembalikan palet aksen untuk setiap kartu kontak Pos Darurat.
 */
const getDaruratAccent = (item) => {
  const hint = `${item?.nama || ""} ${item?.btnWarna || ""} ${item?.warna || ""}`.toLowerCase();
  if (hint.includes("fire") || hint.includes("damkar") || hint.includes("kebakaran") || hint.includes("orange")) {
    return { bar: "bg-orange-500", iconBg: "bg-orange-100 text-orange-600", badge: "bg-orange-50 text-orange-700 border-orange-200", telBtn: "bg-orange-600 hover:bg-orange-700" };
  }
  if (hint.includes("polsek") || hint.includes("keamanan") || hint.includes("slate")) {
    return { bar: "bg-slate-700", iconBg: "bg-slate-100 text-slate-800", badge: "bg-slate-100 text-slate-700 border-slate-200", telBtn: "bg-slate-800 hover:bg-slate-900" };
  }
  if (hint.includes("kades") || hint.includes("pos desa") || hint.includes("emerald") || hint.includes("desa-700")) {
    return { bar: "bg-emerald-600", iconBg: "bg-emerald-100 text-emerald-700", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", telBtn: "bg-desa-700 hover:bg-desa-800" };
  }
  if (hint.includes("112") || hint.includes("terpadu") || hint.includes("rose")) {
    return { bar: "bg-rose-600", iconBg: "bg-rose-100 text-rose-700", badge: "bg-rose-50 text-rose-700 border-rose-200", telBtn: "bg-rose-700 hover:bg-rose-800" };
  }
  return { bar: "bg-red-600", iconBg: "bg-red-100 text-red-600", badge: "bg-red-50 text-red-700 border-red-200", telBtn: "bg-red-600 hover:bg-red-700" };
};

/**
 * Mengembalikan palet kartu untuk Layanan Online Kabupaten Karawang.
 */
const getOnlineCardTheme = (item) => {
  const hint = `${item?.warnaIkon || ""} ${item?.warnaBg || ""} ${item?.kategori || ""}`.toLowerCase();
  if (hint.includes("sky") || hint.includes("kerja")) {
    return { bar: "bg-sky-500", icon: "bg-sky-600 text-white", badge: "bg-sky-50 text-sky-700 border-sky-200", btn: "bg-sky-600 hover:bg-sky-700 text-white" };
  }
  if (hint.includes("emerald") || hint.includes("adminduk")) {
    return { bar: "bg-emerald-500", icon: "bg-emerald-600 text-white", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", btn: "bg-emerald-600 hover:bg-emerald-700 text-white" };
  }
  if (hint.includes("amber") || hint.includes("pajak")) {
    return { bar: "bg-amber-500", icon: "bg-amber-500 text-white", badge: "bg-amber-50 text-amber-800 border-amber-200", btn: "bg-amber-500 hover:bg-amber-600 text-slate-950" };
  }
  if (hint.includes("indigo") || hint.includes("perizinan") || hint.includes("mpp")) {
    return { bar: "bg-indigo-500", icon: "bg-indigo-600 text-white", badge: "bg-indigo-50 text-indigo-700 border-indigo-200", btn: "bg-indigo-600 hover:bg-indigo-700 text-white" };
  }
  return { bar: "bg-teal-500", icon: "bg-teal-600 text-white", badge: "bg-teal-50 text-teal-700 border-teal-200", btn: "bg-teal-600 hover:bg-teal-700 text-white" };
};

/**
 * Kompresi gambar di browser dengan penurunan kualitas adaptif agar aman
 * untuk Cloudinary maupun batas ukuran dokumen Firestore (1 MiB).
 */
const compressImageFile = (file, maxWidth = 720, quality = 0.65, forCloud = false, maxBytes = 140000) =>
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
        let targetW = Math.min(img.width, maxWidth);
        let q = quality;
        const renderAt = (w, qual) => {
          const canvas = document.createElement("canvas");
          const h = Math.max(1, Math.round((img.height * w) / img.width));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return null;
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL("image/jpeg", qual);
        };

        let dataUrl = renderAt(targetW, q);
        if (!dataUrl) return reject(new Error("Browser tidak mendukung kompresi gambar."));

        if (!forCloud) {
          let attempts = 0;
          while (dataUrl.length > maxBytes && attempts < 4) {
            attempts += 1;
            targetW = Math.max(360, Math.round(targetW * 0.8));
            q = Math.max(0.36, q - 0.1);
            const next = renderAt(targetW, q);
            if (next) dataUrl = next;
          }
          if (dataUrl.length > 680000) {
            return reject(new Error("Ukuran foto terlalu besar. Gunakan foto yang lebih ringan."));
          }
        }
        resolve(dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

/**
 * Menampilkan notifikasi toast elegan di sudut kanan atas (bebas alert()).
 */
const showToast = (msg, type = "success") => {
  const wrap = document.getElementById("toastContainer");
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

const readFieldSafe = (formEl, opts = {}) => {
  const { ids = [], names = [], fallback = "" } = opts;
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el && typeof el.value === "string") return el.value.trim();
  }
  if (formEl) {
    for (const name of names) {
      const el = formEl.querySelector(`[name="${name}"]`);
      if (el && typeof el.value === "string") return el.value.trim();
    }
  }
  return fallback;
};

const copyTextToClipboard = async (text) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Lanjut fallback execCommand
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

// -------------------------------------------------------------------------
// D. STATE TUNGGAL & PENYIMPANAN LOKAL
// -------------------------------------------------------------------------
const loadJsonSafe = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const saveJsonSafe = (key, val) => {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Abaikan jika memori browser penuh atau mode privat ketat
  }
};

const getOrCreateLocalUid = () => {
  let uid = null;
  try {
    uid = localStorage.getItem(LOCAL_UID_KEY);
  } catch {
    uid = null;
  }
  if (!uid) {
    uid = "warga-" + Math.random().toString(36).slice(2, 10);
    try {
      localStorage.setItem(LOCAL_UID_KEY, uid);
    } catch {
      // Abaikan
    }
  }
  return uid;
};

const state = {
  currentPage: "beranda",
  firebaseReady: false,
  auth: null,
  db: null,
  user: null,
  userId: "warga-lokal",
  deniedCollections: [],
  connectionError: "",
  connectionStep: "Memulai aplikasi...",
  isConnecting: false,
  unsubs: [],

  // Data dinamis dari Firestore / LocalStorage
  liveBerita: [],
  liveLaporan: [],
  liveLapak: [],
  liveDarurat: [],
  liveBillboard: null,
  liveBillboardFromPengaturan: null,
  liveFormulir: null,
  liveFormulirFromPengaturan: null,
  liveOnline: null,
  liveOnlineFromPengaturan: null,
  liveLayanan: null,
  liveLayananFromPengaturan: null,
  liveStruktur: null,
  liveStrukturFromPengaturan: null,
  liveStrukturFotoMap: null,
  liveStrukturIsWrapper: false,
  liveKeuangan: null,
  liveKeuanganFromPengaturan: null,
  liveKontakDarurat: null,
  liveKontakDaruratFromPengaturan: null,
  livePengaturan: null,
  collectionStatus: {},

  // Filter & tampilan aktif
  filterStruktur: "Semua",
  filterBerita: "Semua",
  filterLaporanKategori: "Semua",
  filterLapak: "Semua",
  activeLayananId: BASE_LAYANAN[0]?.id || "kk",
  billboardIndex: 0,
  billboardTimer: null,

  // Interaksi lokal warga
  checklistState: loadJsonSafe(CHECKLIST_STORAGE_KEY, {}),
  supportedIds: new Set(Array.isArray(loadJsonSafe(SUPPORTED_STORAGE_KEY, [])) ? loadJsonSafe(SUPPORTED_STORAGE_KEY, []) : []),
  pendingSupportIds: new Set(),

  // Penampung multi-foto unggahan sementara
  tempPhotos: { laporan: [], lapak: [] },

  // State galeri aktif pada modal detail
  gallery: { type: "", id: "", index: 0, photos: [], caption: "" },

  // Tautan dalam (deep link) menunggu snapshot Firestore tiba
  pendingDeepLink: null
};

// -------------------------------------------------------------------------
// E. GETTER DATA TERPADU (LIVE OVERRIDE > LOCAL OVERRIDE > BASE data.js)
// -------------------------------------------------------------------------
const getLocalOverrides = () => loadJsonSafe(LOCAL_STORAGE_KEY, {}) || {};

const readLocalArray = (keys = []) => {
  const ov = getLocalOverrides();
  for (const k of keys) {
    if (Array.isArray(ov[k])) return ov[k];
  }
  return null;
};

const isRecordActive = (item) => {
  if (!item || typeof item !== "object") return false;
  if (item.deleted === true) return false;
  if (
    item.aktif === false ||
    item.aktif === 0 ||
    String(item.aktif).toLowerCase() === "false" ||
    String(item.aktif) === "0"
  ) {
    return false;
  }
  if (item.isActive === false || item.tampil === false || item.show === false) {
    return false;
  }
  const st = String(item.status || "").toLowerCase();
  if (st === "nonaktif" || st === "draft" || st === "arsip" || st === "hidden") {
    return false;
  }
  return true;
};

const getIdentitas = () => {
  const localOv = getLocalOverrides().customPengaturan || {};
  const merged = {
    ...BASE_IDENTITAS,
    ...BASE_PENGATURAN,
    ...localOv,
    ...(state.livePengaturan || {})
  };
  return {
    namaPlatform: merged.namaPlatform || "SIDURU",
    akronimPanjang: merged.akronimPanjang || "Sistem Informasi Desa Unggul Rempug Uninga",
    namaDesa: merged.namaDesa || "Desa Sukapura",
    namaPemdes: merged.namaPemdes || "Pemerintah Desa Sukapura",
    kecamatan: merged.kecamatan || "Kec. Rawamerta",
    kabupaten: merged.kabupaten || "Kab. Karawang",
    kodePos: merged.kodePos || "41382",
    alamatLengkap: merged.alamatLengkap || "Desa Sukapura, Kecamatan Rawamerta, Kabupaten Karawang, Jawa Barat 41382",
    alamatSingkat: merged.alamatSingkat || "Desa Sukapura, Kec. Rawamerta, Kab. Karawang 41382",
    wilayahRingkas: merged.wilayahRingkas || "Rawamerta, Kabupaten Karawang 41382",
    jamLayananTopbar: merged.jamLayananTopbar || "Senin–Jumat: 08.00–15.00 WIB",
    jamLayananDetail: merged.jamLayananDetail || "Senin – Jumat, 08.00 – 15.00 WIB (Pos Ambulance Siaga 24 Jam)",
    teleponKantor: merged.teleponKantor || "085885380809",
    waAdmin: merged.waAdmin || merged.teleponKantor || BASE_KONTAK_DARURAT.waAdminDesa || "085885380809",
    emailResmi: merged.emailResmi || "pemdes.sukapura@rawamerta.karawangkab.go.id",
    googleMapsUrl: merged.googleMapsUrl || "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9",
    tahunCopyright: merged.tahunCopyright || "2026",
    logo: BASE_IDENTITAS.logo || {},
    statistik: {
      penduduk: merged.penduduk ?? BASE_IDENTITAS.statistik?.penduduk ?? "4.628",
      kk: merged.kk ?? BASE_IDENTITAS.statistik?.kk ?? "±1.410 KK",
      dusun: merged.dusun ?? BASE_IDENTITAS.statistik?.dusun ?? "3 Dusun",
      rwRt: merged.rwRt ?? BASE_IDENTITAS.statistik?.rwRt ?? "6 RW • 18 RT",
      ...(localOv.statistik || {}),
      ...(state.livePengaturan?.statistik || {})
    }
  };
};

const getStrukturList = () => {
  const base = BASE_STRUKTUR.map((b) => ({ ...b }));
  const liveRows =
    Array.isArray(state.liveStruktur) && state.liveStruktur.length
      ? state.liveStruktur
      : Array.isArray(state.liveStrukturFromPengaturan) && state.liveStrukturFromPengaturan.length
        ? state.liveStrukturFromPengaturan
        : readLocalArray(["customStruktur", "struktur", "siduru_struktur"]);

  const fotoMap = state.liveStrukturFotoMap || {};
  const applyFotoMap = (list) =>
    list.map((item) => {
      const mappedPic = normalizeImageSrc(fotoMap[item.id] || "");
      const ownPics = getItemPhotos(item);
      if (ownPics.length || !mappedPic) return item;
      return { ...item, foto: mappedPic };
    });

  if (!liveRows || !liveRows.length) {
    return applyFotoMap(base);
  }

  const baseById = new Map(base.map((b) => [String(b.id), b]));
  const baseByName = new Map(base.map((b) => [String(b.nama || "").trim().toLowerCase(), b]));

  const enrichWithBase = (row) => {
    const match =
      baseById.get(String(row.id)) ||
      baseByName.get(String(row.nama || "").trim().toLowerCase()) ||
      null;
    const pics = getItemPhotos(row);
    const merged = match ? { ...match, ...row } : { ...row };
    const explicitEmptyFoto =
      Object.prototype.hasOwnProperty.call(row, "foto") &&
      String(row.foto || "").trim() === "" &&
      !pics.length;

    if (pics.length) {
      merged.foto = pics[0];
    } else if (!explicitEmptyFoto && match && getItemPhotos(match).length) {
      merged.foto = getItemPhotos(match)[0];
    } else {
      merged.foto = "";
    }
    if (!merged.color && match?.color) merged.color = match.color;
    if (!merged.baganSlot && match?.baganSlot) merged.baganSlot = match.baganSlot;
    if (!merged.kategori) merged.kategori = match?.kategori || "Pimpinan & Perangkat";
    return merged;
  };

  // Deteksi apakah snapshot Firestore berupa potongan patch (mis. hanya s1 yang diunggah fotonya)
  const hasIncompleteRow = liveRows.some((r) => !r.nama && !r.jabatan);
  const allIdsInBase = liveRows.every((r) => baseById.has(String(r.id)));
  const isPartialPatch =
    !state.liveStrukturIsWrapper &&
    (hasIncompleteRow || (liveRows.length <= 4 && allIdsInBase));

  let result = [];
  if (isPartialPatch) {
    const liveById = new Map(liveRows.map((r) => [String(r.id), r]));
    result = base
      .map((b) => {
        const patch = liveById.get(String(b.id));
        return patch ? enrichWithBase({ ...b, ...patch }) : b;
      })
      .filter((item) => item.deleted !== true);

    liveRows.forEach((r) => {
      if (!baseById.has(String(r.id)) && (r.nama || r.jabatan) && r.deleted !== true) {
        result.push(enrichWithBase(r));
      }
    });
  } else {
    result = liveRows
      .filter((r) => r && r.deleted !== true && (r.nama || r.jabatan))
      .map(enrichWithBase);
    if (result.some((r) => r.urutan !== undefined)) {
      result.sort((a, b) => (Number(a.urutan) || 999) - (Number(b.urutan) || 999));
    }
  }

  return applyFotoMap(result.length ? result : base);
};

const getKeuanganMap = () => {
  if (state.liveKeuangan && Object.keys(state.liveKeuangan).length) return state.liveKeuangan;
  if (state.liveKeuanganFromPengaturan && Object.keys(state.liveKeuanganFromPengaturan).length) {
    return state.liveKeuanganFromPengaturan;
  }
  const ov = getLocalOverrides().customKeuangan;
  if (ov && typeof ov === "object" && Object.keys(ov).length) return ov;
  return BASE_KEUANGAN;
};

const getDaruratContacts = () => {
  if (Array.isArray(state.liveKontakDarurat) && state.liveKontakDarurat.length) {
    return state.liveKontakDarurat;
  }
  if (Array.isArray(state.liveKontakDaruratFromPengaturan) && state.liveKontakDaruratFromPengaturan.length) {
    return state.liveKontakDaruratFromPengaturan;
  }
  const ov = readLocalArray(["customDarurat", "kontakDarurat"]);
  if (ov && ov.length) return ov;
  return BASE_DARURAT;
};

const getLayananList = () => {
  if (Array.isArray(state.liveLayanan) && state.liveLayanan.length) return state.liveLayanan;
  if (Array.isArray(state.liveLayananFromPengaturan) && state.liveLayananFromPengaturan.length) {
    return state.liveLayananFromPengaturan;
  }
  const ov = readLocalArray(["customLayanan", "layanan"]);
  if (ov && ov.length) return ov;
  return BASE_LAYANAN;
};

const getFormulirList = () => {
  const source = Array.isArray(state.liveFormulir)
    ? state.liveFormulir
    : Array.isArray(state.liveFormulirFromPengaturan)
      ? state.liveFormulirFromPengaturan
      : readLocalArray(["customFormulir", "formulir"]) || BASE_FORMULIR;
  return source.filter(isRecordActive);
};

const getOnlineList = () => {
  const source = Array.isArray(state.liveOnline)
    ? state.liveOnline
    : Array.isArray(state.liveOnlineFromPengaturan)
      ? state.liveOnlineFromPengaturan
      : readLocalArray(["customOnline", "online", "layananOnline"]) || BASE_ONLINE;
  return source.filter(isRecordActive);
};

const getBillboardList = () => {
  const source =
    Array.isArray(state.liveBillboard) && state.liveBillboard.length
      ? state.liveBillboard
      : Array.isArray(state.liveBillboardFromPengaturan) && state.liveBillboardFromPengaturan.length
        ? state.liveBillboardFromPengaturan
        : readLocalArray(["customBillboard", "billboard", "siduru_billboard"]) || BASE_BILLBOARD;
  return source
    .filter(isRecordActive)
    .filter((b) =>
      Boolean(
        b.judul ||
          b.title ||
          b.nama ||
          b.headline ||
          b.subjudul ||
          b.isi ||
          b.artikel ||
          b.deskripsi ||
          b.konten ||
          getItemPhotos(b).length
      )
    )
    .sort(
      (a, b) =>
        (Number(a.urutan ?? a.order ?? 0) || 0) - (Number(b.urutan ?? b.order ?? 0) || 0) ||
        toMillisSafe(b.updatedAt || b.tanggal || b.createdAt) -
          toMillisSafe(a.updatedAt || a.tanggal || a.createdAt)
    );
};

const getAllBerita = () =>
  [...state.liveBerita, ...BASE_BERITA].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      toMillisSafe(b.tanggal || b.createdAt) - toMillisSafe(a.tanggal || a.createdAt)
  );

const getAllLaporan = () =>
  [...state.liveLaporan, ...BASE_LAPORAN].sort(
    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
  );

const getAllLapak = () =>
  [...state.liveLapak, ...BASE_LAPAK].sort(
    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
  );

const getDaruratTargetContact = () => {
  const id = getIdentitas();
  if (typeof BASE_KONTAK_DARURAT === "string" && BASE_KONTAK_DARURAT.trim()) {
    return { nama: `Pos Siaga ${id.namaDesa}`, wa: BASE_KONTAK_DARURAT };
  }
  const wa =
    BASE_KONTAK_DARURAT?.waAmbulance ||
    BASE_KONTAK_DARURAT?.wa ||
    BASE_KONTAK_DARURAT?.waAdminDesa ||
    id.waAdmin ||
    id.teleponKantor ||
    "";
  return {
    nama: BASE_KONTAK_DARURAT?.nama || `Pos Siaga ${id.namaDesa}`,
    wa: String(wa)
  };
};

const loadLocalStore = () => {
  const data = getLocalOverrides();
  state.liveBerita = Array.isArray(data.liveBerita) ? data.liveBerita : [];
  state.liveLaporan = Array.isArray(data.liveLaporan) ? data.liveLaporan : [];
  state.liveLapak = Array.isArray(data.liveLapak) ? data.liveLapak : [];
  state.liveDarurat = Array.isArray(data.liveDarurat) ? data.liveDarurat : [];
};

const saveLocalStore = () => {
  try {
    const existing = getLocalOverrides();
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        ...existing,
        liveBerita: state.liveBerita,
        liveLaporan: state.liveLaporan,
        liveLapak: state.liveLapak,
        liveDarurat: state.liveDarurat
      })
    );
  } catch {
    showToast("Memori lokal browser penuh. Hapus sebagian foto lama.", "error");
  }
};

const setConnectionBadge = (mode, text) => {
  const dot = document.getElementById("connDot");
  const txt = document.getElementById("connText");
  if (!dot || !txt) return;
  txt.textContent = text;
  if (mode === "online") {
    dot.className = "w-2 h-2 rounded-full bg-emerald-400";
  } else if (mode === "connecting") {
    dot.className = "w-2 h-2 rounded-full bg-amber-300 animate-pulse";
  } else if (mode === "local") {
    dot.className = "w-2 h-2 rounded-full bg-amber-400";
  } else {
    dot.className = "w-2 h-2 rounded-full bg-red-400";
  }
};

// -------------------------------------------------------------------------
// F. IDENTITAS RESMI & KONEKSI REAL-TIME FIREBASE
// -------------------------------------------------------------------------
const applyIdentitasDesa = () => {
  const id = getIdentitas();
  setElText("topAlamatText", id.alamatSingkat);
  setElHref("topAlamatLink", id.googleMapsUrl);
  setElText("topJamLayanan", id.jamLayananTopbar);

  setElText("headerNamaDesa", id.namaPemdes);
  setElText("headerAkronim", id.akronimPanjang);
  setElText("drawerNamaDesa", `Menu Resmi ${id.namaDesa}`);
  setElHref("drawerMapsLink", id.googleMapsUrl);
  setElText("drawerWilayahText", `${id.kecamatan}, ${id.kabupaten} ${id.kodePos}`);

  setElText("heroBadgeWilayah", `Portal Digital Resmi • ${id.kecamatan}, ${id.kabupaten}`);
  setElText("heroNamaDesaTitle", id.namaDesa);
  setElHref("heroMapsBtn", id.googleMapsUrl);

  setElText("kantorHeading", `Kunjungi Kantor ${id.namaDesa}`);
  setElText("kantorAlamatText", id.alamatLengkap);
  setElText("kantorJamText", id.jamLayananDetail);
  setElText("kantorTeleponText", id.teleponKantor);
  setElText("kantorEmailText", id.emailResmi);
  setElHref("kantorMapsBtn", id.googleMapsUrl);
  setElText("petaCardTitle", `Kantor ${id.namaDesa}`);
  setElText("petaCardSub", id.wilayahRingkas);
  setElHref("petaCardLink", id.googleMapsUrl);

  setElText("footerNamaDesa", id.namaDesa);
  setElHref("footerMapsLink", id.googleMapsUrl);

  const footerEmail = document.getElementById("footerKontakEmail");
  if (footerEmail) {
    footerEmail.innerHTML = `<i class="fa-solid fa-envelope text-padi-400 mr-1.5"></i>${escapeHtml(id.emailResmi)}`;
  }
  const footerTelp = document.getElementById("footerKontakTelp");
  if (footerTelp) {
    footerTelp.innerHTML = `<i class="fa-solid fa-phone text-padi-400 mr-1.5"></i>${escapeHtml(id.teleponKantor)}`;
  }

  const footerDesc = document.getElementById("footerDeskripsi");
  if (footerDesc) {
    footerDesc.innerHTML = `<strong>${escapeHtml(id.akronimPanjang)}</strong> — Platform keterbukaan informasi publik, layanan masyarakat, pos tanggap darurat, dan katalog UMKM ${escapeHtml(id.namaDesa)}.`;
  }
  const footerCopy = document.getElementById("footerCopyright");
  if (footerCopy) {
    footerCopy.innerHTML = `© ${escapeHtml(id.tahunCopyright)} ${escapeHtml(id.namaPemdes)}, ${escapeHtml(id.kecamatan)}, ${escapeHtml(id.kabupaten)} — Dibangun dengan semangat <em>Rempug &amp; Uninga</em>.`;
  }

  const fbK = document.getElementById("logoKemendesFallback");
  const fbKr = document.getElementById("logoKarawangFallback");
  if (fbK) fbK.innerHTML = FALLBACK_KEMENDES_SVG;
  if (fbKr) fbKr.innerHTML = FALLBACK_KARAWANG_SVG;

  const imgK = document.getElementById("logoKemendes");
  const imgKr = document.getElementById("logoKarawang");
  const imgKrFooter = document.getElementById("footerLogoKarawang");
  if (imgK && id.logo?.kemendes) imgK.src = id.logo.kemendes;
  if (imgKr && id.logo?.karawang) imgKr.src = id.logo.karawang;
  if (imgKrFooter && id.logo?.karawang) imgKrFooter.src = id.logo.karawang;

  syncTahunSelect();
  updateHeroStats();
};

const syncTahunSelect = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  if (!sel) return;
  const keuangan = getKeuanganMap();
  const years = Object.keys(keuangan).sort((a, b) => Number(b) - Number(a));
  if (!years.length) {
    sel.innerHTML = `<option value="">Belum ada data</option>`;
    return;
  }
  const prev = sel.value;
  sel.innerHTML = years
    .map((y) => `<option value="${escapeHtml(y)}">Tahun Anggaran ${escapeHtml(y)}</option>`)
    .join("");
  sel.value = years.includes(prev) ? prev : years[0];
};

const updateHeroStats = () => {
  const id = getIdentitas();
  setElText("statPenduduk", id.statistik.penduduk || "-");
  setElText("statKK", id.statistik.kk || "-");
  setElText("statWilayah", id.statistik.dusun || "-");
  setElText("statRwRt", id.statistik.rwRt || "-");

  setElText("statTotalLaporan", String(getAllLaporan().length));
  setElText("statTotalLapak", String(getAllLapak().length));

  const keuangan = getKeuanganMap();
  const years = Object.keys(keuangan).sort((a, b) => Number(b) - Number(a));
  const latest = years[0] || String(new Date().getFullYear());
  const belanja = (Array.isArray(keuangan[latest]) ? keuangan[latest] : []).filter(
    (x) => x.tipe === "Belanja"
  );
  const pagu = belanja.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const real = belanja.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;

  setElText("heroBadgeTahun", `TH ${latest}`);
  setElText("heroLabelApbdes", `Realisasi APBDes ${latest}`);
  setElText("heroPersenApbdes", `${pct}%`);

  const bar = document.getElementById("heroBarApbdes");
  if (bar) bar.style.width = `${Math.min(100, pct)}%`;
};

const clearFirestoreListeners = () => {
  state.unsubs.forEach((fn) => {
    try {
      fn();
    } catch {
      // Abaikan
    }
  });
  state.unsubs = [];
};

const withTimeout = (promise, ms, timeoutMessage) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
    Promise.resolve(promise).then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });

const waitForInitialAuthUser = async (auth, timeoutMs = 6000) => {
  if (auth.currentUser) return auth.currentUser;
  if (typeof auth.authStateReady === "function") {
    try {
      await withTimeout(auth.authStateReady(), timeoutMs, "timeout: Auth state ready");
    } catch (err) {
      console.warn("SIDURU authStateReady timeout:", err?.message || err);
    }
    return auth.currentUser || null;
  }
  return new Promise((resolve) => {
    let settled = false;
    let unsub = null;
    const finish = (user) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof unsub === "function") {
        try { unsub(); } catch { /* abaikan */ }
      }
      resolve(user || null);
    };
    const timer = setTimeout(() => finish(auth.currentUser || null), timeoutMs);
    try {
      unsub = onAuthStateChanged(
        auth,
        (u) => finish(u),
        () => finish(null)
      );
      if (settled && typeof unsub === "function") unsub();
    } catch {
      finish(null);
    }
  });
};

const mapFirebaseInitError = (err) => {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
    return {
      badge: "Aktifkan Anonim",
      message: "Login Anonymous belum aktif di Firebase Console (Build → Authentication → Sign-in method → Anonymous)."
    };
  }
  if (code === "auth/unauthorized-domain") {
    return {
      badge: "Domain Ditolak",
      message: `Domain "${window.location.hostname}" belum terdaftar di Firebase Console (Authentication → Settings → Authorized domains).`
    };
  }
  if (code === "auth/network-request-failed") {
    return {
      badge: "Cek Internet",
      message: "Gagal menghubungi server Firebase Auth. Periksa jaringan internet Anda."
    };
  }
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid.-please-pass-a-valid-api-key.") {
    return {
      badge: "API Key Salah",
      message: "Konfigurasi apiKey pada js/firebase-config.js tidak valid atau dibatasi."
    };
  }
  if (msg.startsWith("timeout:")) {
    return {
      badge: "Koneksi Lambat",
      message: "Koneksi ke server Firebase melewati batas waktu. Ketuk status koneksi untuk mencoba lagi."
    };
  }
  return {
    badge: "Koneksi Terputus",
    message: `Gagal terhubung ke Firebase (${code || msg || "error tidak diketahui"}).`
  };
};

const parseKeuanganSnapshot = (snap) => {
  const map = {};
  snap.forEach((d) => {
    const data = d.data() || {};
    const list = Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.rows)
        ? data.rows
        : Array.isArray(data.data)
          ? data.data
          : null;
    if (list) {
      map[String(d.id)] = list;
    } else if (data.tahun && (data.uraian || data.kode)) {
      const y = String(data.tahun);
      if (!map[y]) map[y] = [];
      map[y].push({ id: d.id, ...data });
    }
  });
  return Object.keys(map).length ? map : null;
};

/**
 * Mengekstrak nama koleksi dari `FIRESTORE_COLLECTIONS` dengan dukungan variasi kunci.
 */
const pickColName = (...keys) => {
  for (const k of keys) {
    const v = FIRESTORE_COLLECTIONS[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
};

/**
 * Mendeteksi awalan nama koleksi (misal "siduru_" dari "siduru_laporan").
 */
const detectCollectionPrefix = () => {
  const sample = String(FIRESTORE_COLLECTIONS.laporan || FIRESTORE_COLLECTIONS.berita || "");
  const iLap = sample.indexOf("laporan");
  if (iLap > 0) return sample.slice(0, iLap);
  const iBer = sample.indexOf("berita");
  if (iBer > 0) return sample.slice(0, iBer);
  return "";
};

/**
 * Mengekstrak daftar baris dari snapshot Firestore baik berupa:
 *   1) Banyak dokumen (1 dokumen per item),
 *   2) 1 dokumen pembungkus array ({ items/list/data/rows/...: [...] }), atau
 *   3) 1 dokumen peta foto per ID ({ s1: "https://...", s2: { url: "..." } }).
 */
const extractCollectionData = (snap, arrayKeys = []) => {
  const docs = [];
  snap.forEach((d) => {
    const raw = d.data();
    if (raw && typeof raw === "object") {
      docs.push({ id: d.id, ...raw, isLive: true });
    }
  });
  if (!docs.length) return { rows: null, fotoMap: null, isWrapper: false };

  const wrapperKeys = [...arrayKeys, "items", "list", "data", "rows", "records", "entries"];
  const wrapperDocIds = new Set([
    "utama",
    "data",
    "list",
    "items",
    "all",
    "semua",
    "default",
    "master",
    "konten",
    "foto",
    "fotos",
    "fotopegawai"
  ]);

  if (docs.length === 1) {
    const single = docs[0];
    for (const k of wrapperKeys) {
      if (Array.isArray(single[k])) {
        const unwrapped = single[k]
          .filter((item) => item && typeof item === "object")
          .map((item, idx) => ({
            id: String(item.id || `${single.id}-${idx}`),
            ...item,
            isLive: true
          }));
        return { rows: unwrapped, fotoMap: null, isWrapper: true };
      }
    }
    const isContentItem = Boolean(
      single.nama ||
        single.judul ||
        single.title ||
        single.jabatan ||
        single.kode ||
        single.url ||
        single.isi ||
        single.artikel ||
        single.deskripsi
    );
    const hasOwnPhotoField = Object.keys(single).some((k) => PHOTO_KEYS.includes(k));
    if (
      !isContentItem &&
      !hasOwnPhotoField &&
      (wrapperDocIds.has(String(single.id).toLowerCase()) || Object.keys(single).length > 0)
    ) {
      const map = {};
      Object.entries(single).forEach(([k, v]) => {
        if (["id", "isLive", "updatedAt", "createdAt", "updatedBy", "tipe", "type"].includes(k)) return;
        const pic = normalizeImageSrc(v);
        if (pic) map[k] = pic;
      });
      if (Object.keys(map).length) {
        return { rows: null, fotoMap: map, isWrapper: true };
      }
    }
  }

  const unwrappedList = [];
  const normalRows = [];
  const fotoMap = {};
  docs.forEach((docItem) => {
    const lowerId = String(docItem.id || "").toLowerCase();
    let matchedArr = null;
    if (wrapperDocIds.has(lowerId)) {
      for (const k of wrapperKeys) {
        if (Array.isArray(docItem[k])) {
          matchedArr = docItem[k];
          break;
        }
      }
    }
    if (matchedArr) {
      matchedArr.forEach((item, idx) => {
        if (item && typeof item === "object") {
          unwrappedList.push({ id: String(item.id || `${docItem.id}-${idx}`), ...item, isLive: true });
        }
      });
      return;
    }
    if (lowerId === "foto" || lowerId === "fotos" || lowerId === "fotopegawai") {
      Object.entries(docItem).forEach(([k, v]) => {
        if (["id", "isLive", "updatedAt", "createdAt", "updatedBy"].includes(k)) return;
        const pic = normalizeImageSrc(v);
        if (pic) fotoMap[k] = pic;
      });
      return;
    }
    normalRows.push(docItem);
  });

  if (unwrappedList.length && !normalRows.length) {
    return {
      rows: unwrappedList,
      fotoMap: Object.keys(fotoMap).length ? fotoMap : null,
      isWrapper: true
    };
  }
  return {
    rows: normalRows.length ? normalRows : unwrappedList.length ? unwrappedList : null,
    fotoMap: Object.keys(fotoMap).length ? fotoMap : null,
    isWrapper: false
  };
};

const extractArrayFromDocData = (obj, keys = []) => {
  if (!obj || typeof obj !== "object") return null;
  if (Array.isArray(obj)) return obj;
  for (const k of [...keys, "items", "list", "data", "rows"]) {
    if (Array.isArray(obj[k])) return obj[k];
  }
  return null;
};

const attachFirestoreListeners = () => {
  if (!state.db) return;
  clearFirestoreListeners();
  state.deniedCollections = [];
  state.collectionStatus = {};
  const prefix = detectCollectionPrefix();

  const setColStatus = (label, colName, status, count = 0, error = "") => {
    state.collectionStatus[label] = { colName, status, count, error };
  };

  const handleColErr = (label, colName, isConfiguredKey = true) => (err) => {
    const code = String(err?.code || err?.message || "error");
    console.warn(`SIDURU listener (${label} -> ${colName}):`, code);
    if (!isConfiguredKey) return;
    setColStatus(label, colName, code === "permission-denied" ? "denied" : "error", 0, code);
    if (code === "permission-denied") {
      if (!state.deniedCollections.includes(`${label} (${colName})`)) {
        state.deniedCollections.push(`${label} (${colName})`);
      }
      state.connectionError = `Akses ditolak pada koleksi: ${state.deniedCollections.join(", ")}.`;
      setConnectionBadge("error", "Cek Rules Firestore");
    }
  };

  // --- Koleksi inti ---
  const laporanCol = pickColName("laporan", "laporans", "pengaduan");
  if (laporanCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, laporanCol),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
          state.liveLaporan = rows;
          setColStatus("laporan", laporanCol, rows.length ? "ok" : "empty", rows.length);
          updateHeroStats();
          renderHomePreview();
          renderLaporan();
          tryResolvePendingDeepLink();
        },
        handleColErr("laporan", laporanCol, true)
      )
    );
  }

  const lapakCol = pickColName("lapak", "umkm");
  if (lapakCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, lapakCol),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
          state.liveLapak = rows;
          setColStatus("lapak", lapakCol, rows.length ? "ok" : "empty", rows.length);
          updateHeroStats();
          renderLapak();
          tryResolvePendingDeepLink();
        },
        handleColErr("lapak", lapakCol, true)
      )
    );
  }

  const beritaCol = pickColName("berita", "pengumuman", "artikel");
  if (beritaCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, beritaCol),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort(
            (a, b) =>
              Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
              toMillisSafe(b.tanggal || b.createdAt) - toMillisSafe(a.tanggal || a.createdAt)
          );
          state.liveBerita = rows;
          setColStatus("berita", beritaCol, rows.length ? "ok" : "empty", rows.length);
          renderHomePreview();
          renderBerita();
          tryResolvePendingDeepLink();
        },
        handleColErr("berita", beritaCol, true)
      )
    );
  }

  const daruratCol = pickColName("darurat", "posDaruratLog");
  if (daruratCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, daruratCol),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt));
          state.liveDarurat = rows;
          setColStatus("darurat", daruratCol, rows.length ? "ok" : "empty", rows.length);
          renderDaruratLog();
        },
        handleColErr("darurat", daruratCol, true)
      )
    );
  }

  // --- Koleksi Billboard Beranda (dengan fallback nama koleksi bila belum terdefinisi) ---
  const configuredBillboardCol = pickColName("billboard", "billboards", "spanduk", "banner", "banners");
  const billboardCol = configuredBillboardCol || `${prefix}billboard`;
  state.unsubs.push(
    onSnapshot(
      collection(state.db, billboardCol),
      (snap) => {
        const { rows } = extractCollectionData(snap, ["billboard", "billboards", "spanduk", "banners"]);
        if (rows && rows.length) {
          state.liveBillboard = rows;
          setColStatus("billboard", billboardCol, "ok", rows.length);
        } else {
          state.liveBillboard = null;
          setColStatus("billboard", billboardCol, "empty", 0);
        }
        renderBillboard();
      },
      handleColErr("billboard", billboardCol, Boolean(configuredBillboardCol))
    )
  );

  // --- Koleksi Struktur Organisasi (mendukung 1 doc per anggota, patch foto, array, & map foto) ---
  const configuredStrukturCol = pickColName(
    "struktur",
    "strukturs",
    "perangkat",
    "strukturOrganisasi",
    "pegawai",
    "pengurus"
  );
  const strukturCol = configuredStrukturCol || `${prefix}struktur`;
  state.unsubs.push(
    onSnapshot(
      collection(state.db, strukturCol),
      (snap) => {
        const { rows, fotoMap, isWrapper } = extractCollectionData(snap, [
          "struktur",
          "anggota",
          "perangkat",
          "pegawai"
        ]);
        state.liveStrukturIsWrapper = Boolean(isWrapper);
        state.liveStruktur = rows && rows.length ? rows : null;
        if (fotoMap) {
          state.liveStrukturFotoMap = { ...(state.liveStrukturFotoMap || {}), ...fotoMap };
        }
        const count = (rows ? rows.length : 0) || (fotoMap ? Object.keys(fotoMap).length : 0);
        setColStatus("struktur", strukturCol, count ? "ok" : "empty", count);
        renderStruktur();
      },
      handleColErr("struktur", strukturCol, Boolean(configuredStrukturCol))
    )
  );

  // --- Koleksi Kontak Siaga Pos Darurat ---
  const kontakDaruratCol = pickColName("kontakDarurat", "daruratKontak", "posDarurat", "kontakSiaga");
  if (kontakDaruratCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, kontakDaruratCol),
        (snap) => {
          const { rows } = extractCollectionData(snap, ["kontak", "darurat", "pos"]);
          state.liveKontakDarurat = rows && rows.length ? rows : null;
          setColStatus("kontakDarurat", kontakDaruratCol, rows?.length ? "ok" : "empty", rows?.length || 0);
          renderDaruratContacts();
        },
        handleColErr("kontakDarurat", kontakDaruratCol, true)
      )
    );
  }

  // --- Koleksi Formulir, Layanan Online, Alur Layanan, & Keuangan ---
  const formulirCol = pickColName("formulir", "formulirs", "dokumen", "downloads");
  if (formulirCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, formulirCol),
        (snap) => {
          const { rows } = extractCollectionData(snap, ["formulir", "dokumen"]);
          state.liveFormulir = rows && rows.length ? rows : null;
          setColStatus("formulir", formulirCol, rows?.length ? "ok" : "empty", rows?.length || 0);
          renderFormulir();
        },
        handleColErr("formulir", formulirCol, true)
      )
    );
  }

  const onlineCol = pickColName("online", "layananOnline", "portalOnline");
  if (onlineCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, onlineCol),
        (snap) => {
          const { rows } = extractCollectionData(snap, ["online", "layananOnline", "links"]);
          state.liveOnline = rows && rows.length ? rows : null;
          setColStatus("online", onlineCol, rows?.length ? "ok" : "empty", rows?.length || 0);
          renderLayananOnline();
        },
        handleColErr("online", onlineCol, true)
      )
    );
  }

  const layananCol = pickColName("layanan", "alurLayanan", "prosedur");
  if (layananCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, layananCol),
        (snap) => {
          const { rows } = extractCollectionData(snap, ["layanan", "prosedur"]);
          state.liveLayanan = rows && rows.length ? rows : null;
          setColStatus("layanan", layananCol, rows?.length ? "ok" : "empty", rows?.length || 0);
          renderLayanan();
        },
        handleColErr("layanan", layananCol, true)
      )
    );
  }

  const keuanganCol = pickColName("keuangan", "apbdes", "anggaran");
  if (keuanganCol) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, keuanganCol),
        (snap) => {
          const parsed = parseKeuanganSnapshot(snap);
          state.liveKeuangan = parsed;
          setColStatus(
            "keuangan",
            keuanganCol,
            parsed ? "ok" : "empty",
            parsed ? Object.keys(parsed).length : 0
          );
          renderKeuangan();
        },
        handleColErr("keuangan", keuanganCol, true)
      )
    );
  }

  // --- Koleksi Pengaturan (mendukung identitas + sub-dokumen billboard/struktur/dll) ---
  const configuredPengaturanCol = pickColName("pengaturan", "config", "settings", "identitas", "profil");
  const pengaturanCol = configuredPengaturanCol || `${prefix}pengaturan`;
  state.unsubs.push(
    onSnapshot(
      collection(state.db, pengaturanCol),
      (snap) => {
        let identitasDoc = null;
        let billboardFromPeng = null;
        let strukturFromPeng = null;
        let fotoMapFromPeng = {};
        let formulirFromPeng = null;
        let onlineFromPeng = null;
        let layananFromPeng = null;
        let kontakDaruratFromPeng = null;
        let keuanganFromPeng = null;

        snap.forEach((d) => {
          const id = String(d.id || "").toLowerCase();
          const data = d.data() || {};

          if (id === "billboard" || id === "billboards" || id === "spanduk" || id === "banner") {
            const arr = extractArrayFromDocData(data, ["billboard", "billboards", "spanduk", "banners"]);
            if (arr) {
              billboardFromPeng = arr.filter((x) => x && typeof x === "object").map((x, i) => ({ id: x.id || `bb-${i}`, ...x, isLive: true }));
            } else if (data.judul || data.title || data.isi || getItemPhotos(data).length) {
              billboardFromPeng = [{ id: d.id, ...data, isLive: true }];
            }
            return;
          }

          if (id === "struktur" || id === "perangkat" || id === "strukturorganisasi") {
            const arr = extractArrayFromDocData(data, ["struktur", "anggota", "perangkat"]);
            if (arr) {
              strukturFromPeng = arr.filter((x) => x && typeof x === "object").map((x, i) => ({ id: x.id || `s-${i}`, ...x, isLive: true }));
            } else {
              Object.entries(data).forEach(([k, v]) => {
                if (["updatedAt", "createdAt", "updatedBy"].includes(k)) return;
                const pic = normalizeImageSrc(v);
                if (pic) fotoMapFromPeng[k] = pic;
              });
            }
            return;
          }

          if (id === "fotostruktur" || id === "strukturfoto" || id === "fotopegawai") {
            Object.entries(data).forEach(([k, v]) => {
              if (["updatedAt", "createdAt", "updatedBy"].includes(k)) return;
              const pic = normalizeImageSrc(v);
              if (pic) fotoMapFromPeng[k] = pic;
            });
            return;
          }

          if (id === "formulir" || id === "formulirs") {
            formulirFromPeng = extractArrayFromDocData(data, ["formulir", "dokumen"]);
            return;
          }

          if (id === "online" || id === "layananonline") {
            onlineFromPeng = extractArrayFromDocData(data, ["online", "layananOnline", "links"]);
            return;
          }

          if (id === "layanan" || id === "alurlayanan") {
            layananFromPeng = extractArrayFromDocData(data, ["layanan", "prosedur"]);
            return;
          }

          if (id === "kontakdarurat" || id === "darurat" || id === "posdarurat") {
            kontakDaruratFromPeng = extractArrayFromDocData(data, ["kontak", "darurat", "pos"]);
            return;
          }

          if (id === "keuangan" || id === "apbdes") {
            const map = {};
            Object.entries(data).forEach(([k, v]) => {
              if (Array.isArray(v)) map[k] = v;
            });
            if (Object.keys(map).length) keuanganFromPeng = map;
            return;
          }

          // Dokumen identitas / pengaturan utama
          if (
            id === "utama" ||
            id === "identitas" ||
            id === "desa" ||
            id === "profil" ||
            (!identitasDoc && (data.namaDesa || data.waAdmin || data.teleponKantor || data.alamatLengkap))
          ) {
            identitasDoc = data;
            // Cek juga apakah fotoStruktur atau billboard disematkan langsung di dokumen utama
            if (data.fotoStruktur && typeof data.fotoStruktur === "object") {
              Object.entries(data.fotoStruktur).forEach(([k, v]) => {
                const pic = normalizeImageSrc(v);
                if (pic) fotoMapFromPeng[k] = pic;
              });
            }
            if (!billboardFromPeng && Array.isArray(data.billboard)) {
              billboardFromPeng = data.billboard.map((x, i) => ({ id: x.id || `bb-${i}`, ...x, isLive: true }));
            }
          }
        });

        setColStatus("pengaturan", pengaturanCol, snap.size ? "ok" : "empty", snap.size);

        if (identitasDoc) {
          state.livePengaturan = identitasDoc;
          applyIdentitasDesa();
        }
        if (billboardFromPeng) {
          state.liveBillboardFromPengaturan = billboardFromPeng;
          renderBillboard();
        }
        if (strukturFromPeng) {
          state.liveStrukturFromPengaturan = strukturFromPeng;
          renderStruktur();
        }
        if (Object.keys(fotoMapFromPeng).length) {
          state.liveStrukturFotoMap = { ...(state.liveStrukturFotoMap || {}), ...fotoMapFromPeng };
          renderStruktur();
        }
        if (formulirFromPeng) {
          state.liveFormulirFromPengaturan = formulirFromPeng;
          renderFormulir();
        }
        if (onlineFromPeng) {
          state.liveOnlineFromPengaturan = onlineFromPeng;
          renderLayananOnline();
        }
        if (layananFromPeng) {
          state.liveLayananFromPengaturan = layananFromPeng;
          renderLayanan();
        }
        if (kontakDaruratFromPeng) {
          state.liveKontakDaruratFromPengaturan = kontakDaruratFromPeng;
          renderDaruratContacts();
        }
        if (keuanganFromPeng) {
          state.liveKeuanganFromPengaturan = keuanganFromPeng;
          renderKeuangan();
        }
      },
      handleColErr("pengaturan", pengaturanCol, Boolean(configuredPengaturanCol))
    )
  );
};

const initDataBackend = async () => {
  if (state.isConnecting) return;

  if (!isFirebaseConfigured()) {
    state.connectionError = "";
    state.connectionStep = "Mode Demo Lokal aktif";
    state.userId = getOrCreateLocalUid();
    loadLocalStore();
    setElText("footerUserId", `${state.userId} (Lokal)`);
    setConnectionBadge("local", "Mode Demo Lokal");
    renderAllSections();
    tryResolvePendingDeepLink();
    return;
  }

  state.isConnecting = true;
  state.connectionError = "";
  state.connectionStep = "Menyiapkan koneksi Firebase...";
  setConnectionBadge("connecting", "Menghubungkan...");

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(app);
    state.db = getFirestore(app);

    state.connectionStep = "Memeriksa sesi login...";
    let activeUser = await waitForInitialAuthUser(state.auth, 6000);

    if (!activeUser) {
      state.connectionStep = "Mengaktifkan sesi warga anonim...";
      const cred = await withTimeout(
        signInAnonymously(state.auth),
        15000,
        "timeout: Login anonim Firebase melewati batas waktu."
      );
      activeUser = cred.user;
    }

    state.user = activeUser;
    state.userId = activeUser.uid;
    state.firebaseReady = true;
    state.connectionError = "";
    state.connectionStep = "Terhubung ke Firebase Firestore";

    setElText("footerUserId", activeUser.isAnonymous ? state.userId : `${state.userId} (Admin)`);
    setConnectionBadge("online", "Online Real-Time");
    attachFirestoreListeners();
  } catch (err) {
    console.error("SIDURU init Firebase gagal:", err);
    clearFirestoreListeners();
    state.firebaseReady = false;
    state.userId = getOrCreateLocalUid();
    loadLocalStore();

    const mapped = mapFirebaseInitError(err);
    state.connectionError = mapped.message;
    state.connectionStep = mapped.badge;

    setElText("footerUserId", `${state.userId} (Offline)`);
    setConnectionBadge("error", mapped.badge);
    showToast(mapped.message, "error");
    renderAllSections();
  } finally {
    state.isConnecting = false;
  }
};

// -------------------------------------------------------------------------
// G. KOMPONEN REUSABLE: GALERI MULTI-FOTO & BAR BERBAGI
// -------------------------------------------------------------------------
const buildGalleryHtml = (photos = [], alt = "Foto", caption = "") => {
  if (!photos.length) return "";
  state.gallery = { index: 0, photos, caption: caption || alt };
  const multi = photos.length > 1;
  return `
    <div class="space-y-2.5">
      <div class="relative rounded-2xl overflow-hidden bg-slate-900/5 border border-slate-200 aspect-[16/10] sm:aspect-[16/9] group">
        <img id="activeGalleryImg"
             src="${escapeHtml(photos[0])}"
             alt="${escapeHtml(alt)}"
             onclick="siduruApp.openGalleryLightbox()"
             class="w-full h-full object-cover cursor-zoom-in transition duration-300" />
        <button type="button" onclick="siduruApp.openGalleryLightbox()"
                class="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-900 text-white text-[11px] font-bold backdrop-blur-sm inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-magnifying-glass-plus"></i> Perbesar
        </button>
        ${
          multi
            ? `<span id="activeGalleryCounter" class="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/70 text-white text-[11px] font-bold backdrop-blur-sm tabular-nums">1 / ${photos.length}</span>
               <button type="button" onclick="siduruApp.stepGallery(-1)" aria-label="Foto sebelumnya"
                       class="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md flex items-center justify-center transition">
                 <i class="fa-solid fa-chevron-left text-xs"></i>
               </button>
               <button type="button" onclick="siduruApp.stepGallery(1)" aria-label="Foto berikutnya"
                       class="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md flex items-center justify-center transition">
                 <i class="fa-solid fa-chevron-right text-xs"></i>
               </button>`
            : ""
        }
      </div>
      ${
        multi
          ? `<div class="flex gap-2 overflow-x-auto no-scrollbar pb-1">
               ${photos
                 .map(
                   (src, idx) => `
                   <button type="button" data-gallery-thumb="${idx}" onclick="siduruApp.setGalleryIndex(${idx})"
                           class="gallery-thumb shrink-0 w-16 h-12 sm:w-20 sm:h-14 rounded-xl overflow-hidden border-2 transition ${
                             idx === 0 ? "gallery-thumb-active border-desa-700" : "border-slate-200 opacity-75 hover:opacity-100"
                           }">
                     <img src="${escapeHtml(src)}" alt="Thumbnail ${idx + 1}" class="w-full h-full object-cover" />
                   </button>`
                 )
                 .join("")}
             </div>`
          : ""
      }
    </div>`;
};

const buildShareBarHtml = (type, id, title, summary) => {
  const url = buildShareUrl(type, id);
  const cleanSummary = String(summary || "").slice(0, 180);
  const fullText = `${title}\n\n${cleanSummary}\n\nSelengkapnya: ${url}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(fullText)}`;

  return `
    <div class="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
      <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
        <i class="fa-solid fa-share-nodes text-desa-700"></i> Bagikan Tautan Ini
      </p>
      <div class="flex flex-wrap gap-2">
        <a href="${waHref}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-whatsapp"></i> WhatsApp
        </a>
        <a href="${fbHref}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-facebook-f"></i> Facebook
        </a>
        <button type="button" onclick="siduruApp.shareInstagram('${jsAttr(fullText)}')"
                class="px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-instagram"></i> Instagram
        </button>
        <a href="${mailHref}"
           class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-envelope"></i> Email
        </a>
        <button type="button" onclick="siduruApp.copyShareLink('${jsAttr(url)}')"
                class="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-link"></i> Salin Link
        </button>
      </div>
    </div>`;
};

const openQuickShareDialog = (type, id) => {
  let item = null;
  let title = "";
  let desc = "";
  if (type === "berita") {
    item = getAllBerita().find((x) => x.id === id);
    title = item?.judul || "Berita Desa";
    desc = item?.isi || "";
  } else if (type === "laporan") {
    item = getAllLaporan().find((x) => x.id === id);
    title = `Laporan Warga: ${item?.alamat || ""}`;
    desc = item?.keterangan || "";
  } else if (type === "lapak") {
    item = getAllLapak().find((x) => x.id === id);
    title = `${item?.namaUsaha || "Lapak UMKM"} — ${item?.pemilik || ""}`;
    desc = item?.deskripsi || "";
  }
  if (!item) return;

  showDialog(`
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-desa-700">Bagikan Konten SIDURU</span>
          <h3 class="font-extrabold text-sm sm:text-base text-slate-900 mt-0.5 line-clamp-2">${escapeHtml(title)}</h3>
        </div>
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>
      ${buildShareBarHtml(type, id, title, desc)}
      <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
        Tutup
      </button>
    </div>`);
};

// -------------------------------------------------------------------------
// H. RENDERER KARTU SETIAP HALAMAN
// -------------------------------------------------------------------------

// --- H.1 BILLBOARD / SPANDUK BERANDA (FITUR F) ---
const renderBillboard = () => {
  const wrap = document.getElementById("homeBillboardContainer");
  if (!wrap) return;
  if (state.billboardTimer) {
    clearInterval(state.billboardTimer);
    state.billboardTimer = null;
  }

  const list = getBillboardList();
  if (!list.length) {
    wrap.classList.add("hidden");
    wrap.innerHTML = "";
    return;
  }
  if (state.billboardIndex >= list.length || state.billboardIndex < 0) {
    state.billboardIndex = 0;
  }
  const item = list[state.billboardIndex];
  const photos = getItemPhotos(item);
  const hasPhoto = photos.length > 0;
  wrap.classList.remove("hidden");
  const badge = item.badge || item.kategori || item.label || item.tag || "Informasi Resmi";
  const judul = item.judul || item.title || item.nama || item.headline || "Informasi Pemerintah Desa";
  const subjudul = item.subjudul || item.subtitle || item.sub || "";
  const isi = item.isi || item.artikel || item.deskripsi || item.konten || item.keterangan || item.sambutan || item.teks || "";
  const rawCtaUrl = item.linkUrl || item.ctaUrl || item.tautan || item.href || "";
  const ctaUrl = isSafeExternalUrl(rawCtaUrl) ? rawCtaUrl : "";
  const ctaLabel = item.linkLabel || item.ctaLabel || item.labelTombol || item.tombol || "Selengkapnya";
  const tanggalMs = toMillisSafe(item.tanggal || item.updatedAt || item.createdAt);
  const multi = list.length > 1;

  wrap.innerHTML = `
    <article class="billboard-surface rounded-3xl border border-emerald-200/80 shadow-card overflow-hidden relative">
      <div class="grid grid-cols-1 ${hasPhoto ? "lg:grid-cols-12" : ""} items-stretch">
        ${
          hasPhoto
            ? `<div class="lg:col-span-5 relative aspect-[16/10] lg:aspect-auto lg:min-h-[260px] bg-desa-900 overflow-hidden cursor-pointer group"
                    onclick="siduruApp.openBillboardImage('${jsAttr(photos[0])}', '${jsAttr(judul)}')">
                 <img src="${escapeHtml(photos[0])}" alt="${escapeHtml(judul)}" referrerpolicy="no-referrer"
                      class="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      onerror="this.style.display='none';" />
                 <div class="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-black/10"></div>
                 ${
                   photos.length > 1
                     ? `<span class="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-slate-900/70 text-white text-[10px] font-bold backdrop-blur-sm">
                          <i class="fa-regular fa-images mr-1"></i>${photos.length} Foto
                        </span>`
                     : ""
                 }
               </div>`
            : ""
        }
        <div class="${hasPhoto ? "lg:col-span-7" : ""} p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-padi-100 text-padi-700 border border-padi-400/40 text-[11px] font-extrabold uppercase tracking-wider">
                <i class="fa-solid fa-star text-padi-500"></i> ${escapeHtml(badge)}
              </span>
              ${
                tanggalMs
                  ? `<span class="text-[11px] font-semibold text-slate-500"><i class="fa-regular fa-calendar mr-1"></i>${formatTanggalPendek(tanggalMs)}</span>`
                  : ""
              }
            </div>
            <h2 class="text-xl sm:text-2xl font-black text-desa-950 leading-snug">${escapeHtml(judul)}</h2>
            ${
              subjudul
                ? `<p class="text-xs sm:text-sm font-bold text-desa-700">${escapeHtml(subjudul)}</p>`
                : ""
            }
            ${
              isi
                ? `<p class="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line line-clamp-4">${escapeHtml(isi)}</p>`
                : ""
            }
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-emerald-200/60">
            <div class="flex items-center gap-2 flex-wrap">
              ${
                ctaUrl
                  ? `<a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer"
                        class="px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm transition">
                       <span>${escapeHtml(ctaLabel)}</span>
                       <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                     </a>`
                  : `<span class="text-xs font-semibold text-desa-800 inline-flex items-center gap-1.5">
                       <i class="fa-solid fa-building-columns text-padi-600"></i>
                       ${escapeHtml(item.penulis || item.author || item.oleh || getIdentitas().namaPemdes)}
                     </span>`
              }
            </div>

            ${
              multi
                ? `<div class="flex items-center gap-2">
                     <button type="button" onclick="siduruApp.stepBillboard(-1)" aria-label="Spanduk sebelumnya"
                             class="w-8 h-8 rounded-xl bg-white hover:bg-desa-50 border border-slate-200 text-slate-700 flex items-center justify-center transition">
                       <i class="fa-solid fa-chevron-left text-[11px]"></i>
                     </button>
                     <div class="flex items-center gap-1.5">
                       ${list
                         .map(
                           (_, idx) => `
                           <button type="button" onclick="siduruApp.setBillboardIndex(${idx})" aria-label="Spanduk ${idx + 1}"
                                   class="h-2 rounded-full transition-all ${idx === state.billboardIndex ? "w-5 bg-desa-700" : "w-2 bg-slate-300 hover:bg-slate-400"}"></button>`
                         )
                         .join("")}
                     </div>
                     <button type="button" onclick="siduruApp.stepBillboard(1)" aria-label="Spanduk berikutnya"
                             class="w-8 h-8 rounded-xl bg-white hover:bg-desa-50 border border-slate-200 text-slate-700 flex items-center justify-center transition">
                       <i class="fa-solid fa-chevron-right text-[11px]"></i>
                     </button>
                   </div>`
                : ""
            }
          </div>
        </div>
      </div>
    </article>`;

  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (multi && !prefersReduced) {
    state.billboardTimer = setInterval(() => {
      if (state.currentPage === "beranda") {
        state.billboardIndex = (state.billboardIndex + 1) % list.length;
        renderBillboard();
      }
    }, 8000);
  }
};

// --- H.2 PELAYANAN ONLINE KARAWANG (FITUR A — BERANDA STRIP & HALAMAN) ---
const renderLayananOnline = () => {
  const list = getOnlineList();

  // Strip 5 kartu ringkas di halaman Beranda
  const strip = document.getElementById("homeLayananOnlineStrip");
  if (strip) {
    const featured = list.filter((o) => o.tampilBeranda !== false).slice(0, 5);
    const items = featured.length ? featured : list.slice(0, 5);
    strip.innerHTML = items.length
      ? items
          .map((o) => {
            const theme = getOnlineCardTheme(o);
            const url = isSafeExternalUrl(o.url) ? o.url : "#";
            return `
              <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
                 class="card-hover group relative h-full flex flex-col items-center text-center justify-between gap-2.5 p-4 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/80 transition">
                <i class="fa-solid fa-arrow-up-right-from-square absolute top-2.5 right-2.5 text-[10px] text-slate-300 group-hover:text-desa-600 transition"></i>
                <div class="w-12 h-12 rounded-2xl ${theme.icon} flex items-center justify-center text-lg shadow-sm group-hover:scale-105 transition">
                  <i class="fa-solid ${escapeHtml(o.icon || "fa-globe")}"></i>
                </div>
                <div class="space-y-1 min-w-0 w-full">
                  <p class="text-xs sm:text-[13px] font-extrabold text-slate-900 leading-tight line-clamp-2 group-hover:text-desa-800">${escapeHtml(o.singkat || o.nama)}</p>
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${theme.badge} max-w-full truncate">${escapeHtml(o.badge || o.kategori || "Resmi")}</span>
                </div>
              </a>`;
          })
          .join("")
      : `<div class="col-span-full rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center text-xs text-slate-500">Daftar layanan online belum tersedia.</div>`;
  }

  // Grid kartu lengkap di halaman Pelayanan Online
  const grid = document.getElementById("gridLayananOnline");
  if (!grid) return;

  grid.innerHTML = list.length
    ? list
        .map((o) => {
          const theme = getOnlineCardTheme(o);
          const url = isSafeExternalUrl(o.url) ? o.url : "#";
          const domain = getDomainLabel(url);
          return `
            <article class="card-hover h-full bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col">
              <div class="h-1.5 ${theme.bar}"></div>
              <div class="p-5 sm:p-6 flex-1 flex flex-col gap-3.5">
                <div class="flex items-start justify-between gap-3">
                  <div class="w-12 h-12 rounded-2xl ${theme.icon} flex items-center justify-center text-xl shadow-sm shrink-0">
                    <i class="fa-solid ${escapeHtml(o.icon || "fa-globe")}"></i>
                  </div>
                  <div class="flex flex-wrap justify-end gap-1.5">
                    ${o.kategori ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">${escapeHtml(o.kategori)}</span>` : ""}
                    ${o.badge ? `<span class="px-2 py-0.5 rounded-full border ${theme.badge} text-[10px] font-bold">${escapeHtml(o.badge)}</span>` : ""}
                  </div>
                </div>
                <div class="space-y-1.5 flex-1">
                  <h2 class="font-extrabold text-base text-slate-900 leading-snug">${escapeHtml(o.nama)}</h2>
                  <p class="text-xs sm:text-[13px] text-slate-600 leading-relaxed">${escapeHtml(o.deskripsi || "Akses portal layanan publik resmi Kabupaten Karawang.")}</p>
                </div>
                <div class="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 truncate">
                  <i class="fa-solid fa-lock text-emerald-500 text-[10px]"></i>
                  <span class="truncate">${escapeHtml(domain)}</span>
                </div>
              </div>
              <div class="px-5 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 mt-auto">
                <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
                   class="w-full py-2.5 px-4 rounded-xl ${theme.btn} text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition">
                  <span>Buka Layanan Resmi</span>
                  <i class="fa-solid fa-arrow-up-right-from-square text-[11px]"></i>
                </a>
              </div>
            </article>`;
        })
        .join("")
    : `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada tautan pelayanan online yang ditambahkan.</div>`;
};

// --- H.3 PRATINJAU BERITA & LAPORAN DI BERANDA ---
const renderHomePreview = () => {
  const bBox = document.getElementById("homeBeritaPreview");
  if (bBox) {
    const beritaPreview = getAllBerita().slice(0, 3);
    bBox.innerHTML = beritaPreview.length
      ? beritaPreview
          .map((b) => {
            const photos = getItemPhotos(b);
            const hasFoto = photos.length > 0;
            return `
              <button type="button" onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
                      class="w-full text-left p-3 sm:p-3.5 rounded-2xl bg-slate-50/80 hover:bg-desa-50/80 border border-slate-200/70 hover:border-desa-300/80 transition flex items-center gap-3.5 group">
                <div class="relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl overflow-hidden shrink-0 ${
                  hasFoto ? "bg-slate-200" : "bg-gradient-to-br from-desa-800 to-sky-700 text-white"
                } flex items-center justify-center shadow-sm">
                  ${
                    hasFoto
                      ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(b.judul)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />`
                      : `<i class="fa-solid ${b.pinned ? "fa-thumbtack text-padi-400" : "fa-newspaper"} text-xl"></i>`
                  }
                  ${
                    photos.length > 1
                      ? `<span class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[9px] font-bold">${photos.length}</span>`
                      : ""
                  }
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    ${b.pinned ? '<span class="px-1.5 py-0.5 rounded bg-padi-100 text-padi-700 border border-padi-400/40 text-[9px] font-black">PENTING</span>' : ""}
                    <span class="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold">${escapeHtml(b.kategori || "Info")}</span>
                    <span class="text-[10px] text-slate-400">${formatTanggalPendek(b.tanggal || b.createdAt)}</span>
                  </div>
                  <p class="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-2 leading-snug group-hover:text-desa-800 transition">${escapeHtml(b.judul)}</p>
                  <p class="hidden sm:block text-[11px] text-slate-500 line-clamp-1">${escapeHtml(b.isi)}</p>
                </div>
                <i class="fa-solid fa-chevron-right text-xs text-slate-300 group-hover:text-desa-700 group-hover:translate-x-0.5 transition shrink-0"></i>
              </button>`;
          })
          .join("")
      : `<div class="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
           <div class="w-11 h-11 mx-auto mb-2 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-300 text-lg">
             <i class="fa-regular fa-newspaper"></i>
           </div>
           <p class="font-bold text-slate-600">Belum ada berita dipublikasikan</p>
           <p class="text-[11px] text-slate-400 mt-0.5">Pengumuman dan kabar resmi desa akan tampil di sini.</p>
         </div>`;
  }

  const lBox = document.getElementById("homeLaporanPreview");
  if (lBox) {
    const laporanPreview = getAllLaporan().slice(0, 3);
    lBox.innerHTML = laporanPreview.length
      ? laporanPreview
          .map((l) => {
            const st = getLaporanStatusStyle(l.status);
            const photos = getItemPhotos(l);
            const hasFoto = photos.length > 0;
            return `
              <button type="button" onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')"
                      class="w-full text-left p-3 sm:p-3.5 rounded-2xl bg-slate-50/80 hover:bg-orange-50/60 border border-slate-200/70 hover:border-orange-300/80 transition flex items-start gap-3 group">
                <div class="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shrink-0 ${
                  hasFoto ? "bg-slate-200" : "bg-gradient-to-br from-orange-100 to-amber-100 text-orange-600"
                } flex items-center justify-center shadow-sm">
                  ${
                    hasFoto
                      ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(l.alamat)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />`
                      : `<i class="fa-solid fa-bullhorn text-lg"></i>`
                  }
                  ${
                    photos.length > 1
                      ? `<span class="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-slate-900/75 text-white text-[8px] font-bold">${photos.length}</span>`
                      : ""
                  }
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center justify-between gap-1">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${st.pill}">
                      <span class="w-1.5 h-1.5 rounded-full ${st.dot}"></span>
                      ${escapeHtml(l.status || "Menunggu Verifikasi")}
                    </span>
                    <span class="text-[10px] text-slate-400">${formatTanggalPendek(l.createdAt)}</span>
                  </div>
                  <p class="text-xs font-extrabold text-slate-900 line-clamp-1 group-hover:text-orange-800 transition">
                    <i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}
                  </p>
                  <p class="text-[11px] text-slate-600 line-clamp-2 leading-snug">${escapeHtml(l.keterangan)}</p>
                  <div class="flex items-center gap-2.5 text-[10px] font-semibold text-slate-500 pt-0.5">
                    <span><i class="fa-solid fa-thumbs-up text-orange-400 mr-1"></i>${Number(l.dukungan || 0)}</span>
                    ${l.tanggapanAdmin ? '<span class="text-emerald-700"><i class="fa-solid fa-reply mr-0.5"></i>Ditanggapi</span>' : ""}
                  </div>
                </div>
              </button>`;
          })
          .join("")
      : `<div class="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
           <div class="w-11 h-11 mx-auto mb-2 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-300 text-lg">
             <i class="fa-solid fa-bullhorn"></i>
           </div>
           <p class="font-bold text-slate-600">Belum ada laporan warga masuk</p>
           <p class="text-[11px] text-slate-400 mt-0.5">Sampaikan aspirasi atau kondisi lingkungan dengan foto bukti.</p>
         </div>`;
  }
};

// --- H.4 STRUKTUR ORGANISASI DESA (BAGAN & KARTU DIREKTORI) ---
const renderStrukturAvatar = (m, sizeClass = "w-14 h-14", textClass = "text-base") => {
  const c1 = m?.color?.[0] || "#064e3b";
  const c2 = m?.color?.[1] || "#047857";
  const fotoSrc = getItemPhotos(m)[0] || "";
  const initials = escapeHtml(getInitials(m?.nama || "DS"));
  return `
    <div class="${sizeClass} rounded-2xl shrink-0 overflow-hidden shadow-sm flex items-center justify-center text-white font-black ${textClass}"
         style="background: linear-gradient(135deg, ${escapeHtml(c1)}, ${escapeHtml(c2)});">
      ${
        fotoSrc
          ? `<img src="${escapeHtml(fotoSrc)}" alt="${escapeHtml(m?.nama || "Pegawai")}" referrerpolicy="no-referrer"
                  class="w-full h-full foto-pegawai-cover block"
                  onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.classList.remove('hidden');" />
             <span class="hidden">${initials}</span>`
          : `<span>${initials}</span>`
      }
    </div>`;
};

const renderStruktur = () => {
  const fBox = document.getElementById("filterStruktur");
  if (fBox) {
    fBox.innerHTML = KATEGORI_STRUKTUR.map((k) => {
      const active = state.filterStruktur === k;
      return `
        <button type="button" onclick="siduruApp.setFilterStruktur('${jsAttr(k)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-desa-800 text-white border-desa-800 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-desa-50"
                }">
          ${escapeHtml(k)}
        </button>`;
    }).join("");
  }

  const strukturList = getStrukturList();
  const idInfo = getIdentitas();

  // Bagan Pimpinan dengan konektor presisi (tidak melebar keluar kartu tepi)
  const hBox = document.getElementById("orgHierarchyBox");
  if (hBox) {
    const bySlot = (slot) => strukturList.find((m) => m.baganSlot === slot);
    const kades = bySlot("kades") || strukturList.find((m) => /kepala desa/i.test(m.jabatan || ""));
    const sekdes = bySlot("sekdes") || strukturList.find((m) => /sekretaris desa|sekdes/i.test(m.jabatan || ""));
    let stafs = ["staf1", "staf2", "staf3", "staf4"].map(bySlot).filter(Boolean);
    if (!stafs.length) {
      stafs = strukturList
        .filter((m) => m !== kades && m !== sekdes && m.kategori === "Pimpinan & Perangkat")
        .slice(0, 4);
    }

    if (!kades && !sekdes && !stafs.length) {
      hBox.classList.add("hidden");
    } else {
      hBox.classList.remove("hidden");
      const miniNode = (m, role = "staf") => {
        const isKades = role === "kades";
        const isSekdes = role === "sekdes";
        const cardCls = isKades
          ? "bg-gradient-to-br from-desa-950 via-desa-800 to-desa-700 text-white border-desa-800 shadow-lg w-[220px]"
          : isSekdes
            ? "bg-emerald-50/90 border-emerald-300 text-slate-900 shadow-sm w-[200px]"
            : "bg-white border-slate-200/90 text-slate-900 shadow-sm w-[172px] h-full";
        return `
          <div class="flex flex-col items-center justify-start text-center p-3.5 rounded-2xl border ${cardCls} transition hover:shadow-md">
            ${renderStrukturAvatar(
              m,
              isKades ? "w-14 h-14 ring-2 ring-padi-400" : isSekdes ? "w-12 h-12 ring-2 ring-emerald-200" : "w-11 h-11 ring-2 ring-slate-100",
              isKades ? "text-base" : "text-xs"
            )}
            <p class="font-extrabold text-xs mt-2.5 leading-snug line-clamp-2">${escapeHtml(m.nama)}</p>
            <p class="text-[10px] mt-1 px-2 py-0.5 rounded-full leading-tight ${
              isKades
                ? "bg-white/15 text-padi-400 font-bold"
                : isSekdes
                  ? "bg-emerald-100 text-emerald-800 font-bold"
                  : "bg-slate-100 text-desa-700 font-semibold"
            }">${escapeHtml(m.jabatan)}</p>
          </div>`;
      };

      const stafRowHtml = stafs.length
        ? `<div class="flex items-stretch justify-center">
             ${stafs
               .map((s, idx) => {
                 const isFirst = idx === 0;
                 const isLast = idx === stafs.length - 1;
                 const onlyOne = stafs.length === 1;
                 return `
                   <div class="relative flex flex-col items-center px-2.5 pt-5">
                     ${
                       !onlyOne
                         ? `<span class="absolute top-0 h-[2px] bg-emerald-300 ${
                             isFirst ? "left-1/2 right-0" : isLast ? "left-0 right-1/2" : "left-0 right-0"
                           }"></span>`
                         : ""
                     }
                     <span class="absolute top-0 left-1/2 -translate-x-1/2 w-[2px] h-5 bg-emerald-300"></span>
                     ${miniNode(s, "staf")}
                   </div>`;
               })
               .join("")}
           </div>`
        : "";

    const iconWrapCls = hasDenied || hasConnError
      ? "bg-red-100 text-red-600"
      : isOnline
        ? "bg-emerald-100 text-emerald-700"
        : isConnecting
          ? "bg-amber-100 text-amber-700"
          : "bg-amber-100 text-amber-700";
    const iconCls = hasDenied || hasConnError
      ? "fa-triangle-exclamation"
      : isOnline
        ? "fa-wifi"
        : isConnecting
          ? "fa-spinner fa-spin"
          : "fa-database";
    const heading = hasDenied
      ? "Akses Firestore Dibatasi"
      : hasConnError
        ? "Koneksi Firebase Bermasalah"
        : isOnline
          ? "Online Real-Time Aktif"
          : isConnecting
            ? "Sedang Menghubungkan..."
            : "Mode Demo Lokal";
    const bodyText = hasDenied
      ? `${escapeHtml(state.connectionError)} Periksa Firestore Security Rules.`
      : hasConnError
        ? escapeHtml(state.connectionError)
        : isOnline
          ? `Terhubung langsung ke Firebase Firestore.${cloudActive ? " Unggah foto melalui Cloudinary CDN aktif." : " Cloudinary belum diatur, foto menggunakan kompresi lokal."}`
          : isConnecting
            ? escapeHtml(state.connectionStep || "Menghubungkan ke server Firebase...")
            : "Firebase belum dikonfigurasi pada js/firebase-config.js. Perubahan tersimpan sementara di browser ini (LocalStorage).";

    showDialog(`
      <div class="text-center space-y-2.5">
        <div class="w-12 h-12 mx-auto rounded-2xl ${iconWrapCls} flex items-center justify-center text-xl">
          <i class="fa-solid ${iconCls}"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">${heading}</h3>
        <p class="text-xs text-slate-600 leading-relaxed">${bodyText}</p>
        ${diagHtml}
        <p class="text-[11px] font-mono text-slate-500 bg-slate-100 rounded-xl py-2 px-3 break-all">ID Sesi: ${escapeHtml(state.userId)}</p>
        ${
          hasConnError || hasDenied
            ? `<button type="button" onclick="siduruApp.retryConnection()" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition">Coba Hubungkan Ulang</button>`
            : ""
        }
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Mengerti</button>
      </div>`);
  });

  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);
  document.getElementById("searchFormulir")?.addEventListener("input", renderFormulir);

  document.getElementById("btnSalinAlamat")?.addEventListener("click", async () => {
    const alamat = getIdentitas().alamatLengkap;
    const ok = await copyTextToClipboard(alamat);
    if (ok) {
      showToast("Alamat Kantor Desa berhasil disalin!", "success");
    } else {
      showDialog(`
        <div class="space-y-3 text-center">
          <h3 class="font-extrabold text-sm text-slate-900">Alamat Kantor Desa</h3>
          <p class="text-xs bg-slate-100 rounded-xl p-3 select-all text-slate-700">${escapeHtml(alamat)}</p>
          <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Tutup</button>
        </div>`);
    }
  });

  bindPhotoInput("laporan");
  bindPhotoInput("lapak");

  // Submit Laporan Warga (1–5 foto bila memakai UI multi-foto baru)
  document.getElementById("formLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById("btnSubmitLaporan");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      const pelapor = readFieldSafe(form, { names: ["pelapor"] });
      const kategori = readFieldSafe(form, { names: ["kategori"], fallback: "Aspirasi Lainnya" });
      const alamat = readFieldSafe(form, { names: ["alamat"] });
      const keterangan = readFieldSafe(form, { names: ["keterangan"] });
      const requiresPhoto = Boolean(document.getElementById("previewGridLaporan"));

      if (!pelapor || !alamat || !keterangan) {
        showToast("Lengkapi semua kolom wajib laporan.", "error");
        return;
      }
      if (requiresPhoto && state.tempPhotos.laporan.length < 1) {
        showToast("Wajib melampirkan minimal 1 foto bukti laporan.", "error");
        return;
      }

      const rawPhotos = state.tempPhotos.laporan.slice(0, MAX_PHOTOS_LIMIT);
      const uploadedUrls = [];
      const useCloud = state.firebaseReady && isCloudinaryConfigured();

      for (let i = 0; i < rawPhotos.length; i += 1) {
        const src = rawPhotos[i];
        if (src.startsWith("data:image/") && useCloud) {
          if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto (${i + 1}/${rawPhotos.length})...`;
          const cloudUrl = await uploadImageToCloudinary(src, "laporan");
          uploadedUrls.push(cloudUrl);
        } else {
          uploadedUrls.push(src);
        }
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengirim laporan...';

      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        foto: uploadedUrls[0] || "",
        fotos: uploadedUrls,
        status: "Menunggu Verifikasi",
        dukungan: 0,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      let createdId = "loc-l-" + Date.now();
      if (state.firebaseReady && state.user) {
        const docRef = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
        createdId = docRef.id;
      } else {
        state.liveLaporan.unshift({ id: createdId, ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
      }

      form.reset();
      clearPhoto("laporan");
      closeModal("modalLaporan");
      showToast("Laporan warga berhasil dikirim dan tampil publik!", "success");

      // Feedback cepat untuk meneruskan laporan ke WhatsApp Admin Desa
      const adminWa = getIdentitas().waAdmin;
      const shareUrl = buildShareUrl("laporan", createdId);
      const waMsg = [
        `*LAPORAN WARGA BARU — SIDURU ${getIdentitas().namaDesa}*`,
        `Pelapor: ${pelapor}`,
        `Kategori: ${kategori}`,
        `Lokasi: ${alamat}`,
        `Detail: ${keterangan}`,
        `Foto Bukti: ${uploadedUrls.length} foto`,
        `Tautan: ${shareUrl}`
      ].join("\n");

      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-xl">
            <i class="fa-solid fa-circle-check"></i>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">Laporan Berhasil Terkirim!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Laporan Anda kini sudah tayang di daftar publik. Teruskan ke WhatsApp Admin Desa agar segera ditindaklanjuti.
          </p>
          <div class="flex flex-col gap-2 pt-1">
            ${
              normalizeWA(adminWa).length >= 8
                ? `<a href="${makeWaUrl(adminWa, waMsg)}" target="_blank" rel="noopener noreferrer" onclick="siduruApp.closeModal('modalDialog')"
                      class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition">
                     <i class="fa-brands fa-whatsapp text-base"></i> Teruskan ke WA Admin Desa
                   </a>`
                : ""
            }
            <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
              Nanti Saja
            </button>
          </div>
        </div>`);
    } catch (err) {
      console.error("Gagal kirim laporan:", err);
      showToast(err?.message || "Gagal mengirim laporan.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml || "Kirim Laporan";
      }
    }
  });

  // Submit Lapak UMKM (0–5 foto)
  document.getElementById("formLapak")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById("btnSubmitLapak");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      const jenis = readFieldSafe(form, { names: ["jenis"], fallback: "Kuliner & Makanan" });
      const namaUsaha = readFieldSafe(form, { names: ["namaUsaha"] });
      const pemilik = readFieldSafe(form, { names: ["pemilik"] });
      const whatsapp = readFieldSafe(form, { names: ["whatsapp"] });
      const alamat = readFieldSafe(form, { names: ["alamat"] });
      const harga = readFieldSafe(form, { names: ["harga"] });
      const deskripsi = readFieldSafe(form, { names: ["deskripsi"] });

      if (!namaUsaha || !pemilik || !whatsapp || !alamat || !deskripsi) {
        showToast("Lengkapi semua kolom wajib pendaftaran lapak.", "error");
        return;
      }
      if (normalizeWA(whatsapp).length < 9) {
        showToast("Nomor WhatsApp usaha belum valid.", "error");
        return;
      }

      const rawPhotos = state.tempPhotos.lapak.slice(0, MAX_PHOTOS_LIMIT);
      const uploadedUrls = [];
      const useCloud = state.firebaseReady && isCloudinaryConfigured();

      for (let i = 0; i < rawPhotos.length; i += 1) {
        const src = rawPhotos[i];
        if (src.startsWith("data:image/") && useCloud) {
          if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto (${i + 1}/${rawPhotos.length})...`;
          const cloudUrl = await uploadImageToCloudinary(src, "lapak");
          uploadedUrls.push(cloudUrl);
        } else {
          uploadedUrls.push(src);
        }
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan lapak...';

      const payload = {
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        foto: uploadedUrls[0] || "",
        fotos: uploadedUrls,
        verified: false,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      if (state.firebaseReady && state.user) {
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), payload);
      } else {
        state.liveLapak.unshift({ id: "loc-u-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderLapak();
      }

      form.reset();
      clearPhoto("lapak");
      closeModal("modalLapak");
      showToast("Lapak UMKM Anda berhasil ditayangkan!", "success");
    } catch (err) {
      console.error("Gagal tayangkan lapak:", err);
      showToast(err?.message || "Gagal mendaftarkan lapak.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml || "Tayangkan Lapak";
      }
    }
  });

  // Submit Permintaan Pos Darurat
  document.getElementById("formDarurat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    try {
      const nama = readFieldSafe(form, { names: ["nama"] });
      const kontak = readFieldSafe(form, { names: ["kontak"] });
      const jenis = readFieldSafe(form, { names: ["jenis"], fallback: "Permintaan Bantuan Darurat" });
      const lokasi = readFieldSafe(form, { names: ["lokasi"] });
      const keterangan = readFieldSafe(form, { names: ["keterangan"] });

      if (!nama || !kontak || !lokasi || !keterangan) {
        showToast("Lengkapi seluruh data permintaan darurat.", "error");
        return;
      }

      const payload = {
        nama,
        kontak,
        jenis,
        lokasi,
        keterangan,
        status: "Menunggu Respon",
        authorUid: state.userId,
        createdAt: Date.now()
      };

      if (state.firebaseReady && state.user) {
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), payload);
      } else {
        state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        renderDaruratLog();
      }

      const target = getDaruratTargetContact();
      const waMsg = [
        `*PERMINTAAN DARURAT — SIDURU ${getIdentitas().namaDesa}*`,
        `Jenis: ${jenis}`,
        `Pemohon: ${nama} (${kontak})`,
        `Lokasi Jemput: ${lokasi}`,
        `Kondisi: ${keterangan}`
      ].join("\n");

      form.reset();
      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
            <i class="fa-solid fa-bell"></i>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">Permintaan Darurat Tercatat!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Untuk respon tercepat, segera hubungi <strong>${escapeHtml(target.nama)}</strong> melalui tombol WhatsApp atau Telepon di bawah ini.
          </p>
          <div class="flex flex-col gap-2 pt-1">
            ${
              normalizeWA(target.wa).length >= 8
                ? `<a href="${makeWaUrl(target.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                      class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
                     <i class="fa-brands fa-whatsapp text-base"></i> Kirim Pesan Darurat WA
                   </a>
                   <a href="tel:${escapeHtml(String(target.wa).replace(/\D/g, ""))}"
                      class="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
                     <i class="fa-solid fa-phone"></i> Panggil ${escapeHtml(target.wa)}
                   </a>`
                : ""
            }
            <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
              Tutup
            </button>
          </div>
        </div>`);
    } catch (err) {
      console.error("Gagal kirim permintaan darurat:", err);
      showToast("Gagal mengirim permintaan darurat.", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Tutup modal saat mengklik area gelap backdrop atau menekan Escape
  ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDetailLaporan", "modalDetailLapak", "modalDialog"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (ev) => {
      if (ev.target === el) closeModal(id);
    });
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      if (!document.getElementById("modalDialog")?.classList.contains("hidden")) {
        closeModal("modalDialog");
        return;
      }
      ["modalDetailBerita", "modalDetailLaporan", "modalDetailLapak", "modalLaporan", "modalLapak"].forEach((id) => {
        if (!document.getElementById(id)?.classList.contains("hidden")) closeModal(id);
      });
      toggleDrawer(false);
    }
  });

  // Sembunyikan tooltip grafik saat menggulir layar atau mengubah ukuran jendela
  let resizeTimer = null;
  window.addEventListener("scroll", hideD3Tooltip, { passive: true });
  window.addEventListener("resize", () => {
    hideD3Tooltip();
    if (state.currentPage !== "keuangan") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const year = getSelectedTahunKeuangan();
      const items = Array.isArray(getKeuanganMap()[year]) ? getKeuanganMap()[year] : [];
      renderBarPendapatan(items.filter((x) => x.tipe === "Pendapatan"));
    }, 180);
  });
};

// -------------------------------------------------------------------------
// K. AKSI INTERAKTIF & PUBLIK API (window.siduruApp)
// -------------------------------------------------------------------------
const supportLaporan = async (id) => {
  if (state.supportedIds.has(id) || state.pendingSupportIds.has(id)) return;
  const item = state.liveLaporan.find((x) => x.id === id);
  if (!item) return;

  state.pendingSupportIds.add(id);
  try {
    if (state.firebaseReady && state.user) {
      await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
        dukungan: increment(1)
      });
    } else {
      item.dukungan = (Number(item.dukungan) || 0) + 1;
      saveLocalStore();
      renderLaporan();
    }
    state.supportedIds.add(id);
    saveJsonSafe(SUPPORTED_STORAGE_KEY, Array.from(state.supportedIds));
    showToast("Terima kasih telah mendukung laporan warga ini!", "success");
  } catch (err) {
    console.error("Gagal mendukung laporan:", err);
    showToast("Tidak dapat menambahkan dukungan saat ini.", "error");
  } finally {
    state.pendingSupportIds.delete(id);
  }
};

const confirmDelete = (type, id) => {
  const label = type === "laporan" ? "laporan ini" : "lapak usaha ini";
  showDialog(`
    <div class="text-center space-y-3">
      <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
        <i class="fa-solid fa-trash-can"></i>
      </div>
      <h3 class="font-extrabold text-base text-slate-900">Hapus ${escapeHtml(label)}?</h3>
      <p class="text-xs text-slate-600">Tindakan ini tidak dapat dibatalkan setelah dikonfirmasi.</p>
      <div class="flex gap-2 pt-2">
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Batal</button>
        <button type="button" onclick="siduruApp.executeDelete('${jsAttr(type)}', '${jsAttr(id)}')" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white">Ya, Hapus</button>
      </div>
    </div>`);
};

const executeDelete = async (type, id) => {
  closeModal("modalDialog");
  try {
    if (state.firebaseReady && state.user) {
      await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS[type], id));
    } else if (type === "laporan") {
      state.liveLaporan = state.liveLaporan.filter((x) => x.id !== id);
      saveLocalStore();
      updateHeroStats();
      renderHomePreview();
      renderLaporan();
    } else if (type === "lapak") {
      state.liveLapak = state.liveLapak.filter((x) => x.id !== id);
      saveLocalStore();
      updateHeroStats();
      renderLapak();
    }
    showToast("Data berhasil dihapus.", "success");
  } catch (err) {
    console.error("Gagal menghapus data:", err);
    showToast("Gagal menghapus data. Pastikan Anda adalah pengirimnya.", "error");
  }
};

const openLightbox = (src, caption = "") => {
  if (!isSafeImageSrc(src)) return;
  showDialog(`
    <div class="space-y-3">
      <div class="relative rounded-2xl overflow-hidden bg-slate-900">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(caption)}" class="w-full max-h-[72vh] object-contain mx-auto" />
      </div>
      ${caption ? `<p class="text-xs font-semibold text-slate-700 text-center">${escapeHtml(caption)}</p>` : ""}
      <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">Tutup</button>
    </div>`);
};

const updateGalleryDOM = () => {
  const { photos, index } = state.gallery;
  if (!photos.length) return;
  const img = document.getElementById("activeGalleryImg");
  if (img) img.src = photos[index];
  const counter = document.getElementById("activeGalleryCounter");
  if (counter) counter.textContent = `${index + 1} / ${photos.length}`;
  document.querySelectorAll("[data-gallery-thumb]").forEach((btn) => {
    const active = Number(btn.dataset.galleryThumb) === index;
    btn.classList.toggle("gallery-thumb-active", active);
    btn.classList.toggle("border-desa-700", active);
    btn.classList.toggle("border-slate-200", !active);
    btn.classList.toggle("opacity-75", !active);
  });
};

window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  openDetailBerita,
  openDetailLaporan,
  openDetailLapak,
  openQuickShare: openQuickShareDialog,
  openLightbox,
  openBillboardImage: (src, caption) => openLightbox(src, caption),
  openGalleryLightbox: () => {
    const { photos, index, caption } = state.gallery;
    if (photos[index]) openLightbox(photos[index], caption);
  },
  setGalleryIndex: (idx) => {
    if (!state.gallery.photos.length) return;
    state.gallery.index = Math.max(0, Math.min(state.gallery.photos.length - 1, Number(idx) || 0));
    updateGalleryDOM();
  },
  stepGallery: (delta) => {
    const len = state.gallery.photos.length;
    if (!len) return;
    state.gallery.index = (state.gallery.index + delta + len) % len;
    updateGalleryDOM();
  },
  setBillboardIndex: (idx) => {
    const list = getBillboardList();
    if (!list.length) return;
    state.billboardIndex = Math.max(0, Math.min(list.length - 1, Number(idx) || 0));
    renderBillboard();
  },
  stepBillboard: (delta) => {
    const list = getBillboardList();
    if (!list.length) return;
    state.billboardIndex = (state.billboardIndex + delta + list.length) % list.length;
    renderBillboard();
  },
  copyShareLink: async (url) => {
    const ok = await copyTextToClipboard(url);
    showToast(ok ? "Tautan berhasil disalin ke papan klip!" : "Gagal menyalin tautan.", ok ? "success" : "error");
  },
  shareInstagram: async (caption) => {
    const ok = await copyTextToClipboard(caption);
    showToast(
      ok
        ? "Caption & tautan disalin! Tempelkan di Story / Postingan Instagram Anda."
        : "Gagal menyalin caption Instagram.",
      ok ? "info" : "error"
    );
  },
  clearPhoto,
  removePhoto,
  renderKeuangan,
  renderTabelKeuangan,
  renderLaporan,
  renderFormulir,
  exportKeuanganCSV,
  supportLaporan,
  confirmDelete,
  executeDelete,
  retryConnection: () => {
    closeModal("modalDialog");
    initDataBackend();
  },
  setFilterStruktur: (val) => {
    state.filterStruktur = val;
    renderStruktur();
  },
  setFilterBerita: (val) => {
    state.filterBerita = val;
    renderBerita();
  },
  setFilterLaporanKategori: (val) => {
    state.filterLaporanKategori = val;
    renderLaporan();
  },
  setFilterLapak: (val) => {
    state.filterLapak = val;
    renderLapak();
  },
  selectLayanan: (id) => {
    state.activeLayananId = id;
    renderLayanan();
  },
  toggleChecklist: (layananId, idx) => {
    if (!state.checklistState[layananId]) state.checklistState[layananId] = {};
    state.checklistState[layananId][idx] = !state.checklistState[layananId][idx];
    saveJsonSafe(CHECKLIST_STORAGE_KEY, state.checklistState);
    renderLayanan();
  },
  resetChecklist: (layananId) => {
    delete state.checklistState[layananId];
    saveJsonSafe(CHECKLIST_STORAGE_KEY, state.checklistState);
    renderLayanan();
    showToast("Ceklis berkas direset.", "info");
  }
};

// -------------------------------------------------------------------------
// L. INISIALISASI APLIKASI
// -------------------------------------------------------------------------
const bootstrap = () => {
  applyIdentitasDesa();
  bindEvents();
  renderPhotoPreviewGrid("laporan");
  renderPhotoPreviewGrid("lapak");
  renderAllSections();
  navigate("beranda");
  parseInitialDeepLink();
  initDataBackend();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}