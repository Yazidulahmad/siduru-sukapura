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
 * Memastikan sumber gambar berasal dari skema URL/path yang aman.
 */
const isSafeImageSrc = (src = "") => {
  const s = String(src || "").trim();
  if (!s) return false;
  return (
    s.startsWith("data:image/") ||
    s.startsWith("./") ||
    s.startsWith("/") ||
    s.startsWith("assets/") ||
    s.startsWith("https://") ||
    s.startsWith("http://")
  );
};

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
 * Mengambil seluruh daftar foto valid dari objek item (mendukung array `fotos`
 * maupun properti tunggal lama `foto`).
 */
const getItemPhotos = (item) => {
  if (!item || typeof item !== "object") return [];
  const raw = [];
  if (Array.isArray(item.fotos)) {
    item.fotos.forEach((p) => {
      if (typeof p === "string") raw.push(p.trim());
      else if (p && typeof p.url === "string") raw.push(p.url.trim());
    });
  }
  if (typeof item.foto === "string" && item.foto.trim()) {
    raw.push(item.foto.trim());
  }
  const unique = [];
  raw.forEach((src) => {
    if (isSafeImageSrc(src) && !unique.includes(src)) unique.push(src);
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
  liveFormulir: null,
  liveOnline: null,
  liveLayanan: null,
  liveStruktur: null,
  liveKeuangan: null,
  liveKontakDarurat: null,
  livePengaturan: null,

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
  if (Array.isArray(state.liveStruktur) && state.liveStruktur.length) return state.liveStruktur;
  const ov = getLocalOverrides().customStruktur;
  if (Array.isArray(ov) && ov.length) return ov;
  return BASE_STRUKTUR;
};

const getKeuanganMap = () => {
  if (state.liveKeuangan && Object.keys(state.liveKeuangan).length) return state.liveKeuangan;
  const ov = getLocalOverrides().customKeuangan;
  if (ov && typeof ov === "object" && Object.keys(ov).length) return ov;
  return BASE_KEUANGAN;
};

const getDaruratContacts = () => {
  if (Array.isArray(state.liveKontakDarurat) && state.liveKontakDarurat.length) return state.liveKontakDarurat;
  const ov = getLocalOverrides().customDarurat;
  if (Array.isArray(ov) && ov.length) return ov;
  return BASE_DARURAT;
};

const getLayananList = () => {
  if (Array.isArray(state.liveLayanan) && state.liveLayanan.length) return state.liveLayanan;
  const ov = getLocalOverrides().customLayanan;
  if (Array.isArray(ov) && ov.length) return ov;
  return BASE_LAYANAN;
};

const getFormulirList = () => {
  const source = Array.isArray(state.liveFormulir)
    ? state.liveFormulir
    : Array.isArray(getLocalOverrides().customFormulir)
      ? getLocalOverrides().customFormulir
      : BASE_FORMULIR;
  return source.filter((f) => f && f.aktif !== false);
};

const getOnlineList = () => {
  const source = Array.isArray(state.liveOnline)
    ? state.liveOnline
    : Array.isArray(getLocalOverrides().customOnline)
      ? getLocalOverrides().customOnline
      : BASE_ONLINE;
  return source.filter((o) => o && o.aktif !== false);
};

const getBillboardList = () => {
  const source = Array.isArray(state.liveBillboard)
    ? state.liveBillboard
    : Array.isArray(getLocalOverrides().customBillboard)
      ? getLocalOverrides().customBillboard
      : BASE_BILLBOARD;
  return source
    .filter((b) => b && b.aktif !== false)
    .sort((a, b) => (Number(a.urutan) || 0) - (Number(b.urutan) || 0) || (b.updatedAt || b.tanggal || 0) - (a.updatedAt || a.tanggal || 0));
};

const getAllBerita = () =>
  [...state.liveBerita, ...BASE_BERITA].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      (Number(b.tanggal || b.createdAt) || 0) - (Number(a.tanggal || a.createdAt) || 0)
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

const attachFirestoreListeners = () => {
  if (!state.db) return;
  clearFirestoreListeners();
  state.deniedCollections = [];

  const onCoreErr = (label) => (err) => {
    console.warn(`SIDURU listener (${label}):`, err?.code || err?.message);
    if (err?.code === "permission-denied") {
      if (!state.deniedCollections.includes(label)) state.deniedCollections.push(label);
      state.connectionError = `Akses ditolak pada koleksi: ${state.deniedCollections.join(", ")}.`;
      setConnectionBadge("error", "Cek Rules Firestore");
    }
  };

  const onOptErr = (label) => (err) => {
    console.warn(`SIDURU listener opsional (${label}):`, err?.code || err?.message);
  };

  // --- Koleksi inti ---
  if (FIRESTORE_COLLECTIONS.laporan) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.laporan),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
          state.liveLaporan = rows;
          updateHeroStats();
          renderHomePreview();
          renderLaporan();
          tryResolvePendingDeepLink();
        },
        onCoreErr("laporan")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.lapak) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.lapak),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
          state.liveLapak = rows;
          updateHeroStats();
          renderLapak();
          tryResolvePendingDeepLink();
        },
        onCoreErr("lapak")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.berita) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.berita),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort(
            (a, b) =>
              Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
              (Number(b.tanggal || b.createdAt) || 0) - (Number(a.tanggal || a.createdAt) || 0)
          );
          state.liveBerita = rows;
          renderHomePreview();
          renderBerita();
          tryResolvePendingDeepLink();
        },
        onCoreErr("berita")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.darurat) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.darurat),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          rows.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
          state.liveDarurat = rows;
          renderDaruratLog();
        },
        onCoreErr("darurat")
      )
    );
  }

  // --- Koleksi opsional (fitur baru dikelola Panel Admin) ---
  if (FIRESTORE_COLLECTIONS.billboard) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.billboard),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          state.liveBillboard = rows.length ? rows : null;
          renderBillboard();
        },
        onOptErr("billboard")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.formulir) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.formulir),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          state.liveFormulir = rows.length ? rows : null;
          renderFormulir();
        },
        onOptErr("formulir")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.online) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.online),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          state.liveOnline = rows.length ? rows : null;
          renderLayananOnline();
        },
        onOptErr("online")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.layanan) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.layanan),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          state.liveLayanan = rows.length ? rows : null;
          renderLayanan();
        },
        onOptErr("layanan")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.struktur) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.struktur),
        (snap) => {
          const rows = [];
          snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
          state.liveStruktur = rows.length ? rows : null;
          renderStruktur();
        },
        onOptErr("struktur")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.keuangan) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.keuangan),
        (snap) => {
          state.liveKeuangan = parseKeuanganSnapshot(snap);
          renderKeuangan();
        },
        onOptErr("keuangan")
      )
    );
  }

  if (FIRESTORE_COLLECTIONS.pengaturan) {
    state.unsubs.push(
      onSnapshot(
        collection(state.db, FIRESTORE_COLLECTIONS.pengaturan),
        (snap) => {
          let found = null;
          snap.forEach((d) => {
            if (!found || d.id === "utama" || d.id === "identitas") {
              found = d.data() || null;
            }
          });
          if (found) {
            state.livePengaturan = found;
            applyIdentitasDesa();
          }
        },
        onOptErr("pengaturan")
      )
    );
  }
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

  wrap.classList.remove("hidden");
  if (state.billboardIndex >= list.length) state.billboardIndex = 0;
  const item = list[state.billboardIndex];
  const photos = getItemPhotos(item);
  const hasPhoto = photos.length > 0;
  const badge = item.badge || item.kategori || "Informasi Resmi";
  const ctaUrl = isSafeExternalUrl(item.linkUrl || item.ctaUrl || "") ? (item.linkUrl || item.ctaUrl) : "";
  const ctaLabel = item.linkLabel || item.ctaLabel || "Selengkapnya";
  const multi = list.length > 1;

  wrap.innerHTML = `
    <article class="billboard-surface rounded-3xl border border-emerald-200/80 shadow-card overflow-hidden relative">
      <div class="grid grid-cols-1 ${hasPhoto ? "lg:grid-cols-12" : ""} items-stretch">
        ${
          hasPhoto
            ? `<div class="lg:col-span-5 relative aspect-[16/10] lg:aspect-auto lg:min-h-[260px] bg-desa-900 overflow-hidden cursor-pointer group"
                    onclick="siduruApp.openBillboardImage('${jsAttr(photos[0])}', '${jsAttr(item.judul || badge)}')">
                 <img src="${escapeHtml(photos[0])}" alt="${escapeHtml(item.judul || badge)}"
                      class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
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
                item.tanggal || item.updatedAt
                  ? `<span class="text-[11px] font-semibold text-slate-500"><i class="fa-regular fa-calendar mr-1"></i>${formatTanggalPendek(item.tanggal || item.updatedAt)}</span>`
                  : ""
              }
            </div>
            <h2 class="text-xl sm:text-2xl font-black text-desa-950 leading-snug">${escapeHtml(item.judul || "Informasi Pemerintah Desa")}</h2>
            ${
              item.subjudul
                ? `<p class="text-xs sm:text-sm font-bold text-desa-700">${escapeHtml(item.subjudul)}</p>`
                : ""
            }
            ${
              item.isi
                ? `<p class="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line line-clamp-4">${escapeHtml(item.isi)}</p>`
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
                       ${escapeHtml(item.penulis || getIdentitas().namaPemdes)}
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
  const hasFoto = isSafeImageSrc(m?.foto);
  return `
    <div class="${sizeClass} rounded-2xl shrink-0 overflow-hidden shadow-sm flex items-center justify-center text-white font-black ${textClass}"
         style="background: linear-gradient(135deg, ${escapeHtml(c1)}, ${escapeHtml(c2)});">
      ${
        hasFoto
          ? `<img src="${escapeHtml(m.foto)}" alt="${escapeHtml(m.nama)}" class="w-full h-full foto-pegawai-cover" />`
          : escapeHtml(getInitials(m?.nama || "DS"))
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

      hBox.innerHTML = `
        <div class="text-center mb-5">
          <h2 class="font-extrabold text-sm sm:text-base text-slate-900">Bagan Pimpinan Pemerintah ${escapeHtml(idInfo.namaDesa)}</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">Geser ke samping pada layar kecil untuk melihat seluruh bagan.</p>
        </div>
        <div class="min-w-[660px] flex flex-col items-center pb-2">
          ${kades ? miniNode(kades, "kades") : ""}
          ${kades && (sekdes || stafs.length) ? '<div class="org-line-v h-6"></div>' : ""}
          ${sekdes ? miniNode(sekdes, "sekdes") : ""}
          ${sekdes && stafs.length ? '<div class="org-line-v h-6"></div>' : ""}
          ${stafRowHtml}
        </div>`;
    }
  }

  // Direktori Kartu Perangkat & Kader (uniform height + semantic top stripe)
  const grid = document.getElementById("gridStruktur");
  if (!grid) return;
  const q = (document.getElementById("searchStruktur")?.value || "").trim().toLowerCase();
  const list = strukturList.filter((m) => {
    const mKat = state.filterStruktur === "Semua" || m.kategori === state.filterStruktur;
    const mQ =
      !q ||
      [m.nama, m.jabatan, m.wilayah, m.tugas, m.kategori].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mKat && mQ;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-200">
      <i class="fa-solid fa-users-slash text-3xl text-slate-300 mb-2 block"></i>
      Tidak ada perangkat desa atau kader yang cocok dengan pencarian.
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((m) => {
      const accent = getStrukturAccent(m.kategori);
      const hasWa = String(m.wa || "").replace(/\D/g, "").length >= 6;
      const waMsg = `Assalamu'alaikum ${m.nama} (${m.jabatan}), saya warga ${idInfo.namaDesa} menghubungi melalui SIDURU.`;
      return `
        <article class="card-hover h-full bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col">
          <div class="h-1.5 ${accent.bar}"></div>
          <div class="p-5 flex-1 flex flex-col gap-3.5">
            <div class="flex items-center justify-between gap-2">
              <span class="inline-block px-2.5 py-0.5 rounded-full border ${accent.pill} text-[10px] font-bold truncate max-w-full">${escapeHtml(m.kategori)}</span>
            </div>

            <div class="flex items-center gap-3.5">
              ${renderStrukturAvatar(m, "w-14 h-14 ring-2 ring-slate-100", "text-base")}
              <div class="min-w-0 flex-1">
                <h3 class="font-extrabold text-sm text-slate-900 leading-snug line-clamp-2">${escapeHtml(m.nama)}</h3>
                <p class="text-xs font-semibold text-desa-700 mt-0.5 line-clamp-2">${escapeHtml(m.jabatan)}</p>
              </div>
            </div>

            <div class="space-y-2 flex-1 flex flex-col">
              ${
                m.wilayah
                  ? `<p class="inline-flex items-start gap-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5">
                       <i class="fa-solid fa-location-dot text-desa-600 mt-0.5 shrink-0"></i>
                       <span class="line-clamp-2">${escapeHtml(m.wilayah)}</span>
                     </p>`
                  : ""
              }
              ${
                m.tugas
                  ? `<p class="text-[11px] sm:text-xs text-slate-500 leading-relaxed line-clamp-3">${escapeHtml(m.tugas)}</p>`
                  : ""
              }
            </div>
          </div>

          <div class="px-5 py-3 bg-slate-50/80 border-t border-slate-100 mt-auto">
            ${
              hasWa
                ? `<div class="flex items-center gap-2">
                     <a href="${makeWaUrl(m.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                        class="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                       <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
                     </a>
                     <a href="tel:${escapeHtml(String(m.wa).replace(/\D/g, ""))}"
                        class="w-9 h-9 rounded-xl bg-white hover:bg-slate-200 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition" title="Telepon Langsung">
                       <i class="fa-solid fa-phone text-xs"></i>
                     </a>
                   </div>`
                : `<p class="text-[11px] text-slate-400 text-center py-1 font-medium">Kontak belum dicantumkan</p>`
            }
          </div>
        </article>`;
    })
    .join("");
};

// --- H.5 BERITA & PENGUMUMAN DESA (MULTI-FOTO & SHARE) ---
const renderBerita = () => {
  const fBox = document.getElementById("filterBerita");
  if (fBox) {
    fBox.innerHTML = KATEGORI_BERITA.map((k) => {
      const active = state.filterBerita === k;
      return `
        <button type="button" onclick="siduruApp.setFilterBerita('${jsAttr(k)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-sky-700 text-white border-sky-700 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-sky-50"
                }">
          ${escapeHtml(k)}
        </button>`;
    }).join("");
  }

  const grid = document.getElementById("gridBerita");
  if (!grid) return;
  const q = (document.getElementById("searchBerita")?.value || "").trim().toLowerCase();
  const list = getAllBerita().filter((b) => {
    const mKat = state.filterBerita === "Semua" || b.kategori === state.filterBerita;
    const mQ =
      !q ||
      [b.judul, b.isi, b.penulis, b.kategori].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mKat && mQ;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-200">
      <i class="fa-regular fa-newspaper text-3xl text-slate-300 mb-2 block"></i>
      Belum ada berita atau pengumuman yang cocok.
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((b) => {
      const photos = getItemPhotos(b);
      const hasFoto = photos.length > 0;
      const author = b.penulis || getIdentitas().namaPemdes;
      return `
        <article class="card-hover group h-full bg-white rounded-3xl overflow-hidden border ${
          b.pinned ? "border-padi-400 shadow-card" : "border-slate-200/80 shadow-soft"
        } flex flex-col">
          ${b.pinned ? '<div class="h-1 bg-gradient-to-r from-padi-500 via-amber-400 to-padi-500"></div>' : ""}
          <div class="relative aspect-[16/10] bg-gradient-to-br from-desa-900 via-desa-800 to-sky-800 text-white overflow-hidden cursor-pointer shrink-0"
               onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')">
            ${
              hasFoto
                ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(b.judul)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                   <div class="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-black/25"></div>`
                : `<div class="absolute inset-0 flex flex-col items-center justify-center opacity-90">
                     <div class="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-2xl">
                       <i class="fa-solid ${b.pinned ? "fa-thumbtack text-padi-400" : "fa-newspaper"}"></i>
                     </div>
                   </div>`
            }
            <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2.5 py-0.5 rounded-full bg-slate-900/60 backdrop-blur-sm border border-white/15 text-[10px] font-bold uppercase tracking-wider text-white">${escapeHtml(b.kategori || "Info")}</span>
                ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-400 text-desa-950 text-[10px] font-black shadow-sm"><i class="fa-solid fa-thumbtack mr-0.5"></i>PENTING</span>' : ""}
              </div>
            </div>
            <div class="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-white/95">
              <span><i class="fa-regular fa-clock mr-1"></i>${formatTanggalPendek(b.tanggal || b.createdAt)}</span>
              ${
                photos.length > 1
                  ? `<span class="px-2 py-0.5 rounded-full bg-slate-900/70 backdrop-blur-sm text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length} Foto</span>`
                  : ""
              }
            </div>
          </div>

          <div class="p-5 flex-1 flex flex-col gap-2">
            <h3 onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
                class="cursor-pointer font-extrabold text-sm sm:text-base text-slate-900 group-hover:text-desa-800 transition line-clamp-2 leading-snug">
              ${escapeHtml(b.judul)}
            </h3>
            <p class="text-xs sm:text-[13px] text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(b.isi)}</p>
          </div>

          <div class="px-5 py-3 bg-slate-50/80 border-t border-slate-100 mt-auto flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-6 h-6 rounded-full bg-desa-100 text-desa-800 text-[10px] font-black flex items-center justify-center shrink-0">${escapeHtml(getInitials(author))}</span>
              <span class="text-[11px] font-semibold text-slate-600 truncate">${escapeHtml(author)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="siduruApp.openQuickShare('berita', '${jsAttr(b.id)}')" title="Bagikan Berita"
                      class="w-8 h-8 rounded-xl bg-white hover:bg-desa-50 border border-slate-200 text-slate-600 hover:text-desa-800 flex items-center justify-center transition">
                <i class="fa-solid fa-share-nodes text-xs"></i>
              </button>
              <button type="button" onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
                      class="px-3.5 py-1.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold inline-flex items-center gap-1 transition">
                Baca <i class="fa-solid fa-arrow-right text-[10px]"></i>
              </button>
            </div>
          </div>
        </article>`;
    })
    .join("");
};

const openDetailBerita = (id) => {
  const b = getAllBerita().find((x) => x.id === id);
  if (!b) return;
  const photos = getItemPhotos(b);
  const author = b.penulis || getIdentitas().namaPemdes;
  const box = document.getElementById("detailBeritaContent");
  if (!box) return;

  box.innerHTML = `
    <div class="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold">${escapeHtml(b.kategori || "Info")}</span>
        ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 text-[10px] font-black">PENTING</span>' : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      ${buildGalleryHtml(photos, b.judul, b.judul)}
      <div class="space-y-2">
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(b.judul)}</h2>
        <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
          <span><i class="fa-solid fa-user-pen text-desa-700 mr-1"></i>${escapeHtml(author)}</span>
          <span><i class="fa-regular fa-clock text-desa-700 mr-1"></i>${formatTanggal(b.tanggal || b.createdAt)}</span>
        </div>
      </div>
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">${escapeHtml(b.isi)}</div>
      ${buildShareBarHtml("berita", b.id, b.judul, b.isi)}
      <div class="flex justify-end">
        <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')"
                class="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition">
          Tutup
        </button>
      </div>
    </div>`;
  openModal("modalDetailBerita");
};

// --- H.6 DATA KEUANGAN DESA (APBDES) + KPI + GRAFIK D3.JS ---
const getSelectedTahunKeuangan = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  const years = Object.keys(getKeuanganMap()).sort((a, b) => Number(b) - Number(a));
  if (sel && years.includes(sel.value)) return sel.value;
  return years[0] || "";
};

const showD3Tooltip = (event, html) => {
  const tip = document.getElementById("d3Tooltip");
  if (!tip) return;
  tip.innerHTML = html;
  tip.style.opacity = "1";
  tip.style.pointerEvents = "none";
  const x = Math.min(window.innerWidth - 240, Math.max(12, (event.clientX || 0) + 14));
  const y = Math.min(window.innerHeight - 100, Math.max(12, (event.clientY || 0) + 14));
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
};

const hideD3Tooltip = () => {
  const tip = document.getElementById("d3Tooltip");
  if (tip) tip.style.opacity = "0";
};

const renderDonutBelanja = (belanjaItems = []) => {
  const container = document.getElementById("chartDonutBelanja");
  const legend = document.getElementById("legendDonutBelanja");
  if (!container || !legend) return;

  const grouped = new Map();
  belanjaItems.forEach((it) => {
    const key = it.bidang || "Lainnya";
    grouped.set(key, (grouped.get(key) || 0) + (Number(it.pagu) || 0));
  });
  const data = Array.from(grouped.entries())
    .map(([label, value]) => ({ label, value }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = data.reduce((s, d) => s + d.value, 0);
  if (!data.length || total <= 0) {
    container.innerHTML = `<p class="text-xs text-slate-400">Belum ada data belanja untuk ditampilkan.</p>`;
    legend.innerHTML = "";
    return;
  }

  if (typeof window.d3 === "undefined") {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center">Grafik membutuhkan koneksi CDN D3.js.</p>`;
  } else {
    container.innerHTML = "";
    const d3 = window.d3;
    const size = 240;
    const radius = size / 2;
    const inner = radius * 0.58;

    const svg = d3
      .select(container)
      .append("svg")
      .attr("viewBox", `0 0 ${size} ${size}`)
      .attr("class", "w-full max-w-[240px] h-auto overflow-visible");

    const g = svg.append("g").attr("transform", `translate(${radius}, ${radius})`);
    const pie = d3.pie().sort(null).value((d) => d.value);
    const arc = d3.arc().innerRadius(inner).outerRadius(radius - 6).cornerRadius(4).padAngle(0.02);
    const arcHover = d3.arc().innerRadius(inner).outerRadius(radius).cornerRadius(4).padAngle(0.02);

    g.selectAll("path")
      .data(pie(data))
      .enter()
      .append("path")
      .attr("d", arc)
      .attr("fill", (_, i) => DONUT_COLORS[i % DONUT_COLORS.length])
      .style("cursor", "pointer")
      .on("mouseenter", function (event, d) {
        d3.select(this).transition().duration(140).attr("d", arcHover);
        const pct = ((d.data.value / total) * 100).toFixed(1).replace(".", ",");
        showD3Tooltip(event, `<p class="font-bold text-padi-400">${escapeHtml(d.data.label)}</p><p class="mt-0.5">${formatRupiah(d.data.value)} (${pct}%)</p>`);
      })
      .on("mousemove", function (event, d) {
        const pct = ((d.data.value / total) * 100).toFixed(1).replace(".", ",");
        showD3Tooltip(event, `<p class="font-bold text-padi-400">${escapeHtml(d.data.label)}</p><p class="mt-0.5">${formatRupiah(d.data.value)} (${pct}%)</p>`);
      })
      .on("mouseleave", function () {
        d3.select(this).transition().duration(140).attr("d", arc);
        hideD3Tooltip();
      });

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -5)
      .attr("class", "fill-slate-400 text-[10px] font-bold")
      .text("TOTAL BELANJA");

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 15)
      .attr("class", "fill-slate-900 text-[14px] font-black")
      .text(formatRupiahSingkat(total));
  }

  legend.innerHTML = data
    .map((d, i) => {
      const pct = ((d.value / total) * 100).toFixed(1).replace(".", ",");
      const color = DONUT_COLORS[i % DONUT_COLORS.length];
      return `
        <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-3 h-3 rounded-full shrink-0" style="background:${color}"></span>
            <span class="truncate font-semibold text-slate-700">${escapeHtml(d.label)}</span>
          </div>
          <span class="shrink-0 font-bold text-slate-900 tabular-nums">${pct}%</span>
        </div>`;
    })
    .join("");
};

const renderBarPendapatan = (pendapatanItems = []) => {
  const container = document.getElementById("chartBarPendapatan");
  if (!container) return;

  const grouped = new Map();
  pendapatanItems.forEach((it) => {
    const key = it.bidang || it.uraian || "Lainnya";
    const cur = grouped.get(key) || { label: key, pagu: 0, realisasi: 0 };
    cur.pagu += Number(it.pagu) || 0;
    cur.realisasi += Number(it.realisasi) || 0;
    grouped.set(key, cur);
  });
  const data = Array.from(grouped.values()).filter((d) => d.pagu > 0 || d.realisasi > 0);

  if (!data.length) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-10">Belum ada data pendapatan untuk ditampilkan.</p>`;
    return;
  }

  if (typeof window.d3 === "undefined") {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-10">Grafik membutuhkan koneksi CDN D3.js.</p>`;
    return;
  }

  container.innerHTML = "";
  const d3 = window.d3;
  const wrapWidth = Math.max(320, Math.min(680, container.clientWidth || 540));
  const margin = { top: 28, right: 16, bottom: 72, left: 60 };
  const width = wrapWidth - margin.left - margin.right;
  const height = 270 - margin.top - margin.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${wrapWidth} 270`)
    .attr("class", "w-full h-auto");

  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 12)`);
  leg.append("rect").attr("width", 10).attr("height", 10).attr("rx", 3).attr("fill", "#cbd5e1");
  leg.append("text").attr("x", 15).attr("y", 9).attr("class", "fill-slate-600 text-[10px] font-bold").text("Pagu Anggaran");
  leg.append("rect").attr("x", 105).attr("width", 10).attr("height", 10).attr("rx", 3).attr("fill", "#059669");
  leg.append("text").attr("x", 120).attr("y", 9).attr("class", "fill-slate-600 text-[10px] font-bold").text("Realisasi");

  const g = svg.append("g").attr("transform", `translate(${margin.left}, ${margin.top})`);
  const x0 = d3.scaleBand().domain(data.map((d) => d.label)).range([0, width]).paddingInner(0.24);
  const x1 = d3.scaleBand().domain(["pagu", "realisasi"]).range([0, x0.bandwidth()]).padding(0.08);
  const maxVal = d3.max(data, (d) => Math.max(d.pagu, d.realisasi)) || 1;
  const y = d3.scaleLinear().domain([0, maxVal * 1.12]).nice(4).range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(4).tickSize(-width).tickFormat(""))
    .selectAll("line")
    .attr("stroke", "#e2e8f0")
    .attr("stroke-dasharray", "3 3");
  g.select(".domain").remove();

  g.append("g")
    .call(
      d3.axisLeft(y).ticks(4).tickFormat((v) => {
        if (v >= 1e9) return `${(v / 1e9).toFixed(1).replace(".", ",")}M`;
        if (v >= 1e6) return `${Math.round(v / 1e6)}Jt`;
        if (v >= 1e3) return `${Math.round(v / 1e3)}Rb`;
        return v;
      })
    )
    .selectAll("text")
    .attr("class", "fill-slate-500 text-[10px] font-semibold");

  const shorten = (s) => (s.length > 14 ? s.slice(0, 13) + "…" : s);
  g.append("g")
    .attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x0).tickFormat(shorten))
    .selectAll("text")
    .attr("transform", "rotate(-24)")
    .style("text-anchor", "end")
    .attr("class", "fill-slate-600 text-[10px] font-semibold");

  const groups = g
    .selectAll(".bar-group")
    .data(data)
    .enter()
    .append("g")
    .attr("transform", (d) => `translate(${x0(d.label)}, 0)`);

  ["pagu", "realisasi"].forEach((key) => {
    groups
      .append("rect")
      .attr("x", x1(key))
      .attr("y", (d) => y(d[key]))
      .attr("width", x1.bandwidth())
      .attr("height", (d) => Math.max(0, height - y(d[key])))
      .attr("rx", 4)
      .attr("fill", key === "pagu" ? "#cbd5e1" : "#059669")
      .style("cursor", "pointer")
      .on("mouseenter", (event, d) => {
        const pct = d.pagu > 0 ? Math.round((d.realisasi / d.pagu) * 100) : 0;
        showD3Tooltip(event, `<p class="font-bold text-padi-400">${escapeHtml(d.label)}</p><p class="mt-0.5">Pagu: ${formatRupiah(d.pagu)}</p><p>Realisasi: ${formatRupiah(d.realisasi)} (${pct}%)</p>`);
      })
      .on("mousemove", (event, d) => {
        const pct = d.pagu > 0 ? Math.round((d.realisasi / d.pagu) * 100) : 0;
        showD3Tooltip(event, `<p class="font-bold text-padi-400">${escapeHtml(d.label)}</p><p class="mt-0.5">Pagu: ${formatRupiah(d.pagu)}</p><p>Realisasi: ${formatRupiah(d.realisasi)} (${pct}%)</p>`);
      })
      .on("mouseleave", hideD3Tooltip);
  });
};

const renderTabelKeuangan = () => {
  const tbody = document.getElementById("tbodyKeuangan");
  if (!tbody) return;
  const year = getSelectedTahunKeuangan();
  const keuangan = getKeuanganMap();
  const items = Array.isArray(keuangan[year]) ? keuangan[year] : [];
  const tipe = document.getElementById("filterTipeKeuangan")?.value || "Semua";
  const q = (document.getElementById("searchKeuangan")?.value || "").trim().toLowerCase();

  const list = items.filter((it) => {
    const mT = tipe === "Semua" || it.tipe === tipe;
    const mQ =
      !q ||
      [it.kode, it.tipe, it.bidang, it.uraian].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mT && mQ;
  });

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-500">Tidak ada rincian anggaran yang cocok dengan pencarian.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((it) => {
      const pagu = Number(it.pagu) || 0;
      const real = Number(it.realisasi) || 0;
      const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;
      const isPend = it.tipe === "Pendapatan";
      return `
        <tr class="hover:bg-slate-50/90 transition">
          <td class="py-3.5 px-4 font-mono font-bold text-slate-700 text-xs">${escapeHtml(it.kode)}</td>
          <td class="py-3.5 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              isPend ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"
            }">${escapeHtml(it.tipe)}</span>
            <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(it.bidang)}</p>
          </td>
          <td class="py-3.5 px-4 font-medium text-slate-800 text-xs sm:text-sm">${escapeHtml(it.uraian)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 text-xs tabular-nums">${formatRupiah(pagu)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-bold text-desa-800 text-xs tabular-nums">${formatRupiah(real)}</td>
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-1.5">
              <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${pct >= 90 ? "bg-emerald-600" : pct >= 60 ? "bg-amber-500" : "bg-sky-500"} rounded-full" style="width:${Math.min(100, pct)}%"></div>
              </div>
              <span class="text-xs font-bold text-slate-700 w-9 text-right tabular-nums">${pct}%</span>
            </div>
          </td>
        </tr>`;
    })
    .join("");
};

const renderKeuangan = () => {
  syncTahunSelect();
  const kpi = document.getElementById("kpiKeuangan");
  const year = getSelectedTahunKeuangan();
  const keuangan = getKeuanganMap();
  const items = Array.isArray(keuangan[year]) ? keuangan[year] : [];

  const pendapatan = items.filter((x) => x.tipe === "Pendapatan");
  const belanja = items.filter((x) => x.tipe === "Belanja");

  const pendPagu = pendapatan.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const pendReal = pendapatan.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const pendPct = pendPagu > 0 ? Math.round((pendReal / pendPagu) * 100) : 0;
  const belPagu = belanja.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = belanja.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;
  const silpa = pendReal - belReal;

  if (kpi) {
    kpi.innerHTML = `
      <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col h-full">
        <div class="h-1.5 bg-emerald-600"></div>
        <div class="p-5 flex-1 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <span class="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-base shrink-0">
              <i class="fa-solid fa-wallet"></i>
            </span>
            <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold tabular-nums">${pendPct}% masuk</span>
          </div>
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pendapatan ${escapeHtml(year)}</p>
            <p class="text-2xl font-black text-desa-950 mt-0.5 tabular-nums">${formatRupiahSingkat(pendPagu)}</p>
          </div>
          <div class="space-y-1.5">
            <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full bg-emerald-500 rounded-full transition-all" style="width:${Math.min(100, pendPct)}%"></div>
            </div>
            <p class="text-[11px] text-emerald-700 font-semibold tabular-nums">Realisasi: ${formatRupiah(pendReal)}</p>
          </div>
        </div>
      </article>

      <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col h-full">
        <div class="h-1.5 bg-amber-500"></div>
        <div class="p-5 flex-1 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <span class="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-base shrink-0">
              <i class="fa-solid fa-coins"></i>
            </span>
            <span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold tabular-nums">${belPct}% serap</span>
          </div>
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Belanja ${escapeHtml(year)}</p>
            <p class="text-2xl font-black text-amber-700 mt-0.5 tabular-nums">${formatRupiahSingkat(belPagu)}</p>
          </div>
          <div class="space-y-1.5">
            <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full bg-amber-500 rounded-full transition-all" style="width:${Math.min(100, belPct)}%"></div>
            </div>
            <p class="text-[11px] text-slate-600 font-semibold tabular-nums">Realisasi: ${formatRupiah(belReal)}</p>
          </div>
        </div>
      </article>

      <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col h-full">
        <div class="h-1.5 bg-teal-600"></div>
        <div class="p-5 flex-1 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <span class="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center text-base shrink-0">
              <i class="fa-solid fa-chart-line"></i>
            </span>
            <span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">Capaian</span>
          </div>
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Realisasi Belanja</p>
            <p class="text-2xl font-black text-teal-800 mt-0.5 tabular-nums">${belPct}%</p>
          </div>
          <div class="space-y-1.5">
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full transition-all" style="width:${Math.min(100, belPct)}%"></div>
            </div>
            <p class="text-[11px] text-slate-500 font-medium">${belanja.length} pos kegiatan belanja</p>
          </div>
        </div>
      </article>

      <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col h-full">
        <div class="h-1.5 ${silpa >= 0 ? "bg-sky-600" : "bg-red-500"}"></div>
        <div class="p-5 flex-1 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <span class="w-10 h-10 rounded-2xl ${silpa >= 0 ? "bg-sky-50 text-sky-700" : "bg-red-50 text-red-600"} flex items-center justify-center text-base shrink-0">
              <i class="fa-solid fa-scale-balanced"></i>
            </span>
            <span class="px-2 py-0.5 rounded-full border text-[10px] font-bold ${
              silpa > 0
                ? "bg-sky-50 text-sky-700 border-sky-200"
                : silpa === 0
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-red-50 text-red-700 border-red-200"
            }">${silpa > 0 ? "Surplus" : silpa === 0 ? "Berimbang" : "Defisit"}</span>
          </div>
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sisa / SILPA</p>
            <p class="text-2xl font-black ${silpa >= 0 ? "text-sky-800" : "text-red-600"} mt-0.5 tabular-nums">${formatRupiahSingkat(silpa)}</p>
          </div>
          <p class="text-[11px] text-slate-500 font-medium">Total ${items.length} kode rekening terdaftar</p>
        </div>
      </article>`;
  }

  renderDonutBelanja(belanja);
  renderBarPendapatan(pendapatan);
  renderTabelKeuangan();
  updateHeroStats();
};

const exportKeuanganCSV = () => {
  const year = getSelectedTahunKeuangan();
  const keuangan = getKeuanganMap();
  const items = Array.isArray(keuangan[year]) ? keuangan[year] : [];
  if (!items.length) {
    showToast("Tidak ada data APBDes untuk diunduh.", "info");
    return;
  }
  const lines = [
    ["Tahun", "Kode Rek", "Jenis", "Bidang", "Uraian", "Anggaran (Rp)", "Realisasi (Rp)", "Capaian (%)"]
      .map(csvCell)
      .join(",")
  ];
  items.forEach((it) => {
    const pagu = Number(it.pagu) || 0;
    const real = Number(it.realisasi) || 0;
    const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;
    lines.push([year, it.kode, it.tipe, it.bidang, it.uraian, pagu, real, `${pct}%`].map(csvCell).join(","));
  });
  downloadFile(
    `APBDes-${getIdentitas().namaDesa.replace(/\s+/g, "-")}-${year}.csv`,
    "\uFEFF" + lines.join("\n"),
    "text/csv;charset=utf-8;"
  );
  showToast(`Rekap APBDes ${year} (CSV) berhasil diunduh.`, "success");
};

// --- H.7 ALUR KEPERLUAN WARGA & UNDUH FORMULIR (FITUR B) ---
const renderLayanan = () => {
  const menuBox = document.getElementById("listLayananMenu");
  const detailBox = document.getElementById("detailLayananBox");
  if (!menuBox || !detailBox) return;

  const list = getLayananList();
  if (!list.length) {
    menuBox.innerHTML = `<div class="p-5 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500">Daftar layanan belum tersedia.</div>`;
    detailBox.innerHTML = "";
    return;
  }

  let active = list.find((x) => x.id === state.activeLayananId) || list[0];
  state.activeLayananId = active.id;

  menuBox.innerHTML = list
    .map((l) => {
      const title = l.judul || l.nama || l.id;
      const isActive = l.id === active.id;
      const icon = l.icon || "fa-file-lines";
      const sub = l.sub || l.estimasi || "";
      const sArr = readArrayProp(l, ["syarat", "persyaratan", "dokumen", "berkas"]);
      const cmap = state.checklistState[l.id] || {};
      const cDone = sArr.reduce((s, _, i) => s + (cmap[i] ? 1 : 0), 0);

      return `
        <button type="button" onclick="siduruApp.selectLayanan('${jsAttr(l.id)}')"
                class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3.5 ${
                  isActive
                    ? "bg-gradient-to-r from-desa-900 to-desa-700 text-white border-desa-800 shadow-md"
                    : "bg-white text-slate-800 border-slate-200/80 hover:bg-desa-50/70 hover:border-desa-300/70"
                }">
          <span class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-base ${
            isActive ? "bg-white/20 text-padi-400" : "bg-indigo-50 text-indigo-700"
          }">
            <i class="fa-solid ${escapeHtml(icon)}"></i>
          </span>
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="font-extrabold text-sm leading-snug line-clamp-1">${escapeHtml(title)}</p>
            ${sub ? `<p class="text-[11px] ${isActive ? "text-desa-100" : "text-slate-500"} line-clamp-1">${escapeHtml(sub)}</p>` : ""}
            ${
              cDone > 0
                ? `<span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black ${
                    isActive ? "bg-padi-400 text-desa-950" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }">${cDone}/${sArr.length} berkas siap</span>`
                : ""
            }
          </div>
          <i class="fa-solid fa-chevron-right text-xs ${isActive ? "text-padi-400" : "text-slate-300"} shrink-0"></i>
        </button>`;
    })
    .join("");

  const title = active.judul || active.nama || "Layanan Desa";
  const desc = active.sub || active.deskripsi || active.keterangan || "";
  const estimasi = active.estimasi || active.waktu || "1 Hari Kerja";
  const biaya = active.biaya || "GRATIS (Rp 0)";
  const pic = active.petugas || active.pj || "Kasi Pelayanan / Kantor Desa";
  const picWa = String(active.wa || "").replace(/\D/g, "").length >= 6 ? active.wa : "";
  const syarat = readArrayProp(active, ["syarat", "persyaratan", "dokumen", "berkas"]);
  const alur = readArrayProp(active, ["alur", "langkah", "tahapan", "prosedur"]);
  const catatan = active.catatan || "";

  const checkedMap = state.checklistState[active.id] || {};
  const checkedCount = syarat.reduce((s, _, i) => s + (checkedMap[i] ? 1 : 0), 0);
  const progressPct = syarat.length ? Math.round((checkedCount / syarat.length) * 100) : 0;
  const waMsg = `Assalamu'alaikum ${pic}, saya warga ${getIdentitas().namaDesa} ingin bertanya mengenai pengurusan "${title}".`;

  detailBox.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div class="space-y-1.5">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
            <i class="fa-solid fa-clipboard-list"></i> Panduan Resmi Pengurusan
          </span>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(title)}</h2>
          ${desc ? `<p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(desc)}</p>` : ""}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-1 gap-2 shrink-0 sm:min-w-[170px]">
          <div class="px-3.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs">
            <p class="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Biaya</p>
            <p class="font-extrabold text-emerald-900 mt-0.5">${escapeHtml(biaya)}</p>
          </div>
          <div class="px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Estimasi</p>
            <p class="font-extrabold text-slate-800 mt-0.5">${escapeHtml(estimasi)}</p>
          </div>
        </div>
      </div>

      ${
        syarat.length
          ? `<div class="space-y-3">
               <div class="flex items-center justify-between gap-2 flex-wrap">
                 <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-list-check text-desa-700 mr-1.5"></i>Ceklis Berkas Persyaratan</h3>
                 <div class="flex items-center gap-2">
                   <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold tabular-nums">${checkedCount}/${syarat.length} siap</span>
                   ${
                     checkedCount > 0
                       ? `<button type="button" onclick="siduruApp.resetChecklist('${jsAttr(active.id)}')" class="text-[11px] font-bold text-red-600 hover:underline">Reset</button>`
                       : ""
                   }
                 </div>
               </div>
               <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                 <div class="h-full bg-emerald-600 rounded-full transition-all duration-300" style="width:${progressPct}%"></div>
               </div>
               <div class="space-y-2">
                 ${syarat
                   .map((s, i) => {
                     const checked = Boolean(checkedMap[i]);
                     const text = typeof s === "string" ? s : s?.teks || s?.nama || String(s);
                     return `
                       <label class="flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
                         checked
                           ? "bg-emerald-50 border-emerald-300/80 text-emerald-950"
                           : "bg-slate-50/70 border-slate-200/80 hover:bg-slate-100/80 text-slate-800"
                       }">
                         <input type="checkbox" ${checked ? "checked" : ""}
                                onchange="siduruApp.toggleChecklist('${jsAttr(active.id)}', ${i})"
                                class="mt-0.5 w-4 h-4 rounded accent-emerald-600 shrink-0" />
                         <span class="text-xs sm:text-sm leading-relaxed ${checked ? "line-through opacity-75" : "font-medium"}">${escapeHtml(text)}</span>
                       </label>`;
                   })
                   .join("")}
               </div>
             </div>`
          : ""
      }

      ${
        alur.length
          ? `<div class="space-y-3">
               <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-route text-indigo-600 mr-1.5"></i>Alur Tahapan Pengurusan</h3>
               <ol class="relative space-y-3 before:content-[''] before:absolute before:left-[17px] before:top-4 before:bottom-4 before:w-[2px] before:bg-desa-100">
                 ${alur
                   .map((step, i) => {
                     const text = typeof step === "string" ? step : step?.teks || step?.deskripsi || step?.judul || String(step);
                     return `
                       <li class="relative flex items-start gap-3.5">
                         <span class="relative z-10 w-9 h-9 rounded-xl bg-desa-800 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm ring-4 ring-white">${i + 1}</span>
                         <div class="flex-1 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs sm:text-sm text-slate-700 leading-relaxed">${escapeHtml(text)}</div>
                       </li>`;
                   })
                   .join("")}
               </ol>
             </div>`
          : ""
      }

      <div class="rounded-2xl bg-desa-50 border border-desa-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="text-xs text-desa-950 space-y-0.5">
          <p class="font-extrabold flex items-center gap-1.5"><i class="fa-solid fa-user-tie text-desa-700"></i>Penanggung Jawab</p>
          <p class="font-semibold text-desa-800">${escapeHtml(pic)}</p>
          ${catatan ? `<p class="text-[11px] text-desa-700 italic mt-0.5">${escapeHtml(catatan)}</p>` : ""}
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          ${
            picWa
              ? `<a href="${makeWaUrl(picWa, waMsg)}" target="_blank" rel="noopener noreferrer"
                    class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
                   <i class="fa-brands fa-whatsapp text-sm"></i> Tanya Petugas
                 </a>`
              : ""
          }
          <button type="button" onclick="document.getElementById('sectionUnduhFormulir')?.scrollIntoView({ behavior: 'smooth' })"
                  class="px-4 py-2.5 rounded-xl bg-white hover:bg-desa-100 text-desa-900 border border-desa-300 text-xs font-bold inline-flex items-center gap-1.5 transition">
            <i class="fa-solid fa-file-arrow-down"></i> Formulir
          </button>
        </div>
      </div>
    </div>`;
};

const renderFormulir = () => {
  const grid = document.getElementById("gridFormulir");
  if (!grid) return;
  const q = (document.getElementById("searchFormulir")?.value || "").trim().toLowerCase();
  const list = getFormulirList().filter((f) => {
    return (
      !q ||
      [f.kode, f.nama, f.kategori, f.deskripsi, f.sumber].some((v) =>
        String(v || "").toLowerCase().includes(q)
      )
    );
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-slate-50 rounded-2xl p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200">
      <i class="fa-regular fa-folder-open text-2xl text-slate-300 mb-1.5 block"></i>
      Tidak ada formulir kependudukan yang cocok dengan pencarian.
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((f) => {
      const url = isSafeExternalUrl(f.url) ? f.url : "#";
      const isExternal = /^https?:\/\//i.test(url);
      return `
        <article class="card-hover h-full bg-slate-50/70 hover:bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between gap-4 transition">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2.5 py-1 rounded-xl bg-desa-900 text-padi-400 font-mono font-black text-xs tracking-wide shadow-sm">${escapeHtml(f.kode || "DOC")}</span>
              <span class="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-black uppercase">
                <i class="fa-solid fa-file-pdf mr-1"></i>${escapeHtml(f.format || "PDF")}
              </span>
            </div>
            <div class="space-y-1">
              ${f.kategori ? `<p class="text-[10px] font-bold uppercase tracking-wider text-desa-700">${escapeHtml(f.kategori)}</p>` : ""}
              <h3 class="font-extrabold text-sm text-slate-900 leading-snug">${escapeHtml(f.nama)}</h3>
              <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(f.deskripsi || "Formulir resmi pelayanan kependudukan.")}</p>
            </div>
          </div>

          <div class="space-y-2.5 pt-3 border-t border-slate-200/70 mt-auto">
            <p class="text-[11px] font-medium text-slate-500 truncate">
              <i class="fa-solid fa-building-columns text-slate-400 mr-1"></i>${escapeHtml(f.sumber || "Disdukcapil Karawang")}
            </p>
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" ${!isExternal ? "download" : ""}
               class="w-full py-2.5 px-4 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition">
              <i class="fa-solid ${isExternal ? "fa-arrow-up-right-from-square" : "fa-download"}"></i>
              <span>${isExternal ? "Buka & Unduh Formulir" : "Unduh Berkas"}</span>
            </a>
          </div>
        </article>`;
    })
    .join("");
};

// --- H.8 POS DARURAT (KARTU KONTAK + LOG PERMINTAAN) ---
const renderDaruratContacts = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (!grid) return;
  const list = getDaruratContacts();
  const idInfo = getIdentitas();

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200">Kontak pos darurat belum diatur.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((d) => {
      const accent = getDaruratAccent(d);
      const nama = d.nama || d.judul || "Pos Siaga";
      const badge = d.badge || d.siaga || d.jam || "SIAGA 24 JAM";
      const pj = d.pj || "";
      const desc = d.deskripsi || d.keterangan || "";
      const rawNumber = d.nomor || d.telepon || d.telp || d.phone || d.wa || "";
      const displayNumber = d.tampilNomor || rawNumber;
      const cleanTel = String(rawNumber).replace(/\D/g, "");
      const altTel = String(d.altTel || "").replace(/\D/g, "");
      const waTarget = d.wa || d.whatsapp || (d.isWA ? rawNumber : "");
      const hasWa = String(waTarget).replace(/\D/g, "").length >= 8;
      const icon = d.icon || "fa-phone-volume";
      const waMsg = `DARURAT: Halo ${nama}, saya warga ${idInfo.namaDesa} membutuhkan bantuan segera.`;

      return `
        <article class="card-hover h-full bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col">
          <div class="h-1.5 ${accent.bar}"></div>
          <div class="p-5 flex-1 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-2">
              <div class="w-12 h-12 rounded-2xl ${accent.iconBg} flex items-center justify-center text-xl shrink-0">
                <i class="fa-solid ${escapeHtml(icon)}"></i>
              </div>
              <span class="px-2.5 py-0.5 rounded-full border ${accent.badge} text-[10px] font-black uppercase tracking-wide text-right">${escapeHtml(badge)}</span>
            </div>

            <div class="space-y-1 flex-1">
              <h3 class="font-extrabold text-base text-slate-900 leading-snug">${escapeHtml(nama)}</h3>
              ${pj ? `<p class="text-[11px] font-semibold text-slate-500"><i class="fa-solid fa-user-shield mr-1 text-slate-400"></i>${escapeHtml(pj)}</p>` : ""}
              ${desc ? `<p class="text-xs text-slate-600 leading-relaxed pt-0.5">${escapeHtml(desc)}</p>` : ""}
            </div>

            ${
              displayNumber
                ? `<div class="rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                     <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Nomor</span>
                     <span class="font-mono text-sm sm:text-base font-black text-slate-900 tabular-nums">${escapeHtml(displayNumber)}</span>
                   </div>`
                : ""
            }
          </div>

          <div class="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 mt-auto flex flex-wrap items-center gap-2">
            ${
              cleanTel
                ? `<a href="tel:${escapeHtml(cleanTel)}"
                      class="flex-1 min-w-[110px] py-2.5 px-3 rounded-xl ${accent.telBtn} text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
                     <i class="fa-solid fa-phone"></i> Telepon
                   </a>`
                : ""
            }
            ${
              altTel
                ? `<a href="tel:${escapeHtml(altTel)}"
                      class="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-extrabold flex items-center justify-center gap-1 transition">
                     <i class="fa-solid fa-phone-volume text-[11px]"></i> ${escapeHtml(altTel)}
                   </a>`
                : ""
            }
            ${
              hasWa
                ? `<a href="${makeWaUrl(waTarget, waMsg)}" target="_blank" rel="noopener noreferrer"
                      class="flex-1 min-w-[110px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
                     <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
                   </a>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderDaruratLog = () => {
  const logBox = document.getElementById("listLogDarurat");
  if (!logBox) return;
  if (!state.liveDarurat.length) {
    logBox.innerHTML = `<div class="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
      <div class="w-12 h-12 mx-auto mb-2 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl">
        <i class="fa-solid fa-shield-heart"></i>
      </div>
      <p class="font-bold text-slate-700">Wilayah dalam kondisi kondusif</p>
      <p class="text-[11px] text-slate-400 mt-0.5">Belum ada permintaan bantuan darurat yang masuk.</p>
    </div>`;
    return;
  }

  logBox.innerHTML = state.liveDarurat
    .map((d) => {
      const st = d.status || "Menunggu Respon";
      const cls =
        st === "Selesai Ditangani"
          ? { badge: "bg-emerald-100 text-emerald-800 border-emerald-200", border: "border-l-emerald-500" }
          : st === "Armada Berangkat"
            ? { badge: "bg-amber-100 text-amber-800 border-amber-200", border: "border-l-amber-500" }
            : { badge: "bg-red-600 text-white border-red-600", border: "border-l-red-600" };
      return `
        <article class="p-4 rounded-2xl bg-white border border-slate-200/80 border-l-4 ${cls.border} shadow-sm space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cls.badge}">${escapeHtml(st)}</span>
            <span class="text-[10px] text-slate-400 font-medium">${formatTanggal(d.createdAt)}</span>
          </div>
          <p class="text-xs font-extrabold text-red-700">${escapeHtml(d.jenis)}</p>
          <p class="text-xs font-bold text-slate-900">
            <i class="fa-solid fa-user text-slate-400 mr-1"></i>${escapeHtml(d.nama)}
            <span class="text-slate-400 mx-1">•</span>
            <span class="text-slate-600 font-semibold">${escapeHtml(d.lokasi)}</span>
          </p>
          <p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(d.keterangan)}</p>
          ${
            d.catatanAdmin
              ? `<div class="rounded-xl bg-desa-50 border border-desa-200 px-3 py-2 text-[11px] text-desa-950 mt-1">
                   <strong class="text-desa-800"><i class="fa-solid fa-reply mr-1"></i>Catatan Pos:</strong> ${escapeHtml(d.catatanAdmin)}
                 </div>`
              : ""
          }
        </article>`;
    })
    .join("");
};

const renderDarurat = () => {
  renderDaruratContacts();
  renderDaruratLog();
};

// --- H.9 LAPORAN WARGA (1–5 FOTO, DUKUNGAN, SHARE, DETAIL MODAL) ---
const renderLaporan = () => {
  const fBox = document.getElementById("filterLaporanKategori");
  if (fBox) {
    fBox.innerHTML = KATEGORI_LAPORAN.map((k) => {
      const active = state.filterLaporanKategori === k;
      return `
        <button type="button" onclick="siduruApp.setFilterLaporanKategori('${jsAttr(k)}')"
                class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-orange-600 text-white border-orange-600 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50"
                }">
          ${escapeHtml(k)}
        </button>`;
    }).join("");
  }

  const grid = document.getElementById("gridLaporan");
  if (!grid) return;
  const statusFilter = document.getElementById("filterLaporanStatus")?.value || "Semua";
  const list = getAllLaporan().filter((l) => {
    const mK = state.filterLaporanKategori === "Semua" || l.kategori === state.filterLaporanKategori;
    const mS = statusFilter === "Semua" || l.status === statusFilter;
    return mK && mS;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-200">
      <i class="fa-solid fa-bullhorn text-3xl text-slate-300 mb-2 block"></i>
      Belum ada laporan warga pada kategori/status ini.
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((l) => {
      const st = getLaporanStatusStyle(l.status);
      const photos = getItemPhotos(l);
      const hasFoto = photos.length > 0;
      const isOwner = Boolean(l.isLive && l.authorUid && l.authorUid === state.userId);
      const alreadySupported = state.supportedIds.has(l.id);

      return `
        <article class="card-hover group h-full bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col">
          <div class="relative aspect-[16/10] bg-gradient-to-br from-orange-50 to-amber-100/80 overflow-hidden cursor-pointer shrink-0"
               onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')">
            ${
              hasFoto
                ? `<img src="${escapeHtml(photos[0])}" alt="Foto bukti laporan ${escapeHtml(l.alamat)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                   <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25"></div>`
                : `<div class="w-full h-full flex items-center justify-center text-orange-300">
                     <i class="fa-solid fa-bullhorn text-4xl"></i>
                   </div>`
            }
            <div class="absolute top-3 left-3">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold border backdrop-blur-sm shadow-sm ${
                hasFoto ? st.solid : st.pill
              }">
                <span class="w-1.5 h-1.5 rounded-full ${hasFoto ? "bg-white/90" : st.dot}"></span>
                ${escapeHtml(l.status || "Menunggu Verifikasi")}
              </span>
            </div>
            ${
              photos.length > 1
                ? `<span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/70 backdrop-blur-sm text-white text-[10px] font-bold">
                     <i class="fa-regular fa-images mr-1"></i>${photos.length} Foto
                   </span>`
                : ""
            }
          </div>

          <div class="p-5 flex-1 flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2 text-[10px]">
              <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200/70 font-bold truncate">${escapeHtml(l.kategori || "Umum")}</span>
              <span class="text-slate-400 font-medium shrink-0">${formatTanggalPendek(l.createdAt)}</span>
            </div>

            <h3 onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')"
                class="cursor-pointer text-sm font-extrabold text-slate-900 group-hover:text-orange-700 transition line-clamp-1">
              <i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}
            </h3>

            <p class="text-xs text-slate-600 leading-relaxed line-clamp-3">${escapeHtml(l.keterangan)}</p>

            <p class="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
              <i class="fa-solid fa-user text-slate-400"></i>
              <span class="truncate">${escapeHtml(l.pelapor)}</span>
            </p>

            ${
              l.tanggapanAdmin
                ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-3 text-[11px] text-desa-950 mt-auto">
                     <p class="font-extrabold text-[10px] uppercase tracking-wider text-desa-700 mb-0.5"><i class="fa-solid fa-reply mr-1"></i>Tanggapan Resmi Desa</p>
                     <p class="line-clamp-2 leading-relaxed">${escapeHtml(l.tanggapanAdmin)}</p>
                   </div>`
                : ""
            }
          </div>

          <div class="px-4 py-3 bg-slate-50/80 border-t border-slate-100 mt-auto flex items-center justify-between gap-2">
            ${
              l.isLive
                ? `<button type="button" onclick="siduruApp.supportLaporan('${jsAttr(l.id)}')" ${alreadySupported ? "disabled" : ""}
                           class="px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition tabular-nums ${
                             alreadySupported
                               ? "bg-orange-100 text-orange-800 border-orange-200 cursor-default"
                               : "bg-white hover:bg-orange-50 text-slate-700 border-slate-200"
                           }">
                     <i class="fa-solid fa-thumbs-up ${alreadySupported ? "text-orange-600" : "text-orange-400"}"></i>
                     <span>${Number(l.dukungan || 0)}</span>
                   </button>`
                : `<span class="text-xs font-semibold text-slate-400 tabular-nums"><i class="fa-solid fa-thumbs-up mr-1"></i>${Number(l.dukungan || 0)}</span>`
            }
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="siduruApp.openQuickShare('laporan', '${jsAttr(l.id)}')" title="Bagikan Laporan"
                      class="w-8 h-8 rounded-xl bg-white hover:bg-orange-50 border border-slate-200 text-slate-600 hover:text-orange-700 flex items-center justify-center transition">
                <i class="fa-solid fa-share-nodes text-xs"></i>
              </button>
              <button type="button" onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')"
                      class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition">
                Detail
              </button>
              ${
                isOwner
                  ? `<button type="button" onclick="siduruApp.confirmDelete('laporan', '${jsAttr(l.id)}')"
                             class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200/70 text-red-600 flex items-center justify-center transition" title="Hapus laporan saya">
                       <i class="fa-solid fa-trash-can text-xs"></i>
                     </button>`
                  : ""
              }
            </div>
          </div>
        </article>`;
    })
    .join("");
};

const openDetailLaporan = (id) => {
  const l = getAllLaporan().find((x) => x.id === id);
  if (!l) return;
  const photos = getItemPhotos(l);
  const st = getLaporanStatusStyle(l.status);
  const adminWa = getIdentitas().waAdmin;
  const shareUrl = buildShareUrl("laporan", l.id);
  const waAdminMsg = [
    `*TINDAK LANJUT LAPORAN WARGA — SIDURU ${getIdentitas().namaDesa}*`,
    `Pelapor: ${l.pelapor}`,
    `Kategori: ${l.kategori}`,
    `Lokasi: ${l.alamat}`,
    `Status: ${l.status}`,
    `Detail: ${l.keterangan}`,
    `Tautan: ${shareUrl}`
  ].join("\n");

  const box = document.getElementById("detailLaporanContent");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.pill}">
          <span class="w-1.5 h-1.5 rounded-full ${st.dot}"></span>${escapeHtml(l.status || "Menunggu Verifikasi")}
        </span>
        <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLaporan')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      ${buildGalleryHtml(photos, `Foto laporan ${l.alamat}`, l.alamat)}
      <div class="space-y-2">
        <h2 class="text-lg sm:text-xl font-black text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1.5"></i>${escapeHtml(l.alamat)}</h2>
        <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
          <span><i class="fa-solid fa-user text-orange-500 mr-1"></i>${escapeHtml(l.pelapor)}</span>
          <span><i class="fa-regular fa-clock text-orange-500 mr-1"></i>${formatTanggal(l.createdAt)}</span>
          <span><i class="fa-solid fa-thumbs-up text-orange-500 mr-1"></i>${Number(l.dukungan || 0)} dukungan</span>
        </div>
      </div>
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">${escapeHtml(l.keterangan)}</div>
      ${
        l.tanggapanAdmin
          ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-4 text-xs sm:text-sm text-desa-950 space-y-1">
               <p class="font-extrabold text-[11px] uppercase tracking-wider text-desa-700"><i class="fa-solid fa-reply mr-1"></i>Tanggapan Resmi Pemerintah Desa</p>
               <p class="whitespace-pre-line leading-relaxed">${escapeHtml(l.tanggapanAdmin)}</p>
             </div>`
          : ""
      }
      ${buildShareBarHtml("laporan", l.id, `Laporan Warga: ${l.alamat}`, l.keterangan)}
      <div class="flex flex-wrap gap-2">
        ${
          normalizeWA(adminWa).length >= 8
            ? `<a href="${makeWaUrl(adminWa, waAdminMsg)}" target="_blank" rel="noopener noreferrer"
                  class="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
                 <i class="fa-brands fa-whatsapp text-base"></i> Teruskan ke WA Admin Desa
               </a>`
            : ""
        }
        <button type="button" onclick="siduruApp.closeModal('modalDetailLaporan')"
                class="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
          Tutup
        </button>
      </div>
    </div>`;
  openModal("modalDetailLaporan");
};

// --- H.10 LAPAK WARGA / UMKM (0–5 FOTO, SHARE, DETAIL MODAL) ---
const renderLapak = () => {
  const fBox = document.getElementById("filterLapak");
  if (fBox) {
    fBox.innerHTML = JENIS_LAPAK.map((j) => {
      const active = state.filterLapak === j;
      return `
        <button type="button" onclick="siduruApp.setFilterLapak('${jsAttr(j)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-desa-800 text-white border-desa-800 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-teal-50"
                }">
          ${escapeHtml(j)}
        </button>`;
    }).join("");
  }

  const grid = document.getElementById("gridLapak");
  if (!grid) return;
  const q = (document.getElementById("searchLapak")?.value || "").trim().toLowerCase();
  const list = getAllLapak().filter((u) => {
    const mJ = state.filterLapak === "Semua" || u.jenis === state.filterLapak;
    const mQ =
      !q ||
      [u.namaUsaha, u.pemilik, u.alamat, u.deskripsi, u.jenis, u.harga].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mJ && mQ;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-200">
      <i class="fa-solid fa-store-slash text-3xl text-slate-300 mb-2 block"></i>
      Belum ada usaha atau jasa warga yang cocok dengan pencarian.
    </div>`;
    return;
  }

  const desaName = getIdentitas().namaDesa;
  grid.innerHTML = list
    .map((u) => {
      const photos = getItemPhotos(u);
      const hasFoto = photos.length > 0;
      const vis = getLapakVisual(u.jenis);
      const isOwner = Boolean(u.isLive && u.authorUid && u.authorUid === state.userId);
      const waMsg = `Assalamu'alaikum ${u.pemilik}, saya tertarik dengan "${u.namaUsaha}" yang tampil di Lapak Warga SIDURU ${desaName}.`;

      return `
        <article class="card-hover group h-full bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col">
          <div class="relative aspect-[16/10] bg-gradient-to-br ${vis.grad} flex items-center justify-center overflow-hidden text-white cursor-pointer shrink-0"
               onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')">
            ${
              hasFoto
                ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                   <div class="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/20"></div>`
                : `<div class="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-3xl">
                     <i class="fa-solid ${vis.icon}"></i>
                   </div>`
            }
            <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-slate-900 text-[10px] font-bold shadow-sm truncate max-w-[65%]">${escapeHtml(u.jenis)}</span>
              ${
                u.verified
                  ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow-sm shrink-0"><i class="fa-solid fa-circle-check mr-0.5"></i>Resmi</span>'
                  : ""
              }
            </div>
            ${
              photos.length > 1
                ? `<span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/70 backdrop-blur-sm text-white text-[10px] font-bold">
                     <i class="fa-regular fa-images mr-1"></i>${photos.length} Foto
                   </span>`
                : ""
            }
          </div>

          <div class="p-4 sm:p-5 flex-1 flex flex-col gap-2.5">
            <div class="space-y-1">
              <h3 onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')"
                  class="cursor-pointer font-extrabold text-sm sm:text-base text-slate-900 group-hover:text-desa-800 transition line-clamp-1">
                ${escapeHtml(u.namaUsaha)}
              </h3>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-500">
                <span class="text-desa-700 font-semibold"><i class="fa-solid fa-user mr-1"></i>${escapeHtml(u.pemilik)}</span>
                <span class="truncate"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtml(u.alamat)}</span>
              </div>
            </div>

            <div>
              ${
                u.harga
                  ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-extrabold">
                       <i class="fa-solid fa-tag text-[10px] text-amber-600"></i>${escapeHtml(u.harga)}
                     </span>`
                  : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold">
                       <i class="fa-solid fa-comments-dollar text-[10px]"></i>Tanya harga via WA
                     </span>`
              }
            </div>

            <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${escapeHtml(u.deskripsi)}</p>
          </div>

          <div class="px-4 py-3 bg-slate-50/80 border-t border-slate-100 mt-auto flex items-center gap-1.5">
            <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Chat WA
            </a>
            <button type="button" onclick="siduruApp.openQuickShare('lapak', '${jsAttr(u.id)}')" title="Bagikan Lapak"
                    class="w-9 h-9 rounded-xl bg-white hover:bg-teal-50 border border-slate-200 text-slate-600 hover:text-desa-800 flex items-center justify-center shrink-0 transition">
              <i class="fa-solid fa-share-nodes text-xs"></i>
            </button>
            <button type="button" onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')" title="Lihat Detail"
                    class="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-900 text-white flex items-center justify-center shrink-0 transition">
              <i class="fa-solid fa-eye text-xs"></i>
            </button>
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('lapak', '${jsAttr(u.id)}')"
                           class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200/70 text-red-600 flex items-center justify-center shrink-0 transition" title="Hapus lapak saya">
                     <i class="fa-solid fa-trash-can text-xs"></i>
                   </button>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
};

const openDetailLapak = (id) => {
  const u = getAllLapak().find((x) => x.id === id);
  if (!u) return;
  const photos = getItemPhotos(u);
  const waMsg = `Assalamu'alaikum ${u.pemilik}, saya tertarik dengan "${u.namaUsaha}" yang tampil di Lapak Warga SIDURU ${getIdentitas().namaDesa}.`;
  const box = document.getElementById("detailLapakContent");
  if (!box) return;

  box.innerHTML = `
    <div class="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">${escapeHtml(u.jenis)}</span>
        ${u.verified ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>' : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLapak')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      ${buildGalleryHtml(photos, u.namaUsaha, u.namaUsaha)}
      <div class="space-y-2">
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(u.namaUsaha)}</h2>
        <div class="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-semibold">
          <span class="text-desa-700"><i class="fa-solid fa-user mr-1"></i>${escapeHtml(u.pemilik)}</span>
          <span><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtml(u.alamat)}</span>
        </div>
        ${
          u.harga
            ? `<div class="pt-1">
                 <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-sm font-extrabold">
                   <i class="fa-solid fa-tag text-amber-600 text-xs"></i>${escapeHtml(u.harga)}
                 </span>
               </div>`
            : ""
        }
      </div>
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">${escapeHtml(u.deskripsi)}</div>
      ${buildShareBarHtml("lapak", u.id, `${u.namaUsaha} — UMKM ${getIdentitas().namaDesa}`, u.deskripsi)}
      <div class="flex flex-wrap gap-2">
        <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
           class="flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition">
          <i class="fa-brands fa-whatsapp text-base"></i> Pesan / Hubungi via WhatsApp
        </a>
        <button type="button" onclick="siduruApp.closeModal('modalDetailLapak')"
                class="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
          Tutup
        </button>
      </div>
    </div>`;
  openModal("modalDetailLapak");
};

const renderAllSections = () => {
  updateHeroStats();
  renderBillboard();
  renderLayananOnline();
  renderHomePreview();
  renderStruktur();
  renderBerita();
  renderKeuangan();
  renderLayanan();
  renderFormulir();
  renderDarurat();
  renderLaporan();
  renderLapak();
};

// -------------------------------------------------------------------------
// I. NAVIGASI, MODAL, MULTI-FOTO UPLOAD, & DEEP LINK
// -------------------------------------------------------------------------
const syncBodyScrollLock = () => {
  const anyModalOpen = [
    "modalLaporan",
    "modalLapak",
    "modalDetailBerita",
    "modalDetailLaporan",
    "modalDetailLapak",
    "modalDialog"
  ].some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains("hidden");
  });
  const drawer = document.getElementById("mobileDrawer");
  const drawerOpen = drawer && !drawer.classList.contains("hidden");
  document.body.style.overflow = anyModalOpen || drawerOpen ? "hidden" : "";
};

const navigate = (page = "beranda") => {
  const target = VALID_PAGES.includes(page) ? page : "beranda";
  state.currentPage = target;

  document.querySelectorAll(".page-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`page-${target}`)?.classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const isTarget = btn.dataset.nav === target;
    if (btn.dataset.nav === "darurat") {
      btn.classList.toggle("ring-2", isTarget);
      btn.classList.toggle("ring-red-400", isTarget);
      return;
    }
    btn.classList.toggle("bg-desa-800", isTarget);
    btn.classList.toggle("text-white", isTarget);
    btn.classList.toggle("shadow-sm", isTarget);
    btn.classList.toggle("text-slate-700", !isTarget);
    btn.classList.toggle("hover:bg-desa-50", !isTarget);
  });

  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    const isTarget = btn.dataset.mnav === target;
    if (btn.dataset.mnav === "darurat") return;
    btn.classList.toggle("text-desa-800", isTarget);
    btn.classList.toggle("bg-desa-50", isTarget);
    btn.classList.toggle("text-slate-600", !isTarget);
  });

  if (target === "keuangan") {
    requestAnimationFrame(() => renderKeuangan());
  } else if (target === "struktur") {
    renderStruktur();
  } else if (target === "online") {
    renderLayananOnline();
  } else if (target === "layanan") {
    renderLayanan();
    renderFormulir();
  } else if (target === "beranda") {
    updateHeroStats();
    renderBillboard();
    renderLayananOnline();
    renderHomePreview();
  }

  hideD3Tooltip();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const toggleDrawer = (open) => {
  const drawer = document.getElementById("mobileDrawer");
  if (!drawer) return;
  drawer.classList.toggle("hidden", !open);
  syncBodyScrollLock();
};

const openModal = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove("hidden");
  m.classList.add("flex");
  syncBodyScrollLock();
};

const closeModal = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  syncBodyScrollLock();
};

const showDialog = (html) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = html;
  openModal("modalDialog");
};

const renderPhotoPreviewGrid = (type) => {
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const photos = state.tempPhotos[type] || [];
  const countEl = document.getElementById(`countFoto${cap}`);
  if (countEl) countEl.textContent = `${photos.length}/${MAX_PHOTOS_LIMIT} foto`;

  // Dukungan DOM multi-foto baru
  const grid = document.getElementById(`previewGrid${cap}`);
  if (grid) {
    grid.innerHTML = photos
      .map(
        (src, idx) => `
        <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group">
          <img src="${escapeHtml(src)}" alt="Pratinjau ${idx + 1}" class="w-full h-full object-cover" />
          <button type="button" onclick="siduruApp.removePhoto('${type}', ${idx})" aria-label="Hapus foto ${idx + 1}"
                  class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600/90 hover:bg-red-700 text-white text-[10px] flex items-center justify-center shadow">
            <i class="fa-solid fa-xmark"></i>
          </button>
          ${idx === 0 ? '<span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[8px] font-bold">UTAMA</span>' : ""}
        </div>`
      )
      .join("");
  }

  // Fallback kompatibilitas DOM foto tunggal lama
  const legacyImg = document.getElementById(`previewFoto${cap}Img`);
  if (legacyImg) {
    if (photos.length) {
      legacyImg.src = photos[0];
      legacyImg.classList.remove("hidden");
      document.getElementById(`previewFoto${cap}Box`)?.classList.add("hidden");
      document.getElementById(`btnClearFoto${cap}`)?.classList.remove("hidden");
    } else {
      legacyImg.src = "";
      legacyImg.classList.add("hidden");
      document.getElementById(`previewFoto${cap}Box`)?.classList.remove("hidden");
      document.getElementById(`btnClearFoto${cap}`)?.classList.add("hidden");
    }
  }
};

const clearPhoto = (type) => {
  if (type !== "laporan" && type !== "lapak") return;
  state.tempPhotos[type] = [];
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const input = document.getElementById(`inputFoto${cap}`);
  if (input) input.value = "";
  renderPhotoPreviewGrid(type);
};

const removePhoto = (type, idx) => {
  if (type !== "laporan" && type !== "lapak") return;
  state.tempPhotos[type].splice(idx, 1);
  renderPhotoPreviewGrid(type);
};

const bindPhotoInput = (type) => {
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const input = document.getElementById(`inputFoto${cap}`);
  if (!input) return;

  input.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const current = state.tempPhotos[type] || [];
    const remaining = MAX_PHOTOS_LIMIT - current.length;
    if (remaining <= 0) {
      showToast(`Maksimal ${MAX_PHOTOS_LIMIT} foto telah tercapai.`, "info");
      input.value = "";
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Hanya ${remaining} foto tambahan yang diambil (maksimal ${MAX_PHOTOS_LIMIT} foto).`, "info");
    }

    const useCloud = state.firebaseReady && isCloudinaryConfigured();
    showToast(`Memproses ${toProcess.length} foto...`, "info");
    let added = 0;

    for (const file of toProcess) {
      try {
        const dataUrl = await compressImageFile(
          file,
          useCloud ? 1280 : 640,
          useCloud ? 0.8 : 0.55,
          useCloud,
          120000
        );
        state.tempPhotos[type].push(dataUrl);
        added += 1;
      } catch (err) {
        showToast(err.message || "Satu foto gagal diproses.", "error");
      }
    }

    input.value = "";
    renderPhotoPreviewGrid(type);
    if (added > 0) {
      showToast(
        useCloud
          ? `${added} foto siap diunggah ke Cloudinary CDN.`
          : `${added} foto siap dikirim.`,
        "success"
      );
    }
  });
};

const parseInitialDeepLink = () => {
  const hash = String(window.location.hash || "").replace(/^#/, "");
  if (!hash) return;
  const match = hash.match(/^(berita|laporan|lapak)=(.+)$/);
  if (match) {
    state.pendingDeepLink = { type: match[1], id: decodeURIComponent(match[2]) };
    tryResolvePendingDeepLink();
    return;
  }
  if (VALID_PAGES.includes(hash)) {
    navigate(hash);
  }
};

const tryResolvePendingDeepLink = () => {
  const link = state.pendingDeepLink;
  if (!link) return;
  if (link.type === "berita" && getAllBerita().some((x) => x.id === link.id)) {
    navigate("berita");
    openDetailBerita(link.id);
    state.pendingDeepLink = null;
  } else if (link.type === "laporan" && getAllLaporan().some((x) => x.id === link.id)) {
    navigate("laporan");
    openDetailLaporan(link.id);
    state.pendingDeepLink = null;
  } else if (link.type === "lapak" && getAllLapak().some((x) => x.id === link.id)) {
    navigate("lapak");
    openDetailLapak(link.id);
    state.pendingDeepLink = null;
  }
};

// -------------------------------------------------------------------------
// J. PENGIKATAN EVENT FORM, PENCARIAN, & KONEKSI
// -------------------------------------------------------------------------
const bindEvents = () => {
  document.getElementById("btnConnectionInfo")?.addEventListener("click", () => {
    const isOnline = state.firebaseReady;
    const hasDenied = state.deniedCollections.length > 0;
    const hasConnError = !isOnline && Boolean(state.connectionError);
    const isConnecting = state.isConnecting;
    const cloudActive = isOnline && isCloudinaryConfigured();
    const deniedList = escapeHtml(state.deniedCollections.join(", "));
    const iconWrapCls =
      hasDenied || hasConnError ? "bg-red-100 text-red-700" : isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700";
    const iconCls = hasDenied
      ? "fa-shield-halved"
      : hasConnError
        ? "fa-triangle-exclamation"
        : isOnline
          ? "fa-wifi"
          : isConnecting
            ? "fa-spinner fa-spin"
            : "fa-hard-drive";
    const heading = hasDenied
      ? "Akses Firestore Ditolak (Cek Rules)"
      : hasConnError
        ? "Gagal Terhubung ke Firebase"
        : isOnline
          ? "Terhubung Online Real-Time"
          : isConnecting
            ? "Sedang Menghubungkan..."
            : "Mode Demo Lokal";
    const bodyText = hasDenied
      ? `Firestore menolak akses pada koleksi: <strong>${deniedList}</strong>. Pastikan aturan <code>firestore.rules</code> sudah dipublish di Firebase Console.`
      : hasConnError
        ? escapeHtml(state.connectionError)
        : isConnecting
          ? `Tahap saat ini: <strong>${escapeHtml(state.connectionStep)}</strong>.`
          : cloudActive
            ? "Portal terhubung ke <strong>Firebase Firestore</strong> dan penyimpanan foto <strong>Cloudinary CDN</strong>. Setiap laporan, lapak UMKM, &amp; berita langsung tampil untuk seluruh warga."
            : isOnline
              ? "Portal terhubung ke database online <strong>Firebase Firestore</strong>."
              : "Data tersimpan sementara di memori perangkat ini. Aktifkan <code>ENABLE_FIREBASE = true</code> di <code>js/firebase-config.js</code> untuk mode online penuh.";

    showDialog(`
      <div class="text-center space-y-2.5">
        <div class="w-12 h-12 mx-auto rounded-2xl ${iconWrapCls} flex items-center justify-center text-xl">
          <i class="fa-solid ${iconCls}"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">${heading}</h3>
        <p class="text-xs text-slate-600 leading-relaxed">${bodyText}</p>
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