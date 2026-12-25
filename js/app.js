/**
 * =========================================================================
 * BERKAS: js/app.js
 * FUNGSI: Logika utama website publik SIDURU Desa Sukapura (7 menu lengkap,
 *         grafik D3.js APBDes, upload foto Cloudinary, sinkronisasi online
 *         Firebase Firestore, serta fallback Mode Demo Lokal).
 * =========================================================================
 */

import {
  IDENTITAS_DESA,
  DATA_STRUKTUR,
  KONTAK_TUJUAN_FORM_DARURAT,
  DATA_DARURAT,
  SEED_BERITA,
  DATA_KEUANGAN,
  DATA_LAYANAN,
  SEED_LAPORAN,
  SEED_LAPAK
} from "./data.js";

import {
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  isFirebaseConfigured,
  isCloudinaryConfigured,
  uploadImageToCloudinary
} from "./firebase-config.js";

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
// A. SVG FALLBACK LOGO RESMI (Jika gambar luar lambat / gagal dimuat)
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
// B. KONSTANTA & UTILITAS UMUM
// -------------------------------------------------------------------------
const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";
const SUPPORTED_STORAGE_KEY = "siduru_supported_laporan_v1";
const CHECKLIST_STORAGE_KEY = "siduru_layanan_checklist_v1";
const LOCAL_UID_KEY = "siduru_local_uid";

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

/**
 * Mengamankan teks dinamis sebelum dimasukkan ke innerHTML untuk mencegah XSS.
 */
const escapeHtml = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Mengamankan nilai string untuk argumen di dalam atribut HTML onclick="...('...')".
 */
const jsAttr = (val = "") =>
  escapeHtml(String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'"));

/**
 * Memastikan sumber gambar berasal dari skema URL/path yang aman.
 */
const isSafeImageSrc = (src = "") => {
  const s = String(src || "").trim();
  if (!s) return false;
  return (
    s.startsWith("data:image/") ||
    s.startsWith("./") ||
    s.startsWith("assets/") ||
    s.startsWith("https://") ||
    s.startsWith("http://")
  );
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
  if (n >= 1e9) return `Rp ${(n / 1e9).toFixed(2).replace(".", ",")} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toFixed(1).replace(".", ",")} Jt`;
  if (n >= 1e3) return `Rp ${(n / 1e3).toFixed(0)} Rb`;
  return `Rp ${n}`;
};

const formatTanggal = (ms) => {
  if (!ms) return "-";
  try {
    return new Date(ms).toLocaleDateString("id-ID", {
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

const csvCell = (val) =>
  `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;

/**
 * Mengunduh file (misalnya rekap CSV) dengan penundaan revokeObjectURL
 * agar browser seluler tidak membatalkan unduhan sebelum dimulai.
 */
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
  const skip = new Set(["h.", "hj.", "bd.", "dr.", "drs.", "ir.", "kh."]);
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

/**
 * Menetapkan teks elemen secara aman jika elemen ditemukan di DOM.
 */
const setElText = (id, val) => {
  const el = document.getElementById(id);
  if (el && val !== undefined && val !== null) el.textContent = String(val);
};

const setElHref = (id, val) => {
  const el = document.getElementById(id);
  if (el && val) el.href = val;
};

/**
 * Membaca daftar string array secara fleksibel dari objek data.js.
 */
const readArrayProp = (obj, keys = []) => {
  if (!obj || typeof obj !== "object") return [];
  for (const k of keys) {
    if (Array.isArray(obj[k])) return obj[k];
  }
  return [];
};

/**
 * Mengambil nomor kontak darurat tujuan form secara fleksibel
 * (mendukung string nomor langsung maupun objek { wa / whatsapp / telepon / nomor }).
 */
const getDaruratTargetContact = () => {
  if (typeof KONTAK_TUJUAN_FORM_DARURAT === "string") {
    return { nama: `Pos Siaga ${IDENTITAS_DESA.namaDesa}`, wa: KONTAK_TUJUAN_FORM_DARURAT };
  }
  if (KONTAK_TUJUAN_FORM_DARURAT && typeof KONTAK_TUJUAN_FORM_DARURAT === "object") {
    const wa =
      KONTAK_TUJUAN_FORM_DARURAT.wa ||
      KONTAK_TUJUAN_FORM_DARURAT.whatsapp ||
      KONTAK_TUJUAN_FORM_DARURAT.telepon ||
      KONTAK_TUJUAN_FORM_DARURAT.telp ||
      KONTAK_TUJUAN_FORM_DARURAT.nomor ||
      "";
    return {
      nama: KONTAK_TUJUAN_FORM_DARURAT.nama || `Pos Siaga ${IDENTITAS_DESA.namaDesa}`,
      wa: String(wa)
    };
  }
  const fallbackPos = Array.isArray(DATA_DARURAT)
    ? DATA_DARURAT.find((d) => d.wa || d.whatsapp || d.telepon || d.telp || d.nomor)
    : null;
  return {
    nama: fallbackPos?.nama || `Pos Siaga ${IDENTITAS_DESA.namaDesa}`,
    wa: String(
      fallbackPos?.wa ||
        fallbackPos?.whatsapp ||
        fallbackPos?.telepon ||
        fallbackPos?.telp ||
        fallbackPos?.nomor ||
        ""
    )
  };
};

/**
 * Kompresi gambar di browser sebelum pratinjau/unggah.
 * Jika forCloud = true (Cloudinary aktif), resolusi dipertahankan tajam
 * agar hasil foto laporan & UMKM jernih sekaligus cepat diunggah.
 */
const compressImageFile = (file, maxWidth = 720, quality = 0.65, forCloud = false) =>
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
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Browser tidak mendukung kompresi gambar."));
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (!forCloud) {
          if (dataUrl.length > 260000) dataUrl = canvas.toDataURL("image/jpeg", 0.45);
          if (dataUrl.length > 680000) {
            return reject(new Error("Ukuran foto terlalu besar. Gunakan foto lebih ringan."));
          }
        }
        resolve(dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

/**
 * Menampilkan notifikasi toast di sudut kanan atas tanpa memakai alert().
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
  el.innerHTML = `<i class="fa-solid ${icon[type] || icon.info} mt-0.5"></i><span>${escapeHtml(msg)}</span>`;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.remove("translate-x-4", "opacity-0"));
  setTimeout(() => {
    el.classList.add("opacity-0", "translate-x-4");
    setTimeout(() => el.remove(), 300);
  }, 3800);
};

/**
 * Membaca input form secara aman menggunakan atribut name / fallback id.
 */
const findFormElement = (formEl, ids = [], names = [], selector = "", keywords = []) => {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  if (formEl) {
    for (const name of names) {
      const el = formEl.querySelector(`[name="${name}"]`);
      if (el) return el;
    }
    if (selector && keywords.length) {
      const candidates = Array.from(formEl.querySelectorAll(selector));
      for (const el of candidates) {
        const hint = `${el.id} ${el.name} ${el.getAttribute("placeholder") || ""}`.toLowerCase();
        if (keywords.some((kw) => hint.includes(kw))) return el;
      }
    }
  }
  return null;
};

const readFieldSafe = (formEl, opts = {}) => {
  const {
    ids = [],
    names = [],
    selector = "",
    keywords = [],
    anySelector = "",
    fallback = ""
  } = opts;
  let el = findFormElement(formEl, ids, names, selector, keywords);
  if (!el && formEl && anySelector) {
    el = formEl.querySelector(anySelector);
  }
  if (el && typeof el.value === "string") {
    return el.value.trim();
  }
  return fallback;
};

// -------------------------------------------------------------------------
// C. STATE TUNGGAL & PENYIMPANAN LOKAL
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
    // Abaikan bila memori penyimpanan penuh / diblokir mode privat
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
      // Abaikan bila localStorage tidak tersedia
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

  liveBerita: [],
  liveLaporan: [],
  liveLapak: [],
  liveDarurat: [],

  filterStruktur: "Semua",
  filterBerita: "Semua",
  filterLaporanKategori: "Semua",
  filterLapak: "Semua",
  activeLayananId: Array.isArray(DATA_LAYANAN) && DATA_LAYANAN[0]?.id ? DATA_LAYANAN[0].id : "kk",
  checklistState: loadJsonSafe(CHECKLIST_STORAGE_KEY, {}),
  supportedIds: new Set(Array.isArray(loadJsonSafe(SUPPORTED_STORAGE_KEY, [])) ? loadJsonSafe(SUPPORTED_STORAGE_KEY, []) : []),
  tempPhotos: { laporan: "", lapak: "" }
};

const loadLocalStore = () => {
  const data = loadJsonSafe(LOCAL_STORAGE_KEY, null);
  if (!data || typeof data !== "object") return;
  state.liveBerita = Array.isArray(data.liveBerita) ? data.liveBerita : [];
  state.liveLaporan = Array.isArray(data.liveLaporan) ? data.liveLaporan : [];
  state.liveLapak = Array.isArray(data.liveLapak) ? data.liveLapak : [];
  state.liveDarurat = Array.isArray(data.liveDarurat) ? data.liveDarurat : [];
};

/**
 * Penting: Merge dengan isi localStorage yang ada agar tidak menghapus
 * override customStatistik / customKeuangan / customStruktur dari admin.html!
 */
const saveLocalStore = () => {
  try {
    const existing = loadJsonSafe(LOCAL_STORAGE_KEY, {}) || {};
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

const getAllBerita = () =>
  [...state.liveBerita, ...(Array.isArray(SEED_BERITA) ? SEED_BERITA : [])].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      (b.tanggal || 0) - (a.tanggal || 0)
  );

const getAllLaporan = () =>
  [...state.liveLaporan, ...(Array.isArray(SEED_LAPORAN) ? SEED_LAPORAN : [])].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );

const getAllLapak = () =>
  [...state.liveLapak, ...(Array.isArray(SEED_LAPAK) ? SEED_LAPAK : [])].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );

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
// D. IDENTITAS RESMI, TIMEOUT, & KONEKSI REAL-TIME FIREBASE
// -------------------------------------------------------------------------
const applyIdentitasDesa = () => {
  const id = IDENTITAS_DESA;
  setElText("topAlamatText", id.alamatSingkat);
  setElHref("topAlamatLink", id.googleMapsUrl);
  setElText("topJamLayanan", id.jamLayananTopbar);

  setElText("headerNamaDesa", id.namaPemdes);
  setElText("headerAkronim", id.akronimPanjang);
  setElHref("drawerMapsLink", id.googleMapsUrl);
  setElText("drawerWilayahText", `${id.kecamatan}, ${id.kabupaten} ${id.kodePos}`);

  setElText("heroBadgeWilayah", `Portal Digital Resmi • ${id.kecamatan}, ${id.kabupaten}`);
  setElHref("heroMapsBtn", id.googleMapsUrl);

  setElText("statPenduduk", id.statistik?.penduduk || "-");
  setElText("statKK", id.statistik?.kk || "-");
  setElText("statWilayah", id.statistik?.dusun || "-");
  setElText("statRwRt", id.statistik?.rwRt || "-");

  setElText("kantorAlamatText", id.alamatLengkap);
  setElText("kantorJamText", id.jamLayananDetail);
  setElText("kantorEmailText", id.emailResmi);
  setElHref("kantorMapsBtn", id.googleMapsUrl);
  setElText("petaCardTitle", `Kantor ${id.namaDesa}`);
  setElText("petaCardSub", id.wilayahRingkas);
  setElHref("petaCardLink", id.googleMapsUrl);

  setElText("footerNamaDesa", id.namaDesa);
  setElHref("footerMapsLink", id.googleMapsUrl);

  const footerDesc = document.getElementById("footerDeskripsi");
  if (footerDesc) {
    footerDesc.innerHTML = `<strong>${escapeHtml(id.akronimPanjang)}</strong> — Platform keterbukaan informasi publik, layanan masyarakat, pos tanggap darurat, dan katalog UMKM ${escapeHtml(id.alamatLengkap)}.`;
  }
  const footerCopy = document.getElementById("footerCopyright");
  if (footerCopy) {
    footerCopy.innerHTML = `© ${escapeHtml(id.tahunCopyright)} ${escapeHtml(id.namaPemdes)}, ${escapeHtml(id.kecamatan)}, ${escapeHtml(id.kabupaten)} — Dibangun dengan semangat <em>Rempug &amp; Uninga</em>.`;
  }

  // Fallback logo SVG
  const fbK = document.getElementById("logoKemendesFallback");
  const fbKr = document.getElementById("logoKarawangFallback");
  if (fbK) fbK.innerHTML = FALLBACK_KEMENDES_SVG;
  if (fbKr) fbKr.innerHTML = FALLBACK_KARAWANG_SVG;

  const imgK = document.getElementById("logoKemendes");
  const imgKr = document.getElementById("logoKarawang");
  if (imgK && id.logo?.kemendes) imgK.src = id.logo.kemendes;
  if (imgKr && id.logo?.karawang) imgKr.src = id.logo.karawang;

  syncTahunSelect();
  updateHeroStats();
};

const syncTahunSelect = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  if (!sel) return;
  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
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
  // Ikut menyegarkan statistik dasar bila live-overrides.js memperbarui IDENTITAS_DESA
  if (IDENTITAS_DESA?.statistik) {
    setElText("statPenduduk", IDENTITAS_DESA.statistik.penduduk || "-");
    setElText("statKK", IDENTITAS_DESA.statistik.kk || "-");
    setElText("statWilayah", IDENTITAS_DESA.statistik.dusun || "-");
    setElText("statRwRt", IDENTITAS_DESA.statistik.rwRt || "-");
  }

  setElText("statTotalLaporan", String(getAllLaporan().length));
  setElText("statTotalLapak", String(getAllLapak().length));

  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  const latest = years[0] || String(new Date().getFullYear());
  const belanja = (Array.isArray(DATA_KEUANGAN[latest]) ? DATA_KEUANGAN[latest] : []).filter(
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
      // Abaikan error saat melepas listener lama
    }
  });
  state.unsubs = [];
};

/**
 * Membungkus promise agar tidak menggantung selamanya di jaringan HP lambat.
 */
const withTimeout = (promise, ms, timeoutMessage) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, ms);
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

/**
 * Menunggu sesi Firebase Auth siap dengan aman (tanpa risiko hang atau TDZ).
 */
const waitForInitialAuthUser = async (auth, timeoutMs = 6000) => {
  if (auth.currentUser) return auth.currentUser;

  if (typeof auth.authStateReady === "function") {
    try {
      await withTimeout(auth.authStateReady(), timeoutMs, "timeout: Auth state ready");
    } catch (err) {
      console.warn("SIDURU authStateReady melewati batas waktu:", err?.message || err);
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
        try {
          unsub();
        } catch {
          // Abaikan
        }
      }
      resolve(user || null);
    };
    const timer = setTimeout(() => finish(auth.currentUser || null), timeoutMs);
    try {
      unsub = onAuthStateChanged(
        auth,
        (u) => finish(u),
        (err) => {
          console.warn("SIDURU onAuthStateChanged error:", err?.code || err?.message);
          finish(null);
        }
      );
      if (settled && typeof unsub === "function") unsub();
    } catch (err) {
      console.warn("SIDURU gagal memantau auth:", err?.message || err);
      finish(null);
    }
  });
};

/**
 * Menerjemahkan kode error Firebase Auth menjadi pesan & label singkat.
 */
const mapFirebaseInitError = (err) => {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
    return {
      badge: "Aktifkan Anonim",
      message:
        "Login Anonymous belum aktif di Firebase Console (Build → Authentication → Sign-in method → Anonymous)."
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
      message:
        "Gagal menghubungi server Firebase Auth. Periksa jaringan internet atau nonaktifkan pemblokir iklan/VPN."
    };
  }
  if (
    code === "auth/invalid-api-key" ||
    code === "auth/api-key-not-valid.-please-pass-a-valid-api-key."
  ) {
    return {
      badge: "API Key Salah",
      message: "Konfigurasi apiKey pada js/firebase-config.js tidak valid atau dibatasi."
    };
  }
  if (msg.startsWith("timeout:")) {
    return {
      badge: "Koneksi Lambat",
      message:
        "Koneksi ke server Firebase melewati batas waktu. Periksa jaringan lalu ketuk status koneksi untuk mencoba lagi."
    };
  }
  return {
    badge: "Koneksi Terputus",
    message: `Gagal terhubung ke Firebase (${code || msg || "error tidak diketahui"}).`
  };
};

const attachFirestoreListeners = () => {
  if (!state.db) return;
  clearFirestoreListeners();
  state.deniedCollections = [];

  const onErr = (label) => (err) => {
    console.warn(`SIDURU listener (${label}):`, err?.code || err?.message);
    if (err?.code === "permission-denied") {
      if (!state.deniedCollections.includes(label)) {
        state.deniedCollections.push(label);
      }
      state.connectionError = `Akses ditolak pada koleksi: ${state.deniedCollections.join(", ")}.`;
      setConnectionBadge("error", "Cek Rules Firestore");
    }
  };

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.laporan),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.liveLaporan = rows;
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
      },
      onErr("laporan")
    )
  );

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.lapak),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.liveLapak = rows;
        updateHeroStats();
        renderLapak();
      },
      onErr("lapak")
    )
  );

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.berita),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort(
          (a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
            (b.tanggal || 0) - (a.tanggal || 0)
        );
        state.liveBerita = rows;
        renderHomePreview();
        renderBerita();
      },
      onErr("berita")
    )
  );

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.darurat),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.liveDarurat = rows;
        renderDarurat();
      },
      onErr("darurat")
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
    return;
  }

  state.isConnecting = true;
  state.connectionError = "";
  state.connectionStep = "Menyiapkan koneksi Firebase...";
  setConnectionBadge("connecting", "Menghubungkan...");

  try {
    // Aman dari duplikasi instance bila live-overrides.js lebih dulu menginisialisasi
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

    setElText(
      "footerUserId",
      activeUser.isAnonymous ? state.userId : `${state.userId} (Admin)`
    );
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
// E. RENDERER SETIAP HALAMAN & MENU
// -------------------------------------------------------------------------
const renderHomePreview = () => {
  const bBox = document.getElementById("homeBeritaPreview");
  if (bBox) {
    const beritaPreview = getAllBerita().slice(0, 3);
    bBox.innerHTML = beritaPreview.length
      ? beritaPreview
          .map(
            (b) => `
      <button type="button" onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
              class="w-full text-left p-3.5 rounded-2xl bg-slate-50 hover:bg-desa-50 border border-slate-100 hover:border-desa-200 transition flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-white border border-slate-200 text-desa-700 flex items-center justify-center shrink-0 mt-0.5">
          <i class="fa-solid ${b.pinned ? "fa-thumbtack text-padi-600" : "fa-newspaper"}"></i>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
            ${b.pinned ? '<span class="px-1.5 py-0.5 rounded bg-padi-100 text-padi-700 text-[9px] font-black">PENTING</span>' : ""}
            <span class="text-[10px] font-bold text-sky-700">${escapeHtml(b.kategori)}</span>
            <span class="text-[10px] text-slate-400">• ${formatTanggal(b.tanggal)}</span>
          </div>
          <p class="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2">${escapeHtml(b.judul)}</p>
        </div>
      </button>`
          )
          .join("")
      : `<div class="rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center text-xs text-slate-500">
           <i class="fa-regular fa-newspaper text-2xl text-slate-300 mb-1.5 block"></i>
           Belum ada berita atau pengumuman resmi yang dipublikasikan.
         </div>`;
  }

  const lBox = document.getElementById("homeLaporanPreview");
  if (lBox) {
    const laporanPreview = getAllLaporan().slice(0, 3);
    lBox.innerHTML = laporanPreview.length
      ? laporanPreview
          .map((l) => {
            const stCls =
              l.status === "Selesai Ditangani"
                ? "bg-emerald-100 text-emerald-800"
                : l.status === "Sedang Diproses"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-200 text-slate-700";
            return `
      <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${stCls}">${escapeHtml(l.status)}</span>
          <span class="text-[10px] text-slate-400">${formatTanggal(l.createdAt)}</span>
        </div>
        <p class="text-xs font-extrabold text-slate-900 line-clamp-1">${escapeHtml(l.alamat)}</p>
        <p class="text-[11px] text-slate-600 line-clamp-2">${escapeHtml(l.keterangan)}</p>
      </div>`;
          })
          .join("")
      : `<div class="rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center text-xs text-slate-500">
           <i class="fa-solid fa-bullhorn text-2xl text-slate-300 mb-1.5 block"></i>
           Belum ada laporan warga yang masuk.
         </div>`;
  }
};

const renderStrukturAvatar = (m, sizeClass = "w-14 h-14", textClass = "text-base") => {
  const c1 = m?.color?.[0] || "#064e3b";
  const c2 = m?.color?.[1] || "#047857";
  const hasFoto = isSafeImageSrc(m?.foto);
  return `
    <div class="${sizeClass} rounded-2xl shrink-0 overflow-hidden shadow-inner flex items-center justify-center text-white font-black ${textClass}"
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

  const strukturList = Array.isArray(DATA_STRUKTUR) ? DATA_STRUKTUR : [];

  const hBox = document.getElementById("orgHierarchyBox");
  if (hBox) {
    const bySlot = (slot) => strukturList.find((m) => m.baganSlot === slot);
    const kades = bySlot("kades");
    const sekdes = bySlot("sekdes");
    const stafs = ["staf1", "staf2", "staf3", "staf4"].map(bySlot).filter(Boolean);

    if (!kades && !sekdes && !stafs.length) {
      hBox.classList.add("hidden");
    } else {
      hBox.classList.remove("hidden");
      const miniCard = (m, highlight = false) => `
        <div class="inline-flex flex-col items-center text-center p-3.5 rounded-2xl border ${
          highlight
            ? "bg-gradient-to-br from-desa-900 to-desa-700 text-white border-desa-800 shadow-lg min-w-[200px]"
            : "bg-desa-50/60 border-desa-200 text-slate-900 min-w-[165px] max-w-[210px]"
        }">
          ${renderStrukturAvatar(
            m,
            highlight ? "w-14 h-14 ring-2 ring-padi-400" : "w-11 h-11",
            highlight ? "text-base" : "text-xs"
          )}
          <p class="font-extrabold text-xs mt-2 leading-tight">${escapeHtml(m.nama)}</p>
          <p class="text-[10px] mt-0.5 ${
            highlight ? "text-padi-400 font-bold" : "text-desa-700 font-semibold"
          }">${escapeHtml(m.jabatan)}</p>
        </div>`;

      hBox.innerHTML = `
        <div class="text-center mb-4">
          <h2 class="font-extrabold text-sm sm:text-base text-slate-900">Bagan Pimpinan Pemerintah ${escapeHtml(IDENTITAS_DESA.namaDesa)}</h2>
          <p class="text-[11px] text-slate-500">Geser ke samping pada layar kecil untuk melihat seluruh bagan.</p>
        </div>
        <div class="min-w-[680px] flex flex-col items-center">
          ${kades ? miniCard(kades, true) : ""}
          ${kades && (sekdes || stafs.length) ? '<div class="org-line-v h-6"></div>' : ""}
          ${sekdes ? miniCard(sekdes, false) : ""}
          ${sekdes && stafs.length ? '<div class="org-line-v h-6"></div>' : ""}
          ${
            stafs.length
              ? `<div class="w-3/4 h-0.5 bg-emerald-300"></div>
                 <div class="flex items-start justify-center gap-4 pt-3">
                   ${stafs
                     .map(
                       (s) =>
                         `<div class="flex flex-col items-center"><div class="org-line-v h-4 -mt-3 mb-1"></div>${miniCard(s, false)}</div>`
                     )
                     .join("")}
                 </div>`
              : ""
          }
        </div>`;
    }
  }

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
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Tidak ada perangkat desa atau kader yang cocok dengan pencarian.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((m) => {
      const hasWa = String(m.wa || "").replace(/\D/g, "").length >= 6;
      const waMsg = `Assalamu'alaikum ${m.nama} (${m.jabatan}), saya warga ${IDENTITAS_DESA.namaDesa} menghubungi melalui SIDURU.`;
      return `
        <article class="card-hover bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-center gap-3.5">
              ${renderStrukturAvatar(m, "w-14 h-14", "text-base")}
              <div class="min-w-0">
                <span class="inline-block px-2 py-0.5 rounded-full bg-desa-50 text-desa-700 border border-desa-200 text-[10px] font-bold mb-1">${escapeHtml(m.kategori)}</span>
                <h3 class="font-extrabold text-sm text-slate-900 leading-tight">${escapeHtml(m.nama)}</h3>
                <p class="text-xs font-semibold text-desa-700">${escapeHtml(m.jabatan)}</p>
              </div>
            </div>
            <div class="space-y-1.5 text-xs text-slate-600">
              ${m.wilayah ? `<p><i class="fa-solid fa-location-dot text-desa-600 w-4 text-center mr-1"></i>${escapeHtml(m.wilayah)}</p>` : ""}
              ${m.tugas ? `<p class="text-[11px] text-slate-500 leading-relaxed">${escapeHtml(m.tugas)}</p>` : ""}
            </div>
          </div>

          ${
            hasWa
              ? `<div class="pt-3 border-t border-slate-100 flex items-center gap-2">
                   <a href="${makeWaUrl(m.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                      class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                     <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
                   </a>
                   <a href="tel:${escapeHtml(String(m.wa).replace(/\D/g, ""))}"
                      class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition" title="Telepon">
                     <i class="fa-solid fa-phone text-xs"></i>
                   </a>
                 </div>`
              : `<div class="pt-3 border-t border-slate-100 text-[11px] text-slate-400 text-center">Kontak belum dicantumkan</div>`
          }
        </article>`;
    })
    .join("");
};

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
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada berita atau pengumuman yang cocok.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((b) => {
      const hasFoto = isSafeImageSrc(b.foto);
      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border ${
          b.pinned ? "border-padi-400 ring-1 ring-padi-400/50" : "border-slate-200/80"
        } shadow-soft flex flex-col justify-between">
          <div>
            <div class="relative h-44 bg-gradient-to-br from-desa-900 to-sky-800 text-white p-4 flex flex-col justify-between overflow-hidden">
              ${
                hasFoto
                  ? `<img src="${escapeHtml(b.foto)}" alt="${escapeHtml(b.judul)}" class="absolute inset-0 w-full h-full object-cover" />
                     <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/25"></div>`
                  : `<i class="fa-solid fa-newspaper text-6xl opacity-15 absolute right-4 bottom-2"></i>`
              }
              <div class="relative z-10 flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2.5 py-1 rounded-full bg-black/35 backdrop-blur text-[10px] font-bold uppercase tracking-wider">${escapeHtml(b.kategori)}</span>
                  ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-500 text-desa-950 text-[10px] font-black"><i class="fa-solid fa-thumbtack mr-0.5"></i>PENTING</span>' : ""}
                </div>
                ${b.isLive ? '<span class="px-2 py-0.5 rounded-full bg-emerald-400 text-desa-950 text-[10px] font-black">LIVE ONLINE</span>' : ""}
              </div>
              <p class="relative z-10 text-[11px] font-semibold text-white/90"><i class="fa-regular fa-clock mr-1"></i>${formatTanggal(b.tanggal)}</p>
            </div>
            <div class="p-5 space-y-2">
              <h3 class="font-extrabold text-sm sm:text-base text-slate-900 line-clamp-2 leading-snug">${escapeHtml(b.judul)}</h3>
              <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(b.isi)}</p>
            </div>
          </div>

          <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-slate-500 truncate"><i class="fa-solid fa-user-pen mr-1"></i>${escapeHtml(b.penulis)}</span>
            <button type="button" onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
                    class="shrink-0 px-3 py-1.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold transition">
              Baca <i class="fa-solid fa-arrow-right ml-1"></i>
            </button>
          </div>
        </article>`;
    })
    .join("");
};

const openDetailBerita = (id) => {
  const b = getAllBerita().find((x) => x.id === id);
  if (!b) return;
  const shareText = `*${b.judul}*\n\n${b.isi}\n\n— Sumber: SIDURU ${IDENTITAS_DESA.namaDesa}`;
  const hasFoto = isSafeImageSrc(b.foto);
  const box = document.getElementById("detailBeritaContent");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2">
        <span class="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 text-[11px] font-bold">${escapeHtml(b.kategori)}</span>
        ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 text-[10px] font-black">PENTING</span>' : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="p-6 space-y-4">
      ${hasFoto ? `<img src="${escapeHtml(b.foto)}" alt="${escapeHtml(b.judul)}" class="w-full max-h-80 object-cover rounded-2xl border border-slate-200" />` : ""}
      <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(b.judul)}</h2>
      <p class="text-xs text-slate-500"><i class="fa-solid fa-user-pen mr-1"></i>${escapeHtml(b.penulis)} • <i class="fa-regular fa-clock ml-2 mr-1"></i>${formatTanggal(b.tanggal)}</p>
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">${escapeHtml(b.isi)}</div>
      <div class="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
        <a href="https://wa.me/?text=${encodeURIComponent(shareText)}" target="_blank" rel="noopener noreferrer"
           class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-whatsapp"></i> Bagikan ke WhatsApp
        </a>
        <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')"
                class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition">
          Tutup
        </button>
      </div>
    </div>`;
  openModal("modalDetailBerita");
};

// -------------------------------------------------------------------------
// E.3 DATA KEUANGAN DESA (APBDES) + GRAFIK D3.JS
// -------------------------------------------------------------------------
const getSelectedTahunKeuangan = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  if (sel && years.includes(sel.value)) return sel.value;
  return years[0] || "";
};

const showD3Tooltip = (event, html) => {
  const tip = document.getElementById("d3Tooltip");
  if (!tip) return;
  tip.innerHTML = html;
  tip.style.opacity = "1";
  tip.style.pointerEvents = "none";
  const x = Math.min(window.innerWidth - 220, Math.max(12, (event.clientX || 0) + 14));
  const y = Math.min(window.innerHeight - 90, Math.max(12, (event.clientY || 0) + 14));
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
      .style("transition", "opacity 0.2s")
      .on("mouseenter", function (event, d) {
        d3.select(this).transition().duration(140).attr("d", arcHover);
        const pct = ((d.data.value / total) * 100).toFixed(1).replace(".", ",");
        showD3Tooltip(
          event,
          `<p class="font-bold text-padi-400">${escapeHtml(d.data.label)}</p>
           <p class="mt-0.5">${formatRupiah(d.data.value)} (${pct}%)</p>`
        );
      })
      .on("mousemove", function (event, d) {
        const pct = ((d.data.value / total) * 100).toFixed(1).replace(".", ",");
        showD3Tooltip(
          event,
          `<p class="font-bold text-padi-400">${escapeHtml(d.data.label)}</p>
           <p class="mt-0.5">${formatRupiah(d.data.value)} (${pct}%)</p>`
        );
      })
      .on("mouseleave", function () {
        d3.select(this).transition().duration(140).attr("d", arc);
        hideD3Tooltip();
      });

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -4)
      .attr("class", "fill-slate-400 text-[10px] font-bold")
      .text("TOTAL BELANJA");

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 15)
      .attr("class", "fill-slate-900 text-[15px] font-black")
      .text(formatRupiahSingkat(total));
  }

  legend.innerHTML = data
    .map((d, i) => {
      const pct = ((d.value / total) * 100).toFixed(1).replace(".", ",");
      const color = DONUT_COLORS[i % DONUT_COLORS.length];
      return `
        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-100">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-3 h-3 rounded-full shrink-0" style="background:${color}"></span>
            <span class="truncate font-semibold text-slate-700">${escapeHtml(d.label)}</span>
          </div>
          <span class="shrink-0 font-bold text-slate-900">${pct}%</span>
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

  // Legenda atas
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 12)`);
  leg.append("rect").attr("width", 10).attr("height", 10).attr("rx", 3).attr("fill", "#cbd5e1");
  leg.append("text").attr("x", 15).attr("y", 9).attr("class", "fill-slate-600 text-[10px] font-bold").text("Pagu Anggaran");
  leg.append("rect").attr("x", 105).attr("width", 10).attr("height", 10).attr("rx", 3).attr("fill", "#059669");
  leg.append("text").attr("x", 120).attr("y", 9).attr("class", "fill-slate-600 text-[10px] font-bold").text("Realisasi");

  const g = svg.append("g").attr("transform", `translate(${margin.left}, ${margin.top})`);
  const x0 = d3
    .scaleBand()
    .domain(data.map((d) => d.label))
    .range([0, width])
    .paddingInner(0.24);
  const x1 = d3
    .scaleBand()
    .domain(["pagu", "realisasi"])
    .range([0, x0.bandwidth()])
    .padding(0.08);
  const maxVal = d3.max(data, (d) => Math.max(d.pagu, d.realisasi)) || 1;
  const y = d3.scaleLinear().domain([0, maxVal * 1.12]).nice(4).range([height, 0]);

  g.append("g")
    .attr("class", "text-slate-300")
    .call(d3.axisLeft(y).ticks(4).tickSize(-width).tickFormat(""))
    .selectAll("line")
    .attr("stroke", "#e2e8f0")
    .attr("stroke-dasharray", "3 3");
  g.select(".domain").remove();

  g.append("g")
    .call(
      d3
        .axisLeft(y)
        .ticks(4)
        .tickFormat((v) => {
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
        showD3Tooltip(
          event,
          `<p class="font-bold text-padi-400">${escapeHtml(d.label)}</p>
           <p class="mt-0.5">Pagu: ${formatRupiah(d.pagu)}</p>
           <p>Realisasi: ${formatRupiah(d.realisasi)} (${pct}%)</p>`
        );
      })
      .on("mousemove", (event, d) => {
        const pct = d.pagu > 0 ? Math.round((d.realisasi / d.pagu) * 100) : 0;
        showD3Tooltip(
          event,
          `<p class="font-bold text-padi-400">${escapeHtml(d.label)}</p>
           <p class="mt-0.5">Pagu: ${formatRupiah(d.pagu)}</p>
           <p>Realisasi: ${formatRupiah(d.realisasi)} (${pct}%)</p>`
        );
      })
      .on("mouseleave", hideD3Tooltip);
  });
};

const renderTabelKeuangan = () => {
  const tbody = document.getElementById("tbodyKeuangan");
  if (!tbody) return;
  const year = getSelectedTahunKeuangan();
  const items = Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : [];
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
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isPend ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
            }">${escapeHtml(it.tipe)}</span>
            <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(it.bidang)}</p>
          </td>
          <td class="py-3.5 px-4 font-medium text-slate-800 text-xs sm:text-sm">${escapeHtml(it.uraian)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 text-xs">${formatRupiah(pagu)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-bold text-desa-800 text-xs">${formatRupiah(real)}</td>
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-1.5">
              <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${
                  pct >= 90 ? "bg-emerald-600" : pct >= 60 ? "bg-amber-500" : "bg-sky-500"
                } rounded-full" style="width:${Math.min(100, pct)}%"></div>
              </div>
              <span class="text-xs font-bold text-slate-700 w-9 text-right">${pct}%</span>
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
  const items = Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : [];

  const pendapatan = items.filter((x) => x.tipe === "Pendapatan");
  const belanja = items.filter((x) => x.tipe === "Belanja");

  const pendPagu = pendapatan.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const pendReal = pendapatan.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPagu = belanja.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = belanja.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;
  const silpa = pendReal - belReal;

  if (kpi) {
    kpi.innerHTML = `
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase text-slate-500">Pendapatan ${escapeHtml(year)}</p>
        <p class="text-2xl font-black text-desa-900 mt-1">${formatRupiahSingkat(pendPagu)}</p>
        <p class="text-[11px] text-emerald-700 font-semibold mt-1">Realisasi: ${formatRupiah(pendReal)}</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase text-slate-500">Belanja ${escapeHtml(year)}</p>
        <p class="text-2xl font-black text-amber-700 mt-1">${formatRupiahSingkat(belPagu)}</p>
        <p class="text-[11px] text-slate-600 font-semibold mt-1">Realisasi: ${formatRupiah(belReal)}</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase text-slate-500">Realisasi Belanja</p>
        <p class="text-2xl font-black text-emerald-700 mt-1">${belPct}%</p>
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
          <div class="h-full bg-emerald-600 rounded-full transition-all" style="width:${Math.min(100, belPct)}%"></div>
        </div>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <p class="text-[11px] font-bold uppercase text-slate-500">Sisa / SILPA</p>
        <p class="text-2xl font-black ${silpa >= 0 ? "text-sky-700" : "text-red-600"} mt-1">${formatRupiahSingkat(silpa)}</p>
        <p class="text-[11px] text-slate-500 mt-1">${items.length} item rekening</p>
      </div>`;
  }

  renderDonutBelanja(belanja);
  renderBarPendapatan(pendapatan);
  renderTabelKeuangan();
  updateHeroStats();
};

const exportKeuanganCSV = () => {
  const year = getSelectedTahunKeuangan();
  const items = Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : [];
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
    `APBDes-${IDENTITAS_DESA.namaDesa.replace(/\s+/g, "-")}-${year}.csv`,
    "\uFEFF" + lines.join("\n"),
    "text/csv;charset=utf-8;"
  );
  showToast(`Rekap APBDes ${year} (CSV) berhasil diunduh.`, "success");
};

// -------------------------------------------------------------------------
// E.4 ALUR KEPERLUAN & KEPEGAWAIAN
// -------------------------------------------------------------------------
const renderLayanan = () => {
  const menuBox = document.getElementById("listLayananMenu");
  const detailBox = document.getElementById("detailLayananBox");
  if (!menuBox || !detailBox) return;

  const list = Array.isArray(DATA_LAYANAN) ? DATA_LAYANAN : [];
  if (!list.length) {
    menuBox.innerHTML = `<div class="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500">Daftar layanan belum tersedia di <code>js/data.js</code>.</div>`;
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
      const waktu = l.estimasi || l.waktu || "";
      return `
        <button type="button" onclick="siduruApp.selectLayanan('${jsAttr(l.id)}')"
                class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3 ${
                  isActive
                    ? "bg-desa-800 text-white border-desa-800 shadow-md"
                    : "bg-white text-slate-800 border-slate-200 hover:bg-desa-50"
                }">
          <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isActive ? "bg-white/20 text-padi-400" : "bg-indigo-50 text-indigo-700"
          }">
            <i class="fa-solid ${escapeHtml(icon)}"></i>
          </span>
          <div class="min-w-0 flex-1">
            <p class="font-extrabold text-sm truncate">${escapeHtml(title)}</p>
            ${waktu ? `<p class="text-[11px] ${isActive ? "text-desa-100" : "text-slate-500"} truncate">${escapeHtml(waktu)}</p>` : ""}
          </div>
          <i class="fa-solid fa-chevron-right text-xs ${isActive ? "text-padi-400" : "text-slate-300"}"></i>
        </button>`;
    })
    .join("");

  const title = active.judul || active.nama || "Layanan Desa";
  const desc = active.deskripsi || active.keterangan || "";
  const estimasi = active.estimasi || active.waktu || "1 Hari Kerja";
  const biaya = active.biaya || "GRATIS (Rp 0)";
  const pic = active.petugas || active.pj || "Kasi Pelayanan / Kantor Desa";
  const syarat = readArrayProp(active, ["syarat", "persyaratan", "dokumen", "berkas"]);
  const alur = readArrayProp(active, ["alur", "langkah", "tahapan", "prosedur"]);
  const catatan = active.catatan || "";

  const checkedMap = state.checklistState[active.id] || {};
  const checkedCount = syarat.reduce((s, _, i) => s + (checkedMap[i] ? 1 : 0), 0);
  const progressPct = syarat.length ? Math.round((checkedCount / syarat.length) * 100) : 0;

  detailBox.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold mb-2">
            <i class="fa-solid fa-clipboard-list"></i> Panduan Pengurusan
          </span>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900">${escapeHtml(title)}</h2>
          ${desc ? `<p class="text-sm text-slate-600 mt-1 leading-relaxed">${escapeHtml(desc)}</p>` : ""}
        </div>
        <div class="flex flex-row sm:flex-col gap-2 shrink-0">
          <div class="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
            <p class="text-[10px] font-bold text-emerald-700 uppercase">Biaya</p>
            <p class="font-extrabold text-emerald-900">${escapeHtml(biaya)}</p>
          </div>
          <div class="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <p class="text-[10px] font-bold text-slate-500 uppercase">Estimasi</p>
            <p class="font-extrabold text-slate-800">${escapeHtml(estimasi)}</p>
          </div>
        </div>
      </div>

      ${
        syarat.length
          ? `<div class="space-y-3">
               <div class="flex items-center justify-between gap-2">
                 <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-list-check text-desa-700 mr-1.5"></i>Ceklis Berkas Persyaratan</h3>
                 <div class="flex items-center gap-2">
                   <span class="text-xs font-bold text-desa-700">${checkedCount}/${syarat.length} siap</span>
                   ${
                     checkedCount > 0
                       ? `<button type="button" onclick="siduruApp.resetChecklist('${jsAttr(active.id)}')" class="text-[11px] font-semibold text-red-600 hover:underline">Reset</button>`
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
                       <label class="flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                         checked
                           ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                           : "bg-slate-50 border-slate-200/70 hover:bg-slate-100 text-slate-800"
                       }">
                         <input type="checkbox" ${checked ? "checked" : ""}
                                onchange="siduruApp.toggleChecklist('${jsAttr(active.id)}', ${i})"
                                class="mt-0.5 w-4 h-4 rounded accent-emerald-600 shrink-0" />
                         <span class="text-xs sm:text-sm ${checked ? "line-through opacity-75" : "font-medium"}">${escapeHtml(text)}</span>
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
               <ol class="space-y-2.5">
                 ${alur
                   .map((step, i) => {
                     const text = typeof step === "string" ? step : step?.teks || step?.deskripsi || step?.judul || String(step);
                     return `
                       <li class="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                         <span class="w-7 h-7 rounded-lg bg-desa-800 text-white font-black text-xs flex items-center justify-center shrink-0">${i + 1}</span>
                         <p class="text-xs sm:text-sm text-slate-700 leading-relaxed pt-0.5">${escapeHtml(text)}</p>
                       </li>`;
                   })
                   .join("")}
               </ol>
             </div>`
          : ""
      }

      <div class="rounded-2xl bg-desa-50 border border-desa-200 p-4 text-xs text-desa-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p><i class="fa-solid fa-user-tie text-desa-700 mr-1.5"></i><strong>Penanggung Jawab:</strong> ${escapeHtml(pic)}</p>
        ${catatan ? `<p class="text-desa-800 italic">${escapeHtml(catatan)}</p>` : ""}
      </div>
    </div>`;
};

// -------------------------------------------------------------------------
// E.5 POS DARURAT (AMBULANCE, DAMKAR, POLSEK)
// -------------------------------------------------------------------------
const renderDarurat = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (grid) {
    const list = Array.isArray(DATA_DARURAT) ? DATA_DARURAT : [];
    grid.innerHTML = list.length
      ? list
          .map((d) => {
            const nama = d.nama || d.judul || "Pos Siaga";
            const desc = d.deskripsi || d.keterangan || "";
            const telp = d.telepon || d.telp || d.nomor || d.phone || "";
            const wa = d.wa || d.whatsapp || "";
            const jam = d.siaga || d.jam || "Siaga 24 Jam";
            const icon = d.icon || "fa-phone-volume";
            const cleanTel = String(telp || wa).replace(/\D/g, "");
            const hasWa = String(wa).replace(/\D/g, "").length >= 8;
            const waMsg = `DARURAT: Halo ${nama}, saya warga ${IDENTITAS_DESA.namaDesa} membutuhkan bantuan segera.`;
            return `
              <article class="bg-white rounded-3xl p-5 border border-red-100 shadow-soft flex flex-col justify-between gap-4">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-lg shrink-0">
                      <i class="fa-solid ${escapeHtml(icon)}"></i>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${escapeHtml(jam)}</span>
                  </div>
                  <div>
                    <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(nama)}</h3>
                    ${desc ? `<p class="text-xs text-slate-600 mt-1 leading-relaxed">${escapeHtml(desc)}</p>` : ""}
                    ${telp || wa ? `<p class="font-mono text-sm font-black text-red-700 mt-2">${escapeHtml(telp || wa)}</p>` : ""}
                  </div>
                </div>
                <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
                  ${
                    cleanTel
                      ? `<a href="tel:${escapeHtml(cleanTel)}"
                            class="flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                           <i class="fa-solid fa-phone"></i> Telepon
                         </a>`
                      : ""
                  }
                  ${
                    hasWa
                      ? `<a href="${makeWaUrl(wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                            class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                           <i class="fa-brands fa-whatsapp"></i> WhatsApp
                         </a>`
                      : ""
                  }
                </div>
              </article>`;
          })
          .join("")
      : `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-slate-200">Kontak pos darurat belum diatur di <code>js/data.js</code>.</div>`;
  }

  const logBox = document.getElementById("listLogDarurat");
  if (!logBox) return;
  if (!state.liveDarurat.length) {
    logBox.innerHTML = `<div class="p-8 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-500">
      <i class="fa-solid fa-shield-heart text-2xl text-emerald-500 mb-1.5 block"></i>
      Belum ada permintaan darurat yang masuk.
    </div>`;
    return;
  }

  logBox.innerHTML = state.liveDarurat
    .map((d) => {
      const st = d.status || "Menunggu Respon";
      const cls =
        st === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
          : st === "Armada Berangkat"
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : "bg-red-600 text-white border-red-600";
      return `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black border ${cls}">${escapeHtml(st)}</span>
            <span class="text-[10px] text-slate-400">${formatTanggal(d.createdAt)}</span>
          </div>
          <p class="text-xs font-extrabold text-red-700">${escapeHtml(d.jenis)}</p>
          <p class="text-xs font-bold text-slate-900">${escapeHtml(d.nama)} — <span class="text-slate-600 font-semibold">${escapeHtml(d.lokasi)}</span></p>
          <p class="text-[11px] text-slate-600">${escapeHtml(d.keterangan)}</p>
          ${
            d.catatanAdmin
              ? `<p class="text-[11px] text-desa-900 bg-desa-50 border border-desa-200 rounded-xl px-2.5 py-1.5"><strong>Catatan Pos:</strong> ${escapeHtml(d.catatanAdmin)}</p>`
              : ""
          }
        </div>`;
    })
    .join("");
};

// -------------------------------------------------------------------------
// E.6 LAPORAN WARGA (PUBLIK & DUKUNGAN)
// -------------------------------------------------------------------------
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
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada laporan warga pada kategori/status ini.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((l) => {
      const badgeCls =
        l.status === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
          : l.status === "Sedang Diproses"
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : "bg-slate-100 text-slate-700 border-slate-200";
      const hasFoto = isSafeImageSrc(l.foto);
      const isOwner = Boolean(l.isLive && l.authorUid && l.authorUid === state.userId);
      const alreadySupported = state.supportedIds.has(l.id);

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            ${
              hasFoto
                ? `<div class="h-44 bg-slate-100 overflow-hidden cursor-pointer relative group"
                        onclick="siduruApp.previewImage('laporan', '${jsAttr(l.id)}')">
                     <img src="${escapeHtml(l.foto)}" alt="Foto laporan warga" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                     <span class="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/55 text-white text-[10px] font-bold"><i class="fa-solid fa-magnifying-glass-plus mr-1"></i>Lihat Foto</span>
                   </div>`
                : `<div class="h-24 bg-gradient-to-br from-orange-50 to-amber-50 flex items-center justify-center text-orange-300"><i class="fa-solid fa-bullhorn text-3xl"></i></div>`
            }
            <div class="p-5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}">${escapeHtml(l.status)}</span>
                <span class="text-[10px] text-slate-400">${formatTanggal(l.createdAt)}</span>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
                ${l.isLive ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">LIVE</span>' : '<span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] font-bold">CONTOH</span>'}
              </div>
              <p class="text-xs font-extrabold text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}</p>
              <p class="text-xs text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(l.keterangan)}</p>
              <p class="text-[11px] font-semibold text-slate-500"><i class="fa-solid fa-user mr-1"></i>Pelapor: ${escapeHtml(l.pelapor)}</p>
              ${
                l.tanggapanAdmin
                  ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-3 text-xs text-desa-950">
                       <p class="font-extrabold text-[10px] uppercase tracking-wider text-desa-700 mb-0.5"><i class="fa-solid fa-reply mr-1"></i> Tanggapan Resmi Desa</p>
                       <p class="whitespace-pre-line">${escapeHtml(l.tanggapanAdmin)}</p>
                     </div>`
                  : ""
              }
            </div>
          </div>

          <div class="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
            ${
              l.isLive
                ? `<button type="button" onclick="siduruApp.supportLaporan('${jsAttr(l.id)}')" ${alreadySupported ? "disabled" : ""}
                           class="px-3.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition ${
                             alreadySupported
                               ? "bg-orange-100 text-orange-800 border-orange-200 cursor-default"
                               : "bg-white hover:bg-orange-50 text-slate-700 border-slate-200"
                           }">
                     <i class="fa-solid fa-thumbs-up ${alreadySupported ? "text-orange-600" : "text-orange-400"}"></i>
                     <span>${alreadySupported ? "Didukung" : "Dukung"} (${Number(l.dukungan || 0)})</span>
                   </button>`
                : `<span class="text-xs font-semibold text-slate-400"><i class="fa-solid fa-thumbs-up mr-1"></i>${Number(l.dukungan || 0)} dukungan</span>`
            }
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('laporan', '${jsAttr(l.id)}')"
                           class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center transition" title="Hapus laporan saya">
                     <i class="fa-solid fa-trash-can text-xs"></i>
                   </button>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
};

// -------------------------------------------------------------------------
// E.7 LAPAK WARGA (UMKM & JASA)
// -------------------------------------------------------------------------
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
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada usaha atau jasa warga yang cocok dengan pencarian.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((u) => {
      const hasFoto = isSafeImageSrc(u.foto);
      const isOwner = Boolean(u.isLive && u.authorUid && u.authorUid === state.userId);
      const waMsg = `Assalamu'alaikum ${u.pemilik}, saya tertarik dengan "${u.namaUsaha}" yang tampil di Lapak Warga SIDURU ${IDENTITAS_DESA.namaDesa}.`;

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            <div class="relative h-40 bg-gradient-to-br from-teal-700 to-desa-800 flex items-center justify-center overflow-hidden text-white ${
              hasFoto ? "cursor-pointer" : ""
            }" ${hasFoto ? `onclick="siduruApp.previewImage('lapak', '${jsAttr(u.id)}')"` : ""}>
              ${
                hasFoto
                  ? `<img src="${escapeHtml(u.foto)}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover" />`
                  : `<i class="fa-solid fa-store text-4xl opacity-40"></i>`
              }
              <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full bg-white/95 text-desa-900 text-[10px] font-bold">${escapeHtml(u.jenis)}</span>
                ${
                  u.verified
                    ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>'
                    : ""
                }
              </div>
              ${
                u.isLive
                  ? '<span class="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/50 text-white text-[9px] font-bold">LIVE</span>'
                  : '<span class="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-white/85 text-slate-700 text-[9px] font-bold">CONTOH</span>'
              }
            </div>
            <div class="p-4 space-y-1.5">
              <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(u.namaUsaha)}</h3>
              <p class="text-xs font-semibold text-desa-700"><i class="fa-solid fa-user mr-1"></i>${escapeHtml(u.pemilik)}</p>
              <p class="text-[11px] text-slate-500"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtml(u.alamat)}</p>
              ${u.harga ? `<p class="text-xs font-extrabold text-amber-700">${escapeHtml(u.harga)}</p>` : ""}
              <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(u.deskripsi)}</p>
            </div>
          </div>

          <div class="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
            <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Pesan / Chat WA
            </a>
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('lapak', '${jsAttr(u.id)}')"
                           class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 transition" title="Hapus lapak saya">
                     <i class="fa-solid fa-trash-can text-xs"></i>
                   </button>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderAllSections = () => {
  updateHeroStats();
  renderHomePreview();
  renderStruktur();
  renderBerita();
  renderKeuangan();
  renderLayanan();
  renderDarurat();
  renderLaporan();
  renderLapak();
};

// -------------------------------------------------------------------------
// F. NAVIGASI, MODAL, & FOTO
// -------------------------------------------------------------------------
const navigate = (page = "beranda") => {
  const validPages = ["beranda", "struktur", "berita", "keuangan", "layanan", "darurat", "laporan", "lapak"];
  const target = validPages.includes(page) ? page : "beranda";
  state.currentPage = target;

  document.querySelectorAll(".page-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`page-${target}`)?.classList.remove("hidden");

  // Update tombol navigasi desktop & tablet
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

  // Update tombol navigasi bawah seluler
  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    const isTarget = btn.dataset.mnav === target;
    if (btn.dataset.mnav === "darurat") return;
    btn.classList.toggle("text-desa-800", isTarget);
    btn.classList.toggle("bg-desa-50", isTarget);
    btn.classList.toggle("text-slate-600", !isTarget);
  });

  // Re-render grafik APBDes saat tab Keuangan terlihat agar lebar SVG akurat
  if (target === "keuangan") {
    requestAnimationFrame(() => renderKeuangan());
  } else if (target === "struktur") {
    renderStruktur();
  } else if (target === "beranda") {
    updateHeroStats();
    renderHomePreview();
  }

  hideD3Tooltip();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const toggleDrawer = (open) => {
  const drawer = document.getElementById("mobileDrawer");
  if (!drawer) return;
  if (open) {
    drawer.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  } else {
    drawer.classList.add("hidden");
    document.body.style.overflow = "";
  }
};

const openModal = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove("hidden");
  m.classList.add("flex");
  document.body.style.overflow = "hidden";
};

const closeModal = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  document.body.style.overflow = "";
};

const showDialog = (html) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = html;
  openModal("modalDialog");
};

const clearPhoto = (type) => {
  if (type !== "laporan" && type !== "lapak") return;
  state.tempPhotos[type] = "";
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const input = document.getElementById(`inputFoto${cap}`);
  if (input) input.value = "";
  const img = document.getElementById(`previewFoto${cap}Img`);
  if (img) {
    img.src = "";
    img.classList.add("hidden");
  }
  document.getElementById(`previewFoto${cap}Box`)?.classList.remove("hidden");
  document.getElementById(`btnClearFoto${cap}`)?.classList.add("hidden");
};

// -------------------------------------------------------------------------
// G. PENGIKATAN EVENT FORM, PENCARIAN, & KONEKSI
// -------------------------------------------------------------------------
const bindPhotoInput = (type) => {
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const input = document.getElementById(`inputFoto${cap}`);
  if (!input) return;

  input.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const useCloud = state.firebaseReady && isCloudinaryConfigured();
      showToast("Memproses foto...", "info");
      const dataUrl = await compressImageFile(
        file,
        useCloud ? 1280 : 720,
        useCloud ? 0.8 : 0.6,
        useCloud
      );
      state.tempPhotos[type] = dataUrl;
      const img = document.getElementById(`previewFoto${cap}Img`);
      if (img) {
        img.src = dataUrl;
        img.classList.remove("hidden");
      }
      document.getElementById(`previewFoto${cap}Box`)?.classList.add("hidden");
      document.getElementById(`btnClearFoto${cap}`)?.classList.remove("hidden");
      showToast(
        useCloud ? "Foto siap diunggah ke server gambar online." : "Foto siap dikirim.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Gagal memproses foto.", "error");
    }
  });
};

const bindEvents = () => {
  // Tombol info status koneksi online / lokal
  document.getElementById("btnConnectionInfo")?.addEventListener("click", () => {
    const isOnline = state.firebaseReady;
    const hasDenied = state.deniedCollections.length > 0;
    const hasConnError = !isOnline && Boolean(state.connectionError);
    const isConnecting = state.isConnecting;
    const cloudActive = isOnline && isCloudinaryConfigured();
    const deniedList = escapeHtml(state.deniedCollections.join(", "));
    const iconWrapCls =
      hasDenied || hasConnError
        ? "bg-red-100 text-red-700"
        : isOnline
          ? "bg-emerald-100 text-emerald-700"
          : "bg-amber-100 text-amber-700";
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
      ? `Firestore menolak akses pada koleksi: <strong>${deniedList}</strong>. Pasang dan <strong>Publish</strong> aturan di berkas <code>firestore.rules</code> pada Firebase Console.`
      : hasConnError
        ? escapeHtml(state.connectionError)
        : isConnecting
          ? `Tahap saat ini: <strong>${escapeHtml(state.connectionStep)}</strong>. Jika tertahan lebih dari 15 detik, periksa koneksi internet Anda.`
          : cloudActive
            ? "Portal terhubung ke database <strong>Firebase Firestore</strong> dan penyimpanan foto <strong>Cloudinary CDN</strong>. Setiap laporan, lapak UMKM, &amp; berita langsung tampil untuk seluruh warga."
            : isOnline
              ? "Portal terhubung ke database online <strong>Firebase Firestore</strong>. Setiap laporan, lapak UMKM, berita, &amp; pengumuman langsung tampil untuk seluruh warga."
              : "Saat ini data disimpan di memori browser perangkat ini saja. Aktifkan <code>ENABLE_FIREBASE = true</code> di <code>js/firebase-config.js</code> untuk online penuh.";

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

  // Pencarian langsung
  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);

  // Salin alamat kantor desa
  document.getElementById("btnSalinAlamat")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(IDENTITAS_DESA.alamatLengkap);
      showToast("Alamat Kantor Desa berhasil disalin!", "success");
    } catch {
      showDialog(`
        <div class="space-y-3 text-center">
          <h3 class="font-extrabold text-sm text-slate-900">Alamat Kantor Desa</h3>
          <p class="text-xs bg-slate-100 rounded-xl p-3 select-all text-slate-700">${escapeHtml(IDENTITAS_DESA.alamatLengkap)}</p>
          <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Tutup</button>
        </div>`);
    }
  });

  // Input foto Laporan & Lapak
  bindPhotoInput("laporan");
  bindPhotoInput("lapak");

  // Submit Formulir Laporan Warga
  document.getElementById("formLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById("btnSubmitLaporan");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      const pelapor = readFieldSafe(form, { names: ["pelapor"], keywords: ["pelapor", "nama"] });
      const kategori = readFieldSafe(form, { names: ["kategori"], fallback: "Aspirasi Lainnya" });
      const alamat = readFieldSafe(form, { names: ["alamat"], keywords: ["alamat", "lokasi"] });
      const keterangan = readFieldSafe(form, { names: ["keterangan"], keywords: ["keterangan", "detail"] });

      if (!pelapor || !alamat || !keterangan) {
        showToast("Lengkapi semua kolom wajib laporan.", "error");
        return;
      }

      let fotoUrl = state.tempPhotos.laporan || "";
      if (fotoUrl.startsWith("data:image/") && state.firebaseReady && isCloudinaryConfigured()) {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto...';
        showToast("Mengunggah foto laporan...", "info");
        fotoUrl = await uploadImageToCloudinary(fotoUrl, "laporan");
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengirim laporan...';

      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        foto: fotoUrl,
        status: "Menunggu Verifikasi",
        dukungan: 0,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      if (state.firebaseReady && state.user) {
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
      } else {
        state.liveLaporan.unshift({ id: "loc-l-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
      }

      form.reset();
      clearPhoto("laporan");
      closeModal("modalLaporan");
      showToast("Laporan warga berhasil dikirim dan tampil publik!", "success");
    } catch (err) {
      console.error("Gagal kirim laporan:", err);
      showToast(err.message || "Gagal mengirim laporan warga.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  // Submit Formulir Lapak Warga (UMKM)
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
        showToast("Lengkapi semua kolom wajib lapak UMKM.", "error");
        return;
      }

      let fotoUrl = state.tempPhotos.lapak || "";
      if (fotoUrl.startsWith("data:image/") && state.firebaseReady && isCloudinaryConfigured()) {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto...';
        showToast("Mengunggah foto usaha...", "info");
        fotoUrl = await uploadImageToCloudinary(fotoUrl, "lapak");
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
        foto: fotoUrl,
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
      showToast("Usaha Anda berhasil tampil di Lapak Warga!", "success");
    } catch (err) {
      console.error("Gagal daftar lapak:", err);
      showToast(err.message || "Gagal mendaftarkan usaha.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  // Submit Formulir Pos Darurat / Ambulance Desa
  document.getElementById("formDarurat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const nama = readFieldSafe(form, { names: ["nama"] });
      const kontak = readFieldSafe(form, { names: ["kontak"] });
      const jenis = readFieldSafe(form, { names: ["jenis"], fallback: "Ambulance Desa (Medis / Rujukan RS)" });
      const lokasi = readFieldSafe(form, { names: ["lokasi"] });
      const keterangan = readFieldSafe(form, { names: ["keterangan"] });

      if (!nama || !kontak || !lokasi || !keterangan) {
        showToast("Lengkapi seluruh kolom permintaan darurat.", "error");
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

      let savedOnline = false;
      if (state.firebaseReady && state.user) {
        try {
          await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), payload);
          savedOnline = true;
        } catch (err) {
          console.error("Gagal simpan log darurat online:", err);
          state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
          saveLocalStore();
          renderDarurat();
        }
      } else {
        state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        renderDarurat();
      }

      const target = getDaruratTargetContact();
      const waMsg = [
        `*PERMINTAAN DARURAT — SIDURU ${IDENTITAS_DESA.namaDesa}*`,
        `Jenis: ${jenis}`,
        `Pemohon: ${nama}`,
        `Kontak: ${kontak}`,
        `Lokasi: ${lokasi}`,
        `Kondisi: ${keterangan}`
      ].join("\n");

      form.reset();
      showToast(
        savedOnline
          ? "Permintaan tercatat di Pos Siaga online!"
          : "Permintaan dicatat lokal. Segera hubungi petugas via WA/Telepon.",
        savedOnline ? "success" : "info"
      );

      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-2xl">
            <i class="fa-solid fa-truck-medical"></i>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">Permintaan Darurat Tercatat!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Ketuk tombol di bawah untuk langsung mengirim detail darurat ke WhatsApp <strong>${escapeHtml(target.nama)}</strong>.
          </p>
          ${
            normalizeWA(target.wa).length >= 8
              ? `<a href="${makeWaUrl(target.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                    onclick="siduruApp.closeModal('modalDialog')"
                    class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
                   <i class="fa-brands fa-whatsapp text-base"></i> Kirim WhatsApp ke Petugas Sekarang
                 </a>`
              : `<a href="tel:112" class="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2">
                   <i class="fa-solid fa-phone-volume"></i> Panggil Layanan Darurat 112
                 </a>`
          }
          <button type="button" onclick="siduruApp.closeModal('modalDialog')"
                  class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
            Tutup
          </button>
        </div>`);
    } catch (err) {
      console.error("Gagal memproses form darurat:", err);
      showToast("Terjadi kesalahan saat mencatat permintaan darurat.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Tutup modal ketika area luar (backdrop) diklik
  ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDialog"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (e) => {
      if (e.target === el) closeModal(id);
    });
  });

  // Tutup modal / drawer dengan tombol Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDialog"].forEach(closeModal);
      toggleDrawer(false);
    }
  });

  // Redraw grafik D3.js secara responsif saat ukuran layar berubah
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const year = getSelectedTahunKeuangan();
      const items = Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : [];
      renderBarPendapatan(items.filter((x) => x.tipe === "Pendapatan"));
    }, 180);
  });
};

// -------------------------------------------------------------------------
// H. API PUBLIK window.siduruApp (Dipakai index.html & live-overrides.js)
// -------------------------------------------------------------------------
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  clearPhoto,
  clearPhotoPreview: clearPhoto, // Alias kompatibilitas
  openDetailBerita,
  renderStruktur,
  renderBerita,
  renderKeuangan,
  renderTabelKeuangan,
  exportKeuanganCSV,
  renderLayanan,
  renderDarurat,
  renderLaporan,
  renderLapak,
  renderAllSections,
  updateHeroStats,
  syncTahunSelect,

  retryConnection() {
    closeModal("modalDialog");
    initDataBackend();
  },

  setFilterStruktur(kat) {
    state.filterStruktur = kat;
    renderStruktur();
  },

  setFilterBerita(kat) {
    state.filterBerita = kat;
    renderBerita();
  },

  setFilterLaporanKategori(kat) {
    state.filterLaporanKategori = kat;
    renderLaporan();
  },

  setFilterLapak(jenis) {
    state.filterLapak = jenis;
    renderLapak();
  },

  selectLayanan(id) {
    state.activeLayananId = id;
    renderLayanan();
  },

  toggleChecklist(layananId, idx) {
    if (!state.checklistState[layananId]) state.checklistState[layananId] = {};
    state.checklistState[layananId][idx] = !state.checklistState[layananId][idx];
    saveJsonSafe(CHECKLIST_STORAGE_KEY, state.checklistState);
    renderLayanan();
  },

  resetChecklist(layananId) {
    delete state.checklistState[layananId];
    saveJsonSafe(CHECKLIST_STORAGE_KEY, state.checklistState);
    renderLayanan();
    showToast("Ceklis berkas direset.", "info");
  },

  previewImage(type, id) {
    const item =
      type === "laporan"
        ? getAllLaporan().find((x) => x.id === id)
        : type === "lapak"
          ? getAllLapak().find((x) => x.id === id)
          : getAllBerita().find((x) => x.id === id);
    if (!item || !isSafeImageSrc(item.foto)) return;
    const caption =
      type === "laporan" ? item.alamat : type === "lapak" ? item.namaUsaha : item.judul;
    showDialog(`
      <div class="space-y-3">
        <img src="${escapeHtml(item.foto)}" alt="${escapeHtml(caption)}" class="w-full max-h-[68vh] object-contain rounded-2xl bg-slate-100" />
        <p class="text-xs font-bold text-slate-800 text-center">${escapeHtml(caption)}</p>
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Tutup</button>
      </div>`);
  },

  async supportLaporan(id) {
    if (state.supportedIds.has(id)) return;
    try {
      if (state.firebaseReady && state.user) {
        await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
          dukungan: increment(1)
        });
      } else {
        const target = state.liveLaporan.find((x) => x.id === id);
        if (target) target.dukungan = (Number(target.dukungan) || 0) + 1;
        saveLocalStore();
        renderLaporan();
      }
      state.supportedIds.add(id);
      saveJsonSafe(SUPPORTED_STORAGE_KEY, Array.from(state.supportedIds));
      showToast("Terima kasih atas dukungan aspirasi warga!", "success");
    } catch (err) {
      console.error("Gagal mendukung laporan:", err);
      showToast("Gagal mengirim dukungan. Periksa koneksi internet.", "error");
    }
  },

  confirmDelete(type, id) {
    const label = type === "laporan" ? "Laporan Saya" : "Lapak Saya";
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-trash-can"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus ${label}?</h3>
        <p class="text-xs text-slate-500">Data ini akan dihapus secara permanen dari tampilan publik.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button type="button" onclick="siduruApp.executeDelete('${jsAttr(type)}', '${jsAttr(id)}')" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDelete(type, id) {
    closeModal("modalDialog");
    if (type !== "laporan" && type !== "lapak") return;
    try {
      if (state.firebaseReady && state.user) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS[type], id));
      } else {
        if (type === "laporan") {
          state.liveLaporan = state.liveLaporan.filter((x) => x.id !== id);
        } else {
          state.liveLapak = state.liveLapak.filter((x) => x.id !== id);
        }
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
        renderLapak();
      }
      showToast("Data berhasil dihapus.", "success");
    } catch (err) {
      console.error("Gagal menghapus data:", err);
      showToast("Gagal menghapus data. Pastikan Anda pemilik kiriman ini.", "error");
    }
  }
};

// -------------------------------------------------------------------------
// I. INISIALISASI APLIKASI
// -------------------------------------------------------------------------
const bootstrapApp = () => {
  try {
    applyIdentitasDesa();
  } catch (err) {
    console.error("SIDURU init identitas gagal:", err);
  }
  try {
    bindEvents();
  } catch (err) {
    console.error("SIDURU bindEvents gagal:", err);
  }
  try {
    renderAllSections();
  } catch (err) {
    console.error("SIDURU render awal gagal:", err);
  }
  try {
    navigate("beranda");
  } catch (err) {
    console.error("SIDURU navigasi awal gagal:", err);
  }
  initDataBackend();
};

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  bootstrapApp();
}