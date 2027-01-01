/**
 * =========================================================================
 * BERKAS: js/app.js (Hasil Penggabungan Opsi A: app1_2.js + Bagan 6 Tingkat)
 * FUNGSI UTAMA:
 * Mesin aplikasi SPA Portal Publik SIDURU Desa Sukapura (versi penuh).
 * Mencakup:
 *  1. Navigasi multi-halaman + deep-link URL hash (#berita/id, #laporan/id, #lapak/id)
 *  2. Sinkronisasi Firebase Firestore real-time & fallback mode lokal browser
 *  3. Integrasi penuh dengan `js/live-overrides.js?v=20270104` (pengaturan & sanitasi aman)
 *  4. Identitas Desa, Statistik Hero, Billboard/Spanduk Beranda, Pelayanan Online
 *  5. Struktur Organisasi 6 Tingkat (Kepala Desa -> Sekdes & BPD -> Kaur/Kasi ->
 *     Kadus -> Ketua RW -> Ketua RT) dengan toggle RT, pengurutan otomatis
 *     (angka & Romawi), penanda rangkap RW/RT, tombol WA langsung, zoom foto,
 *     serta kartu direktori pegawai potret anti-potong (`relative z-10`, `object-top`)
 *  6. Berita & Informasi multi-foto + modal detail + tombol berbagi multi-kanal
 *  7. Data Keuangan Desa (APBDes) dengan grafik D3.js (Donut & Bar) + ekspor CSV
 *  8. Alur Layanan (ceklis syarat interaktif) & Unduh Formulir Kependudukan
 *  9. Pos Darurat (kartu panggilan, log siaga tersensor, form -> Firestore + Bot Telegram + WA)
 * 10. Laporan Warga publik (1–5 foto Cloudinary, honeypot anti-spam, status, hapus milik sendiri, Bot Telegram)
 * 11. Lapak Warga UMKM (0–5 foto Cloudinary, filter, pencarian, WA penjual, bagikan)
 * 12. Lightbox galeri foto, dialog konfirmasi kustom (bebas alert/confirm), toast, anti-XSS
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
  uploadImageToCloudinary
} from "./firebase-config.js";

import {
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
  LIVE_PORTAL,
  loadLocalOverrides,
  attachPengaturanListeners
} from "./live-overrides.js?v=20270104";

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
  query,
  orderBy,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// 1. KONSTANTA APLIKASI & DATA CONTOH CADANGAN (KHUSUS MODE OFFLINE)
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

const KATEGORI_STRUKTUR = [
  "Semua",
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];

const KATEGORI_BERITA_DEFAULT = [
  "Semua",
  "Pengumuman",
  "Pembangunan",
  "Kegiatan Warga",
  "Kesehatan & Sosial",
  "Pelayanan"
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

const D3_PALETTE = [
  "#17806d",
  "#f59e0b",
  "#0284c7",
  "#10b981",
  "#6366f1",
  "#ea580c",
  "#0d9488",
  "#ec4899"
];

const LOCAL_OWNER_KEY = "siduru_owned_ids_v1";

const DEFAULT_BERITA_OFFLINE = [
  {
    id: "demo-br-1",
    judul: "Jadwal Pelayanan Administrasi & Posyandu Bulan Ini",
    kategori: "Pengumuman",
    ringkasan: "Pelayanan kantor desa buka Senin–Jumat pukul 08.00–15.00 WIB. Warga diimbau membawa fotokopi KK dan KTP-el asli saat mengurus surat.",
    isi: "Pemerintah Desa Sukapura menginformasikan kepada seluruh warga bahwa pelayanan administrasi kependudukan dilaksanakan setiap hari kerja Senin hingga Jumat pukul 08.00–15.00 WIB.\n\nBagi warga yang membutuhkan formulir F-1.02, F-1.03, F-1.06 maupun SPTJM, berkas sudah tersedia dan dapat diunduh langsung pada menu Layanan & Formulir di portal SIDURU.\n\nPosyandu balita dan lansia juga berjalan sesuai jadwal masing-masing dusun. Mari bersama menjaga kesehatan keluarga dan lingkungan.",
    penulis: "Pemdes Sukapura",
    tanggal: new Date().toISOString(),
    createdAtMs: Date.now() - 86400000 * 2,
    fotos: []
  }
];

const DEFAULT_LAPORAN_OFFLINE = [
  {
    id: "demo-lp-1",
    pelapor: "Contoh Laporan (Mode Lokal)",
    kategori: "Penerangan Jalan (PJU)",
    alamat: "Dusun Sukamaju RT 02 / RW 01",
    keterangan: "Contoh tampilan laporan warga ketika portal berjalan dalam mode penyimpanan lokal sementara (offline).",
    status: "Menunggu Verifikasi",
    tanggapan: "",
    createdAtMs: Date.now() - 86400000,
    fotos: []
  }
];

const DEFAULT_LAPAK_OFFLINE = [
  {
    id: "demo-umkm-1",
    jenis: "Kuliner & Makanan",
    namaUsaha: "Contoh Lapak UMKM Warga",
    pemilik: "Warga Desa Sukapura",
    whatsapp: "085885380809",
    alamat: "Desa Sukapura, Kec. Rawamerta",
    harga: "Mulai Rp 10.000",
    deskripsi: "Contoh katalog usaha lokal. Daftarkan produk kuliner, pertanian, warung, atau jasa Anda agar tampil langsung di portal SIDURU.",
    verified: true,
    createdAtMs: Date.now() - 86400000,
    fotos: []
  }
];

// -------------------------------------------------------------------------
// 2. STATE APLIKASI TERPUSAT
// -------------------------------------------------------------------------
const state = {
  currentPage: "beranda",
  firebaseActive: false,
  db: null,
  auth: null,
  currentUid: "",
  unsubs: [],
  connStatusLabel: "Menghubungkan...",
  connMode: "loading",

  // Koleksi data utama
  berita: [],
  laporan: [],
  lapak: [],
  daruratLog: [],

  // Flag apakah snapshot pertama sudah diterima (untuk deep-link modal)
  loadedFlags: {
    berita: false,
    laporan: false,
    lapak: false,
    darurat: false
  },

  // Filter aktif tiap halaman
  filterStruktur: "Semua",
  filterBerita: "Semua",
  filterLaporanKategori: "Semua",
  filterLapak: "Semua",
  activeLayananId: "",
  checkedSyaratMap: {}, // { [layananId]: Set<number> }
  selectedTahunKeuangan: "",

  // Indeks slide aktif billboard beranda & toggle daftar Ketua RT di bagan
  billboardIndex: 0,
  showBaganRt: true,

  // Buffer foto lokal sebelum diunggah (array of { id, dataUrl, fileName })
  pendingLaporanPhotos: [],
  pendingLapakPhotos: [],

  // Deep link tertunda dari URL hash (mis. #berita/abc123)
  pendingDeepLink: null,

  // Registry lightbox sementara
  lightboxPhotos: [],
  lightboxIndex: 0,
  lightboxTitle: "",

  // Timer resize D3
  resizeTimer: null
};

// -------------------------------------------------------------------------
// 3. UTILITAS KEAMANAN (ANTI-XSS), FORMAT, & CLIPBOARD
// -------------------------------------------------------------------------

/**
 * Mengamankan teks agar bebas injeksi HTML / XSS.
 */
const esc = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Format angka menjadi mata uang Rupiah penuh (Rp 1.250.000).
 */
const formatRupiah = (value = 0) => {
  const num = Number(value) || 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(num);
};

/**
 * Format Rupiah ringkas untuk label sumbu grafik (Rp 1,2 M / Rp 450 jt).
 */
const formatCompactRupiah = (value = 0) => {
  const num = Number(value) || 0;
  const abs = Math.abs(num);
  if (abs >= 1e9) return `Rp ${(num / 1e9).toFixed(1).replace(".", ",")} M`;
  if (abs >= 1e6) return `Rp ${(num / 1e6).toFixed(0)} jt`;
  if (abs >= 1e3) return `Rp ${(num / 1e3).toFixed(0)} rb`;
  return `Rp ${num}`;
};

/**
 * Format ukuran berkas menjadi KB / MB.
 */
const formatFileSize = (bytes = 0) => {
  const b = Number(bytes) || 0;
  if (b <= 0) return "";
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024)} KB`;
  return `${b} B`;
};

/**
 * Mengubah nilai tanggal (Firestore Timestamp / ISO string / number ms) menjadi epoch ms.
 */
const toMillis = (val) => {
  if (!val) return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "object" && typeof val.toMillis === "function") return val.toMillis();
  if (typeof val === "object" && typeof val.seconds === "number") return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Format tanggal Indonesia rapi (mis. 1 Jan 2027, 09.10 WIB).
 */
const formatTanggal = (item, includeTime = false) => {
  const ms = toMillis(item?.createdAtMs || item?.tanggal || item?.createdAt);
  if (!ms) return "-";
  const d = new Date(ms);
  const opts = includeTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "long", year: "numeric" };
  try {
    return new Intl.DateTimeFormat("id-ID", opts).format(d) + (includeTime ? " WIB" : "");
  } catch {
    return d.toLocaleDateString("id-ID");
  }
};

/**
 * Menyensor sebagian nomor HP di tampilan log publik demi privasi warga.
 */
const maskPhone = (phone = "") => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 7) return phone ? "***" : "-";
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
};

/**
 * Mengambil inisial 2 huruf dari nama untuk avatar default.
 */
const getInitials = (name = "") => {
  const parts = String(name || "")
    .replace(/^(h\.|hj\.|dr\.|bpk\.|ibu|sri|drs\.|ir\.)\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "SD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

/**
 * Avatar inisial gradien untuk kartu bagan dan direktori pegawai tanpa foto.
 */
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

/**
 * Mengubah teks polos berparagraf menjadi HTML aman dengan baris baru.
 */
const formatParagraphs = (text = "") => {
  const raw = String(text || "").trim();
  if (!raw) return `<p class="text-slate-500 italic">Tidak ada keterangan tambahan.</p>`;
  return raw
    .split(/\n{2,}/)
    .map((para) => `<p class="leading-relaxed">${esc(para).replace(/\n/g, "<br />")}</p>`)
    .join("");
};

/**
 * Salin teks ke clipboard dengan fallback textarea untuk browser lama / WebView.
 */
const copyToClipboard = async (text) => {
  const str = String(text || "");
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(str);
      return true;
    } catch {
      // Lanjut ke fallback
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

/**
 * Membuat tautan berbagi deep-link menuju halaman atau modal detail tertentu.
 */
const buildShareUrl = (type = "beranda", id = "") => {
  const base = window.location.href.split("#")[0].split("?")[0];
  if (!id) return `${base}#${encodeURIComponent(type)}`;
  return `${base}#${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
};

/**
 * Mendapatkan nomor WA Admin aktif pertama dari LIVE_PORTAL.waAdmin atau identitas.
 */
const getActiveAdminWa = () => {
  const list = Array.isArray(LIVE_PORTAL.waAdmin?.numbers) ? LIVE_PORTAL.waAdmin.numbers : [];
  const active = list.find((n) => n && n.aktif !== false && normalizeWaDigits(n.nomor).length >= 8);
  return normalizeWaDigits(
    active?.nomor || LIVE_PORTAL.identitas?.waKantor || IDENTITAS_DESA.waKantor || "085885380809"
  );
};

// -------------------------------------------------------------------------
// 4. MANAJEMEN KEPEMILIKAN KIRIMAN LOKAL (UNTUK HAPUS KIRIMAN SENDIRI)
// -------------------------------------------------------------------------
const loadOwnedIds = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_OWNER_KEY) || "{}");
    return {
      laporan: Array.isArray(raw.laporan) ? raw.laporan : [],
      lapak: Array.isArray(raw.lapak) ? raw.lapak : []
    };
  } catch {
    return { laporan: [], lapak: [] };
  }
};

const markOwnedId = (bucket, id) => {
  if (!id) return;
  try {
    const cur = loadOwnedIds();
    if (!Array.isArray(cur[bucket])) cur[bucket] = [];
    if (!cur[bucket].includes(id)) {
      cur[bucket].push(id);
      localStorage.setItem(LOCAL_OWNER_KEY, JSON.stringify(cur));
    }
  } catch {
    // Abaikan quota error
  }
};

const canDeleteItem = (bucket, item) => {
  if (!item || !item.id) return false;
  if (state.currentUid && item.authorUid && item.authorUid === state.currentUid) return true;
  const owned = loadOwnedIds();
  return Array.isArray(owned[bucket]) && owned[bucket].includes(item.id);
};

// -------------------------------------------------------------------------
// 5. TOAST NOTIFICATION, MODAL, SCROLL LOCK, & LOGO FALLBACK SVG
// -------------------------------------------------------------------------

/**
 * Menampilkan notifikasi toast di sudut kanan atas (tanpa alert()).
 */
const showToast = (message, type = "info", durationMs = 3800) => {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const palette = {
    success: "bg-emerald-700 text-white border-emerald-600",
    warning: "bg-amber-500 text-slate-950 border-amber-400",
    error: "bg-red-600 text-white border-red-500",
    info: "bg-slate-900 text-white border-slate-700"
  };
  const icons = {
    success: "fa-circle-check",
    warning: "fa-triangle-exclamation",
    error: "fa-circle-xmark",
    info: "fa-circle-info"
  };

  const el = document.createElement("div");
  el.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold transition-all duration-300 translate-y-[-8px] opacity-0 ${palette[type] || palette.info}`;
  el.innerHTML = `
    <i class="fa-solid ${icons[type] || icons.info} text-sm mt-0.5 shrink-0"></i>
    <span class="flex-1 leading-relaxed">${esc(message)}</span>
    <button type="button" class="opacity-80 hover:opacity-100 ml-1 shrink-0" aria-label="Tutup">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;
  const removeToast = () => {
    el.classList.add("opacity-0", "translate-y-[-8px]");
    setTimeout(() => el.remove(), 220);
  };
  el.querySelector("button")?.addEventListener("click", removeToast);
  container.appendChild(el);

  requestAnimationFrame(() => {
    el.classList.remove("opacity-0", "translate-y-[-8px]");
  });

  if (durationMs > 0) setTimeout(removeToast, durationMs);
};

/**
 * Mengunci/membuka scroll body sesuai modal atau drawer yang sedang terbuka.
 */
const syncScrollLock = () => {
  const ids = [
    "modalLaporan",
    "modalLapak",
    "modalDetailBerita",
    "modalDetailLaporan",
    "modalDetailLapak",
    "modalDialog",
    "mobileDrawer"
  ];
  const anyOpen = ids.some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains("hidden");
  });
  document.body.classList.toggle("overflow-hidden", anyOpen);
};

const openModal = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("hidden");
  el.classList.add("flex");
  syncScrollLock();
};

const closeModal = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("hidden");
  el.classList.remove("flex");
  syncScrollLock();
};

const toggleDrawer = (open) => {
  const el = document.getElementById("mobileDrawer");
  if (!el) return;
  el.classList.toggle("hidden", !open);
  syncScrollLock();
};

/**
 * Dialog konfirmasi modern pengganti `confirm()`.
 */
const showConfirmDialog = ({
  title = "Konfirmasi",
  message = "Apakah Anda yakin?",
  confirmLabel = "Ya, Lanjutkan",
  danger = false,
  onConfirm = null
}) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl ${danger ? "bg-red-100 text-red-600" : "bg-desa-100 text-desa-700"} flex items-center justify-center shrink-0 text-xl">
        <i class="fa-solid ${danger ? "fa-trash-can" : "fa-circle-question"}"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">${esc(title)}</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(message)}</p>
      </div>
    </div>
    <div class="flex gap-2 pt-2">
      <button type="button" id="dlgCancelBtn" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Batal</button>
      <button type="button" id="dlgConfirmBtn" class="flex-1 py-2.5 rounded-xl ${danger ? "bg-red-600 hover:bg-red-700" : "bg-desa-700 hover:bg-desa-800"} text-white font-extrabold text-xs">${esc(confirmLabel)}</button>
    </div>
  `;
  box.querySelector("#dlgCancelBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#dlgConfirmBtn")?.addEventListener("click", async () => {
    const btn = box.querySelector("#dlgConfirmBtn");
    if (btn) btn.disabled = true;
    try {
      if (typeof onConfirm === "function") await onConfirm();
    } finally {
      closeModal("modalDialog");
    }
  });
  openModal("modalDialog");
};

/**
 * Mengisi SVG cadangan jika logo Wikimedia gagal dimuat.
 */
const initLogoFallbacks = () => {
  const k1 = document.getElementById("logoKemendesFallback");
  if (k1 && !k1.innerHTML.trim()) {
    k1.innerHTML = `<svg viewBox="0 0 40 40" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#0e463c"/>
      <path d="M11 22 L20 12 L29 22 V30 H11 Z" fill="#f59e0b"/>
      <rect x="17.5" y="23" width="5" height="7" fill="#0e463c"/>
    </svg>`;
  }
  const k2 = document.getElementById("logoKarawangFallback");
  if (k2 && !k2.innerHTML.trim()) {
    k2.innerHTML = `<svg viewBox="0 0 40 40" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M6 7 H34 V22 C34 30 27 35 20 38 C13 35 6 30 6 22 Z" fill="#17806d" stroke="#f59e0b" stroke-width="2"/>
      <circle cx="20" cy="20" r="6" fill="#f59e0b"/>
    </svg>`;
  }
};

// -------------------------------------------------------------------------
// 6. KOMPRESI GAMBAR & LIGHTBOX MULTI-FOTO
// -------------------------------------------------------------------------

/**
 * Mengompresi gambar di browser menggunakan Canvas agar cepat diunggah di HP.
 */
const compressImageFile = (file, maxDim = 1280, quality = 0.78) =>
  new Promise((resolve, reject) => {
    if (!file || !/^image\//i.test(file.type)) {
      reject(new Error("Berkas yang dipilih bukan gambar."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung browser."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height / width) * maxDim);
            width = maxDim;
          } else {
            width = Math.round((width / height) * maxDim);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser tidak mendukung kompresi gambar."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });

/**
 * Membuka tampilan lightbox layar penuh untuk galeri foto maupun foto pegawai.
 */
const openLightbox = (photos = [], startIndex = 0, title = "") => {
  const safeList = (Array.isArray(photos) ? photos : []).filter((u) => isSafeImageSrc(u));
  if (safeList.length === 0) return;
  state.lightboxPhotos = safeList;
  state.lightboxIndex = Math.max(0, Math.min(startIndex, safeList.length - 1));
  state.lightboxTitle = String(title || "").trim();
  renderLightboxContent();
  openModal("modalDialog");
};

const renderLightboxContent = () => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  const photos = state.lightboxPhotos;
  const idx = state.lightboxIndex;
  const curUrl = photos[idx];
  const hasNav = photos.length > 1;
  const headerLabel = state.lightboxTitle
    ? `${state.lightboxTitle}${hasNav ? ` (${idx + 1}/${photos.length})` : ""}`
    : `Foto ${idx + 1} dari ${photos.length}`;

  box.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-bold text-slate-600 truncate">${esc(headerLabel)}</span>
      <button type="button" id="lbCloseBtn" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="relative rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center min-h-[220px] max-h-[65vh]">
      <img src="${esc(curUrl)}" alt="${esc(headerLabel)}" class="max-h-[65vh] w-auto object-contain mx-auto" />
      ${hasNav ? `
        <button type="button" id="lbPrevBtn" class="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center" aria-label="Foto sebelumnya">
          <i class="fa-solid fa-chevron-left"></i>
        </button>
        <button type="button" id="lbNextBtn" class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center" aria-label="Foto berikutnya">
          <i class="fa-solid fa-chevron-right"></i>
        </button>
      ` : ""}
    </div>
    ${hasNav ? `
      <div class="flex items-center justify-center gap-1.5 overflow-x-auto py-1">
        ${photos.map((p, i) => `
          <button type="button" data-lb-idx="${i}" class="w-12 h-12 rounded-xl overflow-hidden border-2 shrink-0 ${i === idx ? "border-desa-600 ring-2 ring-desa-200" : "border-slate-200 opacity-65"}">
            <img src="${esc(p)}" alt="Thumbnail ${i + 1}" class="w-full h-full object-cover" />
          </button>
        `).join("")}
      </div>
    ` : ""}
  `;

  box.querySelector("#lbCloseBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#lbPrevBtn")?.addEventListener("click", () => {
    state.lightboxIndex = (state.lightboxIndex - 1 + photos.length) % photos.length;
    renderLightboxContent();
  });
  box.querySelector("#lbNextBtn")?.addEventListener("click", () => {
    state.lightboxIndex = (state.lightboxIndex + 1) % photos.length;
    renderLightboxContent();
  });
  box.querySelectorAll("[data-lb-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lightboxIndex = Number(btn.dataset.lbIdx) || 0;
      renderLightboxContent();
    });
  });
};

// -------------------------------------------------------------------------
// 7. FITUR BERBAGI (WHATSAPP, FACEBOOK, X, TELEGRAM, EMAIL, SALIN LINK)
// -------------------------------------------------------------------------
const getItemForShare = (type, id) => {
  if (type === "berita") {
    const it = state.berita.find((b) => b.id === id);
    if (!it) return null;
    return { title: it.judul, text: `${it.judul}\n\n${String(it.ringkasan || it.isi || "").slice(0, 160)}...`, url: buildShareUrl("berita", id) };
  }
  if (type === "laporan") {
    const it = state.laporan.find((l) => l.id === id);
    if (!it) return null;
    return { title: `Laporan Warga: ${it.kategori}`, text: `Laporan Warga (${it.kategori}) — ${it.alamat}\nStatus: ${it.status || "Menunggu Verifikasi"}\n${String(it.keterangan || "").slice(0, 140)}`, url: buildShareUrl("laporan", id) };
  }
  if (type === "lapak") {
    const it = state.lapak.find((u) => u.id === id);
    if (!it) return null;
    return { title: `${it.namaUsaha} — Lapak UMKM Desa`, text: `${it.namaUsaha} (${it.jenis})\n${it.harga ? `Harga: ${it.harga}\n` : ""}Lokasi: ${it.alamat}`, url: buildShareUrl("lapak", id) };
  }
  return null;
};

const copyShareLink = async (type, id) => {
  const url = buildShareUrl(type, id);
  const ok = await copyToClipboard(url);
  if (ok) showToast("Tautan berhasil disalin!", "success", 2600);
  else showToast("Tidak dapat menyalin tautan otomatis.", "warning");
};

const shareItem = (type, id) => {
  const info = getItemForShare(type, id);
  if (!info) {
    showToast("Data untuk dibagikan tidak ditemukan.", "warning");
    return;
  }
  const box = document.getElementById("modalDialogContent");
  if (!box) return;

  const fullMsg = `${info.text}\n\nLihat selengkapnya:\n${info.url}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(fullMsg)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(info.url)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(info.url)}&text=${encodeURIComponent(info.text)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(info.title)}&url=${encodeURIComponent(info.url)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(info.title)}&body=${encodeURIComponent(fullMsg)}`;

  box.innerHTML = `
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 class="font-extrabold text-base text-slate-900">Bagikan Informasi</h3>
        <p class="text-xs text-slate-500 mt-0.5 line-clamp-1">${esc(info.title)}</p>
      </div>
      <button type="button" id="shCloseBtn" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-bold">
      <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition">
        <i class="fa-brands fa-whatsapp text-xl text-emerald-600"></i> WhatsApp
      </a>
      <a href="${esc(fbHref)}" target="_blank" rel="noopener noreferrer" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 transition">
        <i class="fa-brands fa-facebook text-xl text-blue-600"></i> Facebook
      </a>
      <a href="${esc(tgHref)}" target="_blank" rel="noopener noreferrer" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition">
        <i class="fa-brands fa-telegram text-xl text-sky-600"></i> Telegram
      </a>
      <a href="${esc(xHref)}" target="_blank" rel="noopener noreferrer" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-slate-100 text-slate-800 border border-slate-200 hover:bg-slate-200 transition">
        <i class="fa-brands fa-x-twitter text-xl"></i> X / Twitter
      </a>
      <a href="${esc(mailHref)}" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition">
        <i class="fa-solid fa-envelope text-xl text-amber-600"></i> Email
      </a>
      <button type="button" id="shIgBtn" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-pink-50 text-pink-800 border border-pink-200 hover:bg-pink-100 transition">
        <i class="fa-brands fa-instagram text-xl text-pink-600"></i> Instagram
      </button>
    </div>
    <div class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2">
      <input type="text" readonly value="${esc(info.url)}" class="flex-1 bg-transparent text-xs text-slate-600 outline-none truncate" />
      <button type="button" id="shCopyBtn" class="px-3 py-1.5 rounded-lg bg-desa-700 hover:bg-desa-800 text-white text-xs font-bold shrink-0">Salin</button>
    </div>
    ${typeof navigator.share === "function" ? `
      <button type="button" id="shNativeBtn" class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2">
        <i class="fa-solid fa-share-nodes"></i> Bagikan lewat Aplikasi Lain
      </button>
    ` : ""}
  `;

  box.querySelector("#shCloseBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#shCopyBtn")?.addEventListener("click", () => copyShareLink(type, id));
  box.querySelector("#shIgBtn")?.addEventListener("click", async () => {
    await copyToClipboard(fullMsg);
    showToast("Teks & link disalin! Siap ditempel di Story/Caption Instagram.", "success", 3600);
  });
  box.querySelector("#shNativeBtn")?.addEventListener("click", async () => {
    try {
      await navigator.share({ title: info.title, text: info.text, url: info.url });
    } catch {
      // User membatalkan share sheet
    }
  });
  openModal("modalDialog");
};

/**
 * Mengarahkan warga ke WhatsApp Admin bila ingin meminta penghapusan kiriman lama.
 */
const requestDeleteViaWa = (type, id) => {
  const adminWa = getActiveAdminWa();
  const label = type === "laporan" ? "Laporan Warga" : "Lapak UMKM";
  const link = buildShareUrl(type, id);
  const text = `Halo Admin SIDURU, saya pemilik ${label} berikut dan ingin mengajukan penghapusan/perubahan data:\n${link}`;
  window.open(`https://wa.me/${adminWa}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
};

// -------------------------------------------------------------------------
// 8. NAVIGASI SPA & PARSING DEEP-LINK HASH
// -------------------------------------------------------------------------
const navigate = (pageName = "beranda", options = {}) => {
  const cleanPage = VALID_PAGES.includes(pageName) ? pageName : "beranda";
  state.currentPage = cleanPage;

  // Tampilkan hanya section halaman aktif
  document.querySelectorAll(".page-section").forEach((sec) => {
    sec.classList.toggle("hidden", sec.id !== `page-${cleanPage}`);
  });

  // Update highlight navigasi desktop & tablet
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const isActive = btn.dataset.nav === cleanPage;
    if (btn.dataset.nav === "darurat") {
      btn.classList.toggle("ring-2", isActive);
      btn.classList.toggle("ring-red-300", isActive);
      return;
    }
    btn.classList.toggle("bg-desa-100", isActive);
    btn.classList.toggle("text-desa-900", isActive);
    btn.classList.toggle("font-extrabold", isActive);
    btn.classList.toggle("text-slate-600", !isActive);
    btn.classList.toggle("hover:bg-slate-100", !isActive);
  });

  // Update highlight bottom navigation HP
  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    if (btn.dataset.mnav === "darurat") return;
    const isActive = btn.dataset.mnav === cleanPage;
    btn.classList.toggle("text-desa-700", isActive);
    btn.classList.toggle("text-slate-400", !isActive);
  });

  // Render ulang visualisasi ukuran sensitif saat tab Keuangan dibuka
  if (cleanPage === "keuangan") {
    requestAnimationFrame(() => renderKeuangan());
  }

  if (!options.skipHash) {
    const targetHash = `#${cleanPage}`;
    if (window.location.hash !== targetHash) {
      history.replaceState(null, "", targetHash);
    }
  }
  if (!options.skipScroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

const handleHashRoute = () => {
  const raw = String(window.location.hash || "").replace(/^#/, "").trim();
  if (!raw) {
    navigate("beranda", { skipHash: true, skipScroll: true });
    return;
  }
  const [pagePart, idPart] = raw.split("/");
  const page = VALID_PAGES.includes(pagePart) ? pagePart : "beranda";
  navigate(page, { skipHash: true, skipScroll: true });

  if (idPart && ["berita", "laporan", "lapak"].includes(page)) {
    state.pendingDeepLink = { type: page, id: decodeURIComponent(idPart) };
    tryResolvePendingDeepLink();
  }
};

const tryResolvePendingDeepLink = () => {
  const dl = state.pendingDeepLink;
  if (!dl) return;
  if (dl.type === "berita" && state.berita.some((x) => x.id === dl.id)) {
    state.pendingDeepLink = null;
    openDetailBerita(dl.id);
  } else if (dl.type === "laporan" && state.laporan.some((x) => x.id === dl.id)) {
    state.pendingDeepLink = null;
    openDetailLaporan(dl.id);
  } else if (dl.type === "lapak" && state.lapak.some((x) => x.id === dl.id)) {
    state.pendingDeepLink = null;
    openDetailLapak(dl.id);
  }
};

// -------------------------------------------------------------------------
// 9. STATUS KONEKSI & DIALOG INFORMASI PORTAL
// -------------------------------------------------------------------------
const setConnectionStatus = (mode, text) => {
  state.connMode = mode;
  state.connStatusLabel = text;
  const dot = document.getElementById("connDot");
  const txt = document.getElementById("connText");
  if (txt) txt.textContent = text;
  if (!dot) return;

  dot.className = "w-2 h-2 rounded-full shrink-0";
  if (mode === "online") {
    dot.classList.add("bg-emerald-500");
  } else if (mode === "online-warn") {
    dot.classList.add("bg-amber-400");
  } else if (mode === "offline") {
    dot.classList.add("bg-amber-500");
  } else {
    dot.classList.add("bg-amber-400", "animate-pulse");
  }
};

const showConnectionInfoDialog = () => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  const isOnline = state.firebaseActive;
  const tgUrl = String(window.SIDURU_TELEGRAM_WEBAPP_URL || "").trim();
  const tgReady = /^https:\/\/script\.google\.com\/.+\/exec(\?.*)?$/i.test(tgUrl);

  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl ${isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"} flex items-center justify-center shrink-0 text-xl">
        <i class="fa-solid ${isOnline ? "fa-database" : "fa-cloud-arrow-down"}"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">Status Koneksi Portal</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(state.connStatusLabel)}</p>
      </div>
    </div>
    <div class="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Mode Penyimpanan</span>
        <span class="font-bold text-slate-900 text-right">${isOnline ? "Firebase Real-Time" : "Penyimpanan Lokal Browser"}</span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Unggah Foto</span>
        <span class="font-bold text-slate-900 text-right">Cloudinary CDN</span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Bot Telegram Admin</span>
        <span class="font-bold ${tgReady ? "text-emerald-700" : "text-amber-700"} text-right">${tgReady ? "Terhubung (/exec)" : "Belum Dikonfigurasi"}</span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">ID Sesi</span>
        <span class="font-mono text-[11px] text-slate-700 truncate max-w-[175px]">${esc(state.currentUid || "Lokal")}</span>
      </div>
    </div>
    <button type="button" id="connDlgOk" class="w-full py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-bold text-xs">Mengerti</button>
  `;
  box.querySelector("#connDlgOk")?.addEventListener("click", () => closeModal("modalDialog"));
  openModal("modalDialog");
};

// -------------------------------------------------------------------------
// 10. IDENTITAS DESA & STATISTIK HERO
// -------------------------------------------------------------------------
const setText = (id, value) => {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value ?? "");
};

const setHref = (id, url) => {
  const el = document.getElementById(id);
  if (el && isSafeUrl(url)) el.setAttribute("href", url);
};

const applyIdentitasDesa = () => {
  const info = LIVE_PORTAL.identitas || IDENTITAS_DESA || {};
  const namaPemdes = info.namaPemdes || "Pemerintah Desa Sukapura";
  const namaDesa = info.namaDesa || "Desa Sukapura";
  const akronim = info.akronimPanjang || "Sistem Informasi Desa Unggul Rempug Uninga";
  const alamatSingkat = info.alamatSingkat || "Desa Sukapura, Kec. Rawamerta, Kab. Karawang 41382";
  const alamatLengkap = info.alamatLengkap || alamatSingkat;
  const jamTopbar = info.jamLayananTopbar || "Senin–Jumat: 08.00–15.00 WIB";
  const jamDetail = info.jamLayananDetail || jamTopbar;
  const email = info.emailResmi || "pemdes.sukapura@rawamerta.karawangkab.go.id";
  const telp = info.teleponKantor || info.waKantor || "085885380809";
  const mapsUrl = isSafeUrl(info.googleMapsUrl)
    ? info.googleMapsUrl
    : "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9";
  const wilayah = info.wilayahRingkas || `${info.kecamatan || "Kec. Rawamerta"}, ${info.kabupaten || "Kab. Karawang"} ${info.kodePos || "41382"}`;

  setText("topAlamatText", alamatSingkat);
  setHref("topAlamatLink", mapsUrl);
  setText("topJamLayanan", jamTopbar);
  setText("headerNamaDesa", namaPemdes);
  setText("headerAkronim", akronim);
  setText("drawerNamaDesa", `Menu Resmi ${namaDesa}`);
  setHref("drawerMapsLink", mapsUrl);
  setText("drawerWilayahText", wilayah);

  setText("heroBadgeWilayah", `Portal Digital Resmi • ${info.kecamatan || "Kec. Rawamerta"}, ${info.kabupaten || "Kab. Karawang"}`);
  setText("heroNamaDesaTitle", namaDesa);

  setText("kantorHeading", `Kunjungi Kantor ${namaDesa}`);
  setText("kantorAlamatText", alamatLengkap);
  setText("kantorJamText", jamDetail);
  setText("kantorTeleponText", telp);
  setText("kantorEmailText", email);
  setHref("kantorMapsBtn", mapsUrl);
  setText("petaCardTitle", `Kantor ${namaDesa}`);
  setText("petaCardSub", wilayah);
  setHref("petaCardLink", mapsUrl);

  setText("footerNamaDesa", namaDesa);
  const fDesc = document.getElementById("footerDeskripsi");
  if (fDesc) {
    fDesc.innerHTML = `<strong class="text-slate-900">${esc(akronim)}</strong> — Platform keterbukaan informasi publik, layanan masyarakat, pos tanggap darurat, dan katalog UMKM ${esc(namaDesa)}.`;
  }
  const fEmail = document.getElementById("footerKontakEmail");
  if (fEmail) fEmail.innerHTML = `<i class="fa-solid fa-envelope text-desa-600 mr-1.5"></i>${esc(email)}`;
  const fTelp = document.getElementById("footerKontakTelp");
  if (fTelp) fTelp.innerHTML = `<i class="fa-solid fa-phone text-desa-600 mr-1.5"></i>${esc(telp)}`;
  setHref("footerMapsLink", mapsUrl);
  const yearNow = new Date().getFullYear();
  const fCopy = document.getElementById("footerCopyright");
  if (fCopy) {
    fCopy.innerHTML = `© ${yearNow} ${esc(namaPemdes)}, ${esc(info.kecamatan || "Kec. Rawamerta")}, ${esc(info.kabupaten || "Kab. Karawang")} — Dibangun dengan semangat <em>Rempug &amp; Uninga</em>.`;
  }
};

const updateHeroStats = () => {
  const st = IDENTITAS_DESA.statistik || {};
  setText("statPenduduk", st.penduduk || "4.628");
  setText("statKK", st.kk || "±1.410 KK");
  setText("statWilayah", st.dusun || "3 Dusun");
  setText("statRwRt", st.rwRt || "6 RW • 18 RT");
  setText("statTotalLaporan", String(state.laporan.length));
  setText("statTotalLapak", String(state.lapak.length));

  const years = Object.keys(DATA_KEUANGAN || {}).sort((a, b) => b.localeCompare(a));
  const latestYear = years[0] || "2026";
  const rows = Array.isArray(DATA_KEUANGAN[latestYear]) ? DATA_KEUANGAN[latestYear] : [];
  const belanjaRows = rows.filter((r) => r.tipe === "Belanja");
  const totPagu = belanjaRows.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const totReal = belanjaRows.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const pct = totPagu > 0 ? Math.min(100, Math.round((totReal / totPagu) * 100)) : 0;

  setText("heroBadgeTahun", `TH ${latestYear}`);
  setText("heroLabelApbdes", `Realisasi APBDes ${latestYear}`);
  setText("heroPersenApbdes", `${pct}%`);
  const bar = document.getElementById("heroBarApbdes");
  if (bar) bar.style.width = `${pct}%`;
};

// -------------------------------------------------------------------------
// 11. BILLBOARD / SPANDUK BERANDA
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
  const ctaTarget = String(item.ctaTarget || "").trim();
  const isExternalCta = isSafeUrl(ctaTarget);
  const isPageCta = VALID_PAGES.includes(ctaTarget);

  let ctaHtml = "";
  if (item.ctaLabel && isExternalCta) {
    ctaHtml = `<a href="${esc(ctaTarget)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-desa-700 hover:bg-desa-800 text-white text-xs font-bold transition shadow-sm">${esc(item.ctaLabel)} <i class="fa-solid fa-arrow-up-right-from-square"></i></a>`;
  } else if (item.ctaLabel && isPageCta) {
    ctaHtml = `<button type="button" data-bb-nav="${esc(ctaTarget)}" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-desa-700 hover:bg-desa-800 text-white text-xs font-bold transition shadow-sm">${esc(item.ctaLabel)} <i class="fa-solid fa-arrow-right"></i></button>`;
  }

  container.innerHTML = `
    <div class="bg-gradient-to-br from-desa-900 via-desa-800 to-emerald-900 rounded-3xl overflow-hidden shadow-card text-white">
      <div class="grid grid-cols-1 ${hasPhoto ? "lg:grid-cols-12" : ""} items-center">
        ${hasPhoto ? `
          <div class="lg:col-span-5 h-56 lg:h-full min-h-[220px] bg-slate-900/40 relative overflow-hidden">
            <img src="${esc(item.foto)}" alt="${esc(item.judul)}" class="w-full h-full object-cover" />
          </div>
        ` : ""}
        <div class="${hasPhoto ? "lg:col-span-7" : ""} p-6 sm:p-8 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-padi-400/20 border border-padi-400/40 text-padi-100 text-[11px] font-bold">
              <i class="fa-solid fa-bullhorn text-padi-400"></i> ${esc(item.badge || "Informasi Desa")}
            </span>
            ${activeItems.length > 1 ? `
              <div class="flex items-center gap-1.5">
                <button type="button" id="bbPrevBtn" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs" aria-label="Sebelumnya"><i class="fa-solid fa-chevron-left"></i></button>
                <span class="text-[11px] text-emerald-100 font-semibold">${state.billboardIndex + 1}/${activeItems.length}</span>
                <button type="button" id="bbNextBtn" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs" aria-label="Berikutnya"><i class="fa-solid fa-chevron-right"></i></button>
              </div>
            ` : ""}
          </div>
          <h2 class="text-xl sm:text-2xl font-black leading-snug">${esc(item.judul)}</h2>
          <p class="text-xs sm:text-sm text-emerald-50/90 leading-relaxed whitespace-pre-line">${esc(item.isi)}</p>
          ${ctaHtml ? `<div class="pt-1">${ctaHtml}</div>` : ""}
        </div>
      </div>
    </div>
  `;

  container.querySelector("[data-bb-nav]")?.addEventListener("click", (e) => {
    navigate(e.currentTarget.dataset.bbNav);
  });
  container.querySelector("#bbPrevBtn")?.addEventListener("click", () => {
    state.billboardIndex = (state.billboardIndex - 1 + activeItems.length) % activeItems.length;
    renderBillboard();
  });
  container.querySelector("#bbNextBtn")?.addEventListener("click", () => {
    state.billboardIndex = (state.billboardIndex + 1) % activeItems.length;
    renderBillboard();
  });
};

// -------------------------------------------------------------------------
// 12. PELAYANAN ONLINE KABUPATEN KARAWANG
// -------------------------------------------------------------------------
const renderLayananOnline = () => {
  const list = Array.isArray(LIVE_PORTAL.layananOnline) ? LIVE_PORTAL.layananOnline : [];
  const strip = document.getElementById("homeLayananOnlineStrip");
  const grid = document.getElementById("gridLayananOnline");

  if (strip) {
    strip.innerHTML = list.slice(0, 5).map((it) => {
      const color = isSafeHexColor(it.warna, "#17806d");
      const href = isSafeUrl(it.url) ? it.url : "#";
      return `
        <a href="${esc(href)}" target="_blank" rel="noopener noreferrer"
           class="card-hover p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white flex flex-col gap-2.5 transition">
          <div class="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm" style="background-color:${color};">
            <i class="fa-solid ${esc(it.icon || "fa-globe")}"></i>
          </div>
          <div class="min-w-0">
            <p class="font-bold text-xs text-slate-900 leading-tight line-clamp-2">${esc(it.nama)}</p>
            <p class="text-[10px] text-slate-500 truncate mt-0.5">${esc(it.instansi)}</p>
          </div>
        </a>
      `;
    }).join("");
  }

  if (grid) {
    if (list.length === 0) {
      grid.innerHTML = `<div class="col-span-full text-center py-12 bg-white rounded-3xl border border-slate-200 text-slate-500 text-sm">Belum ada tautan pelayanan online tersedia.</div>`;
      return;
    }
    grid.innerHTML = list.map((it) => {
      const color = isSafeHexColor(it.warna, "#17806d");
      const href = isSafeUrl(it.url) ? it.url : "#";
      return `
        <article class="card-hover bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="w-12 h-12 rounded-2xl text-white flex items-center justify-center text-xl shadow-md shrink-0" style="background-color:${color};">
                <i class="fa-solid ${esc(it.icon || "fa-globe")}"></i>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">Eksternal Resmi</span>
            </div>
            <div>
              <h2 class="font-extrabold text-base text-slate-900">${esc(it.nama)}</h2>
              <p class="text-xs font-semibold text-desa-700 mt-0.5">${esc(it.instansi)}</p>
              <p class="text-xs text-slate-600 mt-2 leading-relaxed">${esc(it.deskripsi || "Layanan online resmi terintegrasi.")}</p>
            </div>
          </div>
          <a href="${esc(href)}" target="_blank" rel="noopener noreferrer"
             class="w-full py-2.5 rounded-xl bg-desa-50 hover:bg-desa-700 text-desa-900 hover:text-white border border-desa-200 font-bold text-xs transition flex items-center justify-center gap-2">
            <span>Buka Layanan</span>
            <i class="fa-solid fa-arrow-up-right-from-square"></i>
          </a>
        </article>
      `;
    }).join("");
  }
};

// -------------------------------------------------------------------------
// 13. HALAMAN 1: STRUKTUR ORGANISASI & BAGAN 6 TINGKAT (OPSI A)
// -------------------------------------------------------------------------
const classifyStrukturForHierarchy = (list) => {
  const kades = [];
  const sekdes = [];
  const bpd = [];
  const perangkatInti = [];
  const kadus = [];
  const ketuaRw = [];
  const ketuaRt = [];
  const kewilayahanLain = [];

  const usedIds = new Set();
  const mark = (m) => usedIds.add(m.id);

  // Tahap 1: Prioritaskan slot bagan resmi (kades, sekdes, staf1..staf4)
  list.forEach((m) => {
    const slot = String(m.baganSlot || "").toLowerCase();
    if (slot === "kades") {
      kades.push(m);
      mark(m);
    } else if (slot === "sekdes") {
      sekdes.push(m);
      mark(m);
    } else if (/^staf[1-4]$/.test(slot)) {
      perangkatInti.push(m);
      mark(m);
    }
  });

  // Tahap 2: Klasifikasi dinamis sisa data dari Firebase / data.js
  list.forEach((m) => {
    if (usedIds.has(m.id)) return;
    const jabLow = String(m.jabatan || "").trim().toLowerCase();
    const kat = String(m.kategori || "").trim();

    const isKades = /kepala\s+desa|\bkades\b|\bkuwu\b/.test(jabLow) && !/wakil|plh|sekretaris|bpd/.test(jabLow);
    const isSekdes = /sekretaris\s+desa|\bsekdes\b|\bcarik\b/.test(jabLow);
    const isBpd = /\bbpd\b|badan\s+permusyawaratan/.test(jabLow);
    const isKadus = /kepala\s+dusun|\bkadus\b|\bkasun\b|kewilayahan/.test(jabLow);
    const hasRw = /\brw\b|\brukun\s+warga\b/.test(jabLow);
    const hasRt = /\brt\b|\brukun\s+tetangga\b/.test(jabLow);
    const isKader = kat === "Kader Posyandu" || /posyandu|bidan|kader/.test(jabLow);
    const isLembagaNonBpd = kat === "BPD & Lembaga" && !isBpd;

    if (isKades && kades.length === 0) {
      kades.push(m);
      mark(m);
    } else if (isSekdes && sekdes.length === 0) {
      sekdes.push(m);
      mark(m);
    } else if (isBpd) {
      bpd.push(m);
      mark(m);
    } else if (isKadus) {
      kadus.push(m);
      mark(m);
    } else if (hasRw && !hasRt) {
      ketuaRw.push(m);
      mark(m);
    } else if (hasRt && !hasRw) {
      ketuaRt.push(m);
      mark(m);
    } else if (hasRw && hasRt) {
      // Jabatan rangkap (contoh: "Ketua RW 01 / RT 01") tampil di RW dan RT
      ketuaRw.push(m);
      ketuaRt.push({ ...m, _rangkapRwRt: true });
      mark(m);
    } else if (kat === "Kadus & RT/RW") {
      kewilayahanLain.push(m);
      mark(m);
    } else if (
      !isKader &&
      !isLembagaNonBpd &&
      (kat === "Pimpinan & Perangkat" ||
        /\b(kaur|kasi|bendahara|operator|staf|staff|tata\s+usaha|pelayanan|pemerintahan|kesejahteraan|kesra|keuangan|perencanaan|umum|ekbang)\b/.test(jabLow))
    ) {
      perangkatInti.push(m);
      mark(m);
    }
  });

  const extractOrderNum = (str) => {
    const s = String(str || "");
    const matchNum = s.match(/(?:dusun|rw|rt)\s*\.?\s*0*(\d+)/i);
    if (matchNum) return Number(matchNum[1]);
    const matchRoman = s.match(/(?:dusun|rw|rt)\s+(iii|ii|iv|vi|vii|viii|ix|x|v|i)\b/i);
    if (matchRoman) {
      const map = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
      return map[matchRoman[1].toLowerCase()] || 999;
    }
    const anyNum = s.match(/\d+/);
    return anyNum ? Number(anyNum[0]) : 999;
  };

  const naturalSort = (arr) =>
    [...arr].sort((a, b) => {
      const na = extractOrderNum(`${a.jabatan} ${a.wilayah}`);
      const nb = extractOrderNum(`${b.jabatan} ${b.wilayah}`);
      if (na !== nb) return na - nb;
      return String(a.jabatan || a.nama).localeCompare(String(b.jabatan || b.nama), "id");
    });

  return {
    kades,
    sekdes,
    bpd,
    perangkatInti,
    kadus: naturalSort(kadus),
    ketuaRw: naturalSort(ketuaRw),
    ketuaRt: naturalSort(ketuaRt),
    kewilayahanLain: naturalSort(kewilayahanLain)
  };
};

const renderOrgNodeHtml = (m, variant = "staf") => {
  const c0 = isSafeHexColor(m.color?.[0], "#1c927d");
  const c1 = isSafeHexColor(m.color?.[1], "#0f4a3f");
  const hasFoto = isSafeImageSrc(m.foto);
  const waDigits = normalizeWaDigits(m.wa);

  const isPrimary = variant === "kades";
  const isSekdes = variant === "sekdes";
  const isCompact = variant === "rw" || variant === "rt";
  const isBpd = variant === "bpd";

  const cardStyles = {
    kades: "org-card org-card--kades",
    sekdes: "org-card org-card--sekdes",
    bpd: "org-card org-card--bpd",
    staf: "org-card org-card--staf",
    kadus: "org-card org-card--kadus",
    rw: "org-card org-card--rw",
    rt: "org-card org-card--rt"
  };

  const avaStyles = isPrimary
    ? "org-ava org-ava--lg"
    : isSekdes
      ? "org-ava org-ava--md"
      : isCompact
        ? "org-ava org-ava--xs"
        : "org-ava org-ava--sm";

  const roleStyles = isPrimary
    ? "org-role--kades"
    : isBpd
      ? "org-role--bpd"
      : variant === "rw"
        ? "org-role--rw"
        : variant === "rt"
          ? "org-role--rt"
          : "org-role--teal";

  const nameStyles = isPrimary ? "org-name--kades" : isSekdes ? "org-name--sekdes" : "org-name--small";

  return `
    <div class="${cardStyles[variant] || cardStyles.staf}">
      <div class="${avaStyles} ${hasFoto ? "cursor-zoom-in" : ""}"
           ${hasFoto ? `data-zoom-pegawai="${esc(m.foto)}" data-zoom-title="${esc(`${m.nama} — ${m.jabatan}`)}" title="Ketuk untuk lihat foto penuh"` : ""}>
        ${hasFoto
          ? `<img src="${esc(m.foto)}" alt="${esc(m.nama)}" class="foto-pegawai-cover w-full h-full object-cover object-top block" />`
          : getAvatarFallbackSvg(c0, c1, getInitials(m.nama))}
      </div>
      <p class="org-role ${roleStyles}">${esc(m.jabatan)}</p>
      <p class="org-name ${nameStyles}">${esc(m.nama)}</p>
      ${m.wilayah && !isPrimary && !isBpd ? `<p class="org-sub">${esc(m.wilayah)}</p>` : ""}
      ${m._rangkapRwRt ? `<span class="org-flag">Rangkap RW &amp; RT</span>` : ""}
      ${waDigits.length >= 8 ? `
        <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Assalamu'alaikum ${m.nama} (${m.jabatan}), saya warga ingin berkonsultasi melalui SIDURU.`)}"
           target="_blank" rel="noopener noreferrer" class="org-wa" title="Hubungi ${esc(m.nama)} via WhatsApp">
          <i class="fa-brands fa-whatsapp"></i> WA
        </a>
      ` : ""}
    </div>
  `;
};

const renderOrgEmptyHint = (label) => `
  <div class="w-full py-4 px-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-center text-[11px] text-slate-500">
    <i class="fa-regular fa-address-card text-slate-400 mr-1"></i>
    Data <strong>${esc(label)}</strong> belum diisi. Tambahkan melalui Panel Admin (menu Struktur Organisasi) agar otomatis muncul di bagan ini.
  </div>
`;

const renderStruktur = () => {
  const filterWrap = document.getElementById("filterStruktur");
  const hierarchyBox = document.getElementById("orgHierarchyBox");
  const grid = document.getElementById("gridStruktur");
  const searchInput = document.getElementById("searchStruktur");
  const keyword = String(searchInput?.value || "").trim().toLowerCase();

  if (filterWrap) {
    filterWrap.innerHTML = KATEGORI_STRUKTUR.map((kat) => {
      const active = state.filterStruktur === kat;
      return `<button type="button" data-kat-struktur="${esc(kat)}" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${active ? "bg-desa-800 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-desa-50"}">${esc(kat)}</button>`;
    }).join("");
    filterWrap.querySelectorAll("[data-kat-struktur]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterStruktur = btn.dataset.katStruktur;
        renderStruktur();
      });
    });
  }

  const list = Array.isArray(DATA_STRUKTUR) ? DATA_STRUKTUR : [];

  // Render bagan hierarki 6 tingkat lengkap & responsif (selalu tampil selama data ada)
  if (hierarchyBox) {
    hierarchyBox.className = "bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-soft";
    if (list.length === 0) {
      hierarchyBox.classList.add("hidden");
    } else {
      hierarchyBox.classList.remove("hidden");
      const tier = classifyStrukturForHierarchy(list);
      const rwCount = tier.ketuaRw.length;
      const rtCount = tier.ketuaRt.length;

      hierarchyBox.innerHTML = `
        <div class="org-bagan">
          <div class="text-center mb-5">
            <p class="text-[11px] font-bold uppercase tracking-wider text-desa-700">Bagan Kepemimpinan &amp; Kewilayahan Desa</p>
            <p class="text-[11px] text-slate-500 mt-0.5">Struktur resmi mulai dari Kepala Desa hingga Ketua RT</p>
          </div>

          <!-- TINGKAT 1: KEPALA DESA -->
          <div class="org-tier">
            <div class="org-tier-head org-tier-head--plain">
              <span class="org-pill org-pill--dark">1. Kepala Desa</span>
            </div>
            <div class="w-full flex justify-center">
              ${tier.kades.length > 0
                ? tier.kades.map((k) => renderOrgNodeHtml(k, "kades")).join("")
                : renderOrgEmptyHint("Kepala Desa")}
            </div>
          </div>

          <div class="org-line-v h-7"></div>

          <!-- TINGKAT 2: SEKRETARIS DESA (+ KOORDINASI BPD) -->
          <div class="org-tier">
            <div class="org-tier-head org-tier-head--plain">
              <span class="org-pill org-pill--mint">2. Sekretaris Desa${tier.bpd.length > 0 ? " &amp; BPD" : ""}</span>
            </div>
            <div class="w-full flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-0">
              <div class="flex justify-center w-full sm:w-auto">
                ${tier.sekdes.length > 0
                  ? tier.sekdes.map((s) => renderOrgNodeHtml(s, "sekdes")).join("")
                  : renderOrgEmptyHint("Sekretaris Desa")}
              </div>
              ${tier.bpd.length > 0 ? `
                <div class="hidden sm:flex items-center px-2">
                  <div class="w-8 border-t-2 border-dashed border-amber-300"></div>
                </div>
                <div class="sm:hidden border-l-2 border-dashed border-amber-300 h-4"></div>
                <div class="flex flex-col items-center gap-2 w-full sm:w-auto">
                  <span class="text-[9px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">Mitra / Pengawas</span>
                  <div class="flex flex-wrap justify-center gap-2">
                    ${tier.bpd.map((b) => renderOrgNodeHtml(b, "bpd")).join("")}
                  </div>
                </div>
              ` : ""}
            </div>
          </div>

          <div class="org-line-v h-7"></div>

          <!-- TINGKAT 3: PERANGKAT INTI (KAUR & KASI) -->
          <div class="org-tier">
            <div class="org-tier-head">
              <span class="org-tier-head__line"></span>
              <span class="org-pill org-pill--mint">3. Perangkat Inti (Kaur &amp; Kasi) • ${tier.perangkatInti.length} Orang</span>
              <span class="org-tier-head__line"></span>
            </div>
            ${tier.perangkatInti.length > 0
              ? `<div class="org-grid">
                   ${tier.perangkatInti.map((s) => renderOrgNodeHtml(s, "staf")).join("")}
                 </div>`
              : `<div class="w-full max-w-md">${renderOrgEmptyHint("Kaur & Kasi")}</div>`}
          </div>

          <div class="org-line-v h-7"></div>

          <!-- TINGKAT 4: KEPALA DUSUN (KADUS) -->
          <div class="org-tier">
            <div class="org-tier-head">
              <span class="org-tier-head__line"></span>
              <span class="org-pill org-pill--teal">4. Kepala Dusun (Kadus) • ${tier.kadus.length} Orang</span>
              <span class="org-tier-head__line"></span>
            </div>
            ${tier.kadus.length > 0
              ? `<div class="org-grid">
                   ${tier.kadus.map((d) => renderOrgNodeHtml(d, "kadus")).join("")}
                 </div>`
              : `<div class="w-full max-w-md">${renderOrgEmptyHint("Kepala Dusun (Kadus)")}</div>`}
          </div>

          <div class="org-line-v h-7"></div>

          <!-- TINGKAT 5: KETUA RW -->
          <div class="org-tier">
            <div class="org-tier-head">
              <span class="org-tier-head__line"></span>
              <span class="org-pill org-pill--sky">5. Ketua RW (Rukun Warga) • ${rwCount} Orang</span>
              <span class="org-tier-head__line"></span>
            </div>
            ${rwCount > 0
              ? `<div class="org-grid">
                   ${tier.ketuaRw.map((rw) => renderOrgNodeHtml(rw, "rw")).join("")}
                 </div>`
              : `<div class="w-full max-w-md">${renderOrgEmptyHint("Ketua RW")}</div>`}
          </div>

          <div class="org-line-v h-7"></div>

          <!-- TINGKAT 6: KETUA RT (DAPAT DIBUKA/TUTUP AGAR RAPI DI LAYAR HP) -->
          <div class="org-tier">
            <div class="org-tier-head">
              <span class="org-tier-head__line"></span>
              <div class="flex items-center justify-center gap-2 shrink-0">
                <span class="org-pill org-pill--ink">6. Ketua RT • ${rtCount} Orang</span>
                ${rtCount > 0 ? `
                  <button type="button" id="btnToggleBaganRt"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold transition">
                    <i class="fa-solid ${state.showBaganRt ? "fa-chevron-up" : "fa-chevron-down"}"></i>
                    <span>${state.showBaganRt ? "Ringkas" : "Tampilkan"}</span>
                  </button>
                ` : ""}
              </div>
              <span class="org-tier-head__line"></span>
            </div>

            ${rtCount > 0
              ? (state.showBaganRt
                  ? `<div class="org-grid">
                       ${tier.ketuaRt.map((rt) => renderOrgNodeHtml(rt, "rt")).join("")}
                     </div>`
                  : `<p class="text-[11px] text-slate-500 italic">Daftar ${rtCount} Ketua RT disembunyikan sementara. Ketuk "Tampilkan" untuk membuka.</p>`)
              : `<div class="w-full max-w-md">${renderOrgEmptyHint("Ketua RT")}</div>`}
          </div>

          ${tier.kewilayahanLain.length > 0 ? `
            <div class="org-tier pt-5 mt-5 border-t border-dashed border-slate-200">
              <div class="org-tier-head">
                <span class="org-tier-head__line"></span>
                <span class="org-pill org-pill--mint">Pengurus Kewilayahan Lainnya • ${tier.kewilayahanLain.length} Orang</span>
                <span class="org-tier-head__line"></span>
              </div>
              <div class="org-grid">
                ${tier.kewilayahanLain.map((x) => renderOrgNodeHtml(x, "rt")).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      `;

      hierarchyBox.querySelector("#btnToggleBaganRt")?.addEventListener("click", () => {
        state.showBaganRt = !state.showBaganRt;
        renderStruktur();
      });
    }
  }

  // Render kartu direktori pegawai (foto potret berada di depan banner z-10 & anti-potong kepala)
  if (grid) {
    const filtered = list.filter((m) => {
      const matchKat = state.filterStruktur === "Semua" || m.kategori === state.filterStruktur;
      const hay = `${m.nama} ${m.jabatan} ${m.wilayah || ""} ${m.tugas || ""}`.toLowerCase();
      return matchKat && (!keyword || hay.includes(keyword));
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300">Tidak ada perangkat desa yang sesuai pencarian.</div>`;
    } else {
      grid.innerHTML = filtered.map((m) => {
        const c0 = isSafeHexColor(m.color?.[0], "#064e3b");
        const c1 = isSafeHexColor(m.color?.[1], "#047857");
        const hasFoto = isSafeImageSrc(m.foto);
        const waDigits = normalizeWaDigits(m.wa);
        return `
          <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
            <div>
              <div class="h-16 relative z-0" style="background: linear-gradient(135deg, ${c0}, ${c1});">
                <span class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold backdrop-blur-sm">${esc(m.kategori)}</span>
              </div>
              <div class="px-5 pb-4 -mt-11 relative z-10">
                <div class="relative z-10 w-[88px] h-[108px] rounded-2xl overflow-hidden border-4 border-white shadow-md bg-slate-100 mb-3 ${hasFoto ? "cursor-zoom-in" : ""}"
                     ${hasFoto ? `data-zoom-pegawai="${esc(m.foto)}" data-zoom-title="${esc(`${m.nama} — ${m.jabatan}`)}" title="Ketuk untuk lihat foto lengkap"` : ""}>
                  ${hasFoto
                    ? `<img src="${esc(m.foto)}" alt="${esc(m.nama)}" class="foto-pegawai-cover w-full h-full object-cover object-top block" />`
                    : getAvatarFallbackSvg(c0, c1, getInitials(m.nama))}
                </div>
                <p class="text-[11px] font-bold text-desa-700 leading-snug">${esc(m.jabatan)}</p>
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
    }
  }

  // Perbesar foto pegawai dari bagan maupun kartu direktori ke lightbox
  document.querySelectorAll("#page-struktur [data-zoom-pegawai]").forEach((el) => {
    el.addEventListener("click", () => {
      openLightbox(
        [el.dataset.zoomPegawai],
        0,
        el.dataset.zoomTitle || "Foto Pegawai"
      );
    });
  });
};

// -------------------------------------------------------------------------
// 14. HALAMAN 2: BERITA & INFORMASI DESA
// -------------------------------------------------------------------------
const renderBerita = () => {
  const filterWrap = document.getElementById("filterBerita");
  const grid = document.getElementById("gridBerita");
  const homePreview = document.getElementById("homeBeritaPreview");
  const keyword = String(document.getElementById("searchBerita")?.value || "").trim().toLowerCase();

  // Gabungkan kategori default dan kategori aktual dari data
  const catSet = new Set(KATEGORI_BERITA_DEFAULT);
  state.berita.forEach((b) => { if (b.kategori) catSet.add(b.kategori); });
  const cats = Array.from(catSet);

  if (filterWrap) {
    filterWrap.innerHTML = cats.map((kat) => {
      const active = state.filterBerita === kat;
      return `<button type="button" data-kat-berita="${esc(kat)}" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${active ? "bg-sky-700 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-sky-50"}">${esc(kat)}</button>`;
    }).join("");
    filterWrap.querySelectorAll("[data-kat-berita]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterBerita = btn.dataset.katBerita;
        renderBerita();
      });
    });
  }

  // Highlight beranda (3 berita terbaru)
  if (homePreview) {
    const top3 = state.berita.slice(0, 3);
    if (top3.length === 0) {
      homePreview.innerHTML = `<div class="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">Belum ada berita atau pengumuman yang diterbitkan.</div>`;
    } else {
      homePreview.innerHTML = top3.map((b) => {
        const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);
        const thumb = photos[0] || "";
        return `
          <button type="button" onclick="siduruApp.openDetailBerita('${esc(b.id)}')"
                  class="w-full text-left flex gap-3.5 p-2.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-200 transition group">
            <div class="w-20 h-20 rounded-xl overflow-hidden bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              ${thumb ? `<img src="${esc(thumb)}" alt="${esc(b.judul)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />` : `<i class="fa-solid fa-newspaper text-2xl"></i>`}
            </div>
            <div class="min-w-0 flex-1 flex flex-col justify-center">
              <div class="flex items-center gap-2 text-[10px] text-slate-500 mb-1">
                <span class="font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-700">${esc(b.kategori || "Info")}</span>
                <span>${esc(formatTanggal(b))}</span>
              </div>
              <h3 class="font-bold text-sm text-slate-900 line-clamp-2 group-hover:text-desa-700 transition">${esc(b.judul)}</h3>
            </div>
          </button>
        `;
      }).join("");
    }
  }

  // Grid halaman Berita
  const filtered = state.berita.filter((b) => {
    const matchKat = state.filterBerita === "Semua" || b.kategori === state.filterBerita;
    const hay = `${b.judul} ${b.kategori || ""} ${b.ringkasan || ""} ${b.isi || ""} ${b.penulis || ""}`.toLowerCase();
    return matchKat && (!keyword || hay.includes(keyword));
  });

  if (grid) {
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center border border-slate-200 text-slate-500 text-sm">Belum ada berita sesuai pencarian atau kategori ini.</div>`;
      return;
    }
    grid.innerHTML = filtered.map((b) => {
      const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);
      const cover = photos[0] || "";
      const excerpt = String(b.ringkasan || b.isi || "").slice(0, 120);
      return `
        <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
          <div>
            <button type="button" onclick="siduruApp.openDetailBerita('${esc(b.id)}')" class="block w-full aspect-[16/10] bg-sky-50 relative overflow-hidden group">
              ${cover ? `<img src="${esc(cover)}" alt="${esc(b.judul)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />` : `<div class="w-full h-full flex items-center justify-center text-sky-400"><i class="fa-solid fa-newspaper text-5xl"></i></div>`}
              <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-sky-800 text-[10px] font-bold shadow-sm">${esc(b.kategori || "Berita")}</span>
              ${photos.length > 1 ? `<span class="absolute bottom-3 right-3 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
            </button>
            <div class="p-5 space-y-2">
              <p class="text-[11px] text-slate-400"><i class="fa-regular fa-calendar mr-1"></i>${esc(formatTanggal(b))} ${b.penulis ? `• ${esc(b.penulis)}` : ""}</p>
              <h2 class="font-extrabold text-base text-slate-900 leading-snug line-clamp-2">${esc(b.judul)}</h2>
              <p class="text-xs text-slate-600 leading-relaxed line-clamp-3">${esc(excerpt)}${excerpt.length >= 120 ? "..." : ""}</p>
            </div>
          </div>
          <div class="px-5 pb-5 pt-2 flex items-center gap-2">
            <button type="button" onclick="siduruApp.openDetailBerita('${esc(b.id)}')" class="flex-1 py-2.5 rounded-xl bg-desa-50 hover:bg-desa-700 text-desa-900 hover:text-white font-bold text-xs transition">Baca Selengkapnya</button>
            <button type="button" onclick="siduruApp.shareItem('berita','${esc(b.id)}')" class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0" title="Bagikan Berita" aria-label="Bagikan">
              <i class="fa-solid fa-share-nodes"></i>
            </button>
          </div>
        </article>
      `;
    }).join("");
  }
};

const openDetailBerita = (id) => {
  const item = state.berita.find((b) => b.id === id);
  const content = document.getElementById("detailBeritaContent");
  if (!item || !content) return;
  const photos = getEffectivePhotos(item, MAX_PHOTOS_BERITA);

  content.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <span class="px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-bold">${esc(item.kategori || "Berita Desa")}</span>
      <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-snug">${esc(item.judul)}</h2>
        <p class="text-xs text-slate-500 mt-1.5"><i class="fa-regular fa-calendar mr-1"></i>${esc(formatTanggal(item, true))} ${item.penulis ? `• Oleh <strong>${esc(item.penulis)}</strong>` : ""}</p>
      </div>
      ${photos.length > 0 ? `
        <div class="space-y-2">
          <div class="rounded-2xl overflow-hidden bg-slate-100 aspect-[16/10] cursor-pointer" id="detailBeritaMainPhotoWrap">
            <img id="detailBeritaMainImg" src="${esc(photos[0])}" alt="${esc(item.judul)}" class="w-full h-full object-cover" />
          </div>
          ${photos.length > 1 ? `
            <div class="flex gap-2 overflow-x-auto pb-1">
              ${photos.map((p, i) => `
                <button type="button" data-br-thumb="${i}" class="w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 ${i === 0 ? "border-sky-600" : "border-slate-200"}">
                  <img src="${esc(p)}" alt="Foto ${i + 1}" class="w-full h-full object-cover" />
                </button>
              `).join("")}
            </div>
          ` : ""}
        </div>
      ` : ""}
      <div class="space-y-3 text-sm text-slate-700">${formatParagraphs(item.isi || item.ringkasan)}</div>
      <div class="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
        <button type="button" onclick="siduruApp.shareItem('berita','${esc(item.id)}')" class="flex-1 py-3 rounded-xl bg-desa-700 hover:bg-desa-800 text-white text-xs font-bold flex items-center justify-center gap-2">
          <i class="fa-solid fa-share-nodes"></i> Bagikan Berita
        </button>
        <button type="button" onclick="siduruApp.copyShareLink('berita','${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5">
          <i class="fa-regular fa-copy"></i> Salin Link
        </button>
      </div>
    </div>
  `;

  let currentIdx = 0;
  content.querySelector("#detailBeritaMainPhotoWrap")?.addEventListener("click", () => openLightbox(photos, currentIdx));
  content.querySelectorAll("[data-br-thumb]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentIdx = Number(btn.dataset.brThumb) || 0;
      const mainImg = content.querySelector("#detailBeritaMainImg");
      if (mainImg) mainImg.src = photos[currentIdx];
      content.querySelectorAll("[data-br-thumb]").forEach((b, j) => {
        b.classList.toggle("border-sky-600", j === currentIdx);
        b.classList.toggle("border-slate-200", j !== currentIdx);
      });
    });
  });

  openModal("modalDetailBerita");
};

// -------------------------------------------------------------------------
// 15. HALAMAN 3: DATA KEUANGAN DESA (APBDes + GRAFIK D3.js + CSV)
// -------------------------------------------------------------------------
const syncTahunSelect = () => {
  const select = document.getElementById("selectTahunKeuangan");
  if (!select) return;
  const years = Object.keys(DATA_KEUANGAN || {}).sort((a, b) => b.localeCompare(a));
  if (years.length === 0) years.push("2026");

  if (!years.includes(state.selectedTahunKeuangan)) {
    state.selectedTahunKeuangan = years[0];
  }
  select.innerHTML = years.map((y) => `<option value="${esc(y)}" ${y === state.selectedTahunKeuangan ? "selected" : ""}>Tahun Anggaran ${esc(y)}</option>`).join("");
};

const showD3Tooltip = (html, evt) => {
  const tip = document.getElementById("d3Tooltip");
  if (!tip) return;
  tip.innerHTML = html;
  tip.style.opacity = "1";
  tip.style.position = "fixed";
  tip.style.pointerEvents = "none";
  tip.style.zIndex = "50";
  const x = Math.min(window.innerWidth - 220, Math.max(12, (evt.clientX || 0) + 12));
  const y = Math.min(window.innerHeight - 100, Math.max(12, (evt.clientY || 0) - 24));
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
};

const hideD3Tooltip = () => {
  const tip = document.getElementById("d3Tooltip");
  if (tip) tip.style.opacity = "0";
};

const renderKeuangan = () => {
  const select = document.getElementById("selectTahunKeuangan");
  if (select && select.value) state.selectedTahunKeuangan = select.value;
  else syncTahunSelect();

  const tahun = state.selectedTahunKeuangan || Object.keys(DATA_KEUANGAN || {})[0] || "2026";
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];

  const pendapatan = rows.filter((r) => r.tipe === "Pendapatan");
  const belanja = rows.filter((r) => r.tipe === "Belanja");

  const paguPend = pendapatan.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realPend = pendapatan.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const paguBel = belanja.reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realBel = belanja.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
  const saldo = realPend - realBel;
  const pctBel = paguBel > 0 ? Math.round((realBel / paguBel) * 100) : 0;

  const kpiWrap = document.getElementById("kpiKeuangan");
  if (kpiWrap) {
    kpiWrap.innerHTML = `
      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Total Pendapatan</p>
        <p class="text-lg sm:text-xl font-black text-slate-900 mt-1">${esc(formatRupiah(realPend))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Pagu: ${esc(formatRupiah(paguPend))}</p>
      </div>
      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-amber-700">Total Belanja</p>
        <p class="text-lg sm:text-xl font-black text-slate-900 mt-1">${esc(formatRupiah(realBel))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Pagu: ${esc(formatRupiah(paguBel))}</p>
      </div>
      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-sky-700">Surplus / Saldo Kas</p>
        <p class="text-lg sm:text-xl font-black ${saldo >= 0 ? "text-emerald-700" : "text-red-600"} mt-1">${esc(formatRupiah(saldo))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Selisih Realisasi TA ${esc(tahun)}</p>
      </div>
      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase tracking-wider text-desa-700">Serapan Belanja</p>
        <p class="text-lg sm:text-xl font-black text-desa-800 mt-1">${pctBel}%</p>
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
          <div class="h-full bg-gradient-to-r from-desa-500 to-padi-400 rounded-full" style="width:${Math.min(100, pctBel)}%"></div>
        </div>
      </div>
    `;
  }

  renderDonutBelanja(belanja);
  renderBarPendapatan(pendapatan);
  renderTabelKeuangan();
};

const renderDonutBelanja = (belanjaRows) => {
  const container = document.getElementById("chartDonutBelanja");
  const legend = document.getElementById("legendDonutBelanja");
  if (!container || !legend) return;

  container.innerHTML = "";
  legend.innerHTML = "";

  const groupedMap = new Map();
  belanjaRows.forEach((r) => {
    const key = r.bidang || "Belanja Lainnya";
    groupedMap.set(key, (groupedMap.get(key) || 0) + (Number(r.pagu) || 0));
  });
  const data = Array.from(groupedMap.entries())
    .map(([bidang, total]) => ({ bidang, total }))
    .filter((d) => d.total > 0)
    .sort((a, b) => b.total - a.total);

  if (data.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-500">Belum ada data belanja untuk tahun ini.</p>`;
    return;
  }

  const grandTotal = data.reduce((s, d) => s + d.total, 0);

  if (typeof window.d3 === "undefined") {
    container.innerHTML = `<p class="text-xs text-slate-500">Grafik D3.js sedang memuat...</p>`;
  } else {
    const d3 = window.d3;
    const size = 240;
    const radius = size / 2;
    const svg = d3
      .select(container)
      .append("svg")
      .attr("viewBox", `0 0 ${size} ${size}`)
      .attr("class", "w-full max-w-[240px] h-auto overflow-visible");

    const g = svg.append("g").attr("transform", `translate(${radius}, ${radius})`);
    const pie = d3.pie().value((d) => d.total).sort(null).padAngle(0.02);
    const arc = d3.arc().innerRadius(radius * 0.56).outerRadius(radius * 0.92);
    const arcHover = d3.arc().innerRadius(radius * 0.56).outerRadius(radius * 0.98);

    g.selectAll("path")
      .data(pie(data))
      .join("path")
      .attr("d", arc)
      .attr("fill", (_, i) => D3_PALETTE[i % D3_PALETTE.length])
      .attr("class", "cursor-pointer transition-opacity")
      .on("mousemove", (evt, d) => {
        const pct = ((d.data.total / grandTotal) * 100).toFixed(1);
        d3.select(evt.currentTarget).transition().duration(120).attr("d", arcHover);
        showD3Tooltip(
          `<div class="bg-slate-900 text-white text-[11px] rounded-xl px-3 py-2 shadow-xl max-w-[200px]">
            <div class="font-bold">${esc(d.data.bidang)}</div>
            <div class="text-padi-400 font-bold mt-0.5">${esc(formatRupiah(d.data.total))}</div>
            <div class="text-slate-300">${pct}% dari pagu belanja</div>
          </div>`,
          evt
        );
      })
      .on("mouseleave", (evt) => {
        d3.select(evt.currentTarget).transition().duration(120).attr("d", arc);
        hideD3Tooltip();
      });

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -6)
      .attr("class", "fill-slate-400 text-[10px] font-semibold")
      .text("Total Pagu Belanja");
    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 13)
      .attr("class", "fill-slate-900 text-[13px] font-black")
      .text(formatCompactRupiah(grandTotal));
  }

  legend.innerHTML = data.map((d, i) => {
    const pct = ((d.total / grandTotal) * 100).toFixed(1);
    return `
      <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-50 last:border-0">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${D3_PALETTE[i % D3_PALETTE.length]}"></span>
          <span class="text-slate-700 truncate">${esc(d.bidang)}</span>
        </div>
        <span class="font-bold text-slate-900 shrink-0">${pct}%</span>
      </div>
    `;
  }).join("");
};

const renderBarPendapatan = (pendapatanRows) => {
  const container = document.getElementById("chartBarPendapatan");
  if (!container) return;
  container.innerHTML = "";

  if (pendapatanRows.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-10">Belum ada data pendapatan untuk tahun ini.</p>`;
    return;
  }

  if (typeof window.d3 === "undefined") {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-10">Grafik D3.js sedang memuat...</p>`;
    return;
  }

  const d3 = window.d3;
  const labels = pendapatanRows.map((r, i) => ({
    label: String(r.uraian || r.bidang || `Sumber ${i + 1}`).slice(0, 18),
    full: r.uraian || r.bidang || `Sumber ${i + 1}`,
    pagu: Number(r.pagu) || 0,
    realisasi: Number(r.realisasi) || 0
  }));

  const width = Math.max(460, container.clientWidth || 560);
  const height = 270;
  const margin = { top: 20, right: 16, bottom: 56, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("class", "w-full min-w-[420px] h-auto");

  const g = svg.append("g").attr("transform", `translate(${margin.left}, ${margin.top})`);

  const x0 = d3.scaleBand().domain(labels.map((d) => d.full)).range([0, innerW]).paddingInner(0.24);
  const x1 = d3.scaleBand().domain(["pagu", "realisasi"]).range([0, x0.bandwidth()]).padding(0.1);
  const maxVal = d3.max(labels, (d) => Math.max(d.pagu, d.realisasi)) || 1;
  const y = d3.scaleLinear().domain([0, maxVal * 1.12]).nice().range([innerH, 0]);

  g.append("g")
    .attr("class", "text-[10px] fill-slate-400")
    .call(d3.axisLeft(y).ticks(5).tickFormat((v) => formatCompactRupiah(v)))
    .call((sel) => sel.select(".domain").remove());

  g.append("g")
    .attr("transform", `translate(0, ${innerH})`)
    .call(d3.axisBottom(x0).tickFormat((d) => (d.length > 14 ? d.slice(0, 13) + "…" : d)))
    .selectAll("text")
    .attr("class", "text-[10px] fill-slate-600")
    .attr("transform", "rotate(-16)")
    .style("text-anchor", "end");

  const groups = g.selectAll("g.bar-group").data(labels).join("g").attr("transform", (d) => `translate(${x0(d.full)}, 0)`);

  groups.append("rect")
    .attr("x", x1("pagu"))
    .attr("y", (d) => y(d.pagu))
    .attr("width", x1.bandwidth())
    .attr("height", (d) => Math.max(0, innerH - y(d.pagu)))
    .attr("rx", 4)
    .attr("fill", "#9fd4c9")
    .on("mousemove", (evt, d) => {
      showD3Tooltip(
        `<div class="bg-slate-900 text-white text-[11px] rounded-xl px-3 py-2 shadow-xl">
          <div class="font-bold">${esc(d.full)}</div>
          <div class="text-teal-300 mt-0.5">Pagu: ${esc(formatRupiah(d.pagu))}</div>
        </div>`,
        evt
      );
    })
    .on("mouseleave", hideD3Tooltip);

  groups.append("rect")
    .attr("x", x1("realisasi"))
    .attr("y", (d) => y(d.realisasi))
    .attr("width", x1.bandwidth())
    .attr("height", (d) => Math.max(0, innerH - y(d.realisasi)))
    .attr("rx", 4)
    .attr("fill", "#17806d")
    .on("mousemove", (evt, d) => {
      const pct = d.pagu > 0 ? Math.round((d.realisasi / d.pagu) * 100) : 0;
      showD3Tooltip(
        `<div class="bg-slate-900 text-white text-[11px] rounded-xl px-3 py-2 shadow-xl">
          <div class="font-bold">${esc(d.full)}</div>
          <div class="text-padi-400 mt-0.5">Realisasi: ${esc(formatRupiah(d.realisasi))} (${pct}%)</div>
        </div>`,
        evt
      );
    })
    .on("mouseleave", hideD3Tooltip);
};

const renderTabelKeuangan = () => {
  const tbody = document.getElementById("tbodyKeuangan");
  if (!tbody) return;
  const tahun = state.selectedTahunKeuangan || Object.keys(DATA_KEUANGAN || {})[0] || "2026";
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];
  const tipeFilter = document.getElementById("filterTipeKeuangan")?.value || "Semua";
  const keyword = String(document.getElementById("searchKeuangan")?.value || "").trim().toLowerCase();

  const filtered = rows.filter((r) => {
    const matchTipe = tipeFilter === "Semua" || r.tipe === tipeFilter;
    const hay = `${r.kode || ""} ${r.bidang || ""} ${r.uraian || ""}`.toLowerCase();
    return matchTipe && (!keyword || hay.includes(keyword));
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-500">Tidak ada rincian anggaran yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((r) => {
    const pagu = Number(r.pagu) || 0;
    const real = Number(r.realisasi) || 0;
    const pct = pagu > 0 ? Math.min(100, Math.round((real / pagu) * 100)) : 0;
    const isPend = r.tipe === "Pendapatan";
    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3 px-4 font-mono text-xs text-slate-500">${esc(r.kode || "-")}</td>
        <td class="py-3 px-4">
          <span class="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${isPend ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">${esc(r.tipe)}</span>
          <p class="text-[11px] text-slate-500 mt-0.5">${esc(r.bidang || "-")}</p>
        </td>
        <td class="py-3 px-4 font-semibold text-slate-800 text-xs sm:text-sm">${esc(r.uraian)}</td>
        <td class="py-3 px-4 text-right font-medium text-xs sm:text-sm text-slate-700 whitespace-nowrap">${esc(formatRupiah(pagu))}</td>
        <td class="py-3 px-4 text-right font-bold text-xs sm:text-sm text-desa-800 whitespace-nowrap">${esc(formatRupiah(real))}</td>
        <td class="py-3 px-4 text-center">
          <span class="text-[11px] font-bold text-slate-700">${pct}%</span>
          <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1">
            <div class="h-full ${isPend ? "bg-emerald-500" : "bg-amber-500"} rounded-full" style="width:${pct}%"></div>
          </div>
        </td>
      </tr>
    `;
  }).join("");
};

const exportKeuanganCSV = () => {
  const tahun = state.selectedTahunKeuangan || Object.keys(DATA_KEUANGAN || {})[0] || "2026";
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];
  if (rows.length === 0) {
    showToast("Tidak ada data keuangan untuk diunduh.", "warning");
    return;
  }
  const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Kode Rekening", "Jenis", "Bidang", "Uraian", "Pagu (Rp)", "Realisasi (Rp)", "Capaian (%)"].map(csvCell).join(",")
  ];
  rows.forEach((r) => {
    const pagu = Number(r.pagu) || 0;
    const real = Number(r.realisasi) || 0;
    const pct = pagu > 0 ? ((real / pagu) * 100).toFixed(1) : "0.0";
    lines.push([r.kode || "", r.tipe, r.bidang || "", r.uraian || "", pagu, real, pct].map(csvCell).join(","));
  });

  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `APBDes-Desa-Sukapura-${tahun}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Berhasil mengunduh APBDes ${tahun} (CSV).`, "success");
};

// -------------------------------------------------------------------------
// 16. HALAMAN 4: ALUR LAYANAN & UNDUH FORMULIR KEPENDUDUKAN
// -------------------------------------------------------------------------
const renderLayanan = () => {
  const menuWrap = document.getElementById("listLayananMenu");
  const detailBox = document.getElementById("detailLayananBox");
  const list = Array.isArray(DATA_LAYANAN) ? DATA_LAYANAN : [];
  if (!menuWrap || !detailBox) return;

  if (list.length === 0) {
    menuWrap.innerHTML = "";
    detailBox.innerHTML = `<p class="text-sm text-slate-500 text-center py-10">Daftar alur layanan belum tersedia.</p>`;
    return;
  }

  if (!list.some((l) => l.id === state.activeLayananId)) {
    state.activeLayananId = list[0].id;
  }

  menuWrap.innerHTML = list.map((l) => {
    const active = l.id === state.activeLayananId;
    const title = l.nama || l.judul || "Layanan Desa";
    return `
      <button type="button" data-layanan-id="${esc(l.id)}"
              class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3 ${active ? "bg-desa-800 text-white border-desa-800 shadow-md" : "bg-white text-slate-800 border-slate-200 hover:bg-desa-50"}">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? "bg-white/20 text-padi-400" : "bg-indigo-50 text-indigo-700"}">
          <i class="fa-solid ${esc(l.icon || "fa-file-lines")}"></i>
        </span>
        <div class="min-w-0">
          <p class="font-bold text-sm leading-tight truncate">${esc(title)}</p>
          <p class="text-[11px] mt-0.5 ${active ? "text-emerald-100" : "text-slate-500"}">${esc(l.estimasi || "1 Hari Kerja")} • ${esc(l.biaya || "GRATIS")}</p>
        </div>
      </button>
    `;
  }).join("");

  menuWrap.querySelectorAll("[data-layanan-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeLayananId = btn.dataset.layananId;
      renderLayanan();
    });
  });

  const activeItem = list.find((l) => l.id === state.activeLayananId) || list[0];
  const title = activeItem.nama || activeItem.judul || "Layanan Desa";
  const petugasObj = activeItem.petugasId
    ? DATA_STRUKTUR.find((s) => s.id === activeItem.petugasId)
    : null;
  const namaPetugas = petugasObj
    ? `${petugasObj.nama} (${petugasObj.jabatan})`
    : (activeItem.petugas || "Pelayanan Kantor Desa Sukapura");
  const petugasWa = normalizeWaDigits(petugasObj?.wa || getActiveAdminWa());

  if (!state.checkedSyaratMap[activeItem.id]) {
    state.checkedSyaratMap[activeItem.id] = new Set();
  }
  const checkedSet = state.checkedSyaratMap[activeItem.id];
  const syaratList = Array.isArray(activeItem.syarat) ? activeItem.syarat : [];
  const alurList = Array.isArray(activeItem.alur) ? activeItem.alur : [];

  detailBox.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold mb-1.5">Panduan Pengurusan</span>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900">${esc(title)}</h2>
          ${activeItem.deskripsi ? `<p class="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">${esc(activeItem.deskripsi)}</p>` : ""}
        </div>
        <div class="flex flex-wrap gap-2 text-xs">
          <span class="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold"><i class="fa-solid fa-tag mr-1"></i>${esc(activeItem.biaya || "GRATIS")}</span>
          <span class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold"><i class="fa-regular fa-clock mr-1"></i>${esc(activeItem.estimasi || "1 Hari Kerja")}</span>
        </div>
      </div>

      ${syaratList.length > 0 ? `
        <div>
          <div class="flex items-center justify-between mb-2.5">
            <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-clipboard-check text-desa-600 mr-1.5"></i>Ceklis Persyaratan Berkas</h3>
            <span class="text-xs font-bold text-desa-700">${checkedSet.size}/${syaratList.length} siap</span>
          </div>
          <div class="space-y-2">
            ${syaratList.map((s, idx) => {
              const checked = checkedSet.has(idx);
              return `
                <label class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${checked ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-white"}">
                  <input type="checkbox" data-syarat-idx="${idx}" ${checked ? "checked" : ""} class="mt-0.5 w-4 h-4 accent-emerald-700 rounded" />
                  <span class="text-xs sm:text-sm ${checked ? "line-through opacity-80" : ""}">${esc(s)}</span>
                </label>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}

      ${alurList.length > 0 ? `
        <div>
          <h3 class="font-extrabold text-sm text-slate-900 mb-3"><i class="fa-solid fa-route text-indigo-600 mr-1.5"></i>Tahapan / Alur Pelayanan</h3>
          <ol class="space-y-2.5">
            ${alurList.map((step, i) => `
              <li class="flex items-start gap-3">
                <span class="w-7 h-7 rounded-full bg-indigo-100 text-indigo-800 font-black text-xs flex items-center justify-center shrink-0">${i + 1}</span>
                <p class="text-xs sm:text-sm text-slate-700 pt-1 leading-relaxed">${esc(step)}</p>
              </li>
            `).join("")}
          </ol>
        </div>
      ` : ""}

      ${activeItem.catatan ? `
        <div class="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2">
          <i class="fa-solid fa-circle-info text-amber-600 mt-0.5"></i>
          <span>${esc(activeItem.catatan)}</span>
        </div>
      ` : ""}

      <div class="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div class="text-xs text-slate-600">
          <p class="text-slate-400">Petugas / Narahubung</p>
          <p class="font-bold text-slate-900">${esc(namaPetugas)}</p>
        </div>
        <a href="https://wa.me/${petugasWa}?text=${encodeURIComponent(`Halo, saya ingin bertanya tentang syarat & jadwal pengurusan: ${title} di Kantor Desa Sukapura.`)}"
           target="_blank" rel="noopener noreferrer"
           class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm">
          <i class="fa-brands fa-whatsapp text-base"></i> Tanya Petugas via WA
        </a>
      </div>
    </div>
  `;

  detailBox.querySelectorAll("[data-syarat-idx]").forEach((chk) => {
    chk.addEventListener("change", () => {
      const idx = Number(chk.dataset.syaratIdx);
      if (chk.checked) checkedSet.add(idx);
      else checkedSet.delete(idx);
      renderLayanan();
    });
  });
};

const renderFormulir = () => {
  const grid = document.getElementById("gridFormulir");
  if (!grid) return;
  const keyword = String(document.getElementById("searchFormulir")?.value || "").trim().toLowerCase();
  const list = Array.isArray(LIVE_PORTAL.formulir) ? LIVE_PORTAL.formulir : [];

  const filtered = list.filter((f) => {
    const nama = f.nama || f.judul || "";
    const hay = `${f.kode || ""} ${nama} ${f.kategori || ""} ${f.deskripsi || ""} ${f.sumber || ""}`.toLowerCase();
    return !keyword || hay.includes(keyword);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-10 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">Tidak ada formulir yang sesuai dengan pencarian.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((f) => {
    const title = f.nama || f.judul || "Formulir Kependudukan";
    const downloadUrl = f.fileDataUrl || (isSafeUrl(f.url || f.fileUrl) ? (f.url || f.fileUrl) : "");
    const sizeText = formatFileSize(f.fileSize);
    return `
      <article class="bg-slate-50/70 hover:bg-white rounded-2xl p-4 border border-slate-200 hover:border-desa-300 shadow-sm transition flex flex-col justify-between gap-3">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-lg bg-desa-100 text-desa-900 font-black text-[11px]">${esc(f.kode || "DOC")}</span>
            <span class="text-[10px] font-bold text-slate-500 uppercase">${esc(f.fileType || "PDF")}${sizeText ? ` • ${esc(sizeText)}` : ""}</span>
          </div>
          <h3 class="font-extrabold text-sm text-slate-900 leading-snug">${esc(title)}</h3>
          ${f.deskripsi ? `<p class="text-[11px] text-slate-600 leading-relaxed">${esc(f.deskripsi)}</p>` : ""}
          <p class="text-[10px] text-slate-400">Sumber: ${esc(f.sumber || "Pemdes Sukapura")}</p>
        </div>
        ${downloadUrl ? `
          <a href="${esc(downloadUrl)}" target="_blank" rel="noopener noreferrer" download="${esc(f.fileName || "")}"
             class="w-full py-2.5 rounded-xl bg-desa-700 hover:bg-desa-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition">
            <i class="fa-solid fa-download"></i> Unduh Formulir
          </a>
        ` : `<span class="text-xs text-amber-700 font-semibold">Tautan belum tersedia</span>`}
      </article>
    `;
  }).join("");
};

// -------------------------------------------------------------------------
// 17. HALAMAN 5: POS DARURAT + NOTIFIKASI BOT TELEGRAM
// -------------------------------------------------------------------------
const renderDarurat = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (!grid) return;
  const list = Array.isArray(DATA_DARURAT) && DATA_DARURAT.length > 0
    ? DATA_DARURAT
    : (Array.isArray(LIVE_PORTAL.darurat) ? LIVE_PORTAL.darurat : []);

  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500">Daftar kontak darurat belum tersedia.</div>`;
    return;
  }

  grid.innerHTML = list.map((d) => {
    const color = isSafeHexColor(d.color, "#dc2626");
    const desc = d.catatan || d.deskripsi || "";
    const telClean = String(d.telepon || "").replace(/[^\d+]/g, "");
    const waDigits = normalizeWaDigits(d.wa);
    const hasMaps = isSafeUrl(d.mapsUrl);
    return `
      <article class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-3">
            <div class="w-12 h-12 rounded-2xl text-white flex items-center justify-center text-xl shadow-md shrink-0" style="background-color:${color};">
              <i class="fa-solid ${esc(d.icon || "fa-phone-volume")}"></i>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-[10px] font-bold">${esc(d.siaga || "Siaga 24 Jam")}</span>
          </div>
          <div>
            ${d.jenis ? `<p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${esc(d.jenis)}</p>` : ""}
            <h2 class="font-extrabold text-base text-slate-900 mt-0.5">${esc(d.nama)}</h2>
            ${desc ? `<p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(desc)}</p>` : ""}
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          ${telClean ? `
            <a href="tel:${esc(telClean)}" class="flex-1 min-w-[110px] py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-phone"></i> Panggil
            </a>
          ` : ""}
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${waDigits}?text=${encodeURIComponent(`DARURAT SIDURU — Saya membutuhkan bantuan segera dari ${d.nama}.`)}"
               target="_blank" rel="noopener noreferrer"
               class="flex-1 min-w-[110px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
            </a>
          ` : ""}
          ${hasMaps ? `
            <a href="${esc(d.mapsUrl)}" target="_blank" rel="noopener noreferrer"
               class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0" title="Lokasi Pos">
              <i class="fa-solid fa-location-dot"></i>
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
    wrap.innerHTML = `<div class="text-center py-10 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">Belum ada permintaan bantuan darurat yang tercatat.</div>`;
    return;
  }
  wrap.innerHTML = state.daruratLog.map((d) => {
    const st = String(d.status || "Menunggu Respon");
    const isDone = /selesai/i.test(st);
    const isGoing = /menuju|proses/i.test(st);
    const badgeCls = isDone
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : isGoing
        ? "bg-sky-50 text-sky-700 border-sky-200"
        : "bg-red-50 text-red-700 border-red-200";
    return `
      <div class="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
        <div class="flex items-start justify-between gap-2">
          <p class="font-extrabold text-xs text-slate-900">${esc(d.jenis || "Permintaan Bantuan")}</p>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badgeCls}">${esc(st)}</span>
        </div>
        <p class="text-[11px] text-slate-700"><strong>${esc(d.nama || "Warga")}</strong> • <span class="text-slate-500">${esc(maskPhone(d.kontak))}</span></p>
        <p class="text-[11px] text-slate-600"><i class="fa-solid fa-location-dot text-red-500 mr-1"></i>${esc(d.lokasi || "-")}</p>
        <p class="text-[11px] text-slate-600 leading-relaxed">${esc(d.keterangan || "")}</p>
        <p class="text-[10px] text-slate-400 pt-1 border-t border-slate-200/70"><i class="fa-regular fa-clock mr-1"></i>${esc(formatTanggal(d, true))}</p>
      </div>
    `;
  }).join("");
};

const setDaruratTelegramStatus = (status, message) => {
  const el = document.getElementById("daruratTgStatus");
  if (!el) return;

  if (status === "sending") {
    el.className = "rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-900 flex items-start gap-2";
    el.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-sky-600 mt-0.5 shrink-0"></i><span>${esc(message)}</span>`;
  } else if (status === "ok") {
    el.className = "rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900 flex items-start gap-2";
    el.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-600 mt-0.5 shrink-0"></i><span>${esc(message)}</span>`;
  } else {
    el.className = "rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2";
    el.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5 shrink-0"></i><span>${esc(message)}</span>`;
  }
};

const showDaruratSuccessDialog = (payload) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  const rawTarget = typeof KONTAK_TUJUAN_FORM_DARURAT === "object" && KONTAK_TUJUAN_FORM_DARURAT
    ? KONTAK_TUJUAN_FORM_DARURAT.wa
    : KONTAK_TUJUAN_FORM_DARURAT;
  const waNum = normalizeWaDigits(
    LIVE_PORTAL.daruratTarget?.wa ||
    rawTarget ||
    LIVE_PORTAL.identitas?.waKantor ||
    "085885380809"
  );
  const msg = [
    `*PERMINTAAN BANTUAN DARURAT — SIDURU*`,
    `Jenis: ${payload.jenis}`,
    `Pemohon: ${payload.nama}`,
    `Kontak: ${payload.kontak}`,
    `Lokasi: ${payload.lokasi}`,
    `Keterangan: ${payload.keterangan}`
  ].join("\n");
  const waHref = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;

  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 text-2xl">
        <i class="fa-solid fa-bell"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">Permintaan Darurat Tercatat!</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">Anda juga dapat langsung melanjutkan pesan ke WhatsApp Pos Siaga agar tim darurat merespons paling cepat.</p>
      </div>
    </div>
    <div id="daruratTgStatus" class="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-900 flex items-start gap-2">
      <i class="fa-solid fa-spinner fa-spin text-sky-600 mt-0.5 shrink-0"></i>
      <span>Mengirim notifikasi otomatis ke Bot Telegram Admin...</span>
    </div>
    <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer"
       class="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow">
      <i class="fa-brands fa-whatsapp text-base"></i> Kirim Pesan ke Pos Siaga
    </a>
    <button type="button" id="daruratDlgClose" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Tutup</button>
  `;
  box.querySelector("#daruratDlgClose")?.addEventListener("click", () => closeModal("modalDialog"));
  openModal("modalDialog");
};

// -------------------------------------------------------------------------
// 18. PENGIRIM NOTIFIKASI BOT TELEGRAM (LAPORAN WARGA & POS DARURAT)
// -------------------------------------------------------------------------

/**
 * Mengirim payload JSON via `text/plain;charset=utf-8` ke Web App Google Apps Script
 * untuk menghindari CORS preflight di GitHub Pages.
 */
const sendTelegramNotification = async (payload) => {
  const rawUrl = String(window.SIDURU_TELEGRAM_WEBAPP_URL || "").trim();
  if (!rawUrl) {
    return { ok: false, error: "URL Web App Telegram belum dipasang di index.html." };
  }
  if (/\/dev(\?.*)?$/i.test(rawUrl)) {
    return { ok: false, error: "Gunakan link deployment /exec, bukan /dev." };
  }
  if (!/^https:\/\/script\.google\.com\/.+\/exec(\?.*)?$/i.test(rawUrl)) {
    return { ok: false, error: "Format URL Web App Apps Script tidak valid (harus berakhiran /exec)." };
  }

  try {
    const res = await fetch(rawUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });

    const rawText = await res.text();
    let result = null;
    try {
      result = JSON.parse(rawText);
    } catch {
      const isHtmlLogin = /accounts\.google\.com|<!doctype|<html/i.test(rawText);
      return {
        ok: false,
        error: isHtmlLogin
          ? "Akses Apps Script terkunci (ubah 'Who has access' menjadi Anyone lalu Deploy New version)."
          : `Respons server bukan JSON (HTTP ${res.status}).`
      };
    }

    if (result && result.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      error: result?.error || result?.description || `Ditolak Apps Script (HTTP ${res.status}).`
    };
  } catch (err) {
    console.warn("SIDURU notif Telegram:", err?.message || err);
    return {
      ok: false,
      error: err?.message || "Gagal menghubungi server Apps Script (cek koneksi / CORS / akses Anyone)."
    };
  }
};

const sendLaporanToTelegram = async (laporan) => {
  const shareUrl = buildShareUrl("laporan", laporan.id);
  const totalFoto = getEffectivePhotos(laporan, MAX_PHOTOS_LAPORAN).length;
  const isiLengkap = `${laporan.keterangan}\n\nLampiran: ${totalFoto} foto bukti\nLihat detail & foto:\n${shareUrl}`;

  // Menyertakan `isiLaporan` sekaligus `pesan` agar kompatibel dengan berbagai versi Code.gs
  return sendTelegramNotification({
    tipe: "laporan",
    nama: laporan.pelapor,
    kontak: "-",
    lokasi: laporan.alamat,
    kategori: laporan.kategori,
    linkPortal: shareUrl,
    isiLaporan: isiLengkap,
    pesan: `[${laporan.kategori}] Lokasi: ${laporan.alamat}\n\n${isiLengkap}`,
    website_url: ""
  });
};

const sendDaruratToTelegram = async (darurat) => {
  const portalUrl = buildShareUrl("darurat");
  const requesterWaDigits = normalizeWaDigits(darurat.kontak);
  const requesterWaLink = requesterWaDigits.length >= 8
    ? `https://wa.me/${requesterWaDigits}`
    : "";

  const isiFallback = [
    `[PERMINTAAN DARURAT] ${darurat.jenis}`,
    ``,
    darurat.keterangan,
    ...(requesterWaLink ? [``, `Chat WA Pemohon: ${requesterWaLink}`] : []),
    `Buka Pos Darurat SIDURU: ${portalUrl}`
  ].join("\n");

  const pesanFallback = [
    `PERMINTAAN BANTUAN / DARURAT`,
    `Jenis: ${darurat.jenis}`,
    `No. HP / WA: ${darurat.kontak}`,
    `Lokasi Jemput: ${darurat.lokasi}`,
    ``,
    `Kondisi: ${darurat.keterangan}`,
    ...(requesterWaLink ? [``, `Chat WA Pemohon: ${requesterWaLink}`] : []),
    `Buka Pos Darurat SIDURU: ${portalUrl}`
  ].join("\n");

  return sendTelegramNotification({
    tipe: "darurat",
    nama: darurat.nama,
    kontak: darurat.kontak,
    lokasi: darurat.lokasi,
    kategori: darurat.jenis,
    keterangan: darurat.keterangan,
    linkPortal: portalUrl,
    isiLaporan: isiFallback,
    pesan: pesanFallback,
    website_url: ""
  });
};

/**
 * Mengunggah array foto buffer (dataUrl) ke Cloudinary dan mengembalikan array URL aman.
 */
const uploadPhotoBatch = async (photoItems, subfolder) => {
  const urls = [];
  for (const item of photoItems) {
    if (state.firebaseActive && typeof uploadImageToCloudinary === "function") {
      const uploadedUrl = await uploadImageToCloudinary(item.dataUrl, subfolder);
      if (isSafeImageSrc(uploadedUrl)) {
        urls.push(uploadedUrl);
      } else {
        throw new Error("URL foto hasil unggah tidak valid.");
      }
    } else {
      // Mode offline / lokal
      urls.push(item.dataUrl);
    }
  }
  return urls;
};

// -------------------------------------------------------------------------
// 19. HALAMAN 6: LAPORAN WARGA (1–5 FOTO, FILTER, DETAIL, HAPUS)
// -------------------------------------------------------------------------
const getStatusBadgeClass = (status = "") => {
  const s = String(status || "").toLowerCase();
  if (s.includes("selesai")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s.includes("proses")) return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
};

const renderLaporan = () => {
  const filterWrap = document.getElementById("filterLaporanKategori");
  const statusSelect = document.getElementById("filterLaporanStatus");
  const grid = document.getElementById("gridLaporan");
  const homePreview = document.getElementById("homeLaporanPreview");

  if (filterWrap) {
    filterWrap.innerHTML = KATEGORI_LAPORAN.map((kat) => {
      const active = state.filterLaporanKategori === kat;
      return `<button type="button" data-kat-laporan="${esc(kat)}" class="px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${active ? "bg-orange-600 text-white shadow-sm" : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-orange-50"}">${esc(kat)}</button>`;
    }).join("");
    filterWrap.querySelectorAll("[data-kat-laporan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterLaporanKategori = btn.dataset.katLaporan;
        renderLaporan();
      });
    });
  }

  // Highlight 3 laporan terbaru di Beranda
  if (homePreview) {
    const top3 = state.laporan.slice(0, 3);
    if (top3.length === 0) {
      homePreview.innerHTML = `<div class="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">Belum ada laporan warga yang masuk.</div>`;
    } else {
      homePreview.innerHTML = top3.map((l) => {
        const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
        const st = l.status || "Menunggu Verifikasi";
        return `
          <button type="button" onclick="siduruApp.openDetailLaporan('${esc(l.id)}')"
                  class="w-full text-left flex gap-3 p-2.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-200 transition">
            <div class="w-16 h-16 rounded-xl overflow-hidden bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
              ${photos[0] ? `<img src="${esc(photos[0])}" alt="Bukti" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-bullhorn text-xl"></i>`}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2 mb-0.5">
                <span class="text-[10px] font-bold text-orange-700 truncate">${esc(l.kategori || "Laporan")}</span>
                <span class="text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getStatusBadgeClass(st)}">${esc(st)}</span>
              </div>
              <p class="text-xs font-bold text-slate-900 line-clamp-1">${esc(l.alamat || "Lokasi tidak dicantumkan")}</p>
              <p class="text-[11px] text-slate-500 line-clamp-1 mt-0.5">${esc(l.keterangan || "")}</p>
            </div>
          </button>
        `;
      }).join("");
    }
  }

  const statusFilter = statusSelect?.value || "Semua";
  const filtered = state.laporan.filter((l) => {
    const matchKat = state.filterLaporanKategori === "Semua" || l.kategori === state.filterLaporanKategori;
    const matchStatus = statusFilter === "Semua" || (l.status || "Menunggu Verifikasi") === statusFilter;
    return matchKat && matchStatus;
  });

  if (grid) {
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center border border-slate-200 text-slate-500 text-sm">Belum ada laporan warga sesuai filter ini.</div>`;
      return;
    }
    grid.innerHTML = filtered.map((l) => {
      const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
      const st = l.status || "Menunggu Verifikasi";
      const isOwner = canDeleteItem("laporan", l);
      return `
        <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
          <div>
            <button type="button" onclick="siduruApp.openDetailLaporan('${esc(l.id)}')" class="block w-full aspect-[16/10] bg-orange-50 relative overflow-hidden group">
              ${photos[0] ? `<img src="${esc(photos[0])}" alt="Bukti laporan" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />` : `<div class="w-full h-full flex items-center justify-center text-orange-400"><i class="fa-solid fa-bullhorn text-4xl"></i></div>`}
              <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold border shadow-sm ${getStatusBadgeClass(st)}">${esc(st)}</span>
              ${photos.length > 1 ? `<span class="absolute bottom-3 right-3 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
            </button>
            <div class="p-5 space-y-2">
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <span class="font-bold text-orange-700">${esc(l.kategori || "Umum")}</span>
                <span class="text-slate-400">${esc(formatTanggal(l))}</span>
              </div>
              <p class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${esc(l.alamat || "-")}</p>
              <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${esc(l.keterangan || "")}</p>
              <p class="text-[11px] text-slate-400">Pelapor: <strong class="text-slate-600">${esc(l.pelapor || "Warga")}</strong></p>
              ${l.tanggapan ? `
                <div class="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900">
                  <strong class="block text-emerald-800 mb-0.5"><i class="fa-solid fa-reply mr-1"></i>Tanggapan Desa:</strong>
                  <span class="line-clamp-2">${esc(l.tanggapan)}</span>
                </div>
              ` : ""}
            </div>
          </div>
          <div class="px-5 pb-5 pt-2 flex items-center gap-2">
            <button type="button" onclick="siduruApp.openDetailLaporan('${esc(l.id)}')" class="flex-1 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-600 text-orange-800 hover:text-white font-bold text-xs transition">Detail</button>
            <button type="button" onclick="siduruApp.shareItem('laporan','${esc(l.id)}')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0" title="Bagikan">
              <i class="fa-solid fa-share-nodes text-xs"></i>
            </button>
            ${isOwner ? `
              <button type="button" onclick="siduruApp.deleteOwnLaporan('${esc(l.id)}')" class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white flex items-center justify-center shrink-0 transition" title="Hapus laporan saya">
                <i class="fa-solid fa-trash-can text-xs"></i>
              </button>
            ` : `
              <button type="button" onclick="siduruApp.requestDeleteViaWa('laporan','${esc(l.id)}')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 flex items-center justify-center shrink-0 transition" title="Minta hapus ke Admin via WA">
                <i class="fa-brands fa-whatsapp text-sm"></i>
              </button>
            `}
          </div>
        </article>
      `;
    }).join("");
  }
};

const openDetailLaporan = (id) => {
  const item = state.laporan.find((l) => l.id === id);
  const content = document.getElementById("detailLaporanContent");
  if (!item || !content) return;
  const photos = getEffectivePhotos(item, MAX_PHOTOS_LAPORAN);
  const st = item.status || "Menunggu Verifikasi";
  const isOwner = canDeleteItem("laporan", item);

  content.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${getStatusBadgeClass(st)}">${esc(st)}</span>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLaporan')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      <div>
        <p class="text-xs font-bold text-orange-700 uppercase tracking-wider">${esc(item.kategori || "Laporan Warga")}</p>
        <h2 class="text-lg sm:text-xl font-black text-slate-900 mt-1"><i class="fa-solid fa-location-dot text-orange-500 mr-1.5"></i>${esc(item.alamat || "-")}</h2>
        <p class="text-xs text-slate-500 mt-1">Pelapor: <strong>${esc(item.pelapor || "Warga")}</strong> • ${esc(formatTanggal(item, true))}</p>
      </div>
      ${photos.length > 0 ? `
        <div class="grid grid-cols-${photos.length === 1 ? "1" : "2"} sm:grid-cols-${Math.min(3, photos.length)} gap-2">
          ${photos.map((p, idx) => `
            <button type="button" data-lp-photo="${idx}" class="rounded-2xl overflow-hidden bg-slate-100 ${photos.length === 1 ? "aspect-[16/10]" : "aspect-square"} border border-slate-200">
              <img src="${esc(p)}" alt="Bukti ${idx + 1}" class="w-full h-full object-cover hover:scale-105 transition" />
            </button>
          `).join("")}
        </div>
      ` : ""}
      <div class="space-y-2 text-sm text-slate-700">${formatParagraphs(item.keterangan)}</div>
      ${item.tanggapan ? `
        <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-1 text-sm text-emerald-950">
          <p class="font-extrabold text-xs text-emerald-800 uppercase tracking-wider"><i class="fa-solid fa-reply mr-1.5"></i>Tanggapan Resmi Pemerintah Desa</p>
          <p class="leading-relaxed text-xs sm:text-sm">${esc(item.tanggapan)}</p>
        </div>
      ` : ""}
      <div class="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
        <button type="button" onclick="siduruApp.shareItem('laporan','${esc(item.id)}')" class="flex-1 py-3 rounded-xl bg-desa-700 hover:bg-desa-800 text-white text-xs font-bold flex items-center justify-center gap-2">
          <i class="fa-solid fa-share-nodes"></i> Bagikan
        </button>
        ${isOwner ? `
          <button type="button" onclick="siduruApp.deleteOwnLaporan('${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5">
            <i class="fa-solid fa-trash-can"></i> Hapus
          </button>
        ` : `
          <button type="button" onclick="siduruApp.requestDeleteViaWa('laporan','${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold flex items-center gap-1.5">
            <i class="fa-brands fa-whatsapp text-sm"></i> Minta Hapus (Admin)
          </button>
        `}
      </div>
    </div>
  `;

  content.querySelectorAll("[data-lp-photo]").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(photos, Number(btn.dataset.lpPhoto) || 0));
  });
  openModal("modalDetailLaporan");
};

const renderPendingPhotoPreviews = (list, gridId, countId, maxCount, onRemove) => {
  const grid = document.getElementById(gridId);
  const countEl = document.getElementById(countId);
  if (countEl) countEl.textContent = `${list.length}/${maxCount} foto`;
  if (!grid) return;

  grid.innerHTML = list.map((item, idx) => `
    <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group">
      <img src="${esc(item.dataUrl)}" alt="Preview ${idx + 1}" class="w-full h-full object-cover" />
      <button type="button" data-rm-photo="${idx}" class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center shadow" aria-label="Hapus foto">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
  `).join("");
  grid.querySelectorAll("[data-rm-photo]").forEach((btn) => {
    btn.addEventListener("click", () => onRemove(Number(btn.dataset.rmPhoto)));
  });
};

const handleFotoInput = async (evt, targetArr, maxCount, gridId, countId) => {
  const files = Array.from(evt.target.files || []);
  evt.target.value = "";
  if (files.length === 0) return;

  const remaining = maxCount - targetArr.length;
  if (remaining <= 0) {
    showToast(`Maksimal ${maxCount} foto yang dapat dilampirkan.`, "warning");
    return;
  }

  const chosen = files.slice(0, remaining);
  if (files.length > remaining) {
    showToast(`Hanya ${remaining} foto tambahan yang dipilih (maks ${maxCount} foto).`, "info");
  }

  for (const file of chosen) {
    try {
      const dataUrl = await compressImageFile(file, 1280, 0.78);
      targetArr.push({ id: `${Date.now()}-${Math.random()}`, dataUrl, fileName: file.name });
    } catch (err) {
      showToast(err?.message || "Gagal memproses foto.", "error");
    }
  }

  const refresh = () => renderPendingPhotoPreviews(targetArr, gridId, countId, maxCount, (idx) => {
    targetArr.splice(idx, 1);
    refresh();
  });
  refresh();
};

const handleSubmitLaporan = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const btn = document.getElementById("btnSubmitLaporan");
  const fd = new FormData(form);

  // Anti-spam honeypot
  if (String(fd.get("website_url") || "").trim() !== "") {
    form.reset();
    closeModal("modalLaporan");
    return;
  }

  const pelapor = String(fd.get("pelapor") || "").trim();
  const kategori = String(fd.get("kategori") || "").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const keterangan = String(fd.get("keterangan") || "").trim();

  if (!pelapor || !alamat || !keterangan) {
    showToast("Lengkapi nama pelapor, alamat, dan detail laporan.", "warning");
    return;
  }
  if (state.pendingLaporanPhotos.length < MIN_PHOTOS_LAPORAN) {
    showToast(`Wajib melampirkan minimal ${MIN_PHOTOS_LAPORAN} foto bukti laporan.`, "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah Foto...`;
  }

  try {
    const fotos = await uploadPhotoBatch(state.pendingLaporanPhotos, "laporan");
    const payload = {
      pelapor,
      kategori,
      alamat,
      keterangan,
      fotos,
      foto: fotos[0] || "",
      status: "Menunggu Verifikasi",
      tanggapan: "",
      createdAtMs: Date.now()
    };

    let savedLaporan = { ...payload, id: "" };
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), {
        ...payload,
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp()
      });
      savedLaporan.id = ref.id;
      savedLaporan.authorUid = state.currentUid || "anon";
    } else {
      savedLaporan.id = `demo-lp-${Date.now()}`;
      state.laporan.unshift({ ...savedLaporan });
      saveLocalCollections();
      renderLaporan();
      updateHeroStats();
    }

    markOwnedId("laporan", savedLaporan.id);
    state.pendingLaporanPhotos = [];
    renderPendingPhotoPreviews([], "previewGridLaporan", "countFotoLaporan", MAX_PHOTOS_LAPORAN, () => {});
    form.reset();
    closeModal("modalLaporan");
    showToast("Laporan warga berhasil dikirim!", "success");

    // Kirim notifikasi otomatis ke Bot Telegram Admin
    sendLaporanToTelegram(savedLaporan).then((tgRes) => {
      if (tgRes.ok) {
        showToast("Notifikasi masuk ke Bot Telegram Admin.", "success", 3200);
      } else {
        console.warn("SIDURU notif laporan Telegram gagal:", tgRes.error);
        showToast(`Laporan tersimpan, namun notif Telegram gagal: ${tgRes.error}`, "warning", 7500);
      }
    });
  } catch (err) {
    showToast(err?.message || "Gagal mengirim laporan warga.", "error", 5500);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Kirim Laporan";
    }
  }
};

const deleteOwnLaporan = (id) => {
  const item = state.laporan.find((l) => l.id === id);
  if (!item) return;
  showConfirmDialog({
    title: "Hapus Laporan Saya?",
    message: `Laporan "${item.kategori}" di ${item.alamat} akan dihapus permanen dari portal publik.`,
    confirmLabel: "Ya, Hapus",
    danger: true,
    onConfirm: async () => {
      try {
        if (state.firebaseActive && state.db && !id.startsWith("demo-")) {
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id));
        } else {
          state.laporan = state.laporan.filter((l) => l.id !== id);
          saveLocalCollections();
          renderLaporan();
          updateHeroStats();
        }
        closeModal("modalDetailLaporan");
        showToast("Laporan berhasil dihapus.", "success");
      } catch (err) {
        showToast(err?.message || "Gagal menghapus laporan.", "error");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 20. HALAMAN 7: LAPAK WARGA UMKM (0–5 FOTO, FILTER, DETAIL, HAPUS)
// -------------------------------------------------------------------------
const renderLapak = () => {
  const filterWrap = document.getElementById("filterLapak");
  const grid = document.getElementById("gridLapak");
  const keyword = String(document.getElementById("searchLapak")?.value || "").trim().toLowerCase();

  if (filterWrap) {
    filterWrap.innerHTML = KATEGORI_LAPAK.map((kat) => {
      const active = state.filterLapak === kat;
      return `<button type="button" data-kat-lapak="${esc(kat)}" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${active ? "bg-teal-700 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-teal-50"}">${esc(kat)}</button>`;
    }).join("");
    filterWrap.querySelectorAll("[data-kat-lapak]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterLapak = btn.dataset.katLapak;
        renderLapak();
      });
    });
  }

  const filtered = state.lapak.filter((u) => {
    const matchKat = state.filterLapak === "Semua" || u.jenis === state.filterLapak;
    const hay = `${u.namaUsaha || ""} ${u.jenis || ""} ${u.pemilik || ""} ${u.alamat || ""} ${u.deskripsi || ""}`.toLowerCase();
    return matchKat && (!keyword || hay.includes(keyword));
  });

  if (!grid) return;
  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center border border-slate-200 text-slate-500 text-sm">Belum ada lapak usaha sesuai filter atau pencarian ini.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((u) => {
    const photos = getEffectivePhotos(u, MAX_PHOTOS_LAPAK);
    const waDigits = normalizeWaDigits(u.whatsapp);
    const isOwner = canDeleteItem("lapak", u);
    const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(`Halo ${u.pemilik || "kak"}, saya tertarik dengan usaha "${u.namaUsaha}" yang saya lihat di Portal SIDURU Desa Sukapura.`)}`;
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
        <div>
          <button type="button" onclick="siduruApp.openDetailLapak('${esc(u.id)}')" class="block w-full aspect-[16/10] bg-teal-50 relative overflow-hidden group">
            ${photos[0] ? `<img src="${esc(photos[0])}" alt="${esc(u.namaUsaha)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />` : `<div class="w-full h-full flex items-center justify-center text-teal-400"><i class="fa-solid fa-store text-4xl"></i></div>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-teal-800 text-[10px] font-bold shadow-sm">${esc(u.jenis || "UMKM")}</span>
            ${u.verified ? `<span class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-sm"><i class="fa-solid fa-circle-check mr-1"></i>Terverifikasi</span>` : ""}
            ${photos.length > 1 ? `<span class="absolute bottom-3 right-3 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </button>
          <div class="p-5 space-y-2">
            <h2 class="font-extrabold text-base text-slate-900 leading-snug line-clamp-1">${esc(u.namaUsaha)}</h2>
            ${u.harga ? `<p class="text-xs font-extrabold text-desa-700">${esc(u.harga)}</p>` : ""}
            <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${esc(u.deskripsi || "")}</p>
            <p class="text-[11px] text-slate-500"><i class="fa-solid fa-user mr-1 text-slate-400"></i>${esc(u.pemilik || "-")} • <i class="fa-solid fa-location-dot ml-1 mr-1 text-slate-400"></i>${esc(u.alamat || "-")}</p>
          </div>
        </div>
        <div class="px-5 pb-5 pt-2 flex items-center gap-2">
          ${waDigits.length >= 8 ? `
            <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Pesan WA
            </a>
          ` : `
            <button type="button" onclick="siduruApp.openDetailLapak('${esc(u.id)}')" class="flex-1 py-2.5 rounded-xl bg-teal-50 text-teal-800 font-bold text-xs">Detail</button>
          `}
          <button type="button" onclick="siduruApp.shareItem('lapak','${esc(u.id)}')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0" title="Bagikan">
            <i class="fa-solid fa-share-nodes text-xs"></i>
          </button>
          ${isOwner ? `
            <button type="button" onclick="siduruApp.deleteOwnLapak('${esc(u.id)}')" class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white flex items-center justify-center shrink-0 transition" title="Hapus lapak saya">
              <i class="fa-solid fa-trash-can text-xs"></i>
            </button>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");
};

const openDetailLapak = (id) => {
  const item = state.lapak.find((u) => u.id === id);
  const content = document.getElementById("detailLapakContent");
  if (!item || !content) return;
  const photos = getEffectivePhotos(item, MAX_PHOTOS_LAPAK);
  const waDigits = normalizeWaDigits(item.whatsapp);
  const isOwner = canDeleteItem("lapak", item);
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(`Halo ${item.pemilik || "kak"}, saya tertarik dengan usaha "${item.namaUsaha}" di Portal SIDURU Desa Sukapura.`)}`;

  content.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 z-10 rounded-t-3xl">
      <div class="flex items-center gap-2">
        <span class="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-bold">${esc(item.jenis || "UMKM")}</span>
        ${item.verified ? `<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold"><i class="fa-solid fa-circle-check mr-1"></i>Terverifikasi</span>` : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLapak')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-5">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900">${esc(item.namaUsaha)}</h2>
        ${item.harga ? `<p class="text-sm font-extrabold text-desa-700 mt-1">${esc(item.harga)}</p>` : ""}
        <p class="text-xs text-slate-500 mt-1">Pemilik: <strong>${esc(item.pemilik || "-")}</strong> • ${esc(item.alamat || "-")}</p>
      </div>
      ${photos.length > 0 ? `
        <div class="grid grid-cols-${photos.length === 1 ? "1" : "2"} sm:grid-cols-${Math.min(3, photos.length)} gap-2">
          ${photos.map((p, idx) => `
            <button type="button" data-umkm-photo="${idx}" class="rounded-2xl overflow-hidden bg-slate-100 ${photos.length === 1 ? "aspect-[16/10]" : "aspect-square"} border border-slate-200">
              <img src="${esc(p)}" alt="Produk ${idx + 1}" class="w-full h-full object-cover hover:scale-105 transition" />
            </button>
          `).join("")}
        </div>
      ` : ""}
      <div class="space-y-2 text-sm text-slate-700">${formatParagraphs(item.deskripsi)}</div>
      <div class="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
        ${waDigits.length >= 8 ? `
          <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow">
            <i class="fa-brands fa-whatsapp text-base"></i> Hubungi Penjual via WA
          </a>
        ` : ""}
        <button type="button" onclick="siduruApp.shareItem('lapak','${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 text-xs font-bold flex items-center gap-1.5">
          <i class="fa-solid fa-share-nodes"></i> Bagikan
        </button>
        ${isOwner ? `
          <button type="button" onclick="siduruApp.deleteOwnLapak('${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5">
            <i class="fa-solid fa-trash-can"></i> Hapus
          </button>
        ` : `
          <button type="button" onclick="siduruApp.requestDeleteViaWa('lapak','${esc(item.id)}')" class="px-4 py-3 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold flex items-center gap-1.5">
            <i class="fa-brands fa-whatsapp"></i> Minta Hapus
          </button>
        `}
      </div>
    </div>
  `;

  content.querySelectorAll("[data-umkm-photo]").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(photos, Number(btn.dataset.umkmPhoto) || 0));
  });
  openModal("modalDetailLapak");
};

const handleSubmitLapak = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const btn = document.getElementById("btnSubmitLapak");
  const fd = new FormData(form);

  const jenis = String(fd.get("jenis") || "").trim();
  const namaUsaha = String(fd.get("namaUsaha") || "").trim();
  const pemilik = String(fd.get("pemilik") || "").trim();
  const whatsapp = String(fd.get("whatsapp") || "").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const harga = String(fd.get("harga") || "").trim();
  const deskripsi = String(fd.get("deskripsi") || "").trim();

  if (!namaUsaha || !pemilik || !whatsapp || !alamat || !deskripsi) {
    showToast("Mohon lengkapi seluruh kolom bertanda bintang (*).", "warning");
    return;
  }
  if (normalizeWaDigits(whatsapp).length < 8) {
    showToast("Nomor WhatsApp usaha tidak valid.", "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menayangkan...`;
  }

  try {
    const fotos = await uploadPhotoBatch(state.pendingLapakPhotos, "lapak");
    const payload = {
      jenis,
      namaUsaha,
      pemilik,
      whatsapp,
      alamat,
      harga,
      deskripsi,
      fotos,
      foto: fotos[0] || "",
      verified: false,
      createdAtMs: Date.now()
    };

    let savedId = "";
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), {
        ...payload,
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp()
      });
      savedId = ref.id;
    } else {
      savedId = `demo-umkm-${Date.now()}`;
      state.lapak.unshift({ ...payload, id: savedId });
      saveLocalCollections();
      renderLapak();
      updateHeroStats();
    }

    markOwnedId("lapak", savedId);
    state.pendingLapakPhotos = [];
    renderPendingPhotoPreviews([], "previewGridLapak", "countFotoLapak", MAX_PHOTOS_LAPAK, () => {});
    form.reset();
    closeModal("modalLapak");
    showToast("Lapak UMKM berhasil ditayangkan!", "success");
  } catch (err) {
    showToast(err?.message || "Gagal mendaftarkan lapak.", "error", 5500);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Tayangkan Lapak";
    }
  }
};

const deleteOwnLapak = (id) => {
  const item = state.lapak.find((u) => u.id === id);
  if (!item) return;
  showConfirmDialog({
    title: "Hapus Lapak Usaha?",
    message: `Lapak "${item.namaUsaha}" akan dihapus permanen dari katalog UMKM SIDURU.`,
    confirmLabel: "Ya, Hapus",
    danger: true,
    onConfirm: async () => {
      try {
        if (state.firebaseActive && state.db && !id.startsWith("demo-")) {
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, id));
        } else {
          state.lapak = state.lapak.filter((u) => u.id !== id);
          saveLocalCollections();
          renderLapak();
          updateHeroStats();
        }
        closeModal("modalDetailLapak");
        showToast("Lapak usaha berhasil dihapus.", "success");
      } catch (err) {
        showToast(err?.message || "Gagal menghapus lapak.", "error");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 21. HANDLER SUBMIT FORM POS DARURAT
// -------------------------------------------------------------------------
const handleSubmitDarurat = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const submitBtn = form.querySelector("button[type='submit']");
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : "";
  const fd = new FormData(form);

  // Anti-spam honeypot
  if (String(fd.get("website_url") || "").trim() !== "") {
    form.reset();
    return;
  }

  const payload = {
    nama: String(fd.get("nama") || "").trim(),
    kontak: String(fd.get("kontak") || "").trim(),
    jenis: String(fd.get("jenis") || "").trim(),
    lokasi: String(fd.get("lokasi") || "").trim(),
    keterangan: String(fd.get("keterangan") || "").trim(),
    status: "Menunggu Respon",
    createdAtMs: Date.now()
  };

  if (!payload.nama || !payload.kontak || !payload.lokasi || !payload.keterangan) {
    showToast("Lengkapi seluruh data permintaan darurat.", "warning");
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengirim Permintaan...`;
  }

  try {
    let savedDarurat = { ...payload, id: "" };
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), {
        ...payload,
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp()
      });
      savedDarurat.id = ref.id;
    } else {
      savedDarurat.id = `demo-dr-${Date.now()}`;
      state.daruratLog.unshift({ ...savedDarurat });
      saveLocalCollections();
      renderLogDarurat();
    }

    form.reset();
    showDaruratSuccessDialog(savedDarurat);
    showToast("Permintaan darurat berhasil dicatat!", "success");

    // Kirim notifikasi otomatis ke Bot Telegram Admin tanpa menunda dialog WA darurat
    sendDaruratToTelegram(savedDarurat).then((tgRes) => {
      if (tgRes.ok) {
        setDaruratTelegramStatus("ok", "Notifikasi darurat berhasil masuk ke Bot Telegram Admin.");
        showToast("Notifikasi darurat masuk ke Bot Telegram Admin.", "success", 3200);
      } else {
        console.warn("SIDURU notif darurat Telegram gagal:", tgRes.error);
        setDaruratTelegramStatus(
          "error",
          `Notifikasi Telegram gagal: ${tgRes.error} Silakan lanjutkan lewat tombol WhatsApp Pos Siaga di bawah.`
        );
        showToast(`Permintaan tersimpan, namun notif Telegram gagal: ${tgRes.error}`, "warning", 7500);
      }
    });
  } catch (err) {
    showToast(err?.message || "Gagal mencatat permintaan darurat.", "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
    syncScrollLock();
  }
};

// -------------------------------------------------------------------------
// 22. MODE DEMO OFFLINE & KONEKSI FIREBASE REAL-TIME
// -------------------------------------------------------------------------
const loadLocalCollections = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "{}");
    state.berita = Array.isArray(raw.berita) && raw.berita.length ? raw.berita : [...DEFAULT_BERITA_OFFLINE];
    state.laporan = Array.isArray(raw.laporan) && raw.laporan.length ? raw.laporan : [...DEFAULT_LAPORAN_OFFLINE];
    state.lapak = Array.isArray(raw.lapak) && raw.lapak.length ? raw.lapak : [...DEFAULT_LAPAK_OFFLINE];
    state.daruratLog = Array.isArray(raw.daruratLog) ? raw.daruratLog : [];
  } catch {
    state.berita = [...DEFAULT_BERITA_OFFLINE];
    state.laporan = [...DEFAULT_LAPORAN_OFFLINE];
    state.lapak = [...DEFAULT_LAPAK_OFFLINE];
    state.daruratLog = [];
  }
};

const saveLocalCollections = () => {
  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "{}");
    existing.berita = state.berita;
    existing.laporan = state.laporan;
    existing.lapak = state.lapak;
    existing.daruratLog = state.daruratLog;
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Abaikan kuota penuh
  }
};

const ensureSignedIn = async () => {
  if (!state.auth) return;
  if (state.auth.currentUser) {
    state.currentUid = state.auth.currentUser.uid;
    setText("footerUserId", state.currentUid);
    return;
  }
  try {
    const cred = await signInAnonymously(state.auth);
    state.currentUid = cred?.user?.uid || "";
    setText("footerUserId", state.currentUid || "anon");
  } catch (err) {
    console.warn("SIDURU anonymous auth:", err?.code || err?.message);
  }
};

const sortDocsNewest = (items = []) =>
  items.slice().sort((a, b) => {
    const ta = toMillis(a.createdAtMs || a.tanggal || a.createdAt);
    const tb = toMillis(b.createdAtMs || b.tanggal || b.createdAt);
    return tb - ta;
  });

const watchFirestoreCollection = (colName, onData) => {
  let fallbackUnsub = null;
  const colRef = collection(state.db, colName);

  const attachFallback = () => {
    if (fallbackUnsub) return;
    fallbackUnsub = onSnapshot(
      colRef,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onData(sortDocsNewest(docs));
      },
      (err) => {
        console.warn(`SIDURU listener (${colName}) fallback error:`, err?.code || err?.message);
      }
    );
    state.unsubs.push(fallbackUnsub);
  };

  try {
    const q = query(colRef, orderBy("createdAtMs", "desc"));
    const primaryUnsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onData(sortDocsNewest(docs));
      },
      (err) => {
        console.warn(`SIDURU query (${colName}) beralih ke fallback:`, err?.code || err?.message);
        attachFallback();
      }
    );
    state.unsubs.push(primaryUnsub);
  } catch {
    attachFallback();
  }
};

const attachCollectionListeners = () => {
  watchFirestoreCollection(FIRESTORE_COLLECTIONS.berita, (docs) => {
    state.berita = docs;
    state.loadedFlags.berita = true;
    renderBerita();
    tryResolvePendingDeepLink();
  });

  watchFirestoreCollection(FIRESTORE_COLLECTIONS.laporan, (docs) => {
    state.laporan = docs;
    state.loadedFlags.laporan = true;
    renderLaporan();
    updateHeroStats();
    tryResolvePendingDeepLink();
  });

  watchFirestoreCollection(FIRESTORE_COLLECTIONS.lapak, (docs) => {
    state.lapak = docs;
    state.loadedFlags.lapak = true;
    renderLapak();
    updateHeroStats();
    tryResolvePendingDeepLink();
  });

  watchFirestoreCollection(FIRESTORE_COLLECTIONS.darurat, (docs) => {
    state.daruratLog = docs;
    state.loadedFlags.darurat = true;
    renderLogDarurat();
  });
};

const renderAll = () => {
  applyIdentitasDesa();
  syncTahunSelect();
  updateHeroStats();
  renderBillboard();
  renderLayananOnline();
  renderStruktur();
  renderBerita();
  renderKeuangan();
  renderLayanan();
  renderFormulir();
  renderDarurat();
  renderLogDarurat();
  renderLaporan();
  renderLapak();
};

const initFirebase = async () => {
  if (!isFirebaseConfigured()) {
    state.firebaseActive = false;
    loadLocalOverrides();
    loadLocalCollections();
    setConnectionStatus("offline", "Mode Lokal (Offline)");
    renderAll();
    return;
  }

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.db = getFirestore(app);
    state.auth = getAuth(app);
    state.firebaseActive = true;

    onAuthStateChanged(state.auth, (user) => {
      if (user) {
        state.currentUid = user.uid;
        setText("footerUserId", user.uid);
        renderLaporan();
        renderLapak();
      }
    });

    // Pasang listener pengaturan dengan callback langsung & pengaman Array.isArray
    const pengaturanUnsubs = attachPengaturanListeners(state.db, {
      onIdentitas: () => {
        applyIdentitasDesa();
        updateHeroStats();
      },
      onKeuangan: () => {
        syncTahunSelect();
        renderKeuangan();
        updateHeroStats();
      },
      onStruktur: () => {
        renderStruktur();
        renderLayanan();
      },
      onBillboard: () => renderBillboard(),
      onOnline: () => renderLayananOnline(),
      onFormulir: () => renderFormulir(),
      onLayanan: () => renderLayanan(),
      onDarurat: () => renderDarurat(),
      onWaAdmin: () => {}
    });

    if (Array.isArray(pengaturanUnsubs)) {
      state.unsubs.push(...pengaturanUnsubs);
      setConnectionStatus("online", "Online • Real-Time");
    } else {
      console.warn("attachPengaturanListeners tidak mengembalikan array — periksa cache js/live-overrides.js.");
      setConnectionStatus("online-warn", "Online (Perbarui Cache)");
    }

    attachCollectionListeners();
    await ensureSignedIn();
  } catch (err) {
    console.warn("SIDURU Firebase fallback ke lokal:", err?.message || err);
    state.firebaseActive = false;
    loadLocalOverrides();
    loadLocalCollections();
    setConnectionStatus("offline", "Koneksi Terbatas (Lokal)");
    renderAll();
  }
};

// -------------------------------------------------------------------------
// 23. REGISTRASI EVENT LISTENER & EKSPOR GLOBAL `window.siduruApp`
// -------------------------------------------------------------------------
const bindEvents = () => {
  // Dialog info koneksi & tombol salin alamat
  document.getElementById("btnConnectionInfo")?.addEventListener("click", showConnectionInfoDialog);
  document.getElementById("btnSalinAlamat")?.addEventListener("click", async () => {
    const alamat = LIVE_PORTAL.identitas?.alamatLengkap || IDENTITAS_DESA.alamatLengkap || "";
    const ok = await copyToClipboard(alamat);
    showToast(ok ? "Alamat kantor desa disalin!" : "Gagal menyalin alamat.", ok ? "success" : "warning");
  });

  // Pencarian real-time
  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);

  // Input foto multi-upload
  document.getElementById("inputFotoLaporan")?.addEventListener("change", (e) => {
    handleFotoInput(e, state.pendingLaporanPhotos, MAX_PHOTOS_LAPORAN, "previewGridLaporan", "countFotoLaporan");
  });
  document.getElementById("inputFotoLapak")?.addEventListener("change", (e) => {
    handleFotoInput(e, state.pendingLapakPhotos, MAX_PHOTOS_LAPAK, "previewGridLapak", "countFotoLapak");
  });

  // Submit formulir
  document.getElementById("formLaporan")?.addEventListener("submit", handleSubmitLaporan);
  document.getElementById("formLapak")?.addEventListener("submit", handleSubmitLapak);
  document.getElementById("formDarurat")?.addEventListener("submit", handleSubmitDarurat);

  // Klik area backdrop untuk menutup modal
  [
    "modalLaporan",
    "modalLapak",
    "modalDetailBerita",
    "modalDetailLaporan",
    "modalDetailLapak",
    "modalDialog"
  ].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener("click", (evt) => {
      if (evt.target === el) closeModal(id);
    });
  });

  // Tombol Escape menutup modal paling atas atau drawer
  document.addEventListener("keydown", (evt) => {
    if (evt.key !== "Escape") return;
    const order = [
      "modalDialog",
      "modalDetailLapak",
      "modalDetailLaporan",
      "modalDetailBerita",
      "modalLapak",
      "modalLaporan"
    ];
    for (const id of order) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains("hidden")) {
        closeModal(id);
        return;
      }
    }
    const drawer = document.getElementById("mobileDrawer");
    if (drawer && !drawer.classList.contains("hidden")) toggleDrawer(false);
  });

  // Perubahan URL hash & resize grafik D3
  window.addEventListener("hashchange", handleHashRoute);
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(state.resizeTimer);
    state.resizeTimer = setTimeout(renderKeuangan, 220);
  });
};

// Ekspor API publik untuk handler inline HTML dan kompatibilitas live-overrides.js
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  applyIdentitasDesa,
  updateHeroStats,
  syncTahunSelect,
  renderBillboard,
  renderLayananOnline,
  renderStruktur,
  renderBerita,
  renderKeuangan,
  renderTabelKeuangan,
  exportKeuanganCSV,
  renderLayanan,
  renderFormulir,
  renderDarurat,
  renderLogDarurat,
  renderLaporan,
  renderLapak,
  openDetailBerita,
  openDetailLaporan,
  openDetailLapak,
  shareItem,
  copyShareLink,
  requestDeleteViaWa,
  deleteOwnLaporan,
  deleteOwnLapak,
  openLightbox
};

// Bootstrapping aplikasi
const boot = () => {
  initLogoFallbacks();
  bindEvents();
  renderAll();
  handleHashRoute();
  initFirebase();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}