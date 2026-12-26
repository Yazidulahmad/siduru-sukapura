/**
 * =========================================================================
 * BERKAS: js/app.js
 * FUNGSI: Logika utama Portal Publik SIDURU Desa Sukapura (Multi-view SPA).
 *
 * FITUR UTAMA:
 * - Sinkronisasi real-time Firestore (versi SDK 11.6.1, selaras live-overrides)
 *   untuk Berita, Laporan Warga, Lapak UMKM, Pos Darurat, dan Pengaturan.
 * - Mode demo lokal otomatis berbasis localStorage bila ENABLE_FIREBASE = false.
 * - Kompresi gambar otomatis di browser + unggah multi-foto ke Cloudinary
 *   (Laporan: wajib 1–5 foto, Lapak: opsional 0–5 foto, Berita: tampil 0–5).
 * - Tautan berbagi pendek berbasis hash (#berita/<id>, #laporan/<id>,
 *   #lapak/<id>) untuk WhatsApp, Facebook, Instagram, Email & Salin Link.
 * - Auto-prompt notifikasi WhatsApp Admin (single / multi-nomor) seusai kirim
 *   laporan warga agar cepat ditindaklanjuti.
 * - Visualisasi grafik interaktif APBDes menggunakan D3.js v7 + ekspor CSV
 *   yang aman dari formula injection.
 * - Anti-XSS menyeluruh (escaping teks, validasi URL/gambar/warna hex,
 *   event delegation bebas inline JS string, serta tanpa alert/confirm).
 * =========================================================================
 */

import {
  IDENTITAS_DESA,
  DATA_KEUANGAN,
  DATA_STRUKTUR,
  DATA_LAYANAN,
  DATA_DARURAT,
  KONTAK_TUJUAN_FORM_DARURAT
} from "./data.js";

import {
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  isFirebaseConfigured,
  isCloudinaryConfigured,
  uploadImageToCloudinary
} from "./firebase-config.js";

import {
  LIVE_PORTAL,
  LOCAL_STORAGE_KEY,
  MAX_PHOTOS_BERITA,
  MAX_PHOTOS_LAPAK,
  MAX_PHOTOS_LAPORAN,
  MIN_PHOTOS_LAPORAN,
  isSafeImageSrc,
  isSafeUrl,
  isSafeHexColor,
  normalizeWaDigits,
  getEffectivePhotos,
  attachPengaturanListeners,
  loadLocalOverrides
} from "./live-overrides.js";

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
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// 1. KONSTANTA HALAMAN, KATEGORI, & STORAGE PENDUKUNG
// -------------------------------------------------------------------------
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

const SUPPORTED_KEY = "siduru_supported_laporan_v1";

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
  "Pembangunan",
  "Sosial & Kesehatan",
  "Pertanian & UMKM",
  "Pemerintahan"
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

const KATEGORI_LAPAK = [
  "Semua",
  "Kuliner & Makanan",
  "Jasa & Bengkel",
  "Pertanian & Hasil Bumi",
  "Warung & Fashion",
  "Kerajinan & Lainnya"
];

// Data contoh khusus mode offline demo (bila ENABLE_FIREBASE = false)
const DEMO_SEED_BERITA = [
  {
    id: "demo-berita-1",
    judul: "Peluncuran Portal Digital SIDURU Desa Sukapura",
    kategori: "Pengumuman",
    penulis: "Pemdes Sukapura",
    tanggal: new Date().toISOString(),
    ringkasan: "Warga kini dapat memantau APBDes, mengunduh formulir kependudukan, mengirim laporan berfoto, dan mempromosikan UMKM lokal dalam satu portal.",
    isi: "Pemerintah Desa Sukapura resmi menghadirkan SIDURU (Sistem Informasi Desa Unggul Rempug Uninga) sebagai pusat informasi publik dan layanan warga.\n\nSeluruh warga dapat mengakses informasi struktur organisasi desa, berita resmi, rincian APBDes, panduan layanan & formulir kependudukan, layanan online Kabupaten Karawang, pos darurat 24 jam, laporan warga, hingga Lapak UMKM desa.",
    fotos: [],
    foto: ""
  }
];

const DEMO_SEED_LAPORAN = [
  {
    id: "demo-laporan-1",
    pelapor: "Bpk. Hendra",
    kategori: "Penerangan Jalan (PJU)",
    alamat: "Dusun Sukamaju RT 02 / RW 01",
    keterangan: "Lampu penerangan jalan di tikungan dekat musala padam sejak dua malam lalu. Mohon pengecekan petugas.",
    status: "Sedang Diproses",
    tanggapan: "Tim teknis desa sudah menjadwalkan penggantian lampu minggu ini.",
    dukungan: 4,
    fotos: [],
    foto: "",
    authorUid: "demo-lain",
    createdAtMs: Date.now() - 86400000
  }
];

const DEMO_SEED_LAPAK = [
  {
    id: "demo-lapak-1",
    jenis: "Kuliner & Makanan",
    namaUsaha: "Warung Nasi & Lauk Ibu Ani",
    pemilik: "Ibu Ani Suryani",
    whatsapp: "085885380809",
    alamat: "Dusun Sukamaju RT 01 / RW 01",
    harga: "Mulai Rp 10.000",
    deskripsi: "Menyediakan nasi uduk pagi, lauk rumahan segar, dan menerima pesanan nasi kotak untuk pengajian atau rapat warga.",
    verified: true,
    fotos: [],
    foto: "",
    authorUid: "demo-lain",
    createdAtMs: Date.now() - 172800000
  }
];

// -------------------------------------------------------------------------
// 2. STATE APLIKASI TERPUSAT
// -------------------------------------------------------------------------
const state = {
  currentPage: "beranda",
  firebaseActive: false,
  app: null,
  auth: null,
  db: null,
  currentUid: null,
  connStatus: "connecting", // 'online' | 'demo' | 'error' | 'connecting'
  connMessage: "Menghubungkan ke server...",
  unsubs: [],

  // Data koleksi real-time
  berita: [],
  laporan: [],
  lapak: [],
  daruratLog: [],

  // Filter aktif
  filterStruktur: "Semua",
  filterBerita: "Semua",
  filterLaporanKat: "Semua",
  filterLapak: "Semua",
  activeLayananId: null,
  billboardIndex: 0,

  // Lampiran foto sementara pada modal unggah
  laporanPhotos: [], // [{ id, dataUrl, name }]
  lapakPhotos: [],   // [{ id, dataUrl, name }]

  // State galeri aktif pada modal detail
  gallery: {
    photos: [],
    index: 0,
    title: ""
  },

  // Set ID laporan yang pernah didukung di perangkat ini
  supportedIds: new Set(),

  // Flag modal deep-link tertunda saat koleksi masih dimuat
  pendingDeepLink: null,

  // Timer debounce resize grafik D3
  resizeTimer: null
};

// -------------------------------------------------------------------------
// 3. HELPER UTILITAS & KEAMANAN (ANTI-XSS)
// -------------------------------------------------------------------------
const esc = (val) => {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const safeIconClass = (iconStr, fallback = "fa-circle-info") => {
  const cleaned = String(iconStr || "").trim().replace(/[^a-z0-9-\s]/gi, "");
  if (!cleaned) return `fa-solid ${fallback}`;
  if (/(^|\s)(fa-solid|fa-regular|fa-brands)(\s|$)/.test(cleaned)) {
    return cleaned;
  }
  return `fa-solid ${cleaned}`;
};

const formatRupiah = (num) => {
  const n = Math.round(Number(num) || 0);
  return "Rp " + n.toLocaleString("id-ID");
};

const formatRupiahSingkat = (num) => {
  const n = Number(num) || 0;
  const abs = Math.abs(n);
  if (abs >= 1e9) return `Rp ${(n / 1e9).toFixed(2).replace(".", ",")} M`;
  if (abs >= 1e6) return `Rp ${(n / 1e6).toFixed(1).replace(".", ",")} Jt`;
  if (abs >= 1e3) return `Rp ${(n / 1e3).toFixed(0)} Rb`;
  return `Rp ${n}`;
};

const formatFileSize = (bytes) => {
  const b = Number(bytes) || 0;
  if (b <= 0) return "";
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024)} KB`;
  return `${b} B`;
};

const getTimestampMs = (raw) => {
  if (!raw) return 0;
  if (typeof raw === "number") return raw;
  if (typeof raw?.toMillis === "function") return raw.toMillis();
  if (typeof raw?.seconds === "number") return raw.seconds * 1000;
  const parsed = Date.parse(String(raw));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const formatTanggalId = (raw, withTime = false) => {
  const ms = getTimestampMs(raw);
  if (!ms) return "Baru saja";
  try {
    const opts = withTime
      ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "long", year: "numeric" };
    return new Intl.DateTimeFormat("id-ID", opts).format(new Date(ms));
  } catch {
    return "Tanggal tidak tersedia";
  }
};

const getInitials = (name = "") => {
  const parts = String(name || "DS").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

const getAvatarFallbackSvg = (bgA = "#064e3b", bgB = "#047857", label = "DS") => {
  const safeA = isSafeHexColor(bgA, "#064e3b");
  const safeB = isSafeHexColor(bgB, "#047857");
  return `
    <div class="w-full h-full flex items-center justify-center text-white font-black text-lg select-none"
         style="background: linear-gradient(135deg, ${safeA}, ${safeB});">
      ${esc(label)}
    </div>
  `;
};

const getBrandLogoFallbacks = () => {
  const kemendes = document.getElementById("logoKemendesFallback");
  if (kemendes) {
    kemendes.innerHTML = `
      <svg viewBox="0 0 48 48" class="w-full h-full" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill="#064e3b"/>
        <path d="M12 31 L24 14 L36 31 Z" fill="#fbbf24"/>
        <rect x="20" y="25" width="8" height="9" rx="1.5" fill="#064e3b"/>
      </svg>`;
  }
  const karawang = document.getElementById("logoKarawangFallback");
  if (karawang) {
    karawang.innerHTML = `
      <svg viewBox="0 0 48 48" class="w-full h-full" aria-hidden="true">
        <path d="M24 4 L40 10 V24 C40 34 32 41 24 44 C16 41 8 34 8 24 V10 Z" fill="#047857" stroke="#f59e0b" stroke-width="2.5"/>
        <path d="M17 28 Q24 14 31 28" stroke="#fef3c7" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <circle cx="24" cy="18" r="3" fill="#fbbf24"/>
      </svg>`;
  }
};

const csvCell = (val) => {
  let s = String(val ?? "");
  // Cegah formula injection pada spreadsheet (Excel / Google Sheets)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

const buildShareUrl = (type, id) => {
  const base = `${window.location.origin}${window.location.pathname}`;
  if (!id) return `${base}#${encodeURIComponent(type)}`;
  return `${base}#${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
};

const loadSupportedIds = () => {
  try {
    const raw = localStorage.getItem(SUPPORTED_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      state.supportedIds = new Set(arr.map((x) => String(x)));
    }
  } catch {
    state.supportedIds = new Set();
  }
};

const saveSupportedIds = () => {
  try {
    localStorage.setItem(SUPPORTED_KEY, JSON.stringify([...state.supportedIds].slice(-300)));
  } catch {
    // Abaikan kuota penuh
  }
};

// -------------------------------------------------------------------------
// 4. TOAST, CLIPBOARD, & DIALOG UMUM (PENGGANTI alert / confirm)
// -------------------------------------------------------------------------
const showToast = (message, type = "success", duration = 3600) => {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const palette = {
    success: "bg-desa-900 border-emerald-400/50 text-white",
    error: "bg-red-700 border-red-300/60 text-white",
    warning: "bg-amber-600 border-amber-200/60 text-white",
    info: "bg-slate-900 border-sky-400/50 text-white"
  };
  const icon = {
    success: "fa-circle-check text-emerald-300",
    error: "fa-circle-exclamation text-red-200",
    warning: "fa-triangle-exclamation text-amber-100",
    info: "fa-circle-info text-sky-300"
  };

  const el = document.createElement("div");
  el.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold transition-all duration-300 translate-y-2 opacity-0 ${palette[type] || palette.info}`;
  el.innerHTML = `
    <i class="fa-solid ${icon[type] || icon.info} text-sm mt-0.5 shrink-0"></i>
    <p class="leading-relaxed flex-1">${esc(message)}</p>
    <button type="button" class="text-white/70 hover:text-white ml-1" aria-label="Tutup">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;

  el.querySelector("button")?.addEventListener("click", () => el.remove());
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.remove("translate-y-2", "opacity-0"));

  setTimeout(() => {
    el.classList.add("opacity-0", "translate-y-1");
    setTimeout(() => el.remove(), 260);
  }, duration);
};

const copyToClipboard = async (text, successMsg = "Berhasil disalin ke papan klip!") => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showToast(successMsg, "success");
    return true;
  } catch {
    showToast("Gagal menyalin otomatis. Silakan salin manual.", "warning");
    return false;
  }
};

const openModal = (modalId) => {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.remove("hidden");
  el.classList.add("flex");
  document.body.style.overflow = "hidden";
};

const closeModal = (modalId) => {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.add("hidden");
  el.classList.remove("flex");

  // Pulihkan scroll bila tidak ada modal lain yang terbuka
  const anyOpen = [...document.querySelectorAll("[id^='modal']")].some(
    (m) => !m.classList.contains("hidden")
  );
  if (!anyOpen) document.body.style.overflow = "";
};

const openConfirmDialog = ({ title, message, confirmText = "Ya, Hapus", onConfirm }) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 text-lg">
        <i class="fa-solid fa-triangle-exclamation"></i>
      </div>
      <div class="min-w-0">
        <h3 class="font-extrabold text-base text-slate-900">${esc(title)}</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(message)}</p>
      </div>
    </div>
    <div class="flex gap-2 pt-2">
      <button type="button" id="dlgBtnCancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Batal</button>
      <button type="button" id="dlgBtnOk" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs">${esc(confirmText)}</button>
    </div>
  `;
  box.querySelector("#dlgBtnCancel")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#dlgBtnOk")?.addEventListener("click", async () => {
    closeModal("modalDialog");
    if (typeof onConfirm === "function") await onConfirm();
  });
  openModal("modalDialog");
};

const openLightbox = (photos, startIndex = 0, title = "Foto") => {
  if (!Array.isArray(photos) || photos.length === 0) return;
  let idx = Math.max(0, Math.min(startIndex, photos.length - 1));
  const box = document.getElementById("modalDialogContent");
  if (!box) return;

  const render = () => {
    const curUrl = photos[idx];
    box.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <p class="font-bold text-xs text-slate-800 truncate">${esc(title)} (${idx + 1}/${photos.length})</p>
        <button type="button" id="lbClose" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div class="relative rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center min-h-[240px] max-h-[65vh]">
        <img src="${esc(curUrl)}" alt="${esc(title)}" class="max-h-[65vh] w-auto object-contain mx-auto" />
        ${photos.length > 1 ? `
          <button type="button" id="lbPrev" class="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center">
            <i class="fa-solid fa-chevron-left text-xs"></i>
          </button>
          <button type="button" id="lbNext" class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center">
            <i class="fa-solid fa-chevron-right text-xs"></i>
          </button>
        ` : ""}
      </div>
      <div class="flex justify-end">
        <a href="${esc(curUrl)}" target="_blank" rel="noopener noreferrer"
           class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5">
          <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Ukuran Penuh
        </a>
      </div>
    `;
    box.querySelector("#lbClose")?.addEventListener("click", () => closeModal("modalDialog"));
    box.querySelector("#lbPrev")?.addEventListener("click", () => {
      idx = (idx - 1 + photos.length) % photos.length;
      render();
    });
    box.querySelector("#lbNext")?.addEventListener("click", () => {
      idx = (idx + 1) % photos.length;
      render();
    });
  };
  render();
  openModal("modalDialog");
};

const showConnectionInfoModal = () => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  const isOnline = state.connStatus === "online";
  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl ${isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"} flex items-center justify-center shrink-0 text-lg">
        <i class="fa-solid ${isOnline ? "fa-cloud" : "fa-database"}"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">Status Koneksi Portal</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(state.connMessage)}</p>
      </div>
    </div>
    <div class="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5 text-slate-700">
      <div class="flex justify-between gap-2"><span class="text-slate-500">Mode Penyimpanan</span><strong class="text-slate-900">${isOnline ? "Cloud Firestore (Real-Time)" : "Penyimpanan Lokal Browser"}</strong></div>
      <div class="flex justify-between gap-2"><span class="text-slate-500">Unggah Foto</span><strong class="text-slate-900">${isCloudinaryConfigured() ? "Cloudinary CDN" : "Kompresi Lokal"}</strong></div>
      <div class="flex justify-between gap-2"><span class="text-slate-500">ID Sesi</span><strong class="font-mono text-[11px] text-slate-900 truncate max-w-[160px]">${esc(state.currentUid || "Belum aktif")}</strong></div>
    </div>
    <button type="button" id="connModalClose" class="w-full py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-bold text-xs">Mengerti</button>
  `;
  box.querySelector("#connModalClose")?.addEventListener("click", () => closeModal("modalDialog"));
  openModal("modalDialog");
};

const updateConnectionUI = (status, text, detail) => {
  state.connStatus = status;
  state.connMessage = detail || text;
  const dot = document.getElementById("connDot");
  const label = document.getElementById("connText");
  if (label) label.textContent = text;
  if (dot) {
    dot.className = "w-2 h-2 rounded-full";
    if (status === "online") dot.classList.add("bg-emerald-400");
    else if (status === "demo") dot.classList.add("bg-amber-400");
    else if (status === "error") dot.classList.add("bg-red-400");
    else dot.classList.add("bg-amber-400", "animate-pulse");
  }
  const footerUid = document.getElementById("footerUserId");
  if (footerUid) {
    footerUid.textContent = state.currentUid ? `${state.currentUid.slice(0, 12)}…` : (status === "demo" ? "Mode Demo Lokal" : "Anonim");
  }
};

// -------------------------------------------------------------------------
// 5. KOMPRESI GAMBAR CLIENT-SIDE & MULTI-PHOTO PICKER
// -------------------------------------------------------------------------
const compressImageFile = (file, maxWidth = 1280, quality = 0.8) => {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Berkas yang dipilih bukan gambar valid."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak dapat diproses browser."));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia pada browser ini."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
};

const renderUploadPreviews = (kind) => {
  const isLaporan = kind === "laporan";
  const list = isLaporan ? state.laporanPhotos : state.lapakPhotos;
  const max = isLaporan ? MAX_PHOTOS_LAPORAN : MAX_PHOTOS_LAPAK;
  const grid = document.getElementById(isLaporan ? "previewGridLaporan" : "previewGridLapak");
  const counter = document.getElementById(isLaporan ? "countFotoLaporan" : "countFotoLapak");

  if (counter) counter.textContent = `${list.length}/${max} foto`;
  if (!grid) return;

  grid.innerHTML = list
    .map(
      (item, idx) => `
      <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group">
        <img src="${esc(item.dataUrl)}" alt="Preview ${idx + 1}" class="w-full h-full object-cover" />
        <button type="button" data-remove-kind="${kind}" data-remove-idx="${idx}"
                class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white text-[10px] flex items-center justify-center shadow"
                aria-label="Hapus foto ${idx + 1}">
          <i class="fa-solid fa-xmark"></i>
        </button>
        <span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-bold">#${idx + 1}</span>
      </div>
    `
    )
    .join("");
};

const handleMultiPhotoInput = async (inputEl, kind) => {
  const files = [...(inputEl.files || [])];
  inputEl.value = "";
  if (files.length === 0) return;

  const isLaporan = kind === "laporan";
  const targetArr = isLaporan ? state.laporanPhotos : state.lapakPhotos;
  const max = isLaporan ? MAX_PHOTOS_LAPORAN : MAX_PHOTOS_LAPAK;
  const remaining = max - targetArr.length;

  if (remaining <= 0) {
    showToast(`Maksimal ${max} foto telah tercapai.`, "warning");
    return;
  }

  const chosen = files.slice(0, remaining);
  if (files.length > remaining) {
    showToast(`Hanya ${remaining} foto tambahan yang dipilih (batas maks. ${max} foto).`, "info");
  }

  for (const file of chosen) {
    try {
      const dataUrl = await compressImageFile(file);
      targetArr.push({
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        name: file.name || "foto.jpg"
      });
    } catch (err) {
      showToast(err?.message || "Sebuah foto gagal diproses.", "error");
    }
  }
  renderUploadPreviews(kind);
};

// -------------------------------------------------------------------------
// 6. HELPER BERBAGI (WHATSAPP, FACEBOOK, INSTAGRAM, EMAIL, SALIN LINK)
// -------------------------------------------------------------------------
const getShareMessageForItem = (type, item) => {
  const url = buildShareUrl(type, item.id);
  const desa = LIVE_PORTAL.identitas?.namaDesa || "Desa Sukapura";
  if (type === "berita") {
    return {
      title: `${item.judul} — ${desa}`,
      text: `${item.judul}\n${(item.ringkasan || item.isi || "").slice(0, 140)}...\n\nBaca selengkapnya di SIDURU ${desa}:`,
      url
    };
  }
  if (type === "laporan") {
    return {
      title: `Laporan Warga (${item.kategori}) — ${desa}`,
      text: `Laporan Warga SIDURU ${desa}\nKategori: ${item.kategori}\nLokasi: ${item.alamat}\nStatus: ${item.status}\n\nLihat detail & foto:`,
      url
    };
  }
  return {
    title: `${item.namaUsaha} — Lapak Warga ${desa}`,
    text: `Yuk dukung UMKM lokal ${desa}!\n${item.namaUsaha} (${item.jenis})\nLokasi: ${item.alamat}${item.harga ? `\nHarga: ${item.harga}` : ""}\n\nLihat detail lapak:`,
    url
  };
};

const renderShareBarHtml = (type, item) => {
  const safeType = esc(type);
  const safeId = esc(item.id);
  const hasNativeShare = typeof navigator.share === "function";
  return `
    <div class="pt-4 border-t border-slate-100 space-y-2.5">
      <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
        <i class="fa-solid fa-share-nodes text-desa-700"></i> Bagikan Informasi Ini
      </p>
      <div class="flex flex-wrap gap-2">
        <button type="button" data-share="wa" data-share-type="${safeType}" data-share-id="${safeId}"
                class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
        </button>
        <button type="button" data-share="fb" data-share-type="${safeType}" data-share-id="${safeId}"
                class="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-facebook-f text-xs"></i> Facebook
        </button>
        <button type="button" data-share="ig" data-share-type="${safeType}" data-share-id="${safeId}"
                class="px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-instagram text-sm"></i> Instagram
        </button>
        <button type="button" data-share="email" data-share-type="${safeType}" data-share-id="${safeId}"
                class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-regular fa-envelope"></i> Email
        </button>
        <button type="button" data-share="copy" data-share-type="${safeType}" data-share-id="${safeId}"
                class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-regular fa-copy"></i> Salin Link
        </button>
        ${hasNativeShare ? `
          <button type="button" data-share="native" data-share-type="${safeType}" data-share-id="${safeId}"
                  class="px-3 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold inline-flex items-center gap-1.5 transition">
            <i class="fa-solid fa-arrow-up-from-bracket"></i> Lainnya
          </button>
        ` : ""}
      </div>
    </div>
  `;
};

const findShareItem = (type, id) => {
  if (type === "berita") return state.berita.find((x) => x.id === id) || null;
  if (type === "laporan") return state.laporan.find((x) => x.id === id) || null;
  if (type === "lapak") return state.lapak.find((x) => x.id === id) || null;
  return null;
};

const triggerShareAction = async (channel, type, id) => {
  const item = findShareItem(type, id);
  if (!item) {
    showToast("Data tidak ditemukan untuk dibagikan.", "warning");
    return;
  }
  const info = getShareMessageForItem(type, item);
  const fullMsg = `${info.text}\n${info.url}`;

  if (channel === "wa") {
    window.open(`https://wa.me/?text=${encodeURIComponent(fullMsg)}`, "_blank", "noopener,noreferrer");
  } else if (channel === "fb") {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(info.url)}&quote=${encodeURIComponent(info.title)}`,
      "_blank",
      "noopener,noreferrer"
    );
  } else if (channel === "ig") {
    await copyToClipboard(fullMsg, "Caption & tautan disalin! Tempelkan di Story / Bio / DM Instagram.");
    window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
  } else if (channel === "email") {
    window.location.href = `mailto:?subject=${encodeURIComponent(info.title)}&body=${encodeURIComponent(fullMsg)}`;
  } else if (channel === "copy") {
    await copyToClipboard(info.url, "Tautan pendek berhasil disalin!");
  } else if (channel === "native" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: info.title, text: info.text, url: info.url });
    } catch {
      // Pengguna membatalkan dialog share
    }
  }
};

// -------------------------------------------------------------------------
// 7. AUTO-FEEDBACK WHATSAPP ADMIN UNTUK LAPORAN WARGA
// -------------------------------------------------------------------------
const buildLaporanWaAdminMessage = (lap) => {
  const desa = LIVE_PORTAL.identitas?.namaDesa || "Desa Sukapura";
  const link = buildShareUrl("laporan", lap.id);
  const totalFoto = getEffectivePhotos(lap, MAX_PHOTOS_LAPORAN).length;
  return [
    `Assalamu'alaikum Admin SIDURU ${desa},`,
    `Ada *Laporan Warga Baru* yang perlu ditindaklanjuti:`,
    ``,
    `• Pelapor: ${lap.pelapor}`,
    `• Kategori: ${lap.kategori}`,
    `• Lokasi: ${lap.alamat}`,
    `• Lampiran Foto: ${totalFoto} foto bukti`,
    `• Keterangan: ${lap.keterangan}`,
    ``,
    `Lihat detail & foto laporan:`,
    link
  ].join("\n");
};

const openWaAdminPrompt = (lap, isAutoAfterSubmit = false) => {
  const cfg = LIVE_PORTAL.waAdmin || { numbers: [], autoPrompt: true };
  const activeNums = (Array.isArray(cfg.numbers) ? cfg.numbers : []).filter(
    (n) => n && n.aktif !== false && normalizeWaDigits(n.nomor).length >= 8
  );

  if (activeNums.length === 0) {
    if (!isAutoAfterSubmit) {
      showToast("Nomor WhatsApp Admin belum diatur di Panel Admin.", "warning");
    }
    return;
  }

  const msg = buildLaporanWaAdminMessage(lap);
  const box = document.getElementById("modalDialogContent");
  if (!box) return;

  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 text-2xl">
        <i class="fa-brands fa-whatsapp"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">
          ${isAutoAfterSubmit ? "Laporan Berhasil Terkirim!" : "Teruskan ke WhatsApp Admin"}
        </h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">
          ${isAutoAfterSubmit
            ? "Silakan ketuk salah satu kontak WhatsApp Admin di bawah agar laporan Anda segera direspons."
            : "Pilih nomor WhatsApp Admin SIDURU untuk meneruskan detail dan tautan laporan ini."}
        </p>
      </div>
    </div>

    <div class="space-y-2 pt-1">
      ${activeNums
        .map((n) => {
          const digits = normalizeWaDigits(n.nomor);
          const href = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
          return `
            <a href="${esc(href)}" target="_blank" rel="noopener noreferrer"
               class="flex items-center justify-between gap-3 w-full px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white transition shadow">
              <div class="flex items-center gap-2.5 min-w-0">
                <i class="fa-brands fa-whatsapp text-xl shrink-0"></i>
                <div class="min-w-0">
                  <p class="font-bold text-xs truncate">${esc(n.nama || "Admin SIDURU")}</p>
                  <p class="text-[11px] text-emerald-100 font-mono">${esc(n.nomor)}</p>
                </div>
              </div>
              <span class="text-xs font-extrabold shrink-0">Kirim <i class="fa-solid fa-arrow-up-right-from-square ml-1"></i></span>
            </a>
          `;
        })
        .join("")}
    </div>

    <div class="flex gap-2 pt-1">
      <button type="button" id="waCopyBtn" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-1.5">
        <i class="fa-regular fa-copy"></i> Salin Pesan
      </button>
      <button type="button" id="waCloseBtn" class="flex-1 py-2.5 rounded-xl bg-desa-900 hover:bg-desa-800 text-white font-bold text-xs">
        Selesai
      </button>
    </div>
  `;
  box.querySelector("#waCopyBtn")?.addEventListener("click", () =>
    copyToClipboard(msg, "Pesan laporan untuk WA Admin berhasil disalin!")
  );
  box.querySelector("#waCloseBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  openModal("modalDialog");
};

// -------------------------------------------------------------------------
// 8. NAVIGASI SPA & DEEP-LINKING HASH
// -------------------------------------------------------------------------
const updateActiveNavStyles = () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const target = btn.dataset.nav;
    if (target === "darurat") return; // Tombol merah darurat dipertahankan
    const isActive = target === state.currentPage;
    btn.classList.toggle("bg-desa-100", isActive);
    btn.classList.toggle("text-desa-900", isActive);
    btn.classList.toggle("font-extrabold", isActive);
    btn.classList.toggle("text-slate-600", !isActive);
    btn.classList.toggle("hover:bg-slate-100", !isActive);
  });

  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    const target = btn.dataset.mnav;
    if (target === "darurat") return;
    const isActive = target === state.currentPage;
    btn.classList.toggle("text-desa-800", isActive);
    btn.classList.toggle("text-slate-500", !isActive);
  });
};

const navigate = (page, opts = {}) => {
  const target = VALID_PAGES.includes(page) ? page : "beranda";
  state.currentPage = target;

  VALID_PAGES.forEach((p) => {
    const sec = document.getElementById(`page-${p}`);
    if (sec) sec.classList.toggle("hidden", p !== target);
  });

  // Sembunyikan tooltip D3 setiap berpindah halaman
  const tip = document.getElementById("d3Tooltip");
  if (tip) tip.style.opacity = "0";

  updateActiveNavStyles();

  if (target === "keuangan") {
    requestAnimationFrame(() => renderKeuangan());
  } else if (target === "struktur") {
    renderStruktur();
  } else if (target === "berita") {
    renderBerita();
  } else if (target === "layanan") {
    renderLayanan();
    renderFormulir();
  } else if (target === "online") {
    renderLayananOnline();
  } else if (target === "darurat") {
    renderDarurat();
    renderLogDarurat();
  } else if (target === "laporan") {
    renderLaporan();
  } else if (target === "lapak") {
    renderLapak();
  }

  if (opts.updateHash !== false) {
    const newHash = opts.itemId ? `#${target}/${encodeURIComponent(opts.itemId)}` : `#${target}`;
    if (window.location.hash !== newHash) {
      history.replaceState(null, "", newHash);
    }
  }

  if (opts.scrollTarget) {
    setTimeout(() => {
      document.getElementById(opts.scrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  } else if (opts.scrollTop !== false) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

const toggleDrawer = (open) => {
  const drawer = document.getElementById("mobileDrawer");
  if (!drawer) return;
  drawer.classList.toggle("hidden", !open);
  document.body.style.overflow = open ? "hidden" : "";
};

const parseInitialRoute = () => {
  const params = new URLSearchParams(window.location.search);
  const qPage = params.get("page");
  const qId = params.get("id");
  if (qPage && VALID_PAGES.includes(qPage)) {
    return { page: qPage, id: qId || "" };
  }
  const rawHash = window.location.hash.replace(/^#/, "").trim();
  if (!rawHash) return { page: "beranda", id: "" };
  const parts = rawHash.split("/");
  const hPage = decodeURIComponent(parts[0] || "").toLowerCase();
  const hId = parts[1] ? decodeURIComponent(parts[1]) : "";
  if (hPage === "formulir") return { page: "layanan", id: "", scrollTarget: "sectionUnduhFormulir" };
  if (VALID_PAGES.includes(hPage)) return { page: hPage, id: hId };
  return { page: "beranda", id: "" };
};

const tryResolvePendingDeepLink = () => {
  const pending = state.pendingDeepLink;
  if (!pending || !pending.id) return;
  if (pending.page === "berita" && state.berita.some((b) => b.id === pending.id)) {
    openDetailBerita(pending.id);
    state.pendingDeepLink = null;
  } else if (pending.page === "laporan" && state.laporan.some((l) => l.id === pending.id)) {
    openDetailLaporan(pending.id);
    state.pendingDeepLink = null;
  } else if (pending.page === "lapak" && state.lapak.some((u) => u.id === pending.id)) {
    openDetailLapak(pending.id);
    state.pendingDeepLink = null;
  }
};

// -------------------------------------------------------------------------
// 9. IDENTITAS DESA & HERO STATISTIK LIVE
// -------------------------------------------------------------------------
const setText = (id, val) => {
  const el = document.getElementById(id);
  if (el) el.textContent = String(val ?? "");
};

const setHref = (id, url) => {
  const el = document.getElementById(id);
  if (el && isSafeUrl(url)) el.href = url;
};

const applyIdentitasDesa = () => {
  const info = LIVE_PORTAL.identitas || IDENTITAS_DESA;
  const namaPemdes = info.namaPemdes || "Pemerintah Desa Sukapura";
  const namaDesa = info.namaDesa || "Desa Sukapura";
  const akronim = info.akronimPanjang || "Sistem Informasi Desa Unggul Rempug Uninga";
  const alamatSingkat = info.alamatSingkat || "Desa Sukapura, Kec. Rawamerta, Kab. Karawang 41382";
  const alamatLengkap = info.alamatLengkap || alamatSingkat;
  const jamTop = info.jamLayananTopbar || "Senin–Jumat: 08.00–15.00 WIB";
  const jamDetail = info.jamLayananDetail || jamTop;
  const email = info.emailResmi || "pemdes.sukapura@rawamerta.karawangkab.go.id";
  const telp = info.teleponKantor || info.waKantor || "085885380809";
  const mapsUrl = info.googleMapsUrl || "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9";
  const wilayah = `${info.kecamatan || "Kec. Rawamerta"}, ${info.kabupaten || "Kab. Karawang"}`;

  setText("topAlamatText", alamatSingkat);
  setHref("topAlamatLink", mapsUrl);
  setText("topJamLayanan", jamTop);
  setText("headerNamaDesa", namaPemdes);
  setText("headerAkronim", akronim);
  setText("drawerNamaDesa", `Menu Resmi ${namaDesa}`);
  setHref("drawerMapsLink", mapsUrl);
  setText("drawerWilayahText", `${wilayah} ${info.kodePos || ""}`.trim());

  setText("heroBadgeWilayah", `Portal Digital Resmi • ${wilayah}`);
  setText("heroNamaDesaTitle", namaDesa);
  setText("kantorHeading", `Kunjungi Kantor ${namaDesa}`);
  setText("kantorAlamatText", alamatLengkap);
  setText("kantorJamText", jamDetail);
  setText("kantorTeleponText", telp);
  setText("kantorEmailText", email);
  setHref("kantorMapsBtn", mapsUrl);
  setText("petaCardTitle", `Kantor ${namaDesa}`);
  setText("petaCardSub", info.wilayahRingkas || `${wilayah} ${info.kodePos || ""}`.trim());
  setHref("petaCardLink", mapsUrl);

  setText("footerNamaDesa", namaDesa);
  const fEmail = document.getElementById("footerKontakEmail");
  if (fEmail) {
    fEmail.innerHTML = `<i class="fa-solid fa-envelope text-padi-400 mr-1.5"></i>${esc(email)}`;
  }
  const fTelp = document.getElementById("footerKontakTelp");
  if (fTelp) {
    fTelp.innerHTML = `<i class="fa-solid fa-phone text-padi-400 mr-1.5"></i>${esc(telp)}`;
  }
  setHref("footerMapsLink", mapsUrl);
  setText("footerCopyright", `© ${new Date().getFullYear()} ${namaPemdes}, ${wilayah} — Dibangun dengan semangat Rempug & Uninga.`);
};

const getLatestTahunKeuangan = () => {
  const years = Object.keys(DATA_KEUANGAN || {}).filter((y) => /^\d{4}$/.test(y)).sort((a, b) => Number(b) - Number(a));
  return years[0] || "2026";
};

const updateHeroStats = () => {
  const st = IDENTITAS_DESA.statistik || {};
  setText("statPenduduk", st.penduduk || "4.628");
  setText("statKK", st.kk || "±1.410 KK");
  setText("statWilayah", st.dusun || "3 Dusun");
  setText("statRwRt", st.rwRt || "6 RW • 18 RT");
  setText("statTotalLaporan", String(state.laporan.length));
  setText("statTotalLapak", String(state.lapak.length));

  const latestYear = getLatestTahunKeuangan();
  const rows = Array.isArray(DATA_KEUANGAN[latestYear]) ? DATA_KEUANGAN[latestYear] : [];
  const belanjaRows = rows.filter((r) => r.tipe === "Belanja");
  const paguBelanja = belanjaRows.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realBelanja = belanjaRows.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const pct = paguBelanja > 0 ? Math.min(100, Math.round((realBelanja / paguBelanja) * 100)) : 0;

  setText("heroBadgeTahun", `TH ${latestYear}`);
  setText("heroLabelApbdes", `Realisasi APBDes ${latestYear}`);
  setText("heroPersenApbdes", `${pct}%`);
  const bar = document.getElementById("heroBarApbdes");
  if (bar) bar.style.width = `${pct}%`;
};

// -------------------------------------------------------------------------
// 10. RENDER BERANDA: BILLBOARD, LAYANAN ONLINE STRIP, & PREVIEW LIVE
// -------------------------------------------------------------------------
const renderBillboard = () => {
  const container = document.getElementById("homeBillboardContainer");
  if (!container) return;

  const activeItems = (Array.isArray(LIVE_PORTAL.billboard) ? LIVE_PORTAL.billboard : []).filter(
    (b) => b && b.aktif !== false
  );
  if (activeItems.length === 0) {
    container.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  container.classList.remove("hidden");
  if (state.billboardIndex >= activeItems.length) state.billboardIndex = 0;
  const item = activeItems[state.billboardIndex];
  const hasPhoto = isSafeImageSrc(item.foto);

  container.innerHTML = `
    <article class="billboard-surface rounded-3xl border border-desa-200/80 shadow-soft overflow-hidden relative">
      <div class="grid grid-cols-1 ${hasPhoto ? "lg:grid-cols-12" : ""} items-stretch">
        ${hasPhoto ? `
          <div class="lg:col-span-5 relative min-h-[220px] max-h-[380px] bg-desa-950 overflow-hidden cursor-pointer" data-bb-zoom="${esc(item.foto)}" data-bb-title="${esc(item.judul)}">
            <img src="${esc(item.foto)}" alt="${esc(item.judul)}" class="w-full h-full object-cover object-center" />
          </div>
        ` : ""}
        <div class="${hasPhoto ? "lg:col-span-7" : ""} p-6 sm:p-8 flex flex-col justify-center space-y-3.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-padi-100 text-padi-700 border border-padi-400/40 text-[11px] font-bold">
              <i class="fa-solid fa-bullhorn"></i> ${esc(item.badge || "Informasi Desa")}
            </span>
            ${activeItems.length > 1 ? `
              <div class="flex items-center gap-1.5">
                <button type="button" id="bbPrevBtn" class="w-8 h-8 rounded-full bg-white border border-slate-200 hover:bg-desa-50 text-slate-700 flex items-center justify-center text-xs shadow-sm" aria-label="Sebelumnya">
                  <i class="fa-solid fa-chevron-left"></i>
                </button>
                <span class="text-[11px] font-bold text-slate-500 px-1">${state.billboardIndex + 1}/${activeItems.length}</span>
                <button type="button" id="bbNextBtn" class="w-8 h-8 rounded-full bg-white border border-slate-200 hover:bg-desa-50 text-slate-700 flex items-center justify-center text-xs shadow-sm" aria-label="Berikutnya">
                  <i class="fa-solid fa-chevron-right"></i>
                </button>
              </div>
            ` : ""}
          </div>

          <h2 class="text-xl sm:text-2xl font-black text-desa-950 leading-snug">${esc(item.judul)}</h2>
          <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(item.isi)}</p>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
            ${item.ctaLabel && item.ctaTarget ? `
              <button type="button" id="bbCtaBtn"
                      class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-bold text-xs inline-flex items-center gap-2 shadow transition">
                <span>${esc(item.ctaLabel)}</span>
                <i class="fa-solid fa-arrow-right"></i>
              </button>
            ` : `<span></span>`}

            ${activeItems.length > 1 ? `
              <div class="flex items-center gap-1.5">
                ${activeItems.map((_, i) => `
                  <button type="button" data-bb-dot="${i}"
                          class="h-2 rounded-full transition-all ${i === state.billboardIndex ? "w-6 bg-desa-700" : "w-2 bg-slate-300 hover:bg-slate-400"}"
                          aria-label="Slide ${i + 1}"></button>
                `).join("")}
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    </article>
  `;

  container.querySelector("#bbPrevBtn")?.addEventListener("click", () => {
    state.billboardIndex = (state.billboardIndex - 1 + activeItems.length) % activeItems.length;
    renderBillboard();
  });
  container.querySelector("#bbNextBtn")?.addEventListener("click", () => {
    state.billboardIndex = (state.billboardIndex + 1) % activeItems.length;
    renderBillboard();
  });
  container.querySelectorAll("[data-bb-dot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.billboardIndex = Number(btn.dataset.bbDot) || 0;
      renderBillboard();
    });
  });
  container.querySelector("[data-bb-zoom]")?.addEventListener("click", (e) => {
    const el = e.currentTarget;
    openLightbox([el.dataset.bbZoom], 0, el.dataset.bbTitle || "Spanduk Desa");
  });
  container.querySelector("#bbCtaBtn")?.addEventListener("click", () => {
    const target = String(item.ctaTarget || "").trim();
    if (target === "#sectionUnduhFormulir" || target === "formulir") {
      navigate("layanan", { scrollTarget: "sectionUnduhFormulir" });
    } else if (VALID_PAGES.includes(target)) {
      navigate(target);
    } else if (isSafeUrl(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
    }
  });
};

const renderLayananOnline = () => {
  const items = Array.isArray(LIVE_PORTAL.layananOnline) ? LIVE_PORTAL.layananOnline : [];
  const strip = document.getElementById("homeLayananOnlineStrip");
  if (strip) {
    strip.innerHTML = items.slice(0, 5).map((it) => {
      const color = isSafeHexColor(it.warna, "#047857");
      const url = isSafeUrl(it.url) ? it.url : "#";
      return `
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer"
           class="card-hover p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white flex flex-col gap-2 text-left">
          <div class="w-10 h-10 rounded-xl text-white flex items-center justify-center text-base shadow-sm" style="background-color:${color}">
            <i class="${esc(safeIconClass(it.icon, "fa-globe"))}"></i>
          </div>
          <div>
            <p class="font-bold text-xs text-slate-900 leading-tight line-clamp-2">${esc(it.nama)}</p>
            <p class="text-[10px] text-slate-500 mt-0.5 truncate">${esc(it.instansi)}</p>
          </div>
        </a>
      `;
    }).join("");
  }

  const grid = document.getElementById("gridLayananOnline");
  if (!grid) return;
  if (items.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada tautan layanan online.</div>`;
    return;
  }

  grid.innerHTML = items.map((it) => {
    const color = isSafeHexColor(it.warna, "#047857");
    const url = isSafeUrl(it.url) ? it.url : "#";
    return `
      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer"
         class="card-hover bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div class="w-12 h-12 rounded-2xl text-white flex items-center justify-center text-xl shadow" style="background-color:${color}">
              <i class="${esc(safeIconClass(it.icon, "fa-globe"))}"></i>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">Eksternal <i class="fa-solid fa-arrow-up-right-from-square ml-0.5"></i></span>
          </div>
          <div>
            <h3 class="font-extrabold text-base text-slate-900">${esc(it.nama)}</h3>
            <p class="text-xs font-semibold text-desa-700 mt-0.5">${esc(it.instansi)}</p>
            <p class="text-xs text-slate-600 mt-2 leading-relaxed">${esc(it.deskripsi)}</p>
          </div>
        </div>
        <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-desa-800">
          <span>Buka Layanan</span>
          <i class="fa-solid fa-arrow-right"></i>
        </div>
      </a>
    `;
  }).join("");
};

const renderHomePreviews = () => {
  // Preview Berita
  const beritaWrap = document.getElementById("homeBeritaPreview");
  if (beritaWrap) {
    const top = state.berita.slice(0, 3);
    if (top.length === 0) {
      beritaWrap.innerHTML = `<div class="p-6 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">Belum ada berita diterbitkan.</div>`;
    } else {
      beritaWrap.innerHTML = top.map((b) => {
        const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);
        return `
          <button type="button" data-open-berita="${esc(b.id)}"
                  class="w-full text-left flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-200 transition">
            <div class="w-20 h-16 rounded-xl overflow-hidden bg-desa-100 shrink-0 flex items-center justify-center">
              ${photos[0]
                ? `<img src="${esc(photos[0])}" alt="${esc(b.judul)}" class="w-full h-full object-cover" />`
                : `<i class="fa-solid fa-newspaper text-desa-600 text-xl"></i>`}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 text-[10px] font-bold">
                <span class="px-2 py-0.5 rounded bg-sky-50 text-sky-700">${esc(b.kategori || "Berita")}</span>
                <span class="text-slate-400">${esc(formatTanggalId(b.tanggal || b.createdAt))}</span>
              </div>
              <p class="font-bold text-sm text-slate-900 line-clamp-2 mt-1 leading-snug">${esc(b.judul)}</p>
            </div>
          </button>
        `;
      }).join("");
    }
  }

  // Preview Laporan
  const lapWrap = document.getElementById("homeLaporanPreview");
  if (lapWrap) {
    const top = state.laporan.slice(0, 3);
    if (top.length === 0) {
      lapWrap.innerHTML = `<div class="p-6 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">Belum ada laporan warga masuk.</div>`;
    } else {
      lapWrap.innerHTML = top.map((l) => {
        const badgeClass = getStatusLaporanClass(l.status);
        return `
          <button type="button" data-open-laporan="${esc(l.id)}"
                  class="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-orange-50/50 border border-slate-200/70 transition space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeClass}">${esc(l.status || "Menunggu Verifikasi")}</span>
              <span class="text-[10px] text-slate-400">${esc(formatTanggalId(l.createdAt || l.createdAtMs))}</span>
            </div>
            <p class="text-xs font-bold text-slate-900 line-clamp-1">${esc(l.kategori)} — ${esc(l.alamat)}</p>
            <p class="text-[11px] text-slate-600 line-clamp-2">${esc(l.keterangan)}</p>
          </button>
        `;
      }).join("");
    }
  }
};

// -------------------------------------------------------------------------
// 11. HALAMAN 1: STRUKTUR ORGANISASI
// -------------------------------------------------------------------------
const renderStrukturFilters = () => {
  const wrap = document.getElementById("filterStruktur");
  if (!wrap) return;
  wrap.innerHTML = KATEGORI_STRUKTUR.map((kat) => {
    const active = state.filterStruktur === kat;
    return `
      <button type="button" data-filter-struktur="${esc(kat)}"
              class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? "bg-desa-800 text-white shadow"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-desa-50"
              }">${esc(kat)}</button>
    `;
  }).join("");
};

const renderMiniNodeHtml = (m, isPrimary = false) => {
  const c0 = isSafeHexColor(m.color?.[0], "#064e3b");
  const c1 = isSafeHexColor(m.color?.[1], "#047857");
  const hasFoto = isSafeImageSrc(m.foto);
  return `
    <div class="inline-flex flex-col items-center text-center p-3.5 rounded-2xl border ${
      isPrimary ? "bg-desa-900 text-white border-padi-400/60 shadow-lg w-56" : "bg-white text-slate-900 border-desa-200 shadow-sm w-44"
    }">
      <div class="w-16 h-16 rounded-full overflow-hidden border-2 ${isPrimary ? "border-padi-400" : "border-desa-200"} mb-2 shrink-0">
        ${hasFoto
          ? `<img src="${esc(m.foto)}" alt="${esc(m.nama)}" class="foto-pegawai-cover" />`
          : getAvatarFallbackSvg(c0, c1, getInitials(m.nama))}
      </div>
      <p class="text-[10px] font-bold uppercase tracking-wider ${isPrimary ? "text-padi-400" : "text-desa-700"} line-clamp-1">${esc(m.jabatan)}</p>
      <p class="font-extrabold text-xs mt-0.5 line-clamp-2">${esc(m.nama)}</p>
    </div>
  `;
};

const renderStruktur = () => {
  renderStrukturFilters();
  const list = Array.isArray(DATA_STRUKTUR) ? DATA_STRUKTUR : [];
  const q = String(document.getElementById("searchStruktur")?.value || "").trim().toLowerCase();

  // Render bagan hierarki utama (slot kades -> sekdes -> staf1..4)
  const box = document.getElementById("orgHierarchyBox");
  if (box) {
    const bySlot = {};
    list.forEach((m) => {
      if (m.baganSlot) bySlot[m.baganSlot] = m;
    });
    const kades = bySlot.kades;
    const sekdes = bySlot.sekdes;
    const staf = ["staf1", "staf2", "staf3", "staf4"].map((k) => bySlot[k]).filter(Boolean);

    if (!kades && !sekdes && staf.length === 0) {
      box.classList.add("hidden");
    } else {
      box.classList.remove("hidden");
      box.innerHTML = `
        <div class="min-w-[680px] flex flex-col items-center py-2">
          <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-4">Bagan Kepemimpinan Inti Desa</p>
          ${kades ? renderMiniNodeHtml(kades, true) : ""}
          ${kades && (sekdes || staf.length > 0) ? `<div class="org-line-v h-6"></div>` : ""}
          ${sekdes ? renderMiniNodeHtml(sekdes, false) : ""}
          ${staf.length > 0 ? `
            <div class="org-line-v h-6"></div>
            <div class="w-4/5 h-[2px] bg-desa-300"></div>
            <div class="grid grid-cols-${Math.min(4, staf.length)} gap-4 pt-4">
              ${staf.map((s) => `<div class="flex flex-col items-center">${renderMiniNodeHtml(s, false)}</div>`).join("")}
            </div>
          ` : ""}
        </div>
      `;
    }
  }

  // Render kartu direktori
  const grid = document.getElementById("gridStruktur");
  if (!grid) return;

  const filtered = list.filter((m) => {
    const matchKat = state.filterStruktur === "Semua" || m.kategori === state.filterStruktur;
    const hay = `${m.nama} ${m.jabatan} ${m.wilayah || ""} ${m.tugas || ""}`.toLowerCase();
    return matchKat && (!q || hay.includes(q));
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300">Tidak ada perangkat desa yang sesuai pencarian.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((m) => {
    const c0 = isSafeHexColor(m.color?.[0], "#064e3b");
    const c1 = isSafeHexColor(m.color?.[1], "#047857");
    const hasFoto = isSafeImageSrc(m.foto);
    const waDigits = normalizeWaDigits(m.wa);
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
        <div>
          <div class="h-16 relative" style="background: linear-gradient(135deg, ${c0}, ${c1});">
            <span class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold backdrop-blur-sm">${esc(m.kategori)}</span>
          </div>
          <div class="px-5 pb-4 -mt-10">
            <div class="w-20 h-20 rounded-2xl overflow-hidden border-4 border-white shadow-md bg-white mb-3">
              ${hasFoto
                ? `<img src="${esc(m.foto)}" alt="${esc(m.nama)}" class="foto-pegawai-cover" />`
                : getAvatarFallbackSvg(c0, c1, getInitials(m.nama))}
            </div>
            <p class="text-[11px] font-bold text-desa-700">${esc(m.jabatan)}</p>
            <h3 class="font-extrabold text-base text-slate-900 mt-0.5 leading-snug">${esc(m.nama)}</h3>
            ${m.wilayah ? `<p class="text-[11px] text-slate-500 mt-1"><i class="fa-solid fa-location-dot text-desa-600 mr-1"></i>${esc(m.wilayah)}</p>` : ""}
            ${m.tugas ? `<p class="text-xs text-slate-600 mt-2 leading-relaxed">${esc(m.tugas)}</p>` : ""}
          </div>
        </div>
        <div class="px-5 pb-5 pt-2">
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Assalamu'alaikum ${m.nama} (${m.jabatan}), saya warga ingin berkonsultasi melalui SIDURU.`)}"
               target="_blank" rel="noopener noreferrer"
               class="w-full py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Hubungi WhatsApp
            </a>
          ` : `<div class="text-center text-[11px] text-slate-400 py-2 bg-slate-50 rounded-xl">Kontak belum tersedia</div>`}
        </div>
      </article>
    `;
  }).join("");
};

// -------------------------------------------------------------------------
// 12. HALAMAN 2: BERITA & INFORMASI (MULTI-FOTO & SHARE)
// -------------------------------------------------------------------------
const renderBeritaFilters = () => {
  const wrap = document.getElementById("filterBerita");
  if (!wrap) return;
  wrap.innerHTML = KATEGORI_BERITA.map((kat) => {
    const active = state.filterBerita === kat;
    return `
      <button type="button" data-filter-berita="${esc(kat)}"
              class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? "bg-sky-700 text-white shadow"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-sky-50"
              }">${esc(kat)}</button>
    `;
  }).join("");
};

const renderBerita = () => {
  renderBeritaFilters();
  const grid = document.getElementById("gridBerita");
  if (!grid) return;

  const q = String(document.getElementById("searchBerita")?.value || "").trim().toLowerCase();
  const filtered = state.berita.filter((b) => {
    const matchKat = state.filterBerita === "Semua" || b.kategori === state.filterBerita;
    const hay = `${b.judul} ${b.ringkasan || ""} ${b.isi || ""} ${b.kategori || ""}`.toLowerCase();
    return matchKat && (!q || hay.includes(q));
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada berita sesuai filter saat ini.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((b) => {
    const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);
    const preview = b.ringkasan || b.isi || "";
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
        <div class="cursor-pointer" data-open-berita="${esc(b.id)}">
          <div class="aspect-[16/10] bg-gradient-to-br from-desa-800 to-desa-600 relative overflow-hidden flex items-center justify-center">
            ${photos[0]
              ? `<img src="${esc(photos[0])}" alt="${esc(b.judul)}" class="w-full h-full object-cover" />`
              : `<i class="fa-solid fa-newspaper text-white/35 text-5xl"></i>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-sky-800 text-[10px] font-bold shadow-sm">${esc(b.kategori || "Berita")}</span>
            ${photos.length > 1 ? `<span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </div>
          <div class="p-5 space-y-2">
            <p class="text-[11px] text-slate-400 font-medium">
              <i class="fa-regular fa-calendar mr-1"></i>${esc(formatTanggalId(b.tanggal || b.createdAt))}
              ${b.penulis ? ` • ${esc(b.penulis)}` : ""}
            </p>
            <h3 class="font-extrabold text-base text-slate-900 line-clamp-2 leading-snug">${esc(b.judul)}</h3>
            <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${esc(preview)}</p>
          </div>
        </div>
        <div class="px-5 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <button type="button" data-open-berita="${esc(b.id)}" class="text-xs font-bold text-desa-800 hover:text-desa-950">
            Baca Selengkapnya <i class="fa-solid fa-arrow-right ml-1"></i>
          </button>
          <button type="button" data-share="wa" data-share-type="berita" data-share-id="${esc(b.id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center gap-1"
                  title="Bagikan ke WhatsApp">
            <i class="fa-brands fa-whatsapp"></i> Bagikan
          </button>
        </div>
      </article>
    `;
  }).join("");
};

const buildGalleryHtml = (photos, title) => {
  if (!Array.isArray(photos) || photos.length === 0) return "";
  return `
    <div class="space-y-2">
      <div class="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[16/10] cursor-zoom-in" id="detailGalleryMainWrap">
        <img id="detailGalleryMainImg" src="${esc(photos[0])}" alt="${esc(title)}" class="w-full h-full object-contain mx-auto" />
        ${photos.length > 1 ? `
          <button type="button" id="detailGalleryPrev" class="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center">
            <i class="fa-solid fa-chevron-left text-xs"></i>
          </button>
          <button type="button" id="detailGalleryNext" class="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center">
            <i class="fa-solid fa-chevron-right text-xs"></i>
          </button>
        ` : ""}
        <span id="detailGalleryCounter" class="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-bold">1 / ${photos.length}</span>
      </div>
      ${photos.length > 1 ? `
        <div class="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          ${photos.map((u, idx) => `
            <button type="button" data-gallery-thumb="${idx}"
                    class="w-16 h-12 rounded-xl overflow-hidden border-2 border-slate-200 shrink-0 ${idx === 0 ? "gallery-thumb-active" : ""}">
              <img src="${esc(u)}" alt="Foto ${idx + 1}" class="w-full h-full object-cover" />
            </button>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
};

const bindGalleryControls = (rootEl, photos, title) => {
  if (!rootEl || !photos.length) return;
  let idx = 0;
  const imgEl = rootEl.querySelector("#detailGalleryMainImg");
  const counterEl = rootEl.querySelector("#detailGalleryCounter");
  const thumbs = [...rootEl.querySelectorAll("[data-gallery-thumb]")];

  const sync = () => {
    if (imgEl) imgEl.src = photos[idx];
    if (counterEl) counterEl.textContent = `${idx + 1} / ${photos.length}`;
    thumbs.forEach((t, i) => t.classList.toggle("gallery-thumb-active", i === idx));
  };

  rootEl.querySelector("#detailGalleryPrev")?.addEventListener("click", (e) => {
    e.stopPropagation();
    idx = (idx - 1 + photos.length) % photos.length;
    sync();
  });
  rootEl.querySelector("#detailGalleryNext")?.addEventListener("click", (e) => {
    e.stopPropagation();
    idx = (idx + 1) % photos.length;
    sync();
  });
  thumbs.forEach((t) => {
    t.addEventListener("click", () => {
      idx = Number(t.dataset.galleryThumb) || 0;
      sync();
    });
  });
  rootEl.querySelector("#detailGalleryMainWrap")?.addEventListener("click", () => {
    openLightbox(photos, idx, title);
  });
};

const openDetailBerita = (id) => {
  const b = state.berita.find((x) => x.id === id);
  const box = document.getElementById("detailBeritaContent");
  if (!b || !box) return;
  const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);

  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <span class="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 text-[11px] font-bold">${esc(b.kategori || "Berita")}</span>
      <button type="button" data-close-modal="modalDetailBerita" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-snug">${esc(b.judul)}</h2>
        <p class="text-xs text-slate-500 mt-1.5">
          <i class="fa-regular fa-calendar mr-1"></i>${esc(formatTanggalId(b.tanggal || b.createdAt))}
          ${b.penulis ? ` • Oleh <strong>${esc(b.penulis)}</strong>` : ""}
        </p>
      </div>
      ${buildGalleryHtml(photos, b.judul)}
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(b.isi || b.ringkasan || "")}</div>
      ${renderShareBarHtml("berita", b)}
    </div>
  `;
  bindGalleryControls(box, photos, b.judul);
  history.replaceState(null, "", `#berita/${encodeURIComponent(b.id)}`);
  openModal("modalDetailBerita");
};

// -------------------------------------------------------------------------
// 13. HALAMAN 3: DATA KEUANGAN DESA (APBDes) & GRAFIK D3.js
// -------------------------------------------------------------------------
const syncTahunSelect = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  if (!sel) return;
  const prev = sel.value;
  const years = Object.keys(DATA_KEUANGAN || {}).filter((y) => /^\d{4}$/.test(y)).sort((a, b) => Number(b) - Number(a));
  if (years.length === 0) years.push("2026");

  // Gunakan createElement + textContent (lebih aman dari innerHTML)
  sel.innerHTML = "";
  years.forEach((y) => {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = `Tahun Anggaran ${y}`;
    sel.appendChild(opt);
  });
  sel.value = years.includes(prev) ? prev : years[0];
};

const showTooltip = (htmlContent, evt) => {
  const tip = document.getElementById("d3Tooltip");
  if (!tip) return;
  tip.innerHTML = htmlContent;
  tip.style.opacity = "1";
  const x = Math.min(window.innerWidth - 255, Math.max(12, (evt.clientX || 0) + 14));
  const y = Math.min(window.innerHeight - 90, Math.max(12, (evt.clientY || 0) - 24));
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
};

const hideTooltip = () => {
  const tip = document.getElementById("d3Tooltip");
  if (tip) tip.style.opacity = "0";
};

const renderDonutBelanjaD3 = (belanjaRows) => {
  const wrap = document.getElementById("chartDonutBelanja");
  const legend = document.getElementById("legendDonutBelanja");
  if (!wrap || !legend) return;
  wrap.innerHTML = "";
  legend.innerHTML = "";

  if (typeof d3 === "undefined") {
    wrap.innerHTML = `<p class="text-xs text-slate-400">Grafik D3.js tidak dapat dimuat (periksa koneksi internet).</p>`;
    return;
  }

  const grouped = new Map();
  belanjaRows.forEach((r) => {
    const key = r.bidang || "Bidang Lainnya";
    const val = Math.max(0, Number(r.pagu) || 0);
    grouped.set(key, (grouped.get(key) || 0) + val);
  });
  const data = [...grouped.entries()].map(([bidang, total]) => ({ bidang, total })).filter((d) => d.total > 0);
  const grandTotal = data.reduce((s, d) => s + d.total, 0);

  if (data.length === 0 || grandTotal <= 0) {
    wrap.innerHTML = `<p class="text-xs text-slate-400">Belum ada data belanja untuk ditampilkan.</p>`;
    return;
  }

  const colors = ["#065f46", "#059669", "#f59e0b", "#0284c7", "#6366f1", "#ec4899", "#14b8a6"];
  const colorScale = d3.scaleOrdinal().domain(data.map((d) => d.bidang)).range(colors);

  const size = 240;
  const radius = size / 2;
  const svg = d3.select(wrap)
    .append("svg")
    .attr("viewBox", `0 0 ${size} ${size}`)
    .attr("class", "w-full max-w-[240px] h-auto overflow-visible")
    .append("g")
    .attr("transform", `translate(${radius}, ${radius})`);

  const pie = d3.pie().value((d) => d.total).sort(null);
  const arc = d3.arc().innerRadius(radius * 0.56).outerRadius(radius * 0.92);
  const arcHover = d3.arc().innerRadius(radius * 0.56).outerRadius(radius * 0.98);

  svg.selectAll("path")
    .data(pie(data))
    .enter()
    .append("path")
    .attr("d", arc)
    .attr("fill", (d) => colorScale(d.data.bidang))
    .attr("stroke", "#ffffff")
    .attr("stroke-width", 2.5)
    .style("cursor", "pointer")
    .on("mouseenter", function (evt, d) {
      d3.select(this).transition().duration(140).attr("d", arcHover);
      const pct = ((d.data.total / grandTotal) * 100).toFixed(1);
      showTooltip(`<strong>${esc(d.data.bidang)}</strong><br/>${esc(formatRupiah(d.data.total))} (${pct}%)`, evt);
    })
    .on("mousemove", (evt, d) => {
      const pct = ((d.data.total / grandTotal) * 100).toFixed(1);
      showTooltip(`<strong>${esc(d.data.bidang)}</strong><br/>${esc(formatRupiah(d.data.total))} (${pct}%)`, evt);
    })
    .on("mouseleave", function () {
      d3.select(this).transition().duration(140).attr("d", arc);
      hideTooltip();
    });

  svg.append("text")
    .attr("text-anchor", "middle")
    .attr("dy", "-0.2em")
    .attr("class", "fill-slate-400 text-[10px] font-bold uppercase")
    .text("Total Belanja");
  svg.append("text")
    .attr("text-anchor", "middle")
    .attr("dy", "1.1em")
    .attr("class", "fill-desa-950 text-[14px] font-black")
    .text(formatRupiahSingkat(grandTotal));

  legend.innerHTML = data.map((d) => {
    const pct = ((d.total / grandTotal) * 100).toFixed(1);
    return `
      <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${colorScale(d.bidang)}"></span>
          <span class="text-slate-700 truncate">${esc(d.bidang)}</span>
        </div>
        <span class="font-bold text-slate-900 shrink-0">${pct}%</span>
      </div>
    `;
  }).join("");
};

const renderBarPendapatanD3 = (pendapatanRows) => {
  const wrap = document.getElementById("chartBarPendapatan");
  if (!wrap) return;
  wrap.innerHTML = "";

  if (typeof d3 === "undefined") {
    wrap.innerHTML = `<p class="text-xs text-slate-400">Grafik D3.js tidak dapat dimuat.</p>`;
    return;
  }

  const map = new Map();
  pendapatanRows.forEach((r) => {
    const key = r.uraian || r.bidang || "Pendapatan";
    const prev = map.get(key) || { label: key, pagu: 0, realisasi: 0 };
    prev.pagu += Math.max(0, Number(r.pagu) || 0);
    prev.realisasi += Math.max(0, Number(r.realisasi) || 0);
    map.set(key, prev);
  });
  const data = [...map.values()].slice(0, 6);
  if (data.length === 0) {
    wrap.innerHTML = `<p class="text-xs text-slate-400">Belum ada data pendapatan untuk ditampilkan.</p>`;
    return;
  }

  const width = Math.max(460, data.length * 95);
  const height = 270;
  const margin = { top: 20, right: 20, bottom: 68, left: 66 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.select(wrap)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("class", "w-full h-auto")
    .append("g")
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  const x0 = d3.scaleBand().domain(data.map((d) => d.label)).range([0, innerW]).paddingInner(0.24);
  const x1 = d3.scaleBand().domain(["pagu", "realisasi"]).range([0, x0.bandwidth()]).padding(0.08);
  const maxVal = d3.max(data, (d) => Math.max(d.pagu, d.realisasi)) || 1;
  const y = d3.scaleLinear().domain([0, maxVal * 1.12]).nice().range([innerH, 0]);

  svg.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => formatRupiahSingkat(d).replace("Rp ", "")))
    .selectAll("text")
    .attr("class", "text-[10px] fill-slate-500");

  svg.append("g")
    .attr("transform", `translate(0, ${innerH})`)
    .call(d3.axisBottom(x0).tickFormat((s) => (s.length > 14 ? `${s.slice(0, 14)}…` : s)))
    .selectAll("text")
    .attr("class", "text-[10px] fill-slate-600 font-medium")
    .attr("transform", "rotate(-18)")
    .style("text-anchor", "end");

  const groups = svg.selectAll("g.bar-group")
    .data(data)
    .enter()
    .append("g")
    .attr("transform", (d) => `translate(${x0(d.label)}, 0)`);

  ["pagu", "realisasi"].forEach((key) => {
    groups.append("rect")
      .attr("x", x1(key))
      .attr("y", (d) => y(d[key]))
      .attr("width", x1.bandwidth())
      .attr("height", (d) => Math.max(0, innerH - y(d[key])))
      .attr("rx", 4)
      .attr("fill", key === "pagu" ? "#94a3b8" : "#059669")
      .style("cursor", "pointer")
      .on("mouseenter", (evt, d) => {
        const pct = d.pagu > 0 ? ((d.realisasi / d.pagu) * 100).toFixed(1) : "0.0";
        showTooltip(
          `<strong>${esc(d.label)}</strong><br/>Pagu: ${esc(formatRupiah(d.pagu))}<br/>Realisasi: ${esc(formatRupiah(d.realisasi))} (${pct}%)`,
          evt
        );
      })
      .on("mousemove", (evt, d) => {
        const pct = d.pagu > 0 ? ((d.realisasi / d.pagu) * 100).toFixed(1) : "0.0";
        showTooltip(
          `<strong>${esc(d.label)}</strong><br/>Pagu: ${esc(formatRupiah(d.pagu))}<br/>Realisasi: ${esc(formatRupiah(d.realisasi))} (${pct}%)`,
          evt
        );
      })
      .on("mouseleave", hideTooltip);
  });

  // Legenda kecil
  const leg = svg.append("g").attr("transform", `translate(${innerW - 150}, -12)`);
  leg.append("rect").attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", "#94a3b8");
  leg.append("text").attr("x", 14).attr("y", 9).attr("class", "text-[10px] fill-slate-600 font-bold").text("Pagu");
  leg.append("rect").attr("x", 64).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", "#059669");
  leg.append("text").attr("x", 78).attr("y", 9).attr("class", "text-[10px] fill-slate-600 font-bold").text("Realisasi");
};

const renderTabelKeuangan = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  const tahun = sel?.value || getLatestTahunKeuangan();
  const tipe = document.getElementById("filterTipeKeuangan")?.value || "Semua";
  const q = String(document.getElementById("searchKeuangan")?.value || "").trim().toLowerCase();
  const tbody = document.getElementById("tbodyKeuangan");
  if (!tbody) return;

  const rows = (Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : []).filter((r) => {
    const matchTipe = tipe === "Semua" || r.tipe === tipe;
    const hay = `${r.kode} ${r.bidang} ${r.uraian}`.toLowerCase();
    return matchTipe && (!q || hay.includes(q));
  });

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-xs text-slate-400">Tidak ada rincian anggaran yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((r) => {
    const pagu = Number(r.pagu) || 0;
    const real = Number(r.realisasi) || 0;
    const pct = pagu > 0 ? Math.min(100, Math.round((real / pagu) * 100)) : 0;
    const isPend = r.tipe === "Pendapatan";
    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">${esc(r.kode || "-")}</td>
        <td class="py-3 px-4">
          <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${isPend ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">${esc(r.tipe)}</span>
          <p class="text-[11px] text-slate-500 mt-0.5">${esc(r.bidang)}</p>
        </td>
        <td class="py-3 px-4 font-semibold text-xs text-slate-900">${esc(r.uraian)}</td>
        <td class="py-3 px-4 text-right font-mono text-xs text-slate-700 whitespace-nowrap">${esc(formatRupiah(pagu))}</td>
        <td class="py-3 px-4 text-right font-mono text-xs font-bold text-desa-900 whitespace-nowrap">${esc(formatRupiah(real))}</td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-2">
            <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
              <div class="h-full ${isPend ? "bg-emerald-500" : "bg-amber-500"} rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold text-slate-700 w-9 text-right">${pct}%</span>
          </div>
        </td>
      </tr>
    `;
  }).join("");
};

const renderKeuangan = () => {
  syncTahunSelect();
  const sel = document.getElementById("selectTahunKeuangan");
  const tahun = sel?.value || getLatestTahunKeuangan();
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];

  const pendRows = rows.filter((r) => r.tipe === "Pendapatan");
  const belRows = rows.filter((r) => r.tipe === "Belanja");

  const paguPend = pendRows.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realPend = pendRows.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const paguBel = belRows.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realBel = belRows.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const selisihPagu = paguPend - paguBel;
  const pctRealBel = paguBel > 0 ? Math.round((realBel / paguBel) * 100) : 0;

  const kpi = document.getElementById("kpiKeuangan");
  if (kpi) {
    kpi.innerHTML = `
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pendapatan (${esc(tahun)})</p>
        <p class="text-xl font-black text-emerald-700 mt-1">${esc(formatRupiahSingkat(realPend))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Pagu: ${esc(formatRupiah(paguPend))}</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Belanja (${esc(tahun)})</p>
        <p class="text-xl font-black text-amber-700 mt-1">${esc(formatRupiahSingkat(realBel))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Pagu: ${esc(formatRupiah(paguBel))}</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Realisasi Belanja</p>
        <p class="text-xl font-black text-desa-900 mt-1">${pctRealBel}%</p>
        <div class="w-full h-2 bg-slate-100 rounded-full mt-2 overflow-hidden">
          <div class="h-full bg-desa-600 rounded-full" style="width:${Math.min(100, pctRealBel)}%"></div>
        </div>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">${selisihPagu >= 0 ? "Surplus Rencana" : "Defisit Rencana"}</p>
        <p class="text-xl font-black ${selisihPagu >= 0 ? "text-sky-700" : "text-red-600"} mt-1">${esc(formatRupiahSingkat(Math.abs(selisihPagu)))}</p>
        <p class="text-[11px] text-slate-500 mt-1">${selisihPagu === 0 ? "Anggaran seimbang" : selisihPagu > 0 ? "Silpa / Pembiayaan" : "Ditutup pembiayaan"}</p>
      </div>
    `;
  }

  try {
    renderDonutBelanjaD3(belRows);
    renderBarPendapatanD3(pendRows);
  } catch (err) {
    console.warn("SIDURU render D3:", err?.message || err);
  }
  renderTabelKeuangan();
};

const exportKeuanganCSV = () => {
  const tahun = document.getElementById("selectTahunKeuangan")?.value || getLatestTahunKeuangan();
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];
  if (rows.length === 0) {
    showToast("Tidak ada data keuangan untuk diunduh.", "warning");
    return;
  }
  const header = ["Tahun", "Kode", "Jenis", "Bidang", "Uraian", "Pagu (Rp)", "Realisasi (Rp)", "Persen (%)"];
  const lines = [header.map(csvCell).join(",")];
  rows.forEach((r) => {
    const pagu = Number(r.pagu) || 0;
    const real = Number(r.realisasi) || 0;
    const pct = pagu > 0 ? ((real / pagu) * 100).toFixed(1) : "0.0";
    lines.push([tahun, r.kode, r.tipe, r.bidang, r.uraian, pagu, real, pct].map(csvCell).join(","));
  });

  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = `APBDes-Sukapura-${tahun}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`CSV APBDes ${tahun} berhasil diunduh.`, "success");
};

// -------------------------------------------------------------------------
// 14. HALAMAN 4: ALUR LAYANAN & UNDUH FORMULIR KEPENDUDUKAN
// -------------------------------------------------------------------------
const resolvePetugasForLayanan = (item) => {
  if (item.petugasId) {
    const matched = DATA_STRUKTUR.find((m) => m.id === item.petugasId);
    if (matched) return { nama: `${matched.nama} (${matched.jabatan})`, wa: matched.wa || "" };
  }
  return { nama: item.petugas || item.pj || "Kasi Pelayanan Desa", wa: item.wa || "" };
};

const renderLayanan = () => {
  const list = Array.isArray(LIVE_PORTAL.layanan) && LIVE_PORTAL.layanan.length > 0
    ? LIVE_PORTAL.layanan
    : DATA_LAYANAN;

  const menuEl = document.getElementById("listLayananMenu");
  const detailEl = document.getElementById("detailLayananBox");
  if (!menuEl || !detailEl) return;

  if (!list || list.length === 0) {
    menuEl.innerHTML = "";
    detailEl.innerHTML = `<p class="text-sm text-slate-500">Panduan layanan belum tersedia.</p>`;
    return;
  }

  if (!state.activeLayananId || !list.some((x) => x.id === state.activeLayananId)) {
    state.activeLayananId = list[0].id;
  }

  menuEl.innerHTML = list.map((it) => {
    const active = it.id === state.activeLayananId;
    const judul = it.judul || it.nama || "Layanan Desa";
    const estimasi = it.estimasi || it.waktu || "1 Hari Kerja";
    return `
      <button type="button" data-select-layanan="${esc(it.id)}"
              class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3 ${
                active
                  ? "bg-desa-900 text-white border-desa-900 shadow-lg"
                  : "bg-white text-slate-800 border-slate-200 hover:bg-desa-50"
              }">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          active ? "bg-padi-400 text-desa-950" : "bg-indigo-50 text-indigo-700"
        }">
          <i class="${esc(safeIconClass(it.icon, "fa-file-lines"))}"></i>
        </span>
        <div class="min-w-0">
          <p class="font-bold text-xs sm:text-sm leading-snug line-clamp-2">${esc(judul)}</p>
          <p class="text-[11px] ${active ? "text-desa-200" : "text-slate-500"} mt-0.5">${esc(estimasi)}</p>
        </div>
      </button>
    `;
  }).join("");

  const cur = list.find((x) => x.id === state.activeLayananId) || list[0];
  const pj = resolvePetugasForLayanan(cur);
  const waDigits = normalizeWaDigits(pj.wa);
  const syarat = Array.isArray(cur.syarat) ? cur.syarat : [];
  const alur = Array.isArray(cur.alur) ? cur.alur : [];

  detailEl.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900">${esc(cur.judul || cur.nama)}</h2>
          <p class="text-xs sm:text-sm text-slate-600 mt-1">${esc(cur.deskripsi || cur.keterangan || "")}</p>
        </div>
        <button type="button" id="btnJumpToFormulir"
                class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
          <i class="fa-solid fa-file-arrow-down"></i> Unduh Formulir
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <p class="text-slate-500 font-semibold">Estimasi Waktu</p>
          <p class="font-bold text-slate-900 mt-0.5">${esc(cur.estimasi || cur.waktu || "1 Hari Kerja")}</p>
        </div>
        <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
          <p class="text-emerald-700 font-semibold">Biaya Layanan</p>
          <p class="font-black text-emerald-900 mt-0.5">${esc(cur.biaya || "GRATIS (Rp 0)")}</p>
        </div>
        <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <p class="text-slate-500 font-semibold">Penanggung Jawab</p>
          <p class="font-bold text-slate-900 mt-0.5 truncate">${esc(pj.nama)}</p>
        </div>
      </div>

      ${syarat.length > 0 ? `
        <div class="space-y-2.5">
          <h3 class="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <i class="fa-solid fa-square-check text-desa-700"></i> Ceklis Persyaratan Berkas
          </h3>
          <div class="space-y-2">
            ${syarat.map((s) => `
              <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 hover:bg-desa-50/60 border border-slate-200/70 cursor-pointer text-xs text-slate-800">
                <input type="checkbox" class="mt-0.5 rounded accent-desa-700 shrink-0" />
                <span>${esc(s)}</span>
              </label>
            `).join("")}
          </div>
        </div>
      ` : ""}

      ${alur.length > 0 ? `
        <div class="space-y-2.5">
          <h3 class="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <i class="fa-solid fa-route text-indigo-600"></i> Tahapan Pengurusan
          </h3>
          <ol class="space-y-2.5">
            ${alur.map((step, i) => `
              <li class="flex items-start gap-3 text-xs text-slate-700">
                <span class="w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 font-black flex items-center justify-center shrink-0">${i + 1}</span>
                <span class="pt-0.5 leading-relaxed">${esc(step)}</span>
              </li>
            `).join("")}
          </ol>
        </div>
      ` : ""}

      ${cur.catatan ? `
        <div class="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
          <strong>Catatan:</strong> ${esc(cur.catatan)}
        </div>
      ` : ""}

      ${waDigits.length >= 8 ? `
        <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Assalamu'alaikum, saya ingin menanyakan persyaratan layanan: ${cur.judul || cur.nama}.`)}"
           target="_blank" rel="noopener noreferrer"
           class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow transition">
          <i class="fa-brands fa-whatsapp text-sm"></i> Konsultasi via WhatsApp Petugas
        </a>
      ` : ""}
    </div>
  `;

  detailEl.querySelector("#btnJumpToFormulir")?.addEventListener("click", () => {
    document.getElementById("sectionUnduhFormulir")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
};

const renderFormulir = () => {
  const grid = document.getElementById("gridFormulir");
  if (!grid) return;

  const q = String(document.getElementById("searchFormulir")?.value || "").trim().toLowerCase();
  const list = (Array.isArray(LIVE_PORTAL.formulir) ? LIVE_PORTAL.formulir : []).filter((f) => {
    const hay = `${f.kode} ${f.judul} ${f.kategori} ${f.deskripsi} ${f.sumber}`.toLowerCase();
    return !q || hay.includes(q);
  });

  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-slate-50 rounded-2xl p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300">Tidak ada formulir yang sesuai kata kunci.</div>`;
    return;
  }

  grid.innerHTML = list.map((f) => {
    const url = isSafeUrl(f.fileUrl) ? f.fileUrl : "#";
    const fSize = formatFileSize(f.fileSize);
    return `
      <article class="card-hover bg-slate-50/70 hover:bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-lg bg-desa-900 text-padi-400 text-[10px] font-black">${esc(f.kode || "DOC")}</span>
            <span class="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${esc(f.fileType || "PDF")}${fSize ? ` • ${esc(fSize)}` : ""}</span>
          </div>
          <h3 class="font-extrabold text-sm text-slate-900 leading-snug">${esc(f.judul)}</h3>
          <p class="text-[11px] font-semibold text-desa-700">${esc(f.kategori || "Kependudukan")}</p>
          <p class="text-xs text-slate-600 leading-relaxed">${esc(f.deskripsi || "")}</p>
        </div>
        <div class="space-y-2">
          <p class="text-[10px] text-slate-400 truncate"><i class="fa-solid fa-building mr-1"></i>${esc(f.sumber || "Disdukcapil Kab. Karawang")}</p>
          <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" download="${esc(f.fileName || "formulir.pdf")}"
             class="w-full py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-sm">
            <i class="fa-solid fa-download"></i> Unduh Formulir
          </a>
        </div>
      </article>
    `;
  }).join("");
};

// -------------------------------------------------------------------------
// 15. HALAMAN 5: POS DARURAT
// -------------------------------------------------------------------------
const renderDarurat = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (!grid) return;

  const list = Array.isArray(LIVE_PORTAL.darurat) && LIVE_PORTAL.darurat.length > 0
    ? LIVE_PORTAL.darurat
    : DATA_DARURAT;

  grid.innerHTML = list.map((d) => {
    const telHref = String(d.telepon || "").replace(/[^0-9+]/g, "");
    const waDigits = normalizeWaDigits(d.wa);
    return `
      <article class="card-hover bg-white rounded-3xl p-5 border border-red-200/80 shadow-soft flex flex-col justify-between gap-4">
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-3">
            <div class="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
              <i class="${esc(safeIconClass(d.icon, "fa-phone-volume"))}"></i>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${esc(d.siaga || "Siaga 24 Jam")}</span>
          </div>
          <div>
            <h3 class="font-extrabold text-base text-slate-900">${esc(d.nama)}</h3>
            <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(d.deskripsi || "")}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2 pt-2">
          ${telHref ? `
            <a href="tel:${esc(telHref)}" class="flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-phone"></i> Telepon
            </a>
          ` : ""}
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`DARURAT — Mohon bantuan dari ${d.nama} melalui Pos Siaga SIDURU.`)}"
               target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp"></i> WhatsApp
            </a>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");
};

const renderLogDarurat = () => {
  const wrap = document.getElementById("listLogDarurat");
  if (!wrap) return;
  if (state.daruratLog.length === 0) {
    wrap.innerHTML = `<div class="p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">Belum ada permintaan bantuan darurat tercatat. Semoga seluruh warga selalu dalam keadaan sehat & aman.</div>`;
    return;
  }

  wrap.innerHTML = state.daruratLog.map((d) => {
    const done = String(d.status || "").toLowerCase().includes("selesai") || String(d.status || "").toLowerCase().includes("tangani");
    return `
      <div class="p-3.5 rounded-2xl border ${done ? "bg-emerald-50/40 border-emerald-200" : "bg-red-50/40 border-red-200"} space-y-1.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${done ? "bg-emerald-100 text-emerald-800" : "bg-red-600 text-white"}">${esc(d.status || "Menunggu Respon")}</span>
          <span class="text-[10px] text-slate-400">${esc(formatTanggalId(d.createdAt || d.createdAtMs, true))}</span>
        </div>
        <p class="font-extrabold text-xs text-slate-900">${esc(d.jenis)}</p>
        <p class="text-[11px] text-slate-700"><i class="fa-solid fa-location-dot text-red-500 mr-1"></i>${esc(d.lokasi)}</p>
        <p class="text-[11px] text-slate-600">${esc(d.keterangan)}</p>
        <p class="text-[10px] text-slate-500">Pemohon: <strong>${esc(d.nama)}</strong></p>
      </div>
    `;
  }).join("");
};

const showDaruratSuccessDialog = (payload) => {
  const target = LIVE_PORTAL.daruratTarget || KONTAK_TUJUAN_FORM_DARURAT || { nama: "Pos Siaga Desa", wa: "085885380809" };
  const waDigits = normalizeWaDigits(target.wa || "085885380809");
  const msg = [
    `*PERMINTAAN BANTUAN DARURAT — SIDURU*`,
    `Jenis: ${payload.jenis}`,
    `Pemohon: ${payload.nama}`,
    `No. HP: ${payload.kontak}`,
    `Lokasi: ${payload.lokasi}`,
    `Keterangan: ${payload.keterangan}`
  ].join("\n");

  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 text-xl">
        <i class="fa-solid fa-truck-medical"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">Permintaan Tercatat di Pos Siaga</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">Segera teruskan ke WhatsApp petugas agar penjemputan / bantuan dapat langsung bergerak.</p>
      </div>
    </div>
    <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer"
       class="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow">
      <i class="fa-brands fa-whatsapp text-base"></i> Hubungi ${esc(target.nama || "Pos Siaga")} Sekarang
    </a>
    <button type="button" id="drtCloseBtn" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs">Tutup</button>
  `;
  box.querySelector("#drtCloseBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  openModal("modalDialog");
};

// -------------------------------------------------------------------------
// 16. HALAMAN 6: LAPORAN WARGA (1–5 FOTO, DUKUNG, SHARE, WA ADMIN)
// -------------------------------------------------------------------------
const getStatusLaporanClass = (status = "") => {
  const s = String(status).toLowerCase();
  if (s.includes("selesai")) return "bg-emerald-100 text-emerald-800";
  if (s.includes("proses")) return "bg-sky-100 text-sky-800";
  return "bg-amber-100 text-amber-800";
};

const renderLaporanFilters = () => {
  const wrap = document.getElementById("filterLaporanKategori");
  if (!wrap) return;
  wrap.innerHTML = KATEGORI_LAPORAN.map((kat) => {
    const active = state.filterLaporanKat === kat;
    return `
      <button type="button" data-filter-laporan="${esc(kat)}"
              class="px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                active
                  ? "bg-orange-600 text-white shadow"
                  : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-orange-50"
              }">${esc(kat)}</button>
    `;
  }).join("");
};

const renderLaporan = () => {
  renderLaporanFilters();
  const grid = document.getElementById("gridLaporan");
  if (!grid) return;

  const statusFilter = document.getElementById("filterLaporanStatus")?.value || "Semua";
  const filtered = state.laporan.filter((l) => {
    const matchKat = state.filterLaporanKat === "Semua" || l.kategori === state.filterLaporanKat;
    const matchStatus = statusFilter === "Semua" || l.status === statusFilter;
    return matchKat && matchStatus;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada laporan warga sesuai filter ini.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((l) => {
    const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
    const badgeCls = getStatusLaporanClass(l.status);
    const supported = state.supportedIds.has(l.id);
    const canDelete = state.currentUid && l.authorUid === state.currentUid;
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
        <div class="cursor-pointer" data-open-laporan="${esc(l.id)}">
          <div class="aspect-[16/10] bg-slate-100 relative overflow-hidden flex items-center justify-center">
            ${photos[0]
              ? `<img src="${esc(photos[0])}" alt="Bukti ${esc(l.kategori)}" class="w-full h-full object-cover" />`
              : `<i class="fa-solid fa-camera text-slate-300 text-4xl"></i>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-sm ${badgeCls}">${esc(l.status || "Menunggu Verifikasi")}</span>
            ${photos.length > 1 ? `<span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </div>
          <div class="p-5 space-y-2">
            <div class="flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span class="font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded">${esc(l.kategori)}</span>
              <span>${esc(formatTanggalId(l.createdAt || l.createdAtMs))}</span>
            </div>
            <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${esc(l.alamat)}</h3>
            <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${esc(l.keterangan)}</p>
            <p class="text-[11px] text-slate-500">Pelapor: <strong>${esc(l.pelapor)}</strong></p>
            ${l.tanggapan ? `
              <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 line-clamp-2">
                <strong>Tanggapan Desa:</strong> ${esc(l.tanggapan)}
              </div>
            ` : ""}
          </div>
        </div>
        <div class="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <button type="button" data-support-laporan="${esc(l.id)}"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    supported
                      ? "bg-orange-600 text-white"
                      : "bg-orange-50 hover:bg-orange-100 text-orange-700"
                  }">
            <i class="fa-solid fa-thumbs-up"></i>
            <span>${Number(l.dukungan) || 0}</span>
          </button>
          <div class="flex items-center gap-1.5">
            <button type="button" data-share="wa" data-share-type="laporan" data-share-id="${esc(l.id)}"
                    class="w-8 h-8 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs"
                    title="Bagikan ke WhatsApp" aria-label="Bagikan">
              <i class="fa-brands fa-whatsapp"></i>
            </button>
            ${canDelete ? `
              <button type="button" data-delete-laporan="${esc(l.id)}"
                      class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center text-xs"
                      title="Hapus laporan saya" aria-label="Hapus">
                <i class="fa-regular fa-trash-can"></i>
              </button>
            ` : ""}
          </div>
        </div>
      </article>
    `;
  }).join("");
};

const openDetailLaporan = (id) => {
  const l = state.laporan.find((x) => x.id === id);
  const box = document.getElementById("detailLaporanContent");
  if (!l || !box) return;
  const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
  const badgeCls = getStatusLaporanClass(l.status);
  const canDelete = state.currentUid && l.authorUid === state.currentUid;

  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeCls}">${esc(l.status || "Menunggu Verifikasi")}</span>
      <button type="button" data-close-modal="modalDetailLaporan" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      <div>
        <span class="text-[11px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded">${esc(l.kategori)}</span>
        <h2 class="text-lg sm:text-xl font-black text-slate-900 mt-1.5"><i class="fa-solid fa-location-dot text-orange-500 mr-1.5"></i>${esc(l.alamat)}</h2>
        <p class="text-xs text-slate-500 mt-1">Pelapor: <strong>${esc(l.pelapor)}</strong> • ${esc(formatTanggalId(l.createdAt || l.createdAtMs, true))}</p>
      </div>
      ${buildGalleryHtml(photos, `Laporan ${l.kategori}`)}
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(l.keterangan)}</div>
      ${l.tanggapan ? `
        <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 space-y-1">
          <p class="font-extrabold flex items-center gap-1.5"><i class="fa-solid fa-shield-halved"></i> Tanggapan Pemerintah Desa</p>
          <p class="leading-relaxed whitespace-pre-line">${esc(l.tanggapan)}</p>
        </div>
      ` : ""}
      <div class="flex flex-wrap gap-2">
        <button type="button" id="detailSupportBtn" class="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-solid fa-thumbs-up"></i> Dukung Laporan (${Number(l.dukungan) || 0})
        </button>
        <button type="button" id="detailForwardWaBtn" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-brands fa-whatsapp"></i> Teruskan ke WA Admin
        </button>
        ${canDelete ? `
          <button type="button" id="detailDeleteLapBtn" class="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center gap-1.5">
            <i class="fa-regular fa-trash-can"></i> Hapus Kiriman Saya
          </button>
        ` : ""}
      </div>
      ${renderShareBarHtml("laporan", l)}
    </div>
  `;

  bindGalleryControls(box, photos, `Laporan ${l.kategori}`);
  box.querySelector("#detailSupportBtn")?.addEventListener("click", async () => {
    await supportLaporan(l.id);
    openDetailLaporan(l.id);
  });
  box.querySelector("#detailForwardWaBtn")?.addEventListener("click", () => {
    openWaAdminPrompt(l, false);
  });
  box.querySelector("#detailDeleteLapBtn")?.addEventListener("click", () => {
    closeModal("modalDetailLaporan");
    confirmDeleteLaporan(l.id);
  });
  history.replaceState(null, "", `#laporan/${encodeURIComponent(l.id)}`);
  openModal("modalDetailLaporan");
};

const supportLaporan = async (id) => {
  if (state.supportedIds.has(id)) {
    showToast("Anda sudah mendukung laporan ini sebelumnya.", "info");
    return;
  }

  try {
    if (state.firebaseActive) {
      await ensureSignedIn();
      await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
        dukungan: increment(1)
      });
    } else {
      const idx = state.laporan.findIndex((x) => x.id === id);
      if (idx >= 0) {
        state.laporan[idx].dukungan = (Number(state.laporan[idx].dukungan) || 0) + 1;
        saveLocalCollections();
        renderLaporan();
      }
    }
    state.supportedIds.add(id);
    saveSupportedIds();
    showToast("Terima kasih telah mendukung aspirasi warga!", "success");
  } catch (err) {
    showToast(`Gagal memberi dukungan: ${err?.message || err}`, "error");
  }
};

const confirmDeleteLaporan = (id) => {
  openConfirmDialog({
    title: "Hapus Laporan Saya?",
    message: "Laporan yang dihapus tidak dapat dikembalikan lagi.",
    confirmText: "Hapus Laporan",
    onConfirm: async () => {
      try {
        if (state.firebaseActive) {
          await ensureSignedIn();
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id));
        } else {
          state.laporan = state.laporan.filter((x) => x.id !== id);
          saveLocalCollections();
          renderLaporan();
          renderHomePreviews();
          updateHeroStats();
        }
        showToast("Laporan berhasil dihapus.", "success");
      } catch (err) {
        showToast(`Gagal menghapus laporan: ${err?.message || err}`, "error");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 17. HALAMAN 7: LAPAK WARGA UMKM (0–5 FOTO & SHARE)
// -------------------------------------------------------------------------
const renderLapakFilters = () => {
  const wrap = document.getElementById("filterLapak");
  if (!wrap) return;
  wrap.innerHTML = KATEGORI_LAPAK.map((kat) => {
    const active = state.filterLapak === kat;
    return `
      <button type="button" data-filter-lapak="${esc(kat)}"
              class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? "bg-teal-700 text-white shadow"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-teal-50"
              }">${esc(kat)}</button>
    `;
  }).join("");
};

const renderLapak = () => {
  renderLapakFilters();
  const grid = document.getElementById("gridLapak");
  if (!grid) return;

  const q = String(document.getElementById("searchLapak")?.value || "").trim().toLowerCase();
  const filtered = state.lapak.filter((u) => {
    const matchKat = state.filterLapak === "Semua" || u.jenis === state.filterLapak;
    const hay = `${u.namaUsaha} ${u.pemilik} ${u.jenis} ${u.alamat} ${u.deskripsi || ""}`.toLowerCase();
    return matchKat && (!q || hay.includes(q));
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada lapak UMKM sesuai pencarian. Yuk daftarkan usaha Anda!</div>`;
    return;
  }

  grid.innerHTML = filtered.map((u) => {
    const photos = getEffectivePhotos(u, MAX_PHOTOS_LAPAK);
    const waDigits = normalizeWaDigits(u.whatsapp);
    const canDelete = state.currentUid && u.authorUid === state.currentUid;
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
        <div class="cursor-pointer" data-open-lapak="${esc(u.id)}">
          <div class="aspect-[16/10] bg-gradient-to-br from-teal-700 to-emerald-600 relative overflow-hidden flex items-center justify-center">
            ${photos[0]
              ? `<img src="${esc(photos[0])}" alt="${esc(u.namaUsaha)}" class="w-full h-full object-cover" />`
              : `<i class="fa-solid fa-store text-white/40 text-5xl"></i>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-teal-800 text-[10px] font-bold shadow-sm">${esc(u.jenis)}</span>
            ${u.verified ? `<span class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-sm"><i class="fa-solid fa-badge-check mr-0.5"></i>Terverifikasi</span>` : ""}
            ${photos.length > 1 ? `<span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </div>
          <div class="p-5 space-y-1.5">
            <h3 class="font-extrabold text-base text-slate-900 line-clamp-1">${esc(u.namaUsaha)}</h3>
            <p class="text-[11px] text-slate-500"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${esc(u.alamat)} • ${esc(u.pemilik)}</p>
            ${u.harga ? `<p class="text-xs font-black text-desa-800">${esc(u.harga)}</p>` : ""}
            <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${esc(u.deskripsi || "")}</p>
          </div>
        </div>
        <div class="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center gap-2">
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Halo ${u.namaUsaha}, saya menemukan lapak Anda di SIDURU Desa Sukapura. Apakah masih tersedia?`)}"
               target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp"></i> Pesan WA
            </a>
          ` : `<span class="flex-1 text-center text-[11px] text-slate-400">WA belum tersedia</span>`}
          <button type="button" data-share="wa" data-share-type="lapak" data-share-id="${esc(u.id)}"
                  class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-xs"
                  title="Bagikan Lapak" aria-label="Bagikan">
            <i class="fa-solid fa-share-nodes"></i>
          </button>
          ${canDelete ? `
            <button type="button" data-delete-lapak="${esc(u.id)}"
                    class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center text-xs"
                    title="Hapus lapak saya" aria-label="Hapus">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");
};

const openDetailLapak = (id) => {
  const u = state.lapak.find((x) => x.id === id);
  const box = document.getElementById("detailLapakContent");
  if (!u || !box) return;
  const photos = getEffectivePhotos(u, MAX_PHOTOS_LAPAK);
  const waDigits = normalizeWaDigits(u.whatsapp);
  const canDelete = state.currentUid && u.authorUid === state.currentUid;

  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2">
        <span class="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold">${esc(u.jenis)}</span>
        ${u.verified ? `<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">Terverifikasi</span>` : ""}
      </div>
      <button type="button" data-close-modal="modalDetailLapak" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      <div>
        <h2 class="text-xl font-black text-slate-900">${esc(u.namaUsaha)}</h2>
        <p class="text-xs text-slate-500 mt-1">Pemilik: <strong>${esc(u.pemilik)}</strong> • <i class="fa-solid fa-location-dot text-teal-600 mr-0.5"></i>${esc(u.alamat)}</p>
        ${u.harga ? `<p class="text-sm font-black text-desa-800 mt-1.5">${esc(u.harga)}</p>` : ""}
      </div>
      ${buildGalleryHtml(photos, u.namaUsaha)}
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(u.deskripsi || "")}</div>
      <div class="flex flex-wrap gap-2">
        ${waDigits.length >= 8 ? `
          <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Halo ${u.namaUsaha}, saya menemukan lapak Anda di SIDURU Desa Sukapura. Saya ingin bertanya lebih lanjut.`)}"
             target="_blank" rel="noopener noreferrer"
             class="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-2 shadow">
            <i class="fa-brands fa-whatsapp text-sm"></i> Hubungi / Pesan via WhatsApp
          </a>
        ` : ""}
        ${canDelete ? `
          <button type="button" id="detailDeleteLapakBtn" class="px-4 py-3 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs inline-flex items-center gap-1.5">
            <i class="fa-regular fa-trash-can"></i> Hapus Lapak Saya
          </button>
        ` : ""}
      </div>
      ${renderShareBarHtml("lapak", u)}
    </div>
  `;

  bindGalleryControls(box, photos, u.namaUsaha);
  box.querySelector("#detailDeleteLapakBtn")?.addEventListener("click", () => {
    closeModal("modalDetailLapak");
    confirmDeleteLapak(u.id);
  });
  history.replaceState(null, "", `#lapak/${encodeURIComponent(u.id)}`);
  openModal("modalDetailLapak");
};

const confirmDeleteLapak = (id) => {
  openConfirmDialog({
    title: "Hapus Lapak Usaha Saya?",
    message: "Lapak UMKM yang dihapus akan hilang dari katalog warga.",
    confirmText: "Hapus Lapak",
    onConfirm: async () => {
      try {
        if (state.firebaseActive) {
          await ensureSignedIn();
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, id));
        } else {
          state.lapak = state.lapak.filter((x) => x.id !== id);
          saveLocalCollections();
          renderLapak();
          updateHeroStats();
        }
        showToast("Lapak berhasil dihapus.", "success");
      } catch (err) {
        showToast(`Gagal menghapus lapak: ${err?.message || err}`, "error");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 18. SUBMIT FORM: LAPORAN WARGA, LAPAK UMKM, & POS DARURAT
// -------------------------------------------------------------------------
const handleSubmitLaporan = async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = document.getElementById("btnSubmitLaporan");

  if (state.laporanPhotos.length < MIN_PHOTOS_LAPORAN) {
    showToast(`Wajib melampirkan minimal ${MIN_PHOTOS_LAPORAN} foto bukti laporan.`, "warning");
    return;
  }

  const fd = new FormData(form);
  const pelapor = String(fd.get("pelapor") || "").trim();
  const kategori = String(fd.get("kategori") || "").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const keterangan = String(fd.get("keterangan") || "").trim();

  if (!pelapor || !kategori || !alamat || !keterangan) {
    showToast("Lengkapi seluruh kolom bertanda bintang (*).", "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Mengunggah Foto & Mengirim...";
  }

  try {
    let uploadedUrls = [];
    if (state.firebaseActive) {
      await ensureSignedIn();
      if (!isCloudinaryConfigured()) {
        throw new Error("Cloudinary belum dikonfigurasi untuk unggah foto online.");
      }
      for (const p of state.laporanPhotos) {
        const url = await uploadImageToCloudinary(p.dataUrl, "laporan");
        uploadedUrls.push(url);
      }

      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        fotos: uploadedUrls,
        foto: uploadedUrls[0],
        status: "Menunggu Verifikasi",
        tanggapan: "",
        dukungan: 0,
        authorUid: state.currentUid,
        createdAt: serverTimestamp()
      };
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
      const createdObj = { ...payload, id: ref.id };

      form.reset();
      state.laporanPhotos = [];
      renderUploadPreviews("laporan");
      closeModal("modalLaporan");
      showToast("Laporan warga berhasil dikirim!", "success");

      if (LIVE_PORTAL.waAdmin?.autoPrompt !== false) {
        openWaAdminPrompt(createdObj, true);
      }
    } else {
      uploadedUrls = state.laporanPhotos.map((p) => p.dataUrl);
      const createdObj = {
        id: `lokal-lap-${Date.now()}`,
        pelapor,
        kategori,
        alamat,
        keterangan,
        fotos: uploadedUrls,
        foto: uploadedUrls[0],
        status: "Menunggu Verifikasi",
        tanggapan: "",
        dukungan: 0,
        authorUid: state.currentUid || "demo-user",
        createdAtMs: Date.now()
      };
      state.laporan.unshift(createdObj);
      saveLocalCollections();
      renderLaporan();
      renderHomePreviews();
      updateHeroStats();

      form.reset();
      state.laporanPhotos = [];
      renderUploadPreviews("laporan");
      closeModal("modalLaporan");
      showToast("Laporan tersimpan di mode demo lokal!", "success");

      if (LIVE_PORTAL.waAdmin?.autoPrompt !== false) {
        openWaAdminPrompt(createdObj, true);
      }
    }
  } catch (err) {
    showToast(`Gagal mengirim laporan: ${err?.message || err}`, "error", 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Kirim Laporan";
    }
  }
};

const handleSubmitLapak = async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = document.getElementById("btnSubmitLapak");

  const fd = new FormData(form);
  const jenis = String(fd.get("jenis") || "").trim();
  const namaUsaha = String(fd.get("namaUsaha") || "").trim();
  const pemilik = String(fd.get("pemilik") || "").trim();
  const whatsapp = String(fd.get("whatsapp") || "").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const harga = String(fd.get("harga") || "").trim();
  const deskripsi = String(fd.get("deskripsi") || "").trim();

  if (!jenis || !namaUsaha || !pemilik || !whatsapp || !alamat || !deskripsi) {
    showToast("Lengkapi seluruh kolom wajib (*).", "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = state.lapakPhotos.length > 0 ? "Mengunggah Foto..." : "Menyimpan Lapak...";
  }

  try {
    let uploadedUrls = [];
    if (state.firebaseActive) {
      await ensureSignedIn();
      if (state.lapakPhotos.length > 0) {
        if (!isCloudinaryConfigured()) {
          throw new Error("Cloudinary belum dikonfigurasi untuk unggah foto online.");
        }
        for (const p of state.lapakPhotos) {
          const url = await uploadImageToCloudinary(p.dataUrl, "lapak");
          uploadedUrls.push(url);
        }
      }

      await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), {
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        fotos: uploadedUrls,
        foto: uploadedUrls[0] || "",
        verified: false,
        authorUid: state.currentUid,
        createdAt: serverTimestamp()
      });
    } else {
      uploadedUrls = state.lapakPhotos.map((p) => p.dataUrl);
      state.lapak.unshift({
        id: `lokal-lpk-${Date.now()}`,
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        fotos: uploadedUrls,
        foto: uploadedUrls[0] || "",
        verified: false,
        authorUid: state.currentUid || "demo-user",
        createdAtMs: Date.now()
      });
      saveLocalCollections();
      renderLapak();
      updateHeroStats();
    }

    form.reset();
    state.lapakPhotos = [];
    renderUploadPreviews("lapak");
    closeModal("modalLapak");
    showToast("Lapak UMKM berhasil ditayangkan!", "success");
  } catch (err) {
    showToast(`Gagal menayangkan lapak: ${err?.message || err}`, "error", 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Tayangkan Lapak";
    }
  }
};

const handleSubmitDarurat = async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const submitBtn = form.querySelector("button[type='submit']");
  const fd = new FormData(form);
  const payload = {
    nama: String(fd.get("nama") || "").trim(),
    kontak: String(fd.get("kontak") || "").trim(),
    jenis: String(fd.get("jenis") || "").trim(),
    lokasi: String(fd.get("lokasi") || "").trim(),
    keterangan: String(fd.get("keterangan") || "").trim()
  };

  if (!payload.nama || !payload.kontak || !payload.lokasi || !payload.keterangan) {
    showToast("Lengkapi seluruh informasi darurat.", "warning");
    return;
  }

  if (submitBtn) submitBtn.disabled = true;
  try {
    if (state.firebaseActive) {
      await ensureSignedIn();
      await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), {
        ...payload,
        status: "Menunggu Respon",
        authorUid: state.currentUid,
        createdAt: serverTimestamp()
      });
    } else {
      state.daruratLog.unshift({
        id: `lokal-drt-${Date.now()}`,
        ...payload,
        status: "Menunggu Respon",
        authorUid: state.currentUid || "demo-user",
        createdAtMs: Date.now()
      });
      saveLocalCollections();
      renderLogDarurat();
    }

    form.reset();
    showToast("Permintaan darurat berhasil dicatat!", "success");
    showDaruratSuccessDialog(payload);
  } catch (err) {
    showToast(`Gagal mencatat permintaan darurat: ${err?.message || err}`, "error");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
};

// -------------------------------------------------------------------------
// 19. PENYIMPANAN LOKAL (MODE DEMO OFFLINE)
// -------------------------------------------------------------------------
const readLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveLocalCollections = () => {
  try {
    const cur = readLocalStore();
    cur.berita = state.berita;
    cur.laporan = state.laporan;
    cur.lapak = state.lapak;
    cur.darurat = state.daruratLog;
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    showToast("Penyimpanan lokal penuh. Hapus beberapa foto atau aktifkan mode online.", "warning");
  }
};

const initDemoMode = () => {
  state.firebaseActive = false;
  state.currentUid = "demo-user";
  loadLocalOverrides();
  const store = readLocalStore();
  state.berita = Array.isArray(store.berita) && store.berita.length > 0 ? store.berita : [...DEMO_SEED_BERITA];
  state.laporan = Array.isArray(store.laporan) ? store.laporan : [...DEMO_SEED_LAPORAN];
  state.lapak = Array.isArray(store.lapak) ? store.lapak : [...DEMO_SEED_LAPAK];
  state.daruratLog = Array.isArray(store.darurat) ? store.darurat : [];

  updateConnectionUI(
    "demo",
    "Mode Lokal",
    "Firebase belum aktif (ENABLE_FIREBASE = false). Data tersimpan sementara di browser perangkat ini."
  );

  renderAll();
  tryResolvePendingDeepLink();
};

// -------------------------------------------------------------------------
// 20. INISIALISASI FIREBASE & LISTENER REAL-TIME
// -------------------------------------------------------------------------
const ensureSignedIn = async () => {
  if (!state.auth) throw new Error("Layanan autentikasi belum siap.");
  if (state.auth.currentUser) {
    state.currentUid = state.auth.currentUser.uid;
    return state.auth.currentUser;
  }
  const cred = await signInAnonymously(state.auth);
  state.currentUid = cred.user.uid;
  return cred.user;
};

const attachCollectionListeners = () => {
  const db = state.db;
  const sortByCreated = (arr) =>
    arr.sort((a, b) => getTimestampMs(b.createdAt || b.tanggal || b.createdAtMs) - getTimestampMs(a.createdAt || a.tanggal || a.createdAtMs));

  const onColErr = (label) => (err) => {
    console.warn(`SIDURU listener (${label}):`, err?.code || err?.message);
    if (err?.code === "permission-denied") {
      updateConnectionUI("error", "Akses Ditolak", `Aturan keamanan Firestore menolak pembacaan ${label}. Periksa firestore.rules.`);
    }
  };

  state.unsubs.push(
    onSnapshot(
      query(collection(db, FIRESTORE_COLLECTIONS.berita), orderBy("createdAt", "desc")),
      (snap) => {
        state.berita = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderBerita();
        renderHomePreviews();
        tryResolvePendingDeepLink();
      },
      (err) => {
        // Fallback tanpa orderBy bila dokumen lama tidak memiliki field createdAt
        if (err?.code === "failed-precondition") {
          state.unsubs.push(
            onSnapshot(collection(db, FIRESTORE_COLLECTIONS.berita), (s2) => {
              state.berita = sortByCreated(s2.docs.map((d) => ({ id: d.id, ...d.data() })));
              renderBerita();
              renderHomePreviews();
              tryResolvePendingDeepLink();
            }, onColErr("berita"))
          );
        } else {
          onColErr("berita")(err);
        }
      }
    )
  );

  state.unsubs.push(
    onSnapshot(
      query(collection(db, FIRESTORE_COLLECTIONS.laporan), orderBy("createdAt", "desc")),
      (snap) => {
        state.laporan = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderLaporan();
        renderHomePreviews();
        updateHeroStats();
        tryResolvePendingDeepLink();
      },
      onColErr("laporan")
    )
  );

  state.unsubs.push(
    onSnapshot(
      query(collection(db, FIRESTORE_COLLECTIONS.lapak), orderBy("createdAt", "desc")),
      (snap) => {
        state.lapak = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderLapak();
        updateHeroStats();
        tryResolvePendingDeepLink();
      },
      onColErr("lapak")
    )
  );

  state.unsubs.push(
    onSnapshot(
      query(collection(db, FIRESTORE_COLLECTIONS.darurat), orderBy("createdAt", "desc")),
      (snap) => {
        state.daruratLog = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderLogDarurat();
      },
      onColErr("darurat")
    )
  );
};

const initFirebase = async () => {
  if (!isFirebaseConfigured()) {
    initDemoMode();
    return;
  }

  try {
    state.app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(state.app);
    state.db = getFirestore(state.app);
    state.firebaseActive = true;

    // Sinkronkan pengaturan publik langsung tanpa jeda setTimeout
    attachPengaturanListeners(state.db);
    attachCollectionListeners();

    onAuthStateChanged(state.auth, (user) => {
      if (user) {
        state.currentUid = user.uid;
        updateConnectionUI(
          "online",
          "Terhubung Online",
          `Terhubung real-time ke Cloud Firestore proyek ${FIREBASE_CONFIG.projectId}.`
        );
        renderLaporan();
        renderLapak();
      }
    });

    try {
      await signInAnonymously(state.auth);
    } catch (authErr) {
      console.warn("SIDURU anon auth:", authErr?.code || authErr?.message);
      updateConnectionUI(
        "online",
        "Mode Baca",
        "Terhubung untuk membaca data publik. Pengiriman laporan memerlukan Anonymous Authentication aktif di Firebase Console."
      );
    }
  } catch (err) {
    console.warn("SIDURU init Firebase gagal:", err?.message || err);
    updateConnectionUI(
      "error",
      "Koneksi Gagal",
      `Gagal terhubung ke server online (${err?.message || "unknown"}). Menampilkan data bawaan lokal.`
    );
    initDemoMode();
  }
};

// -------------------------------------------------------------------------
// 21. RENDER KESELURUHAN & BINDING EVENT DELEGATION
// -------------------------------------------------------------------------
const renderAll = () => {
  applyIdentitasDesa();
  updateHeroStats();
  renderBillboard();
  renderLayananOnline();
  renderHomePreviews();
  renderStruktur();
  renderBerita();
  syncTahunSelect();
  renderKeuangan();
  renderLayanan();
  renderFormulir();
  renderDarurat();
  renderLogDarurat();
  renderLaporan();
  renderLapak();
};

const bindEvents = () => {
  document.getElementById("btnConnectionInfo")?.addEventListener("click", showConnectionInfoModal);
  document.getElementById("btnSalinAlamat")?.addEventListener("click", () => {
    const alamat = LIVE_PORTAL.identitas?.alamatLengkap || IDENTITAS_DESA.alamatLengkap || "";
    copyToClipboard(alamat, "Alamat kantor desa berhasil disalin!");
  });

  // Pencarian langsung
  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);

  // Input multi-foto
  document.getElementById("inputFotoLaporan")?.addEventListener("change", (e) => {
    handleMultiPhotoInput(e.currentTarget, "laporan");
  });
  document.getElementById("inputFotoLapak")?.addEventListener("change", (e) => {
    handleMultiPhotoInput(e.currentTarget, "lapak");
  });

  // Submit formulir
  document.getElementById("formLaporan")?.addEventListener("submit", handleSubmitLaporan);
  document.getElementById("formLapak")?.addEventListener("submit", handleSubmitLapak);
  document.getElementById("formDarurat")?.addEventListener("submit", handleSubmitDarurat);

  // Tutup modal bila klik backdrop gelap
  document.querySelectorAll("[id^='modal']").forEach((modal) => {
    if (modal.id === "modalDialogContent") return;
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal(modal.id);
    });
  });

  // Delegasi klik terpusat (bebas inline JS string rawan XSS)
  document.addEventListener("click", (e) => {
    const target = e.target.closest(
      "[data-close-modal],[data-open-berita],[data-open-laporan],[data-open-lapak],[data-share],[data-filter-struktur],[data-filter-berita],[data-filter-laporan],[data-filter-lapak],[data-select-layanan],[data-support-laporan],[data-delete-laporan],[data-delete-lapak],[data-remove-kind]"
    );
    if (!target) return;

    if (target.dataset.closeModal) {
      closeModal(target.dataset.closeModal);
    } else if (target.dataset.share) {
      e.stopPropagation();
      triggerShareAction(target.dataset.share, target.dataset.shareType, target.dataset.shareId);
    } else if (target.dataset.openBerita) {
      openDetailBerita(target.dataset.openBerita);
    } else if (target.dataset.openLaporan) {
      openDetailLaporan(target.dataset.openLaporan);
    } else if (target.dataset.openLapak) {
      openDetailLapak(target.dataset.openLapak);
    } else if (target.dataset.filterStruktur) {
      state.filterStruktur = target.dataset.filterStruktur;
      renderStruktur();
    } else if (target.dataset.filterBerita) {
      state.filterBerita = target.dataset.filterBerita;
      renderBerita();
    } else if (target.dataset.filterLaporan) {
      state.filterLaporanKat = target.dataset.filterLaporan;
      renderLaporan();
    } else if (target.dataset.filterLapak) {
      state.filterLapak = target.dataset.filterLapak;
      renderLapak();
    } else if (target.dataset.selectLayanan) {
      state.activeLayananId = target.dataset.selectLayanan;
      renderLayanan();
    } else if (target.dataset.supportLaporan) {
      e.stopPropagation();
      supportLaporan(target.dataset.supportLaporan);
    } else if (target.dataset.deleteLaporan) {
      e.stopPropagation();
      confirmDeleteLaporan(target.dataset.deleteLaporan);
    } else if (target.dataset.deleteLapak) {
      e.stopPropagation();
      confirmDeleteLapak(target.dataset.deleteLapak);
    } else if (target.dataset.removeKind) {
      const kind = target.dataset.removeKind;
      const idx = Number(target.dataset.removeIdx);
      const arr = kind === "laporan" ? state.laporanPhotos : state.lapakPhotos;
      if (!Number.isNaN(idx) && idx >= 0 && idx < arr.length) {
        arr.splice(idx, 1);
        renderUploadPreviews(kind);
      }
    }
  });

  // Tombol Escape untuk menutup modal & drawer
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    toggleDrawer(false);
    ["modalDialog", "modalDetailBerita", "modalDetailLaporan", "modalDetailLapak", "modalLaporan", "modalLapak"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.classList.contains("hidden")) closeModal(id);
    });
  });

  // Redraw grafik D3 saat ukuran layar berubah
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(state.resizeTimer);
    state.resizeTimer = setTimeout(() => renderKeuangan(), 220);
  });

  // Perubahan hash manual / tombol kembali browser
  window.addEventListener("hashchange", () => {
    const route = parseInitialRoute();
    navigate(route.page, { updateHash: false, scrollTarget: route.scrollTarget, scrollTop: !route.scrollTarget });
    if (route.id) {
      state.pendingDeepLink = { page: route.page, id: route.id };
      tryResolvePendingDeepLink();
    }
  });
};

// -------------------------------------------------------------------------
// 22. EKSPOS API PUBLIK KE WINDOW (DIPANGGIL index.html & live-overrides.js)
// -------------------------------------------------------------------------
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  applyIdentitasDesa,
  updateHeroStats,
  syncTahunSelect,
  renderKeuangan,
  renderTabelKeuangan,
  exportKeuanganCSV,
  renderStruktur,
  renderBillboard,
  renderLayananOnline,
  renderFormulir,
  renderLayanan,
  renderDarurat,
  renderLaporan,
  renderLapak,
  renderBerita
};

// -------------------------------------------------------------------------
// 23. BOOTSTRAP APLIKASI
// -------------------------------------------------------------------------
const bootstrap = () => {
  loadSupportedIds();
  getBrandLogoFallbacks();
  bindEvents();
  renderAll();

  const initialRoute = parseInitialRoute();
  navigate(initialRoute.page, {
    updateHash: false,
    scrollTarget: initialRoute.scrollTarget,
    scrollTop: false
  });
  if (initialRoute.id) {
    state.pendingDeepLink = { page: initialRoute.page, id: initialRoute.id };
  }

  initFirebase();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}