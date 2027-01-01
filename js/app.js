/**
 * =========================================================================
 * BERKAS: js/app.js
 * FUNGSI: Logika utama Portal Publik SIDURU Desa Sukapura (Multi-view SPA).
 *
 * PEMBARUAN & PERBAIKAN (GABUNGAN LENGKAP):
 * 1. [FIX] Bug halaman tidak bisa di-scroll / dioperasikan setelah upload
 *    laporan/lapak: `closeModal()` sebelumnya mengecek `[id^='modal']` yang
 *    ikut mencocokkan `#modalDialogContent` (tidak pernah punya class
 *    `hidden`), sehingga `document.body.style.overflow = "hidden"` terkunci
 *    selamanya. Kini menggunakan `MODAL_IDS` eksplisit + `syncScrollLock()`
 *    + `blur()` input saat modal/drawer ditutup.
 * 2. [FIX] Foto kartu pegawai terpotong: menambahkan `relative z-10` pada
 *    wadah foto agar berada di atas banner header (`relative z-0`), proporsi
 *    pas foto 3x4/portrait yang rapi, `object-cover object-top`, serta fitur
 *    ketuk foto untuk melihat ukuran penuh (lightbox).
 * 3. [FITUR] Peningkatan hapus/tarik upload perorangan (Laporan & Lapak):
 *    pencatatan kepemilikan ganda (`authorUid` + `localStorage`), badge
 *    "Kiriman Anda", tombol "Hapus" berlabel jelas, tab filter "Kiriman Saya",
 *    penanganan ramah `permission-denied` + tombol cepat "Minta Admin Hapus
 *    (WA)" bagi pengirim yang ganti HP/browser.
 * 4. [FITUR] Bagan Struktur Organisasi lengkap & responsif dengan class CSS
 *    baru khusus bagan hierarki (`org-bagan`, `org-tier`, `org-pill`,
 *    `org-grid`, `org-card`, `org-ava`, `org-role`, `org-name`, `org-sub`,
 *    `org-flag`, `org-wa`): Kepala Desa -> Sekretaris Desa (+ BPD) ->
 *    Kaur & Kasi -> Kepala Dusun (Kadus) -> Ketua RW -> Ketua RT.
 * 5. [TEMA] Pembaruan warna filter aktif Struktur (`bg-desa-500`) dan warna
 *    ikon footer tema terang (`text-desa-600`).
 * 6. [FITUR] Notifikasi otomatis Laporan Warga ke Bot Telegram Admin
 *    melalui Google Apps Script (`window.SIDURU_TELEGRAM_WEBAPP_URL`).
 *    Popup penerusan laporan baru ke WA Admin (`buildLaporanWaAdminMessage`
 *    & `openWaAdminPrompt`) telah dihapus sepenuhnya.
 * 7. [FIX] Seluruh bagian kode dari `openDetailBerita` hingga `init()`
 *    dipastikan lengkap & utuh (sudah diverifikasi terhadap app1_2.js).
 *
 * CATATAN KEAMANAN:
 * - Konfigurasi & alur Firebase / Firestore / Cloudinary 100% dipertahankan.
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
// 1. KONSTANTA HALAMAN, MODAL RESMI, KATEGORI, & STORAGE PENDUKUNG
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

// Daftar eksplisit ID elemen overlay modal (mencegah bug #modalDialogContent)
const MODAL_IDS = [
  "modalLaporan",
  "modalLapak",
  "modalDetailBerita",
  "modalDetailLaporan",
  "modalDetailLapak",
  "modalDialog"
];

const SUPPORTED_KEY = "siduru_supported_laporan_v1";
const MY_UPLOADS_KEY = "siduru_my_uploads_v1";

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
  showBaganRt: true,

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

  // Riwayat ID kiriman milik perangkat ini (pelengkap authorUid)
  myUploads: {
    laporan: new Set(),
    lapak: new Set()
  },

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

// Pelacak kepemilikan kiriman perorangan (authorUid + localStorage)
const loadMyUploads = () => {
  try {
    const raw = localStorage.getItem(MY_UPLOADS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.myUploads = {
      laporan: new Set(Array.isArray(parsed?.laporan) ? parsed.laporan.map(String) : []),
      lapak: new Set(Array.isArray(parsed?.lapak) ? parsed.lapak.map(String) : [])
    };
  } catch {
    state.myUploads = { laporan: new Set(), lapak: new Set() };
  }
};

const saveMyUploads = () => {
  try {
    localStorage.setItem(
      MY_UPLOADS_KEY,
      JSON.stringify({
        laporan: [...state.myUploads.laporan].slice(-250),
        lapak: [...state.myUploads.lapak].slice(-250)
      })
    );
  } catch {
    // Abaikan kuota penuh
  }
};

const recordMyUpload = (kind, id) => {
  if (!id || !state.myUploads?.[kind]) return;
  state.myUploads[kind].add(String(id));
  saveMyUploads();
};

const removeMyUpload = (kind, id) => {
  if (!id || !state.myUploads?.[kind]) return;
  state.myUploads[kind].delete(String(id));
  saveMyUploads();
};

const isOwnedByMe = (kind, item) => {
  if (!item) return false;
  const uidMatch = Boolean(state.currentUid && item.authorUid && item.authorUid === state.currentUid);
  const localMatch = Boolean(item.id && state.myUploads?.[kind]?.has(String(item.id)));
  return uidMatch || localMatch;
};

const getActiveAdminWaNumbers = () => {
  const cfg = LIVE_PORTAL.waAdmin || { numbers: [], autoPrompt: true };
  const list = (Array.isArray(cfg.numbers) ? cfg.numbers : []).filter(
    (n) => n && n.aktif !== false && normalizeWaDigits(n.nomor).length >= 8
  );
  if (list.length > 0) return list;
  const fallback = LIVE_PORTAL.identitas?.waKantor || LIVE_PORTAL.identitas?.teleponKantor || "085885380809";
  if (normalizeWaDigits(fallback).length >= 8) {
    return [{ id: "fallback", nama: "Admin SIDURU", nomor: fallback, aktif: true }];
  }
  return [];
};

// -------------------------------------------------------------------------
// 4. TOAST, CLIPBOARD, SCROLL LOCK, & DIALOG UMUM (PENGGANTI alert/confirm)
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

/**
 * Sinkronisasi penguncian scroll yang AMAN:
 * Hanya mengecek daftar MODAL_IDS resmi & mobileDrawer (BUKAN #modalDialogContent),
 * serta selalu memulihkan overflow/pointer-events/touch-action saat semua tertutup.
 */
const syncScrollLock = () => {
  const anyModalOpen = MODAL_IDS.some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains("hidden");
  });
  const drawer = document.getElementById("mobileDrawer");
  const drawerOpen = Boolean(drawer && !drawer.classList.contains("hidden"));

  if (anyModalOpen || drawerOpen) {
    document.body.style.overflow = "hidden";
  } else {
    document.body.style.overflow = "";
    document.documentElement.style.overflow = "";
    document.body.style.pointerEvents = "";
    document.body.style.touchAction = "";
    document.body.classList.remove("overflow-hidden");
    document.documentElement.classList.remove("overflow-hidden");
  }
};

const openModal = (modalId) => {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.remove("hidden");
  el.classList.add("flex");
  syncScrollLock();
};

const closeModal = (modalId) => {
  const el = document.getElementById(modalId);
  if (el) {
    // Lepas fokus input agar keyboard HP tidak membekukan scroll viewport
    if (el.contains(document.activeElement) && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    el.classList.add("hidden");
    el.classList.remove("flex");
    el.scrollTop = 0;
  }

  // Rapikan hash bila modal detail ditutup
  if (
    modalId === "modalDetailBerita" ||
    modalId === "modalDetailLaporan" ||
    modalId === "modalDetailLapak"
  ) {
    const pageHash = `#${state.currentPage}`;
    if (window.location.hash.includes("/")) {
      history.replaceState(null, "", pageHash);
    }
  }

  syncScrollLock();
};

const closeAllModals = () => {
  MODAL_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.contains(document.activeElement) && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    el.classList.add("hidden");
    el.classList.remove("flex");
    el.scrollTop = 0;
  });
  syncScrollLock();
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

const openRequestAdminDeleteDialog = (kind, item, isPermissionError = false) => {
  const box = document.getElementById("modalDialogContent");
  if (!box || !item) return;

  const isLaporan = kind === "laporan";
  const labelJenis = isLaporan ? "Laporan Warga" : "Lapak UMKM";
  const desa = LIVE_PORTAL.identitas?.namaDesa || "Desa Sukapura";
  const detailText = isLaporan
    ? `${item.kategori} — ${item.alamat} (Pelapor: ${item.pelapor})`
    : `${item.namaUsaha} — ${item.alamat} (Pemilik: ${item.pemilik})`;
  const link = buildShareUrl(kind, item.id);

  const msg = [
    `Assalamu'alaikum Admin SIDURU ${desa},`,
    `Mohon bantuan untuk *menarik / menghapus* ${labelJenis} berikut karena salah input:`,
    ``,
    `• ID Data: ${item.id}`,
    `• Detail: ${detailText}`,
    `• Tautan: ${link}`,
    ``,
    `Terima kasih atas bantuannya.`
  ].join("\n");

  const adminNums = getActiveAdminWaNumbers();

  box.innerHTML = `
    <div class="flex items-start justify-between gap-3">
      <div class="flex items-start gap-3 min-w-0">
        <div class="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 text-lg">
          <i class="fa-solid fa-user-shield"></i>
        </div>
        <div class="min-w-0">
          <h3 class="font-extrabold text-base text-slate-900">Minta Hapus via Admin</h3>
          <p class="text-xs text-slate-600 mt-1 leading-relaxed">
            ${isPermissionError
              ? "Sistem keamanan mendeteksi kiriman ini dibuat dari sesi/perangkat berbeda, sehingga penghapusan otomatis ditolak. Silakan kirim permintaan hapus langsung ke Admin SIDURU."
              : "Jika kiriman ini milik Anda tetapi diunggah dari HP/browser lain (atau cache browser telah dihapus), Admin SIDURU dapat membantu menghapusnya segera."}
          </p>
        </div>
      </div>
      <button type="button" id="reqDelCloseX" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <div class="space-y-2 pt-1">
      ${adminNums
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
      <button type="button" id="reqDelCopyBtn" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-1.5">
        <i class="fa-regular fa-copy"></i> Salin Pesan
      </button>
      <button type="button" id="reqDelCloseBtn" class="flex-1 py-2.5 rounded-xl bg-desa-900 hover:bg-desa-800 text-white font-bold text-xs">
        Tutup
      </button>
    </div>
  `;

  box.querySelector("#reqDelCloseX")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#reqDelCloseBtn")?.addEventListener("click", () => closeModal("modalDialog"));
  box.querySelector("#reqDelCopyBtn")?.addEventListener("click", () =>
    copyToClipboard(msg, "Pesan permintaan hapus berhasil disalin!")
  );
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
        <button type="button" id="lbClose" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center shrink-0">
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
// 7. NOTIFIKASI LAPORAN WARGA (DIALIHKAN KE BOT TELEGRAM)
//    Catatan: Fungsi penerusan laporan baru ke WhatsApp Admin
//    (buildLaporanWaAdminMessage & openWaAdminPrompt) telah dihapus.
//    Pengiriman notifikasi otomatis ditangani oleh sendLaporanToTelegram().
// -------------------------------------------------------------------------

// -------------------------------------------------------------------------
// 8. NAVIGASI SPA & DEEP-LINKING HASH
// -------------------------------------------------------------------------
const updateActiveNavStyles = () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const target = btn.dataset.nav;
    if (target === "darurat") return;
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
  if (!open && drawer.contains(document.activeElement) && typeof document.activeElement.blur === "function") {
    document.activeElement.blur();
  }
  drawer.classList.toggle("hidden", !open);
  syncScrollLock();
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
    fEmail.innerHTML = `<i class="fa-solid fa-envelope text-desa-600 mr-1.5"></i>${esc(email)}`;
  }
  const fTelp = document.getElementById("footerKontakTelp");
  if (fTelp) {
    fTelp.innerHTML = `<i class="fa-solid fa-phone text-desa-600 mr-1.5"></i>${esc(telp)}`;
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
// 11. HALAMAN 1: STRUKTUR ORGANISASI & BAGAN LENGKAP (KADES -> KETUA RT)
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
                  ? "bg-desa-500 text-white shadow"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-desa-50"
              }">${esc(kat)}</button>
    `;
  }).join("");
};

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
  renderStrukturFilters();
  const list = Array.isArray(DATA_STRUKTUR) ? DATA_STRUKTUR : [];
  const q = String(document.getElementById("searchStruktur")?.value || "").trim().toLowerCase();

  // Render bagan hierarki lengkap & responsif (Kades -> Sekdes (+ BPD) -> Kaur/Kasi -> Kadus -> RW -> RT)
  const box = document.getElementById("orgHierarchyBox");
  if (box) {
    box.className = "bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-soft";
    if (list.length === 0) {
      box.classList.add("hidden");
    } else {
      box.classList.remove("hidden");
      const tier = classifyStrukturForHierarchy(list);
      const rwCount = tier.ketuaRw.length;
      const rtCount = tier.ketuaRt.length;

      box.innerHTML = `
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

      box.querySelector("#btnToggleBaganRt")?.addEventListener("click", () => {
        state.showBaganRt = !state.showBaganRt;
        renderStruktur();
      });
    }
  }

  // Render kartu direktori pegawai (PERBAIKAN: foto berada di depan banner z-10)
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
  const sisa = realPend - realBel;
  const pctSerap = paguBel > 0 ? Math.round((realBel / paguBel) * 100) : 0;

  const kpi = document.getElementById("kpiKeuangan");
  if (kpi) {
    kpi.innerHTML = `
      <div class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-xs font-semibold text-slate-500">Total Pendapatan (Pagu)</p>
        <p class="text-xl font-black text-desa-900 mt-1">${esc(formatRupiahSingkat(paguPend))}</p>
        <p class="text-[11px] text-emerald-700 font-semibold mt-1">Realisasi: ${esc(formatRupiahSingkat(realPend))}</p>
      </div>
      <div class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-xs font-semibold text-slate-500">Total Belanja (Pagu)</p>
        <p class="text-xl font-black text-amber-700 mt-1">${esc(formatRupiahSingkat(paguBel))}</p>
        <p class="text-[11px] text-amber-600 font-semibold mt-1">Realisasi: ${esc(formatRupiahSingkat(realBel))}</p>
      </div>
      <div class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-xs font-semibold text-slate-500">Serapan Belanja</p>
        <p class="text-xl font-black text-slate-900 mt-1">${pctSerap}%</p>
        <div class="w-full h-2 bg-slate-200 rounded-full mt-2 overflow-hidden">
          <div class="h-full bg-desa-600 rounded-full" style="width:${Math.min(100, pctSerap)}%"></div>
        </div>
      </div>
      <div class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-xs font-semibold text-slate-500">Surplus / Saldo Realisasi</p>
        <p class="text-xl font-black ${sisa >= 0 ? "text-emerald-700" : "text-red-600"} mt-1">${esc(formatRupiahSingkat(sisa))}</p>
        <p class="text-[11px] text-slate-500 mt-1">Pendapatan − Belanja (${esc(tahun)})</p>
      </div>
    `;
  }

  renderDonutBelanjaD3(belRows);
  renderBarPendapatanD3(pendRows);
  renderTabelKeuangan();
};

const exportKeuanganCSV = () => {
  const tahun = document.getElementById("selectTahunKeuangan")?.value || getLatestTahunKeuangan();
  const rows = Array.isArray(DATA_KEUANGAN[tahun]) ? DATA_KEUANGAN[tahun] : [];
  if (rows.length === 0) {
    showToast("Tidak ada data APBDes untuk diunduh.", "warning");
    return;
  }
  const header = ["Kode", "Jenis", "Bidang", "Uraian", "Pagu", "Realisasi", "Persen"];
  const lines = [
    header.map(csvCell).join(","),
    ...rows.map((r) => {
      const pagu = Number(r.pagu) || 0;
      const real = Number(r.realisasi) || 0;
      const pct = pagu > 0 ? ((real / pagu) * 100).toFixed(1) : "0.0";
      return [r.kode, r.tipe, r.bidang, r.uraian, pagu, real, `${pct}%`].map(csvCell).join(",");
    })
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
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
  if (!item?.petugasId) return null;
  return DATA_STRUKTUR.find((m) => m.id === item.petugasId) || null;
};

const renderLayanan = () => {
  const list = Array.isArray(DATA_LAYANAN) ? DATA_LAYANAN : [];
  const menuWrap = document.getElementById("listLayananMenu");
  const detailWrap = document.getElementById("detailLayananBox");
  if (!menuWrap || !detailWrap) return;

  if (list.length === 0) {
    menuWrap.innerHTML = "";
    detailWrap.innerHTML = `<p class="text-sm text-slate-500 text-center py-8">Belum ada daftar layanan tersedia.</p>`;
    return;
  }

  if (!state.activeLayananId || !list.some((x) => x.id === state.activeLayananId)) {
    state.activeLayananId = list[0].id;
  }

  menuWrap.innerHTML = list.map((it) => {
    const active = it.id === state.activeLayananId;
    return `
      <button type="button" data-select-layanan="${esc(it.id)}"
              class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3 ${
                active
                  ? "bg-desa-800 text-white border-desa-800 shadow-lg"
                  : "bg-white text-slate-800 border-slate-200 hover:bg-desa-50"
              }">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? "bg-white/20 text-padi-400" : "bg-indigo-50 text-indigo-700"}">
          <i class="${esc(safeIconClass(it.icon, "fa-file-lines"))}"></i>
        </div>
        <div class="min-w-0">
          <p class="font-bold text-sm leading-tight truncate">${esc(it.nama)}</p>
          <p class="text-[11px] mt-0.5 ${active ? "text-desa-200" : "text-slate-500"}">Estimasi: ${esc(it.estimasi || "-")}</p>
        </div>
      </button>
    `;
  }).join("");

  const activeItem = list.find((x) => x.id === state.activeLayananId);
  const petugas = resolvePetugasForLayanan(activeItem);
  const waDigits = normalizeWaDigits(petugas?.wa || LIVE_PORTAL.identitas?.waKantor || "085885380809");
  const syarat = Array.isArray(activeItem.syarat) ? activeItem.syarat : [];
  const alur = Array.isArray(activeItem.alur) ? activeItem.alur : [];

  detailWrap.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900">${esc(activeItem.nama)}</h2>
          <div class="flex flex-wrap gap-2 mt-2">
            <span class="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold"><i class="fa-regular fa-clock mr-1"></i>${esc(activeItem.estimasi || "Hari kerja")}</span>
            <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold"><i class="fa-solid fa-tag mr-1"></i>${esc(activeItem.biaya || "Gratis")}</span>
          </div>
        </div>
        <button type="button" onclick="document.getElementById('sectionUnduhFormulir')?.scrollIntoView({behavior:'smooth'})"
                class="px-3.5 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-solid fa-file-arrow-down"></i> Lihat Formulir
        </button>
      </div>

      <div>
        <h3 class="font-extrabold text-sm text-slate-900 mb-3 flex items-center gap-2">
          <i class="fa-solid fa-list-check text-desa-700"></i> Ceklis Persyaratan Berkas
        </h3>
        <div class="space-y-2" id="checklistSyarat">
          ${syarat.map((s) => `
            <label class="flex items-start gap-3 p-3 rounded-xl bg-slate-50 hover:bg-desa-50/60 border border-slate-200/70 cursor-pointer text-xs sm:text-sm text-slate-700">
              <input type="checkbox" class="mt-0.5 rounded border-slate-300 text-desa-700 focus:ring-desa-500" />
              <span>${esc(s)}</span>
            </label>
          `).join("")}
        </div>
      </div>

      <div>
        <h3 class="font-extrabold text-sm text-slate-900 mb-3 flex items-center gap-2">
          <i class="fa-solid fa-route text-desa-700"></i> Tahapan Alur Pengurusan
        </h3>
        <ol class="space-y-2.5">
          ${alur.map((step, i) => `
            <li class="flex items-start gap-3">
              <span class="w-7 h-7 rounded-full bg-desa-800 text-white text-xs font-black flex items-center justify-center shrink-0">${i + 1}</span>
              <p class="text-xs sm:text-sm text-slate-700 pt-1 leading-relaxed">${esc(step)}</p>
            </li>
          `).join("")}
        </ol>
      </div>

      ${activeItem.catatan ? `
        <div class="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <i class="fa-solid fa-lightbulb text-amber-600 mt-0.5"></i>
          <span>${esc(activeItem.catatan)}</span>
        </div>
      ` : ""}

      <div class="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="text-xs text-slate-600">
          <p class="text-[11px] uppercase tracking-wider font-bold text-slate-400">Narahubung Layanan</p>
          <p class="font-bold text-slate-900 mt-0.5">${esc(petugas ? `${petugas.nama} (${petugas.jabatan})` : "Pelayanan Kantor Desa Sukapura")}</p>
        </div>
        ${waDigits.length >= 8 ? `
          <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Assalamu'alaikum, saya warga ingin menanyakan persyaratan layanan: ${activeItem.nama}`)}"
             target="_blank" rel="noopener noreferrer"
             class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow">
            <i class="fa-brands fa-whatsapp text-sm"></i> Konsultasi via WhatsApp
          </a>
        ` : ""}
      </div>
    </div>
  `;
};

const renderFormulir = () => {
  const grid = document.getElementById("gridFormulir");
  if (!grid) return;

  const q = String(document.getElementById("searchFormulir")?.value || "").trim().toLowerCase();
  const list = (Array.isArray(LIVE_PORTAL.formulir) ? LIVE_PORTAL.formulir : []).filter((f) => {
    const hay = `${f.kode || ""} ${f.nama || ""} ${f.deskripsi || ""} ${f.sumber || ""}`.toLowerCase();
    return !q || hay.includes(q);
  });

  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-slate-50 rounded-2xl p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300">Tidak ada formulir sesuai pencarian.</div>`;
    return;
  }

  grid.innerHTML = list.map((f) => {
    const isFile = Boolean(f.fileDataUrl && String(f.fileDataUrl).startsWith("data:"));
    const hasSafeExt = isSafeUrl(f.url);
    const isCloudinaryDoc = hasSafeExt && /res\.cloudinary\.com\//i.test(String(f.url || ""));
    const sizeText = formatFileSize(f.fileSize);
    const fileMeta = [f.fileType ? String(f.fileType).toUpperCase() : "", sizeText].filter(Boolean).join(" • ");
    const badgeLabel = isFile
      ? "Berkas Lokal Desa"
      : isCloudinaryDoc
        ? (f.fileType ? `Dokumen ${String(f.fileType).toUpperCase()}` : "Dokumen Desa")
        : "Resmi Online";
    const btnHtml = isFile
      ? `<a href="${esc(f.fileDataUrl)}" download="${esc(f.fileName || `${f.kode || "formulir"}.pdf`)}"
            class="w-full py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
           <i class="fa-solid fa-download"></i> Unduh File ${sizeText ? `(${esc(sizeText)})` : ""}
         </a>`
      : hasSafeExt
        ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"
              class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
             <i class="fa-solid fa-file-arrow-down"></i> ${isCloudinaryDoc ? "Unduh Formulir" : "Buka &amp; Unduh Formulir"}${fileMeta ? ` (${esc(fileMeta)})` : ""}
           </a>`
        : `<span class="w-full py-2.5 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs flex items-center justify-center">Tautan belum tersedia</span>`;

    return `
      <article class="card-hover rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white p-5 flex flex-col justify-between gap-4">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <span class="px-2.5 py-1 rounded-lg bg-desa-100 text-desa-900 font-mono text-[11px] font-extrabold">${esc(f.kode || "FORM")}</span>
            <span class="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-full">${esc(badgeLabel)}</span>
          </div>
          <h3 class="font-extrabold text-sm text-slate-900 leading-snug">${esc(f.nama)}</h3>
          <p class="text-xs text-slate-600 leading-relaxed">${esc(f.deskripsi || "")}</p>
          ${f.sumber ? `<p class="text-[10px] text-slate-400">Sumber: ${esc(f.sumber)}</p>` : ""}
        </div>
        ${btnHtml}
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

  const list = Array.isArray(DATA_DARURAT) ? DATA_DARURAT : [];
  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada nomor darurat terdaftar.</div>`;
    return;
  }

  grid.innerHTML = list.map((d) => {
    const color = isSafeHexColor(d.color, "#dc2626");
    const waDigits = normalizeWaDigits(d.wa || d.telepon);
    const telHref = String(d.telepon || "").replace(/[^0-9+]/g, "");
    const mapsOk = isSafeUrl(d.mapsUrl);
    return `
      <article class="card-hover bg-white rounded-3xl border border-slate-200/80 shadow-soft p-5 flex flex-col justify-between gap-4">
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div class="w-12 h-12 rounded-2xl text-white flex items-center justify-center text-xl shadow" style="background-color:${color}">
              <i class="${esc(safeIconClass(d.icon, "fa-truck-medical"))}"></i>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${esc(d.siaga || "24 Jam")}</span>
          </div>
          <div>
            <p class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">${esc(d.jenis)}</p>
            <h3 class="font-extrabold text-base text-slate-900 mt-0.5">${esc(d.nama)}</h3>
            <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${esc(d.catatan || "")}</p>
            <p class="font-mono text-sm font-black text-slate-900 mt-2.5">${esc(d.telepon)}</p>
          </div>
        </div>
        <div class="flex gap-2">
          ${telHref ? `
            <a href="tel:${esc(telHref)}" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow">
              <i class="fa-solid fa-phone"></i> Panggil
            </a>
          ` : ""}
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`DARURAT — Saya membutuhkan bantuan ${d.nama}. Lokasi saya: `)}"
               target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow">
              <i class="fa-brands fa-whatsapp text-sm"></i> WA
            </a>
          ` : ""}
          ${mapsOk ? `
            <a href="${esc(d.mapsUrl)}" target="_blank" rel="noopener noreferrer"
               class="w-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center" title="Lokasi Peta">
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
    wrap.innerHTML = `<div class="p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">Belum ada permintaan bantuan darurat yang tercatat.</div>`;
    return;
  }

  wrap.innerHTML = state.daruratLog.map((d) => {
    const status = d.status || "Siaga / Menunggu Respon";
    const isDone = /selesai/i.test(status);
    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isDone ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}">${esc(status)}</span>
          <span class="text-[10px] text-slate-400">${esc(formatTanggalId(d.createdAt || d.createdAtMs, true))}</span>
        </div>
        <p class="font-bold text-xs text-slate-900">${esc(d.jenis)} — ${esc(d.nama)}</p>
        <p class="text-[11px] text-slate-600"><i class="fa-solid fa-location-dot text-red-500 mr-1"></i>${esc(d.lokasi)}</p>
        <p class="text-[11px] text-slate-500 leading-relaxed">${esc(d.keterangan)}</p>
      </div>
    `;
  }).join("");
};

const showDaruratSuccessDialog = (payload) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  const waNum = normalizeWaDigits(KONTAK_TUJUAN_FORM_DARURAT || LIVE_PORTAL.identitas?.waKantor || "085885380809");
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
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">Segera lanjutkan pesan ke WhatsApp Pos Siaga agar tim darurat dapat merespons paling cepat.</p>
      </div>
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
// 16. HALAMAN 6: LAPORAN WARGA (MULTI-FOTO, SHARE, NOTIF TELEGRAM, HAPUS)
// -------------------------------------------------------------------------
const getStatusLaporanClass = (status = "") => {
  if (/selesai/i.test(status)) return "bg-emerald-100 text-emerald-800 border border-emerald-200";
  if (/proses/i.test(status)) return "bg-amber-100 text-amber-800 border border-amber-200";
  return "bg-orange-100 text-orange-800 border border-orange-200";
};

const renderLaporanFilters = () => {
  const wrap = document.getElementById("filterLaporanKategori");
  if (!wrap) return;
  const myCount = state.laporan.filter((l) => isOwnedByMe("laporan", l)).length;
  const items = ["Semua", ...(myCount > 0 ? ["Kiriman Saya"] : []), ...KATEGORI_LAPORAN.filter((k) => k !== "Semua")];
  if (state.filterLaporanKat === "Kiriman Saya" && myCount === 0) {
    state.filterLaporanKat = "Semua";
  }

  wrap.innerHTML = items.map((kat) => {
    const active = state.filterLaporanKat === kat;
    const isMineTab = kat === "Kiriman Saya";
    const label = isMineTab ? `Kiriman Saya (${myCount})` : kat;
    return `
      <button type="button" data-filter-laporan="${esc(kat)}"
              class="px-3 py-1.5 rounded-xl text-[11px] font-bold transition inline-flex items-center gap-1 ${
                active
                  ? (isMineTab ? "bg-desa-800 text-white shadow" : "bg-orange-600 text-white shadow")
                  : (isMineTab
                      ? "bg-desa-50 text-desa-900 border border-desa-200 hover:bg-desa-100"
                      : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-orange-50")
              }">${isMineTab ? `<i class="fa-solid fa-user-check text-[10px]"></i>` : ""}${esc(label)}</button>
    `;
  }).join("");
};

const renderLaporan = () => {
  renderLaporanFilters();
  const grid = document.getElementById("gridLaporan");
  if (!grid) return;

  const statusFilter = document.getElementById("filterLaporanStatus")?.value || "Semua";
  const filtered = state.laporan.filter((l) => {
    const matchKat =
      state.filterLaporanKat === "Semua"
        ? true
        : state.filterLaporanKat === "Kiriman Saya"
          ? isOwnedByMe("laporan", l)
          : l.kategori === state.filterLaporanKat;
    const matchStatus = statusFilter === "Semua" || (l.status || "Menunggu Verifikasi") === statusFilter;
    return matchKat && matchStatus;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada laporan warga sesuai filter ini.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((l) => {
    const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
    const badgeClass = getStatusLaporanClass(l.status);
    const supported = state.supportedIds.has(l.id);
    const canDelete = isOwnedByMe("laporan", l);
    return `
      <article class="card-hover bg-white rounded-3xl border ${canDelete ? "border-desa-300 ring-1 ring-desa-100" : "border-slate-200/80"} shadow-soft overflow-hidden flex flex-col justify-between">
        <div class="cursor-pointer" data-open-laporan="${esc(l.id)}">
          <div class="aspect-[16/10] bg-slate-100 relative overflow-hidden flex items-center justify-center">
            ${photos[0]
              ? `<img src="${esc(photos[0])}" alt="Laporan ${esc(l.kategori)}" class="w-full h-full object-cover" />`
              : `<i class="fa-solid fa-bullhorn text-orange-300 text-4xl"></i>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-sm ${badgeClass}">${esc(l.status || "Menunggu Verifikasi")}</span>
            ${canDelete ? `<span class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-desa-900/90 text-white text-[10px] font-bold shadow-sm"><i class="fa-solid fa-user-check mr-1"></i>Kiriman Anda</span>` : ""}
            ${photos.length > 1 ? `<span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </div>
          <div class="p-5 space-y-2">
            <div class="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
              <span class="text-orange-700">${esc(l.kategori)}</span>
              <span>${esc(formatTanggalId(l.createdAt || l.createdAtMs))}</span>
            </div>
            <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${esc(l.alamat)}</h3>
            <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${esc(l.keterangan)}</p>
            <p class="text-[11px] text-slate-500">Pelapor: <strong class="text-slate-800">${esc(l.pelapor)}</strong></p>
            ${l.tanggapan ? `
              <div class="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
                <strong>Tanggapan Desa:</strong> ${esc(l.tanggapan)}
              </div>
            ` : ""}
          </div>
        </div>
        <div class="px-5 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button type="button" data-support-laporan="${esc(l.id)}"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                      supported ? "bg-orange-600 text-white" : "bg-orange-50 text-orange-700 hover:bg-orange-100"
                    }">
              <i class="fa-solid fa-thumbs-up"></i> <span>${Number(l.dukungan) || 0}</span>
            </button>
            <button type="button" data-share="wa" data-share-type="laporan" data-share-id="${esc(l.id)}"
                    class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1"
                    title="Bagikan laporan">
              <i class="fa-brands fa-whatsapp"></i> Share
            </button>
          </div>
          ${canDelete ? `
            <button type="button" data-delete-laporan="${esc(l.id)}"
                    class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 text-[11px] font-bold inline-flex items-center gap-1 transition"
                    title="Hapus laporan yang Anda kirim">
              <i class="fa-regular fa-trash-can"></i> Hapus
            </button>
          ` : `
            <button type="button" data-open-laporan="${esc(l.id)}" class="text-[11px] font-bold text-slate-600 hover:text-desa-900">Detail →</button>
          `}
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
  const badgeClass = getStatusLaporanClass(l.status);
  const canDelete = isOwnedByMe("laporan", l);

  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeClass}">${esc(l.status || "Menunggu Verifikasi")}</span>
        ${canDelete ? `<span class="px-2.5 py-1 rounded-full bg-desa-100 text-desa-900 text-[10px] font-bold"><i class="fa-solid fa-user-check mr-1"></i>Kiriman Anda</span>` : ""}
      </div>
      <button type="button" data-close-modal="modalDetailLaporan" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      <div>
        <p class="text-xs font-bold text-orange-700">${esc(l.kategori)}</p>
        <h2 class="text-xl font-black text-slate-900 mt-0.5">${esc(l.alamat)}</h2>
        <p class="text-xs text-slate-500 mt-1">Pelapor: <strong>${esc(l.pelapor)}</strong> • ${esc(formatTanggalId(l.createdAt || l.createdAtMs, true))}</p>
      </div>
      ${buildGalleryHtml(photos, `Laporan ${l.kategori}`)}
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(l.keterangan)}</div>
      ${l.tanggapan ? `
        <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900">
          <p class="font-extrabold mb-1"><i class="fa-solid fa-circle-check mr-1"></i> Tanggapan Resmi Pemerintah Desa</p>
          <p class="leading-relaxed whitespace-pre-line">${esc(l.tanggapan)}</p>
        </div>
      ` : ""}
      <div class="flex flex-wrap gap-2">
        <button type="button" id="detailSupportBtn" class="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-solid fa-thumbs-up"></i> Dukung Laporan (${Number(l.dukungan) || 0})
        </button>
        ${canDelete ? `
          <button type="button" id="detailDeleteLapBtn" class="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">
            <i class="fa-regular fa-trash-can"></i> Tarik / Hapus Laporan Saya
          </button>
        ` : ""}
      </div>
      ${!canDelete ? `
        <button type="button" id="detailReqDelLapBtn" class="text-[11px] font-semibold text-slate-500 hover:text-red-700 underline decoration-dotted">
          Salah kirim dari HP/browser lain? Minta Admin hapus via WA
        </button>
      ` : ""}
      ${renderShareBarHtml("laporan", l)}
    </div>
  `;

  bindGalleryControls(box, photos, `Laporan ${l.kategori}`);
  box.querySelector("#detailSupportBtn")?.addEventListener("click", async () => {
    await supportLaporan(l.id);
    const updated = state.laporan.find((x) => x.id === l.id);
    if (updated) {
      const btn = box.querySelector("#detailSupportBtn");
      if (btn) btn.innerHTML = `<i class="fa-solid fa-thumbs-up"></i> Dukung Laporan (${Number(updated.dukungan) || 0})`;
    }
  });
  box.querySelector("#detailDeleteLapBtn")?.addEventListener("click", () => {
    confirmDeleteLaporan(l.id);
  });
  box.querySelector("#detailReqDelLapBtn")?.addEventListener("click", () => {
    closeModal("modalDetailLaporan");
    openRequestAdminDeleteDialog("laporan", l, false);
  });
  history.replaceState(null, "", `#laporan/${encodeURIComponent(l.id)}`);
  openModal("modalDetailLaporan");
};

const supportLaporan = async (id) => {
  if (state.supportedIds.has(id)) {
    showToast("Anda sudah mendukung laporan ini.", "info");
    return;
  }
  state.supportedIds.add(id);
  saveSupportedIds();

  if (state.firebaseActive && state.db) {
    try {
      await ensureSignedIn();
      await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
        dukungan: increment(1)
      });
      showToast("Dukungan Anda tercatat!", "success");
    } catch {
      state.supportedIds.delete(id);
      saveSupportedIds();
      showToast("Gagal menyimpan dukungan.", "error");
    }
  } else {
    const idx = state.laporan.findIndex((x) => x.id === id);
    if (idx >= 0) {
      state.laporan[idx].dukungan = (Number(state.laporan[idx].dukungan) || 0) + 1;
      saveLocalCollections();
      renderLaporan();
      showToast("Dukungan dicatat (Mode Demo).", "success");
    }
  }
};

const confirmDeleteLaporan = (id) => {
  const item = state.laporan.find((x) => x.id === id);
  openConfirmDialog({
    title: "Tarik / Hapus Laporan Anda?",
    message: "Laporan yang Anda kirim akan dihapus secara permanen dari daftar publik SIDURU.",
    confirmText: "Ya, Hapus Permanen",
    onConfirm: async () => {
      if (state.firebaseActive && state.db) {
        try {
          await ensureSignedIn();
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id));
          removeMyUpload("laporan", id);
          closeModal("modalDetailLaporan");
          showToast("Laporan Anda berhasil ditarik/dihapus.", "success");
        } catch (err) {
          const isPerm = err?.code === "permission-denied" || /permission/i.test(String(err?.message || ""));
          if (isPerm && item) {
            closeModal("modalDetailLaporan");
            openRequestAdminDeleteDialog("laporan", item, true);
          } else {
            showToast(err?.message || "Gagal menghapus laporan.", "error");
          }
        }
      } else {
        state.laporan = state.laporan.filter((x) => x.id !== id);
        removeMyUpload("laporan", id);
        saveLocalCollections();
        closeModal("modalDetailLaporan");
        renderLaporan();
        renderHomePreviews();
        updateHeroStats();
        showToast("Laporan berhasil dihapus.", "success");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 17. HALAMAN 7: LAPAK WARGA UMKM (MULTI-FOTO, SHARE, HAPUS KIRIMAN SAYA)
// -------------------------------------------------------------------------
const renderLapakFilters = () => {
  const wrap = document.getElementById("filterLapak");
  if (!wrap) return;
  const myCount = state.lapak.filter((u) => isOwnedByMe("lapak", u)).length;
  const items = ["Semua", ...(myCount > 0 ? ["Kiriman Saya"] : []), ...KATEGORI_LAPAK.filter((k) => k !== "Semua")];
  if (state.filterLapak === "Kiriman Saya" && myCount === 0) {
    state.filterLapak = "Semua";
  }

  wrap.innerHTML = items.map((kat) => {
    const active = state.filterLapak === kat;
    const isMineTab = kat === "Kiriman Saya";
    const label = isMineTab ? `Lapak Saya (${myCount})` : kat;
    return `
      <button type="button" data-filter-lapak="${esc(kat)}"
              class="px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1 ${
                active
                  ? (isMineTab ? "bg-teal-700 text-white shadow" : "bg-desa-800 text-white shadow")
                  : (isMineTab
                      ? "bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-desa-50")
              }">${isMineTab ? `<i class="fa-solid fa-user-check text-[10px]"></i>` : ""}${esc(label)}</button>
    `;
  }).join("");
};

const renderLapak = () => {
  renderLapakFilters();
  const grid = document.getElementById("gridLapak");
  if (!grid) return;

  const q = String(document.getElementById("searchLapak")?.value || "").trim().toLowerCase();
  const filtered = state.lapak.filter((u) => {
    const matchKat =
      state.filterLapak === "Semua"
        ? true
        : state.filterLapak === "Kiriman Saya"
          ? isOwnedByMe("lapak", u)
          : u.jenis === state.filterLapak;
    const hay = `${u.namaUsaha} ${u.pemilik} ${u.jenis} ${u.alamat} ${u.deskripsi || ""}`.toLowerCase();
    return matchKat && (!q || hay.includes(q));
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada Lapak UMKM sesuai pencarian.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((u) => {
    const photos = getEffectivePhotos(u, MAX_PHOTOS_LAPAK);
    const waDigits = normalizeWaDigits(u.whatsapp);
    const canDelete = isOwnedByMe("lapak", u);
    return `
      <article class="card-hover bg-white rounded-3xl border ${canDelete ? "border-teal-300 ring-1 ring-teal-100" : "border-slate-200/80"} shadow-soft overflow-hidden flex flex-col justify-between">
        <div class="cursor-pointer" data-open-lapak="${esc(u.id)}">
          <div class="aspect-[16/10] bg-gradient-to-br from-teal-700 to-desa-800 relative overflow-hidden flex items-center justify-center">
            ${photos[0]
              ? `<img src="${esc(photos[0])}" alt="${esc(u.namaUsaha)}" class="w-full h-full object-cover" />`
              : `<i class="fa-solid fa-store text-white/40 text-5xl"></i>`}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-teal-800 text-[10px] font-bold shadow-sm">${esc(u.jenis)}</span>
            <div class="absolute top-3 right-3 flex flex-col items-end gap-1">
              ${u.verified ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold shadow-sm"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>` : ""}
              ${canDelete ? `<span class="px-2 py-0.5 rounded-full bg-desa-950/90 text-white text-[10px] font-bold shadow-sm"><i class="fa-solid fa-user-check mr-0.5"></i>Lapak Anda</span>` : ""}
            </div>
            ${photos.length > 1 ? `<span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
          </div>
          <div class="p-5 space-y-1.5">
            <h3 class="font-extrabold text-base text-slate-900 line-clamp-1">${esc(u.namaUsaha)}</h3>
            <p class="text-[11px] text-slate-500"><i class="fa-solid fa-user text-desa-600 mr-1"></i>${esc(u.pemilik)} • ${esc(u.alamat)}</p>
            ${u.harga ? `<p class="text-xs font-black text-desa-800">${esc(u.harga)}</p>` : ""}
            <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed pt-1">${esc(u.deskripsi || "")}</p>
          </div>
        </div>
        <div class="px-5 pb-4 pt-2 border-t border-slate-100 flex items-center gap-2">
          ${waDigits.length >= 8 ? `
            <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Halo ${u.namaUsaha}, saya melihat lapak Anda di SIDURU Desa Sukapura.`)}"
               target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5">
              <i class="fa-brands fa-whatsapp text-sm"></i> Pesan
            </a>
          ` : `<button type="button" data-open-lapak="${esc(u.id)}" class="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Lihat Detail</button>`}
          <button type="button" data-share="wa" data-share-type="lapak" data-share-id="${esc(u.id)}"
                  class="px-3 py-2 rounded-xl bg-desa-50 hover:bg-desa-100 text-desa-900 border border-desa-200 text-xs font-bold"
                  title="Bagikan Lapak">
            <i class="fa-solid fa-share-nodes"></i>
          </button>
          ${canDelete ? `
            <button type="button" data-delete-lapak="${esc(u.id)}"
                    class="px-2.5 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 text-xs font-bold inline-flex items-center gap-1 transition"
                    title="Hapus lapak Anda">
              <i class="fa-regular fa-trash-can"></i> Hapus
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
  const canDelete = isOwnedByMe("lapak", u);

  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold">${esc(u.jenis)}</span>
        ${u.verified ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold"><i class="fa-solid fa-circle-check mr-1"></i>Terverifikasi</span>` : ""}
        ${canDelete ? `<span class="px-2.5 py-1 rounded-full bg-desa-100 text-desa-900 text-[10px] font-bold"><i class="fa-solid fa-user-check mr-1"></i>Lapak Anda</span>` : ""}
      </div>
      <button type="button" data-close-modal="modalDetailLapak" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center" aria-label="Tutup">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900">${esc(u.namaUsaha)}</h2>
        <p class="text-xs text-slate-500 mt-1">Pemilik: <strong>${esc(u.pemilik)}</strong> • <i class="fa-solid fa-location-dot text-desa-600 mx-0.5"></i>${esc(u.alamat)}</p>
        ${u.harga ? `<p class="text-sm font-black text-desa-800 mt-1.5">${esc(u.harga)}</p>` : ""}
      </div>
      ${buildGalleryHtml(photos, u.namaUsaha)}
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">${esc(u.deskripsi || "")}</div>
      <div class="flex flex-wrap gap-2">
        ${waDigits.length >= 8 ? `
          <a href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`Halo ${u.namaUsaha}, saya tertarik dengan produk/jasa Anda dari Lapak Warga SIDURU Desa Sukapura.`)}"
             target="_blank" rel="noopener noreferrer"
             class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow">
            <i class="fa-brands fa-whatsapp text-base"></i> Pesan / Tanya via WhatsApp
          </a>
        ` : ""}
        ${canDelete ? `
          <button type="button" id="detailDeleteLapakBtn" class="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">
            <i class="fa-regular fa-trash-can"></i> Hapus Lapak Saya
          </button>
        ` : ""}
      </div>
      ${!canDelete ? `
        <button type="button" id="detailReqDelLapakBtn" class="text-[11px] font-semibold text-slate-500 hover:text-red-700 underline decoration-dotted">
          Salah kirim dari HP/browser lain? Minta Admin hapus via WA
        </button>
      ` : ""}
      ${renderShareBarHtml("lapak", u)}
    </div>
  `;

  bindGalleryControls(box, photos, u.namaUsaha);
  box.querySelector("#detailDeleteLapakBtn")?.addEventListener("click", () => {
    confirmDeleteLapak(u.id);
  });
  box.querySelector("#detailReqDelLapakBtn")?.addEventListener("click", () => {
    closeModal("modalDetailLapak");
    openRequestAdminDeleteDialog("lapak", u, false);
  });
  history.replaceState(null, "", `#lapak/${encodeURIComponent(u.id)}`);
  openModal("modalDetailLapak");
};

const confirmDeleteLapak = (id) => {
  const item = state.lapak.find((x) => x.id === id);
  openConfirmDialog({
    title: "Hapus Lapak Usaha Anda?",
    message: "Lapak UMKM ini akan dihapus secara permanen dari katalog publik SIDURU.",
    confirmText: "Ya, Hapus Permanen",
    onConfirm: async () => {
      if (state.firebaseActive && state.db) {
        try {
          await ensureSignedIn();
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, id));
          removeMyUpload("lapak", id);
          closeModal("modalDetailLapak");
          showToast("Lapak usaha Anda berhasil dihapus.", "success");
        } catch (err) {
          const isPerm = err?.code === "permission-denied" || /permission/i.test(String(err?.message || ""));
          if (isPerm && item) {
            closeModal("modalDetailLapak");
            openRequestAdminDeleteDialog("lapak", item, true);
          } else {
            showToast(err?.message || "Gagal menghapus lapak.", "error");
          }
        }
      } else {
        state.lapak = state.lapak.filter((x) => x.id !== id);
        removeMyUpload("lapak", id);
        saveLocalCollections();
        closeModal("modalDetailLapak");
        renderLapak();
        updateHeroStats();
        showToast("Lapak usaha berhasil dihapus.", "success");
      }
    }
  });
};

// -------------------------------------------------------------------------
// 18. SUBMIT FORM PUBLIK: LAPORAN WARGA, LAPAK UMKM, & POS DARURAT
// -------------------------------------------------------------------------
const ensureSignedIn = async () => {
  if (!state.auth) return null;
  if (state.auth.currentUser) {
    state.currentUid = state.auth.currentUser.uid;
    return state.auth.currentUser;
  }
  const cred = await signInAnonymously(state.auth);
  state.currentUid = cred.user.uid;
  updateConnectionUI(state.connStatus, state.connStatus === "online" ? "Terhubung Online" : "Offline", state.connMessage);
  return cred.user;
};
const uploadPhotosIfConfigured = async (photoItems, subfolder, onProgress) => {
  const urls = [];
  for (let i = 0; i < photoItems.length; i++) {
    if (typeof onProgress === "function") onProgress(i + 1, photoItems.length);
    const dataUrl = photoItems[i].dataUrl;
    if (isCloudinaryConfigured()) {
      // firebase-config.js menerima string subfolder (bukan objek) dan otomatis menambah prefix "siduru/"
      const uploadedUrl = await uploadImageToCloudinary(dataUrl, subfolder);
      urls.push(uploadedUrl);
    } else {
      urls.push(dataUrl);
    }
  }
  return urls;
};

// Mengirim notifikasi otomatis Laporan Warga ke Bot Telegram Admin melalui Google Apps Script
const sendLaporanToTelegram = async (laporan) => {
  const rawUrl = String(window.SIDURU_TELEGRAM_WEBAPP_URL || "").trim();
  // Abaikan dengan aman apabila link /exec belum diisi atau masih placeholder
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/i.test(rawUrl)) {
    return false;
  }

  try {
    const shareUrl = buildShareUrl("laporan", laporan.id);
    const totalFoto = getEffectivePhotos(laporan, MAX_PHOTOS_LAPORAN).length;
    // Menyesuaikan nama field dengan Code.gs (nama, kontak, lokasi, kategori, isiLaporan, website_url)
    const payload = {
      nama: laporan.pelapor,
      kontak: "-",
      lokasi: laporan.alamat,
      kategori: laporan.kategori,
      isiLaporan: `${laporan.keterangan}\n\nLampiran: ${totalFoto} foto bukti\nLihat detail & foto:\n${shareUrl}`,
      website_url: ""
    };

    const res = await fetch(rawUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    const result = await res.json().catch(() => ({ ok: false }));
    return Boolean(result && result.ok);
  } catch (err) {
    console.warn("SIDURU notif Telegram:", err?.message || err);
    return false;
  }
};

const handleSubmitLaporan = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const btn = document.getElementById("btnSubmitLaporan");
  const fd = new FormData(form);

  const pelapor = String(fd.get("pelapor") || "").trim();
  const kategori = String(fd.get("kategori") || "Aspirasi Lainnya").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const keterangan = String(fd.get("keterangan") || "").trim();

  if (!pelapor || !alamat || !keterangan) {
    showToast("Mohon lengkapi nama pelapor, alamat, dan detail laporan.", "warning");
    return;
  }
  if (state.laporanPhotos.length < MIN_PHOTOS_LAPORAN) {
    showToast("Wajib melampirkan minimal 1 foto bukti laporan!", "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah Foto...`;
  }

  try {
    const uploadedUrls = await uploadPhotosIfConfigured(
      state.laporanPhotos,
      "laporan",
      (cur, tot) => {
        if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah Foto ${cur}/${tot}...`;
      }
    );

    if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menyimpan Laporan...`;

    let savedLaporanObj = null;
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        status: "Menunggu Verifikasi",
        tanggapan: "",
        dukungan: 0,
        fotos: uploadedUrls.slice(0, MAX_PHOTOS_LAPORAN),
        foto: uploadedUrls[0] || "",
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp(),
        createdAtMs: Date.now()
      };
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
      savedLaporanObj = { ...payload, id: ref.id };
    } else {
      savedLaporanObj = {
        id: `demo-lap-${Date.now()}`,
        pelapor,
        kategori,
        alamat,
        keterangan,
        status: "Menunggu Verifikasi",
        tanggapan: "",
        dukungan: 0,
        fotos: uploadedUrls.slice(0, MAX_PHOTOS_LAPORAN),
        foto: uploadedUrls[0] || "",
        authorUid: state.currentUid || "demo-local",
        createdAtMs: Date.now()
      };
      state.laporan.unshift(savedLaporanObj);
      saveLocalCollections();
      renderHomePreviews();
      updateHeroStats();
    }

    // Catat kepemilikan lokal agar tombol Hapus langsung tampil akurat
    recordMyUpload("laporan", savedLaporanObj.id);

    form.reset();
    state.laporanPhotos = [];
    renderUploadPreviews("laporan");
    closeModal("modalLaporan");
    renderLaporan();
    showToast("Laporan warga berhasil dikirim ke Admin!", "success");

    // Kirim notifikasi otomatis ke Bot Telegram Admin (tanpa popup penerusan WA Admin)
    void sendLaporanToTelegram(savedLaporanObj);
  } catch (err) {
    console.error("Gagal kirim laporan:", err);
    showToast(err?.message || "Gagal mengirim laporan. Periksa koneksi & aturan Firestore.", "error", 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Kirim Laporan";
    }
    syncScrollLock();
  }
};

const handleSubmitLapak = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const btn = document.getElementById("btnSubmitLapak");
  const fd = new FormData(form);

  const jenis = String(fd.get("jenis") || "Kuliner & Makanan").trim();
  const namaUsaha = String(fd.get("namaUsaha") || "").trim();
  const pemilik = String(fd.get("pemilik") || "").trim();
  const whatsapp = String(fd.get("whatsapp") || "").trim();
  const alamat = String(fd.get("alamat") || "").trim();
  const harga = String(fd.get("harga") || "").trim();
  const deskripsi = String(fd.get("deskripsi") || "").trim();

  if (!namaUsaha || !pemilik || !whatsapp || !alamat || !deskripsi) {
    showToast("Mohon lengkapi seluruh kolom wajib bertanda bintang (*).", "warning");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memproses...`;
  }

  try {
    const uploadedUrls = state.lapakPhotos.length > 0
      ? await uploadPhotosIfConfigured(state.lapakPhotos, "lapak", (cur, tot) => {
          if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah Foto ${cur}/${tot}...`;
        })
      : [];

    if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menayangkan Lapak...`;

    let savedLapakId = null;
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), {
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        verified: false,
        fotos: uploadedUrls.slice(0, MAX_PHOTOS_LAPAK),
        foto: uploadedUrls[0] || "",
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp(),
        createdAtMs: Date.now()
      });
      savedLapakId = ref.id;
    } else {
      const localObj = {
        id: `demo-lapak-${Date.now()}`,
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        verified: false,
        fotos: uploadedUrls.slice(0, MAX_PHOTOS_LAPAK),
        foto: uploadedUrls[0] || "",
        authorUid: state.currentUid || "demo-local",
        createdAtMs: Date.now()
      };
      savedLapakId = localObj.id;
      state.lapak.unshift(localObj);
      saveLocalCollections();
      updateHeroStats();
    }

    // Catat kepemilikan lokal agar tombol Hapus langsung tampil akurat
    recordMyUpload("lapak", savedLapakId);

    form.reset();
    state.lapakPhotos = [];
    renderUploadPreviews("lapak");
    closeModal("modalLapak");
    renderLapak();
    showToast("Lapak UMKM Anda berhasil ditayangkan!", "success");
  } catch (err) {
    console.error("Gagal simpan lapak:", err);
    showToast(err?.message || "Gagal menayangkan lapak.", "error", 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Tayangkan Lapak";
    }
    syncScrollLock();
  }
};

const handleSubmitDarurat = async (evt) => {
  evt.preventDefault();
  const form = evt.currentTarget;
  const submitBtn = form.querySelector("button[type='submit']");
  const fd = new FormData(form);

  const payload = {
    nama: String(fd.get("nama") || "").trim(),
    kontak: String(fd.get("kontak") || "").trim(),
    jenis: String(fd.get("jenis") || "").trim(),
    lokasi: String(fd.get("lokasi") || "").trim(),
    keterangan: String(fd.get("keterangan") || "").trim(),
    status: "Siaga / Menunggu Respon",
    createdAtMs: Date.now()
  };

  if (!payload.nama || !payload.kontak || !payload.lokasi || !payload.keterangan) {
    showToast("Lengkapi seluruh data permintaan darurat.", "warning");
    return;
  }

  if (submitBtn) submitBtn.disabled = true;
  try {
    if (state.firebaseActive && state.db) {
      await ensureSignedIn();
      await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), {
        ...payload,
        authorUid: state.currentUid || "anon",
        createdAt: serverTimestamp()
      });
    } else {
      state.daruratLog.unshift({ id: `demo-dr-${Date.now()}`, ...payload });
      saveLocalCollections();
      renderLogDarurat();
    }
    form.reset();
    showDaruratSuccessDialog(payload);
  } catch (err) {
    showToast(err?.message || "Gagal mencatat permintaan darurat.", "error");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
    syncScrollLock();
  }
};

// -------------------------------------------------------------------------
// 19. MODE DEMO OFFLINE & KONEKSI FIREBASE REAL-TIME
// -------------------------------------------------------------------------
const loadLocalCollections = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    state.berita = Array.isArray(parsed.berita) ? parsed.berita : [...DEMO_SEED_BERITA];
    state.laporan = Array.isArray(parsed.laporan) ? parsed.laporan : [...DEMO_SEED_LAPORAN];
    state.lapak = Array.isArray(parsed.lapak) ? parsed.lapak : [...DEMO_SEED_LAPAK];
    state.daruratLog = Array.isArray(parsed.daruratLog) ? parsed.daruratLog : [];
  } catch {
    state.berita = [...DEMO_SEED_BERITA];
    state.laporan = [...DEMO_SEED_LAPORAN];
    state.lapak = [...DEMO_SEED_LAPAK];
    state.daruratLog = [];
  }
};

const saveLocalCollections = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        ...prev,
        berita: state.berita,
        laporan: state.laporan,
        lapak: state.lapak,
        daruratLog: state.daruratLog
      })
    );
  } catch {
    showToast("Memori browser penuh. Gunakan Cloudinary untuk foto besar.", "warning");
  }
};

const attachCollectionListeners = () => {
  const db = state.db;
  if (!db) return;

  const listen = (colName, assign) => {
    const q = query(collection(db, colName), orderBy("createdAtMs", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        assign(docs);
        renderHomePreviews();
        updateHeroStats();
        tryResolvePendingDeepLink();
      },
      (err) => {
        console.warn(`SIDURU listener (${colName}):`, err?.message || err);
        // Fallback tanpa orderBy bila terdapat dokumen lama tanpa field createdAtMs
        const fallbackUnsub = onSnapshot(collection(db, colName), (snap2) => {
          const docs = snap2.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => getTimestampMs(b.createdAt || b.createdAtMs || b.tanggal) - getTimestampMs(a.createdAt || a.createdAtMs || a.tanggal));
          assign(docs);
          renderHomePreviews();
          updateHeroStats();
          tryResolvePendingDeepLink();
        });
        state.unsubs.push(fallbackUnsub);
      }
    );
    state.unsubs.push(unsub);
  };

  listen(FIRESTORE_COLLECTIONS.berita, (docs) => {
    state.berita = docs;
    if (state.currentPage === "berita") renderBerita();
  });
  listen(FIRESTORE_COLLECTIONS.laporan, (docs) => {
    state.laporan = docs;
    if (state.currentPage === "laporan") renderLaporan();
  });
  listen(FIRESTORE_COLLECTIONS.lapak, (docs) => {
    state.lapak = docs;
    if (state.currentPage === "lapak") renderLapak();
  });
  listen(FIRESTORE_COLLECTIONS.darurat, (docs) => {
    state.daruratLog = docs;
    if (state.currentPage === "darurat") renderLogDarurat();
  });
};

const initFirebase = async () => {
  if (!isFirebaseConfigured()) {
    state.firebaseActive = false;
    state.currentUid = "demo-local";
    loadLocalOverrides();
    loadLocalCollections();
    updateConnectionUI(
      "demo",
      "Mode Demo Lokal",
      "Firebase belum diaktifkan di js/firebase-config.js. Semua fitur tetap berjalan dan disimpan sementara di browser perangkat ini."
    );
    renderAll();
    return;
  }

  try {
    state.app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(state.app);
    state.db = getFirestore(state.app);
    state.firebaseActive = true;

    onAuthStateChanged(state.auth, (user) => {
      state.currentUid = user?.uid || null;
      const footerUid = document.getElementById("footerUserId");
      if (footerUid) footerUid.textContent = user?.uid ? `${user.uid.slice(0, 12)}…` : "Anonim";
      if (state.currentPage === "laporan") renderLaporan();
      if (state.currentPage === "lapak") renderLapak();
    });

    await ensureSignedIn();

    updateConnectionUI(
      "online",
      "Terhubung Online",
      "Portal SIDURU terhubung secara real-time ke Firebase Cloud Firestore."
    );

    const pengaturanUnsubs = attachPengaturanListeners(state.db, {
      onIdentitas: () => {
        applyIdentitasDesa();
        updateHeroStats();
      },
      onKeuangan: () => {
        updateHeroStats();
        if (state.currentPage === "keuangan") renderKeuangan();
      },
      onStruktur: () => {
        if (state.currentPage === "struktur") renderStruktur();
        if (state.currentPage === "layanan") renderLayanan();
      },
      onLayanan: () => {
        if (state.currentPage === "layanan") renderLayanan();
      },
      onDarurat: () => {
        if (state.currentPage === "darurat") renderDarurat();
      },
      onOnline: () => {
        renderLayananOnline();
      },
      onFormulir: () => {
        if (state.currentPage === "layanan") renderFormulir();
      },
      onBillboard: () => {
        renderBillboard();
      },
      onWaAdmin: () => {
        // Dibaca otomatis saat tombol minta hapus via WA dibuka
      }
    });
    state.unsubs.push(...pengaturanUnsubs);

    attachCollectionListeners();
  } catch (err) {
    console.error("Gagal inisialisasi Firebase:", err);
    state.firebaseActive = false;
    loadLocalOverrides();
    loadLocalCollections();
    updateConnectionUI(
      "error",
      "Koneksi Terbatas",
      `Gagal terhubung ke Firebase (${err?.message || "Cek jaringan / konfigurasi"}). Menampilkan data lokal sementara.`
    );
    renderAll();
  }
};

// -------------------------------------------------------------------------
// 20. RENDER MENYELURUH & EVENT DELEGATION GLOBAL
// -------------------------------------------------------------------------
const renderAll = () => {
  applyIdentitasDesa();
  updateHeroStats();
  renderBillboard();
  renderLayananOnline();
  renderHomePreviews();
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

const bindEvents = () => {
  document.getElementById("btnConnectionInfo")?.addEventListener("click", showConnectionInfoModal);
  document.getElementById("btnSalinAlamat")?.addEventListener("click", () => {
    const alamat = LIVE_PORTAL.identitas?.alamatLengkap || IDENTITAS_DESA.alamatLengkap;
    copyToClipboard(alamat, "Alamat Kantor Desa berhasil disalin!");
  });

  // Pencarian langsung
  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);

  // Input multi-foto
  document.getElementById("inputFotoLaporan")?.addEventListener("change", (e) => handleMultiPhotoInput(e.target, "laporan"));
  document.getElementById("inputFotoLapak")?.addEventListener("change", (e) => handleMultiPhotoInput(e.target, "lapak"));

  // Form submit
  document.getElementById("formLaporan")?.addEventListener("submit", handleSubmitLaporan);
  document.getElementById("formLapak")?.addEventListener("submit", handleSubmitLapak);
  document.getElementById("formDarurat")?.addEventListener("submit", handleSubmitDarurat);

  // Klik backdrop modal untuk menutup
  MODAL_IDS.forEach((id) => {
    const modal = document.getElementById(id);
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) closeModal(id);
    });
  });

  // Esc menutup modal / drawer
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllModals();
      toggleDrawer(false);
    }
  });

  // Delegasi klik global
  document.addEventListener("click", (e) => {
    const closeBtn = e.target.closest("[data-close-modal]");
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }

    const zoomPegawai = e.target.closest("[data-zoom-pegawai]");
    if (zoomPegawai) {
      openLightbox([zoomPegawai.dataset.zoomPegawai], 0, zoomPegawai.dataset.zoomTitle || "Foto Pegawai");
      return;
    }

    const removePhoto = e.target.closest("[data-remove-kind]");
    if (removePhoto) {
      const kind = removePhoto.dataset.removeKind;
      const idx = Number(removePhoto.dataset.removeIdx);
      if (kind === "laporan") state.laporanPhotos.splice(idx, 1);
      else state.lapakPhotos.splice(idx, 1);
      renderUploadPreviews(kind);
      return;
    }

    const shareBtn = e.target.closest("[data-share]");
    if (shareBtn) {
      e.stopPropagation();
      triggerShareAction(shareBtn.dataset.share, shareBtn.dataset.shareType, shareBtn.dataset.shareId);
      return;
    }

    const openB = e.target.closest("[data-open-berita]");
    if (openB) {
      openDetailBerita(openB.dataset.openBerita);
      return;
    }

    const openL = e.target.closest("[data-open-laporan]");
    if (openL) {
      openDetailLaporan(openL.dataset.openLaporan);
      return;
    }

    const openU = e.target.closest("[data-open-lapak]");
    if (openU) {
      openDetailLapak(openU.dataset.openLapak);
      return;
    }

    const supBtn = e.target.closest("[data-support-laporan]");
    if (supBtn) {
      e.stopPropagation();
      supportLaporan(supBtn.dataset.supportLaporan);
      return;
    }

    const delLap = e.target.closest("[data-delete-laporan]");
    if (delLap) {
      e.stopPropagation();
      confirmDeleteLaporan(delLap.dataset.deleteLaporan);
      return;
    }

    const delU = e.target.closest("[data-delete-lapak]");
    if (delU) {
      e.stopPropagation();
      confirmDeleteLapak(delU.dataset.deleteLapak);
      return;
    }

    const fStr = e.target.closest("[data-filter-struktur]");
    if (fStr) {
      state.filterStruktur = fStr.dataset.filterStruktur;
      renderStruktur();
      return;
    }

    const fBer = e.target.closest("[data-filter-berita]");
    if (fBer) {
      state.filterBerita = fBer.dataset.filterBerita;
      renderBerita();
      return;
    }

    const fLap = e.target.closest("[data-filter-laporan]");
    if (fLap) {
      state.filterLaporanKat = fLap.dataset.filterLaporan;
      renderLaporan();
      return;
    }

    const fUmk = e.target.closest("[data-filter-lapak]");
    if (fUmk) {
      state.filterLapak = fUmk.dataset.filterLapak;
      renderLapak();
      return;
    }

    const selLay = e.target.closest("[data-select-layanan]");
    if (selLay) {
      state.activeLayananId = selLay.dataset.selectLayanan;
      renderLayanan();
      return;
    }
  });

  // Resize debounce untuk grafik D3.js
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(state.resizeTimer);
    state.resizeTimer = setTimeout(() => renderKeuangan(), 220);
  });

  // Hashchange mendukung tombol kembali browser & link dibagikan
  window.addEventListener("hashchange", () => {
    const route = parseInitialRoute();
    navigate(route.page, { updateHash: false, scrollTarget: route.scrollTarget, scrollTop: !route.id });
    if (route.id) {
      state.pendingDeepLink = route;
      tryResolvePendingDeepLink();
    }
  });
};

// -------------------------------------------------------------------------
// 21. ANTARMUKA PUBLIK GLOBAL (DIPANGGIL OLEH ATRIBUT onclick DI HTML)
// -------------------------------------------------------------------------
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  closeAllModals,
  renderKeuangan,
  renderTabelKeuangan,
  exportKeuanganCSV,
  renderFormulir,
  renderLaporan,
  renderLapak,
  openDetailBerita,
  openDetailLaporan,
  openDetailLapak,
  supportLaporan,
  confirmDeleteLaporan,
  confirmDeleteLapak,
  openRequestAdminDeleteDialog,
  openLightbox,
  syncScrollLock
};

// -------------------------------------------------------------------------
// 22. INISIALISASI PORTAL
// -------------------------------------------------------------------------
const init = async () => {
  syncScrollLock();
  getBrandLogoFallbacks();
  loadSupportedIds();
  loadMyUploads();
  bindEvents();

  const initialRoute = parseInitialRoute();
  applyIdentitasDesa();
  updateHeroStats();
  renderBillboard();
  renderLayananOnline();

  navigate(initialRoute.page, {
    updateHash: false,
    scrollTarget: initialRoute.scrollTarget,
    scrollTop: false
  });
  if (initialRoute.id) {
    state.pendingDeepLink = initialRoute;
  }

  await initFirebase();
  tryResolvePendingDeepLink();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}