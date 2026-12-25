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
// B. KONSTANTA & UTILITAS
// -------------------------------------------------------------------------
const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";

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

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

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

const normalizeWA = (phone = "") => {
  let clean = String(phone).replace(/\D/g, "");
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
 * Kompresi gambar di browser sebelum pratinjau/unggah.
 * Jika forCloud = true (Cloudinary aktif), kualitas dipertahankan tajam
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
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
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

// -------------------------------------------------------------------------
// C. STATE & PENYIMPANAN
// -------------------------------------------------------------------------
const state = {
  currentPage: "beranda",
  firebaseReady: false,
  auth: null,
  db: null,
  user: null,
  userId: "warga-lokal",

  liveBerita: [],
  liveLaporan: [],
  liveLapak: [],
  liveDarurat: [],

  filterStruktur: "Semua",
  filterBerita: "Semua",
  filterLaporanKategori: "Semua",
  filterLapak: "Semua",
  activeLayananId: DATA_LAYANAN[0]?.id || "kk",
  checklistState: {},
  tempPhotos: { laporan: "", lapak: "" }
};

const getOrCreateLocalUid = () => {
  const key = "siduru_local_uid";
  let uid = localStorage.getItem(key);
  if (!uid) {
    uid = "warga-" + Math.random().toString(36).slice(2, 10);
    try {
      localStorage.setItem(key, uid);
    } catch {
      // Abaikan bila localStorage penuh
    }
  }
  return uid;
};

const loadLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    state.liveBerita = Array.isArray(data.liveBerita) ? data.liveBerita : [];
    state.liveLaporan = Array.isArray(data.liveLaporan) ? data.liveLaporan : [];
    state.liveLapak = Array.isArray(data.liveLapak) ? data.liveLapak : [];
    state.liveDarurat = Array.isArray(data.liveDarurat) ? data.liveDarurat : [];
  } catch {
    // Abaikan JSON rusak
  }
};

/**
 * Mencari elemen input form secara aman tanpa melempar error null
 * apabila ID elemen di index.html berbeda versi atau bersifat opsional.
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

/**
 * Membaca nilai teks dari elemen form dengan fallback aman.
 */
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
// C. STATE & PENYIMPANAN
// -------------------------------------------------------------------------
const state = {
  currentPage: "beranda",
  firebaseReady: false,
  auth: null,
  db: null,
  user: null,
  userId: "warga-lokal",
  deniedCollections: [],

  liveBerita: [],
 * Penting: Merge dengan isi localStorage yang ada agar tidak menghapus
 * override customStatistik / customKeuangan / customStruktur dari admin.html!
 */
const saveLocalStore = () => {
  try {
    let existing = {};
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) existing = JSON.parse(raw) || {};
    } catch {
      existing = {};
    }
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
  [...state.liveBerita, ...SEED_BERITA].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0)
  );

const getAllLaporan = () =>
  [...state.liveLaporan, ...SEED_LAPORAN].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

const getAllLapak = () =>
  [...state.liveLapak, ...SEED_LAPAK].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

const setConnectionBadge = (mode, text) => {
  const dot = document.getElementById("connDot");
  const txt = document.getElementById("connText");
  if (!dot || !txt) return;
  txt.textContent = text;
  if (mode === "online") {
    dot.className = "w-2 h-2 rounded-full bg-emerald-400";
  } else if (mode === "local") {
    dot.className = "w-2 h-2 rounded-full bg-amber-400";
  } else {
    dot.className = "w-2 h-2 rounded-full bg-red-400";
  }
};

// -------------------------------------------------------------------------
// D. IDENTITAS RESMI & KONEKSI FIREBASE
// -------------------------------------------------------------------------
const applyIdentitasDesa = () => {
  const id = IDENTITAS_DESA;
  const setText = (elId, val) => {
    const el = document.getElementById(elId);
    if (el && val !== undefined) el.textContent = val;
  };
  const setHref = (elId, val) => {
    const el = document.getElementById(elId);
    if (el && val) el.href = val;
  };

  setText("topAlamatText", id.alamatSingkat);
  setHref("topAlamatLink", id.googleMapsUrl);
  setText("topJamLayanan", id.jamLayananTopbar);

  setText("headerNamaDesa", id.namaPemdes);
  setText("headerAkronim", id.akronimPanjang);
  setHref("drawerMapsLink", id.googleMapsUrl);
  setText("drawerWilayahText", `${id.kecamatan}, ${id.kabupaten} ${id.kodePos}`);

  setText("heroBadgeWilayah", `Portal Digital Resmi • ${id.kecamatan}, ${id.kabupaten}`);
  setHref("heroMapsBtn", id.googleMapsUrl);

  setText("statPenduduk", id.statistik?.penduduk || "-");
  setText("statKK", id.statistik?.kk || "-");
  setText("statWilayah", id.statistik?.dusun || "-");
  setText("statRwRt", id.statistik?.rwRt || "-");

  setText("kantorAlamatText", id.alamatLengkap);
  setText("kantorJamText", id.jamLayananDetail);
  setText("kantorEmailText", id.emailResmi);
  setHref("kantorMapsBtn", id.googleMapsUrl);
  setText("petaCardTitle", `Kantor ${id.namaDesa}`);
  setText("petaCardSub", id.wilayahRingkas);
  setHref("petaCardLink", id.googleMapsUrl);

  setText("footerNamaDesa", id.namaDesa);
  setHref("footerMapsLink", id.googleMapsUrl);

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

  // Populate pilihan tahun APBDes awal
  syncTahunSelect();
  updateHeroStats();
};

const syncTahunSelect = () => {
  const sel = document.getElementById("selectTahunKeuangan");
  if (!sel) return;
  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  if (!years.length) return;
  const prev = sel.value;
  sel.innerHTML = years
    .map((y) => `<option value="${escapeHtml(y)}">Tahun Anggaran ${escapeHtml(y)}</option>`)
    .join("");
  sel.value = years.includes(prev) ? prev : years[0];
};

const updateHeroStats = () => {
  const elLap = document.getElementById("statTotalLaporan");
  const elUmkm = document.getElementById("statTotalLapak");
  if (elLap) elLap.textContent = String(getAllLaporan().length);
  if (elUmkm) elUmkm.textContent = String(getAllLapak().length);

  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  const latest = years[0] || String(new Date().getFullYear());
  const belanja = (DATA_KEUANGAN[latest] || []).filter((x) => x.tipe === "Belanja");
  const pagu = belanja.reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const real = belanja.reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;

  const badge = document.getElementById("heroBadgeTahun");
  const lbl = document.getElementById("heroLabelApbdes");
  const pEl = document.getElementById("heroPersenApbdes");
  const bar = document.getElementById("heroBarApbdes");
  if (badge) badge.textContent = `TH ${latest}`;
  if (lbl) lbl.textContent = `Realisasi APBDes ${latest}`;
  if (pEl) pEl.textContent = `${pct}%`;
  if (bar) bar.style.width = `${Math.min(100, pct)}%`;
};

const attachFirestoreListeners = () => {
  if (!state.db) return;
  state.deniedCollections = [];

  const onErr = (label) => (err) => {
    console.warn(`SIDURU listener (${label}):`, err?.code || err?.message);
    if (err?.code === "permission-denied") {
      if (!state.deniedCollections.includes(label)) {
        state.deniedCollections.push(label);
      }
      setConnectionBadge("error", "Cek Rules Firestore");
    }
  };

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
  );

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
  );

  onSnapshot(
    collection(state.db, FIRESTORE_COLLECTIONS.berita),
    (snap) => {
      const rows = [];
      snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
      rows.sort(
        (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0)
      );
      state.liveBerita = rows;
      renderHomePreview();
      renderBerita();
    },
    onErr("berita")
  );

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
  );
};

const initDataBackend = async () => {
  if (!isFirebaseConfigured()) {
    state.userId = getOrCreateLocalUid();
    loadLocalStore();
    const uidEl = document.getElementById("footerUserId");
    if (uidEl) uidEl.textContent = `${state.userId} (Lokal)`;
    setConnectionBadge("local", "Mode Demo Lokal");
    renderAllSections();
    return;
  }

  try {
    // Aman dari duplikasi instance bila live-overrides.js lebih dulu menginisialisasi
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(app);
    state.db = getFirestore(app);

    // Pertahankan sesi Admin jika pengguna sudah login di admin.html pada browser yang sama
    const currentUser = await new Promise((resolve) => {
      const unsub = onAuthStateChanged(state.auth, (u) => {
        unsub();
        resolve(u);
      });
    });

    if (currentUser) {
      state.user = currentUser;
    } else {
      const cred = await signInAnonymously(state.auth);
      state.user = cred.user;
    }

    state.userId = state.user.uid;
    state.firebaseReady = true;

    const uidEl = document.getElementById("footerUserId");
    if (uidEl) {
      uidEl.textContent = state.user.isAnonymous
        ? state.userId
        : `${state.userId} (Admin)`;
    }
    setConnectionBadge("online", "Online Real-Time");
    attachFirestoreListeners();
  } catch (err) {
    console.error("SIDURU init Firebase gagal:", err);
    state.userId = getOrCreateLocalUid();
    loadLocalStore();
    const uidEl = document.getElementById("footerUserId");
    if (uidEl) uidEl.textContent = `${state.userId} (Offline)`;
    setConnectionBadge("error", "Koneksi Terputus");

    const code = err?.code || "";
    if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
      showToast(
        "Aktifkan metode Login Anonymous di Firebase Console (Build -> Authentication).",
        "error"
      );
    } else {
      showToast("Gagal tersambung ke database online. Menggunakan data lokal.", "error");
    }
    renderAllSections();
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
      <button type="button" onclick="siduruApp.openDetailBerita('${escapeHtml(b.id)}')"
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
  // Filter buttons
  const fBox = document.getElementById("filterStruktur");
  if (fBox) {
    fBox.innerHTML = KATEGORI_STRUKTUR.map((k) => {
      const active = state.filterStruktur === k;
      return `
        <button type="button" onclick="siduruApp.setFilterStruktur('${escapeHtml(k)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-desa-800 text-white border-desa-800 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-desa-50"
                }">
          ${escapeHtml(k)}
        </button>`;
    }).join("");
  }

  // Bagan Pimpinan Inti
  const hBox = document.getElementById("orgHierarchyBox");
  if (hBox) {
    const bySlot = (slot) => DATA_STRUKTUR.find((m) => m.baganSlot === slot);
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
          ${renderStrukturAvatar(m, highlight ? "w-14 h-14 ring-2 ring-padi-400" : "w-11 h-11", highlight ? "text-base" : "text-xs")}
          <p class="font-extrabold text-xs mt-2 leading-tight">${escapeHtml(m.nama)}</p>
          <p class="text-[10px] mt-0.5 ${highlight ? "text-padi-400 font-bold" : "text-desa-700 font-semibold"}">${escapeHtml(m.jabatan)}</p>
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
                   ${stafs.map((s) => `<div class="flex flex-col items-center"><div class="org-line-v h-4 -mt-3 mb-1"></div>${miniCard(s, false)}</div>`).join("")}
                 </div>`
              : ""
          }
        </div>`;
    }
  }

  // Grid Kartu Direktori
  const grid = document.getElementById("gridStruktur");
  if (!grid) return;
  const q = (document.getElementById("searchStruktur")?.value || "").trim().toLowerCase();
  const list = DATA_STRUKTUR.filter((m) => {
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
        <button type="button" onclick="siduruApp.setFilterBerita('${escapeHtml(k)}')"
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
            <button type="button" onclick="siduruApp.openDetailBerita('${escapeHtml(b.id)}')"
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
      <button onclick="siduruApp.closeModal('modalDetailBerita')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center">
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
           class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2">
          <i class="fa-brands fa-whatsapp text-sm"></i> Bagikan ke WhatsApp
        </a>
        <button onclick="siduruApp.closeModal('modalDetailBerita')"
                class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold ml-auto">
          Tutup
        </button>
      </div>
    </div>`;
  openModal("modalDetailBerita");
};

const renderChartsKeuangan = (items) => {
  const donutBox = document.getElementById("chartDonutBelanja");
  const legendBox = document.getElementById("legendDonutBelanja");
  const barBox = document.getElementById("chartBarPendapatan");
  const tooltip = document.getElementById("d3Tooltip");
  if (!donutBox || !barBox || typeof window.d3 === "undefined") return;
  const d3 = window.d3;

  const showTip = (ev, html) => {
    if (!tooltip) return;
    tooltip.innerHTML = html;
    tooltip.style.opacity = "1";
    tooltip.style.left = `${Math.min(window.innerWidth - 200, ev.clientX + 12)}px`;
    tooltip.style.top = `${Math.max(12, ev.clientY - 40)}px`;
  };
  const hideTip = () => {
    if (tooltip) tooltip.style.opacity = "0";
  };

  // --- DONUT BELANJA PER BIDANG ---
  donutBox.innerHTML = "";
  const mapBelanja = new Map();
  items
    .filter((it) => it.tipe === "Belanja")
    .forEach((it) => {
      mapBelanja.set(it.bidang, (mapBelanja.get(it.bidang) || 0) + (Number(it.pagu) || 0));
    });
  const donutData = Array.from(mapBelanja.entries()).map(([label, value]) => ({ label, value }));
  const totalBelanja = donutData.reduce((s, d) => s + d.value, 0);

  if (!donutData.length || totalBelanja <= 0) {
    donutBox.innerHTML = `<p class="text-xs text-slate-400">Belum ada data belanja untuk ditampilkan.</p>`;
    if (legendBox) legendBox.innerHTML = "";
  } else {
    const size = 230;
    const radius = size / 2;
    const svg = d3
      .select(donutBox)
      .append("svg")
      .attr("viewBox", `0 0 ${size} ${size}`)
      .attr("class", "w-full max-w-[240px] h-auto")
      .append("g")
      .attr("transform", `translate(${radius},${radius})`);

    const pie = d3.pie().value((d) => d.value).sort(null);
    const arc = d3.arc().innerRadius(radius * 0.56).outerRadius(radius - 6);

    svg
      .selectAll("path")
      .data(pie(donutData))
      .enter()
      .append("path")
      .attr("d", arc)
      .attr("fill", (_, i) => DONUT_COLORS[i % DONUT_COLORS.length])
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 2.5)
      .style("cursor", "pointer")
      .on("mousemove", (ev, d) => {
        const pct = ((d.data.value / totalBelanja) * 100).toFixed(1);
        showTip(ev, `<strong>${escapeHtml(d.data.label)}</strong><br/>${formatRupiah(d.data.value)} (${pct}%)`);
      })
      .on("mouseleave", hideTip);

    svg
      .append("text")
      .attr("text-anchor", "middle")
      .attr("y", -6)
      .attr("class", "fill-slate-500 text-[10px] font-bold")
      .text("TOTAL BELANJA");
    svg
      .append("text")
      .attr("text-anchor", "middle")
      .attr("y", 14)
      .attr("class", "fill-slate-900 text-sm font-black")
      .text(formatRupiahSingkat(totalBelanja));

    if (legendBox) {
      legendBox.innerHTML = donutData
        .map((d, i) => {
          const pct = ((d.value / totalBelanja) * 100).toFixed(1);
          return `
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${DONUT_COLORS[i % DONUT_COLORS.length]}"></span>
                <span class="truncate text-slate-700 font-medium">${escapeHtml(d.label)}</span>
              </span>
              <span class="font-bold text-slate-900 shrink-0">${pct}%</span>
            </div>`;
        })
        .join("");
    }
  }

  // --- BAR CHART PAGU VS REALISASI PENDAPATAN ---
  barBox.innerHTML = "";
  const mapPend = new Map();
  items
    .filter((it) => it.tipe === "Pendapatan")
    .forEach((it) => {
      const prev = mapPend.get(it.bidang) || { pagu: 0, realisasi: 0 };
      prev.pagu += Number(it.pagu) || 0;
      prev.realisasi += Number(it.realisasi) || 0;
      mapPend.set(it.bidang, prev);
    });
  const barData = Array.from(mapPend.entries()).map(([label, v]) => ({
    label,
    short: label.length > 16 ? label.slice(0, 15) + "…" : label,
    pagu: v.pagu,
    realisasi: v.realisasi
  }));

  if (!barData.length) {
    barBox.innerHTML = `<p class="text-xs text-slate-400 py-12 text-center">Belum ada data pendapatan untuk ditampilkan.</p>`;
    return;
  }

  const width = Math.max(320, barBox.clientWidth || 520);
  const height = 270;
  const margin = { top: 20, right: 16, bottom: 56, left: 58 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3
    .select(barBox)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("class", "w-full h-auto")
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x0 = d3.scaleBand().domain(barData.map((d) => d.label)).range([0, innerW]).paddingInner(0.25);
  const x1 = d3.scaleBand().domain(["pagu", "realisasi"]).range([0, x0.bandwidth()]).padding(0.08);
  const maxVal = d3.max(barData, (d) => Math.max(d.pagu, d.realisasi)) || 1;
  const y = d3.scaleLinear().domain([0, maxVal * 1.12]).nice().range([innerH, 0]);

  svg
    .append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x0).tickFormat((lbl) => (lbl.length > 14 ? lbl.slice(0, 13) + "…" : lbl)))
    .selectAll("text")
    .attr("transform", "rotate(-18)")
    .style("text-anchor", "end")
    .attr("class", "text-[10px] fill-slate-600 font-medium");

  svg
    .append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${(v / 1e6).toFixed(0)}Jt`))
    .selectAll("text")
    .attr("class", "text-[10px] fill-slate-500");

  const groups = svg
    .selectAll("g.bar-group")
    .data(barData)
    .enter()
    .append("g")
    .attr("transform", (d) => `translate(${x0(d.label)},0)`);

  groups
    .append("rect")
    .attr("x", x1("pagu"))
    .attr("y", (d) => y(d.pagu))
    .attr("width", x1.bandwidth())
    .attr("height", (d) => innerH - y(d.pagu))
    .attr("rx", 4)
    .attr("fill", "#cbd5e1")
    .on("mousemove", (ev, d) => showTip(ev, `<strong>${escapeHtml(d.label)}</strong><br/>Pagu: ${formatRupiah(d.pagu)}`))
    .on("mouseleave", hideTip);

  groups
    .append("rect")
    .attr("x", x1("realisasi"))
    .attr("y", (d) => y(d.realisasi))
    .attr("width", x1.bandwidth())
    .attr("height", (d) => innerH - y(d.realisasi))
    .attr("rx", 4)
    .attr("fill", "#059669")
    .on("mousemove", (ev, d) => showTip(ev, `<strong>${escapeHtml(d.label)}</strong><br/>Realisasi: ${formatRupiah(d.realisasi)}`))
    .on("mouseleave", hideTip);
};

const renderTabelKeuangan = () => {
  const tbody = document.getElementById("tbodyKeuangan");
  const sel = document.getElementById("selectTahunKeuangan");
  if (!tbody || !sel) return;

  const year = sel.value;
  const tipe = document.getElementById("filterTipeKeuangan")?.value || "Semua";
  const q = (document.getElementById("searchKeuangan")?.value || "").trim().toLowerCase();
  const items = (DATA_KEUANGAN[year] || []).filter((it) => {
    const mT = tipe === "Semua" || it.tipe === tipe;
    const mQ =
      !q ||
      [it.kode, it.bidang, it.uraian, it.tipe].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mT && mQ;
  });

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-500">Tidak ada rincian anggaran yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = items
    .map((it) => {
      const pct = it.pagu > 0 ? Math.round((it.realisasi / it.pagu) * 100) : 0;
      const isPend = it.tipe === "Pendapatan";
      return `
        <tr class="hover:bg-slate-50/90 transition">
          <td class="py-3.5 px-4 font-mono text-xs font-bold text-slate-700">${escapeHtml(it.kode)}</td>
          <td class="py-3.5 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isPend ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
            }">${escapeHtml(it.tipe)}</span>
            <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(it.bidang)}</p>
          </td>
          <td class="py-3.5 px-4 text-xs font-medium text-slate-800">${escapeHtml(it.uraian)}</td>
          <td class="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-700">${formatRupiah(it.pagu)}</td>
          <td class="py-3.5 px-4 text-right font-mono text-xs font-bold text-desa-800">${formatRupiah(it.realisasi)}</td>
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-2">
              <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${pct >= 90 ? "bg-emerald-600" : pct >= 60 ? "bg-amber-500" : "bg-sky-500"} rounded-full" style="width:${Math.min(100, pct)}%"></div>
              </div>
              <span class="text-[11px] font-bold text-slate-800 w-9 text-right">${pct}%</span>
            </div>
          </td>
        </tr>`;
    })
    .join("");
};

const renderKeuangan = () => {
  syncTahunSelect();
  const sel = document.getElementById("selectTahunKeuangan");
  const kpi = document.getElementById("kpiKeuangan");
  if (!sel || !kpi) return;

  const year = sel.value;
  const items = DATA_KEUANGAN[year] || [];
  const pendPagu = items.filter((x) => x.tipe === "Pendapatan").reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const pendReal = items.filter((x) => x.tipe === "Pendapatan").reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPagu = items.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = items.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;
  const silpa = pendReal - belReal;

  kpi.innerHTML = `
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Total Pendapatan ${escapeHtml(year)}</p>
      <p class="text-xl font-black text-desa-900 mt-1">${formatRupiahSingkat(pendPagu)}</p>
      <p class="text-[11px] text-emerald-700 font-semibold mt-1">Realisasi: ${formatRupiah(pendReal)}</p>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Total Belanja ${escapeHtml(year)}</p>
      <p class="text-xl font-black text-amber-700 mt-1">${formatRupiahSingkat(belPagu)}</p>
      <p class="text-[11px] text-slate-600 font-semibold mt-1">Realisasi: ${formatRupiah(belReal)}</p>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Capaian Realisasi</p>
      <p class="text-2xl font-black text-emerald-700 mt-1">${belPct}%</p>
      <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
        <div class="h-full bg-emerald-600 rounded-full" style="width:${Math.min(100, belPct)}%"></div>
      </div>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Estimasi Sisa / SILPA</p>
      <p class="text-xl font-black ${silpa >= 0 ? "text-sky-700" : "text-red-600"} mt-1">${formatRupiahSingkat(silpa)}</p>
      <p class="text-[11px] text-slate-500 mt-1">${formatRupiah(silpa)}</p>
    </div>`;

  renderChartsKeuangan(items);
  renderTabelKeuangan();
  updateHeroStats();
};

const renderLayanan = () => {
  const listEl = document.getElementById("listLayananMenu");
  const detailEl = document.getElementById("detailLayananBox");
  if (!listEl || !detailEl) return;

  listEl.innerHTML = DATA_LAYANAN.map((ly) => {
    const active = state.activeLayananId === ly.id;
    return `
      <button type="button" onclick="siduruApp.selectLayanan('${escapeHtml(ly.id)}')"
              class="w-full text-left p-4 rounded-2xl border transition flex items-start gap-3 ${
                active
                  ? "bg-desa-900 text-white border-desa-900 shadow-lg"
                  : "bg-white text-slate-800 border-slate-200/80 hover:border-desa-400"
              }">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          active ? "bg-padi-500 text-desa-950" : "bg-desa-50 text-desa-700"
        }">
          <i class="fa-solid ${escapeHtml(ly.icon)}"></i>
        </div>
        <div class="min-w-0">
          <p class="font-extrabold text-sm leading-tight">${escapeHtml(ly.judul)}</p>
          <p class="text-[11px] mt-1 ${active ? "text-desa-200" : "text-slate-500"}">${escapeHtml(ly.sub)}</p>
        </div>
      </button>`;
  }).join("");

  const cur = DATA_LAYANAN.find((x) => x.id === state.activeLayananId) || DATA_LAYANAN[0];
  if (!cur) return;

  const checkedCount = cur.syarat.filter((_, i) => state.checklistState[`${cur.id}-${i}`]).length;
  const waMsg = `Assalamu'alaikum ${cur.petugas}, saya warga ${IDENTITAS_DESA.namaDesa} ingin bertanya mengenai alur pengurusan "${cur.judul}".`;

  detailEl.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold mb-2">
            <i class="fa-solid fa-tag"></i> Biaya: ${escapeHtml(cur.biaya)}
          </span>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900">${escapeHtml(cur.judul)}</h2>
          <p class="text-xs text-slate-500 mt-1"><i class="fa-regular fa-clock mr-1 text-desa-700"></i>Estimasi: ${escapeHtml(cur.estimasi)}</p>
        </div>
        <a href="${makeWaUrl(cur.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
           class="shrink-0 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm">
          <i class="fa-brands fa-whatsapp text-base"></i> Tanya Petugas
        </a>
      </div>

      <div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <h3 class="font-extrabold text-sm text-slate-900">1. Ceklis Persyaratan Berkas</h3>
          <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-desa-50 text-desa-800 border border-desa-200">${checkedCount}/${cur.syarat.length} siap</span>
        </div>
        <div class="space-y-2">
          ${cur.syarat
            .map((s, i) => {
              const key = `${cur.id}-${i}`;
              const checked = Boolean(state.checklistState[key]);
              return `
                <label class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  checked ? "bg-emerald-50/70 border-emerald-300" : "bg-slate-50 border-slate-200 hover:border-desa-300"
                }">
                  <input type="checkbox" ${checked ? "checked" : ""} onchange="siduruApp.toggleChecklist('${escapeHtml(key)}')"
                         class="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0" />
                  <span class="text-xs sm:text-sm ${checked ? "line-through text-emerald-900" : "text-slate-700"}">${escapeHtml(s)}</span>
                </label>`;
            })
            .join("")}
        </div>
      </div>

      <div>
        <h3 class="font-extrabold text-sm text-slate-900 mb-3">2. Tahapan Alur Pengurusan</h3>
        <ol class="space-y-3">
          ${cur.alur
            .map(
              (step, idx) => `
            <li class="flex items-start gap-3">
              <span class="w-7 h-7 rounded-full bg-desa-800 text-white text-xs font-black flex items-center justify-center shrink-0">${idx + 1}</span>
              <p class="text-xs sm:text-sm text-slate-700 pt-1">${escapeHtml(step)}</p>
            </li>`
            )
            .join("")}
        </ol>
      </div>

      <div class="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700">
        <strong>Penanggung Jawab Loket:</strong> ${escapeHtml(cur.petugas)}
      </div>
    </div>`;
};

const renderDarurat = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (grid) {
    grid.innerHTML = DATA_DARURAT.map((d) => {
      const waMsg = `DARURAT — Assalamu'alaikum ${d.pj}, saya warga ${IDENTITAS_DESA.namaDesa} membutuhkan bantuan: ${d.nama}.`;
      const telHref = `tel:${escapeHtml(String(d.nomor).replace(/\D/g, ""))}`;
      return `
        <article class="card-hover rounded-3xl p-5 border-2 ${escapeHtml(d.warna)} shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="w-11 h-11 rounded-2xl bg-white shadow-sm flex items-center justify-center text-lg text-red-600 shrink-0">
                <i class="fa-solid ${escapeHtml(d.icon)}"></i>
              </div>
              <span class="px-2.5 py-0.5 rounded-full bg-white text-slate-800 border border-slate-200 text-[10px] font-black">${escapeHtml(d.badge)}</span>
            </div>
            <div>
              <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(d.nama)}</h3>
              <p class="text-[11px] font-semibold text-slate-600">${escapeHtml(d.pj)}</p>
            </div>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(d.deskripsi)}</p>
            <p class="font-mono text-base font-black text-slate-900">${escapeHtml(d.tampilNomor)}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            ${
              d.isWA
                ? `<a href="${makeWaUrl(d.nomor, waMsg)}" target="_blank" rel="noopener noreferrer"
                      class="flex-1 py-2.5 px-3 rounded-xl ${escapeHtml(d.btnWarna)} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                     <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
                   </a>`
                : ""
            }
            <a href="${telHref}"
               class="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-phone"></i> Panggil
            </a>
            ${
              d.altTel
                ? `<a href="tel:${escapeHtml(d.altTel)}"
                      class="py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
                     Call ${escapeHtml(d.altTel)}
                   </a>`
                : ""
            }
          </div>
        </article>`;
    }).join("");
  }

  const logBox = document.getElementById("listLogDarurat");
  if (!logBox) return;
  if (!state.liveDarurat.length) {
    logBox.innerHTML = `<div class="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
      <i class="fa-solid fa-shield-heart text-2xl text-emerald-500 mb-2"></i>
      <p class="font-bold text-slate-700">Situasi aman, belum ada permintaan darurat aktif.</p>
    </div>`;
    return;
  }

  logBox.innerHTML = state.liveDarurat
    .map((d) => {
      const st = d.status || "Menunggu Respon";
      const stCls =
        st === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800"
          : st === "Armada Berangkat"
            ? "bg-amber-100 text-amber-800"
            : "bg-red-100 text-red-700";
      return `
        <div class="rounded-2xl p-4 bg-red-50/60 border border-red-200 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">${escapeHtml(d.jenis)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${stCls}">${escapeHtml(st)}</span>
            </div>
            <span class="text-[10px] text-slate-500">${formatTanggal(d.createdAt)}</span>
          </div>
          <p class="text-sm font-bold text-slate-900">${escapeHtml(d.nama)} — <span class="font-normal text-slate-700">${escapeHtml(d.lokasi)}</span></p>
          <p class="text-xs text-slate-600">${escapeHtml(d.keterangan)}</p>
          ${
            d.catatanAdmin
              ? `<p class="text-[11px] font-semibold text-desa-800 bg-white/80 rounded-lg px-2.5 py-1.5 border border-red-100"><i class="fa-solid fa-reply mr-1"></i>${escapeHtml(d.catatanAdmin)}</p>`
              : ""
          }
        </div>`;
    })
    .join("");
};

const renderLaporan = () => {
  const fBox = document.getElementById("filterLaporanKategori");
  if (fBox) {
    fBox.innerHTML = KATEGORI_LAPORAN.map((k) => {
      const active = state.filterLaporanKategori === k;
      return `
        <button type="button" onclick="siduruApp.setFilterLaporanKategori('${escapeHtml(k)}')"
                class="px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                  active
                    ? "bg-orange-600 text-white border-orange-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50"
                }">
          ${escapeHtml(k)}
        </button>`;
    }).join("");
  }

  const grid = document.getElementById("gridLaporan");
  if (!grid) return;
  const st = document.getElementById("filterLaporanStatus")?.value || "Semua";
  const list = getAllLaporan().filter((l) => {
    const mK = state.filterLaporanKategori === "Semua" || l.kategori === state.filterLaporanKategori;
    const mS = st === "Semua" || l.status === st;
    return mK && mS;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada laporan warga pada filter ini.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((l) => {
      const stCls =
        l.status === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
          : l.status === "Sedang Diproses"
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : "bg-slate-100 text-slate-700 border-slate-200";
      const hasFoto = isSafeImageSrc(l.foto);
      const isOwner = Boolean(l.isLive && l.authorUid && l.authorUid === state.userId);

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            ${
              hasFoto
                ? `<div class="relative h-48 bg-slate-100 overflow-hidden cursor-pointer" onclick="siduruApp.previewLaporanImage('${escapeHtml(l.id)}')">
                     <img src="${escapeHtml(l.foto)}" alt="Foto laporan warga" class="w-full h-full object-cover hover:scale-105 transition duration-300" />
                     <span class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-semibold"><i class="fa-solid fa-magnifying-glass-plus mr-1"></i>Perbesar</span>
                   </div>`
                : `<div class="h-24 bg-gradient-to-br from-orange-50 to-amber-50 border-b border-orange-100 flex items-center justify-center text-orange-300">
                     <i class="fa-solid fa-bullhorn text-3xl"></i>
                   </div>`
            }
            <div class="p-5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${stCls}">${escapeHtml(l.status)}</span>
                <span class="text-[10px] text-slate-400">${formatTanggal(l.createdAt)}</span>
              </div>
              <span class="inline-block text-[11px] font-extrabold text-orange-700">${escapeHtml(l.kategori)}</span>
              <p class="text-xs sm:text-sm font-extrabold text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}</p>
              <p class="text-xs text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(l.keterangan)}</p>
              <p class="text-[11px] font-semibold text-slate-500 pt-1">
                <i class="fa-solid fa-user mr-1"></i> Pelapor: ${escapeHtml(l.pelapor)}
              </p>
              ${
                l.tanggapanAdmin
                  ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-3 text-xs text-desa-950 mt-2">
                       <p class="text-[10px] font-extrabold uppercase tracking-wider text-desa-700 mb-0.5"><i class="fa-solid fa-reply mr-1"></i>Tanggapan Resmi Desa</p>
                       <p class="whitespace-pre-line">${escapeHtml(l.tanggapanAdmin)}</p>
                     </div>`
                  : ""
              }
            </div>
          </div>

          <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
            <button type="button" onclick="siduruApp.supportLaporan('${escapeHtml(l.id)}', ${Boolean(l.isLive)})"
                    class="px-3 py-1.5 rounded-xl bg-white hover:bg-orange-50 border border-slate-200 text-slate-700 hover:text-orange-700 text-xs font-bold inline-flex items-center gap-1.5 transition">
              <i class="fa-solid fa-thumbs-up"></i> Dukung (${Number(l.dukungan || 0)})
            </button>
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('laporan', '${escapeHtml(l.id)}')"
                           class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center" title="Hapus laporan saya">
                     <i class="fa-solid fa-trash-can text-xs"></i>
                   </button>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderLapak = () => {
  const fBox = document.getElementById("filterLapak");
  if (fBox) {
    fBox.innerHTML = JENIS_LAPAK.map((k) => {
      const active = state.filterLapak === k;
      return `
        <button type="button" onclick="siduruApp.setFilterLapak('${escapeHtml(k)}')"
                class="px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? "bg-teal-700 text-white border-teal-700 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-teal-50"
                }">
          ${escapeHtml(k)}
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
      [u.namaUsaha, u.pemilik, u.alamat, u.deskripsi, u.jenis].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mJ && mQ;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada usaha atau jasa warga pada kategori ini.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((u) => {
      const hasFoto = isSafeImageSrc(u.foto);
      const isOwner = Boolean(u.isLive && u.authorUid && u.authorUid === state.userId);
      const waMsg = `Assalamu'alaikum ${u.pemilik}, saya melihat lapak "${u.namaUsaha}" di SIDURU ${IDENTITAS_DESA.namaDesa}. Apakah masih tersedia?`;

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            <div class="relative h-44 bg-gradient-to-br from-teal-700 to-desa-800 flex items-center justify-center overflow-hidden text-white">
              ${
                hasFoto
                  ? `<img src="${escapeHtml(u.foto)}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover" />`
                  : `<i class="fa-solid fa-store text-5xl opacity-35"></i>`
              }
              <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-desa-900 text-[10px] font-bold shadow-sm">${escapeHtml(u.jenis)}</span>
                ${
                  u.verified
                    ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow-sm"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>'
                    : ""
                }
              </div>
              ${u.harga ? `<span class="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/70 text-amber-300 text-[11px] font-extrabold">${escapeHtml(u.harga)}</span>` : ""}
            </div>
            <div class="p-5 space-y-2">
              <h3 class="font-extrabold text-base text-slate-900 line-clamp-1">${escapeHtml(u.namaUsaha)}</h3>
              <p class="text-xs font-semibold text-teal-700"><i class="fa-solid fa-user-tag mr-1"></i>${escapeHtml(u.pemilik)}</p>
              <p class="text-[11px] text-slate-500"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtml(u.alamat)}</p>
              <p class="text-xs text-slate-600 leading-relaxed line-clamp-3">${escapeHtml(u.deskripsi)}</p>
            </div>
          </div>

          <div class="p-4 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
            <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Hubungi Penjual
            </a>
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('lapak', '${escapeHtml(u.id)}')"
                           class="w-10 h-10 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0" title="Hapus lapak saya">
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
// F. NAVIGASI, MODAL, & AKSI PENGGUNA
// -------------------------------------------------------------------------
const navigate = (page = "beranda") => {
  const validPages = ["beranda", "struktur", "berita", "keuangan", "layanan", "darurat", "laporan", "lapak"];
  const target = validPages.includes(page) ? page : "beranda";
  state.currentPage = target;

  document.querySelectorAll(".page-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`page-${target}`)?.classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const active = btn.dataset.page === target;
    btn.classList.toggle("bg-desa-800", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("shadow-sm", active);
    btn.classList.toggle("text-slate-700", !active);
    btn.classList.toggle("hover:bg-desa-50", !active);
  });

  document.querySelectorAll(".m-nav-btn").forEach((btn) => {
    const active = btn.dataset.page === target;
    btn.classList.toggle("bg-desa-50", active);
    btn.classList.toggle("text-desa-900", active);
    btn.classList.toggle("font-bold", active);
    btn.classList.toggle("text-slate-700", !active);
  });

  document.querySelectorAll(".bottom-nav-btn").forEach((btn) => {
    const active = btn.dataset.page === target;
    btn.classList.toggle("text-desa-800", active);
    btn.classList.toggle("font-extrabold", active);
    btn.classList.toggle("text-slate-500", !active);
  });

  toggleDrawer(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (target === "keuangan") {
    // Render ulang grafik agar lebar SVG pas saat tab menjadi terlihat
    requestAnimationFrame(() => renderKeuangan());
  }
};

const toggleDrawer = (open) => {
  const drawer = document.getElementById("mobileDrawer");
  const overlay = document.getElementById("mobileDrawerOverlay");
  if (!drawer || !overlay) return;
  if (open) {
    drawer.classList.remove("translate-x-full");
    overlay.classList.remove("hidden");
  } else {
    drawer.classList.add("translate-x-full");
    overlay.classList.add("hidden");
  }
};

const openModal = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("hidden");
  el.classList.add("flex");
  document.body.style.overflow = "hidden";
};

const closeModal = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("hidden");
  el.classList.remove("flex");
  document.body.style.overflow = "";
};

const showDialog = (html) => {
  const box = document.getElementById("modalDialogContent");
  if (!box) return;
  box.innerHTML = html;
  openModal("modalDialog");
};

const clearPhotoPreview = (kind) => {
  state.tempPhotos[kind] = "";
  const cap = kind.charAt(0).toUpperCase() + kind.slice(1);
  const inp = document.getElementById(`inputFoto${cap}`);
  const img = document.getElementById(`previewFoto${cap}Img`);
  const box = document.getElementById(`previewFoto${cap}Box`);
  const btn = document.getElementById(`btnClearFoto${cap}`);
  if (inp) inp.value = "";
  img?.classList.add("hidden");
  box?.classList.remove("hidden");
  btn?.classList.add("hidden");
};

const bindEvents = () => {
  // Tombol info status koneksi online / lokal
  document.getElementById("btnConnectionInfo")?.addEventListener("click", () => {
    const isOnline = state.firebaseReady;
    const hasDenied = state.deniedCollections.length > 0;
    const cloudActive = isOnline && isCloudinaryConfigured();
    const deniedList = escapeHtml(state.deniedCollections.join(", "));
    showDialog(`
      <div class="text-center space-y-2.5">
        <div class="w-12 h-12 mx-auto rounded-2xl ${hasDenied ? "bg-red-100 text-red-700" : isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"} flex items-center justify-center text-xl">
          <i class="fa-solid ${hasDenied ? "fa-shield-halved" : isOnline ? "fa-wifi" : "fa-hard-drive"}"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">
          ${hasDenied ? "Akses Firestore Ditolak (Cek Rules)" : isOnline ? "Terhubung Online Real-Time" : "Mode Demo Lokal"}
        </h3>
        <p class="text-xs text-slate-600 leading-relaxed">
          ${
            hasDenied
              ? `Firestore menolak akses pada koleksi: <strong>${deniedList}</strong>. Pasang dan <strong>Publish</strong> aturan di berkas <code>firestore.rules</code> pada Firebase Console.`
              : cloudActive
                ? "Portal terhubung ke database <strong>Firebase Firestore</strong> dan penyimpanan foto <strong>Cloudinary CDN</strong>. Setiap laporan, lapak UMKM, &amp; berita langsung tampil untuk seluruh warga."
                : isOnline
                  ? "Portal terhubung ke database online <strong>Firebase Firestore</strong>. Setiap laporan, lapak UMKM, berita, &amp; pengumuman langsung tampil untuk seluruh warga."
                  : "Saat ini data disimpan di memori browser perangkat ini saja. Aktifkan <code>ENABLE_FIREBASE = true</code> di <code>js/firebase-config.js</code> untuk online penuh."
          }
        </p>
        <p class="text-[11px] font-mono text-slate-500 bg-slate-100 rounded-xl py-2 px-3 break-all">ID Sesi: ${escapeHtml(state.userId)}</p>
        <button onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Mengerti</button>
      </div>`);
  });

  // Upload & pratinjau foto Laporan / Lapak
  ["laporan", "lapak"].forEach((kind) => {
    const cap = kind.charAt(0).toUpperCase() + kind.slice(1);
    document.getElementById(`inputFoto${cap}`)?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const useCloud = state.firebaseReady && isCloudinaryConfigured();
        showToast("Memproses foto...", "info");
        const dataUrl = await compressImageFile(
          file,
          useCloud ? 1280 : 720,
          useCloud ? 0.82 : 0.65,
          useCloud
        );
        state.tempPhotos[kind] = dataUrl;
        const img = document.getElementById(`previewFoto${cap}Img`);
        if (img) {
          img.src = dataUrl;
          img.classList.remove("hidden");
        }
        document.getElementById(`previewFoto${cap}Box`)?.classList.add("hidden");
        document.getElementById(`btnClearFoto${cap}`)?.classList.remove("hidden");
        showToast(
          useCloud ? "Foto siap diunggah ke Cloudinary saat dikirim." : "Foto siap dilampirkan.",
          "success"
        );
      } catch (err) {
        showToast(err.message || "Gagal memproses foto.", "error");
      }
    });
  });

  // Form Permintaan Darurat -> Simpan ke DB + tawarkan WA langsung ke Posko
  document.getElementById("formDarurat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnSubmitDarurat");
    if (btn) btn.disabled = true;

    const payload = {
      nama: document.getElementById("darNama").value.trim(),
      kontak: document.getElementById("darKontak").value.trim(),
      jenis: document.getElementById("darJenis").value,
      lokasi: document.getElementById("darLokasi").value.trim(),
      keterangan: document.getElementById("darKeterangan").value.trim(),
      status: "Menunggu Respon",
      catatanAdmin: "",
      authorUid: state.userId,
      createdAt: Date.now()
    };

    try {
      if (state.firebaseReady && state.db) {
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), payload);
      } else {
        state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        renderDarurat();
      }

      document.getElementById("formDarurat").reset();
      const waMsg = `DARURAT ${payload.jenis.toUpperCase()}!\nNama: ${payload.nama}\nKontak: ${payload.kontak}\nLokasi: ${payload.lokasi}\nKondisi: ${payload.keterangan}`;
      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-xl">
            <i class="fa-solid fa-check-double"></i>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">Permintaan Darurat Tercatat!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">Laporan Anda telah masuk ke dasbor Admin Pos Siaga. Untuk respon lebih cepat, teruskan juga pesan ini ke WhatsApp Posko Siaga:</p>
          <a href="${makeWaUrl(KONTAK_TUJUAN_FORM_DARURAT, waMsg)}" target="_blank" rel="noopener noreferrer"
             class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2">
            <i class="fa-brands fa-whatsapp text-base"></i> Kirim Sekarang ke WA Posko
          </a>
          <button onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Tutup</button>
        </div>`);
    } catch (err) {
      console.error(err);
      showToast("Gagal mengirim permintaan darurat.", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Form Laporan Warga (+ Upload Foto ke Cloudinary jika online)
  document.getElementById("formLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const btn = document.getElementById("btnSubmitLaporan");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      // 1. Baca seluruh field form secara aman SEBELUM mengunggah foto ke Cloudinary
      const pelapor =
        readFieldSafe(formEl, {
          ids: ["lapPelapor", "lapNama", "inputPelapor", "laporanPelapor", "laporanNama"],
          names: ["pelapor", "nama", "namaPelapor"],
          selector: 'input[type="text"], input:not([type])',
          keywords: ["pelapor", "nama"],
          fallback: "Warga"
        }) || "Warga";

      const kategori =
        readFieldSafe(formEl, {
          ids: ["lapKategori", "inputKategori", "laporanKategori"],
          names: ["kategori"],
          selector: "select",
          keywords: ["kategori"],
          anySelector: "select",
          fallback: "Aspirasi Lainnya"
        }) || "Aspirasi Lainnya";

      const alamat = readFieldSafe(formEl, {
        ids: ["lapAlamat", "lapLokasi", "inputAlamat", "laporanAlamat", "laporanLokasi"],
        names: ["alamat", "lokasi"],
        selector: 'input[type="text"], input:not([type])',
        keywords: ["alamat", "lokasi", "dusun", "rt", "rw", "jalan"],
        fallback: ""
      });

      const keterangan = readFieldSafe(formEl, {
        ids: ["lapKeterangan", "lapDetail", "lapIsi", "inputKeterangan", "laporanKeterangan"],
        names: ["keterangan", "detail", "isi", "deskripsi"],
        selector: "textarea",
        keywords: ["keterangan", "detail", "masalah", "isi", "laporan"],
        anySelector: "textarea",
        fallback: ""
      });

      if (!alamat || !keterangan) {
        throw new Error("Mohon lengkapi Alamat / Lokasi dan Keterangan masalah terlebih dahulu.");
      }

      // 2. Unggah foto bukti ke Cloudinary jika tersedia
      let fotoUrl = state.tempPhotos.laporan || "";
      if (fotoUrl.startsWith("data:image/") && state.firebaseReady && isCloudinaryConfigured()) {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah foto...';
        showToast("Mengunggah foto laporan...", "info");
        fotoUrl = await uploadImageToCloudinary(fotoUrl, "laporan");
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengirim laporan...';

      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        foto: fotoUrl,
        status: "Menunggu Verifikasi",
        tanggapanAdmin: "",
        dukungan: 0,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      // 3. Pastikan sesi auth aktif saat menulis ke Firestore
      if (state.firebaseReady && state.db) {
        if (state.auth && !state.auth.currentUser) {
          const cred = await signInAnonymously(state.auth);
          state.user = cred.user;
          state.userId = cred.user.uid;
        }
        payload.authorUid = state.user?.uid || state.userId;
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
      } else {
        state.liveLaporan.unshift({ id: "loc-l-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
      }
      formEl?.reset?.();
      clearPhotoPreview("laporan");
      closeModal("modalLaporan");
      showToast("Laporan warga berhasil dikirim! Terima kasih atas partisipasinya.", "success");
    } catch (err) {
      console.error(err);
      if (err?.code === "permission-denied") {
        showToast("Izin Firestore ditolak. Perbarui & Publish Security Rules di Firebase Console.", "error");
      } else {
        showToast(err.message || "Gagal mengirim laporan warga.", "error");
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  // Form Lapak Warga UMKM (+ Upload Foto ke Cloudinary jika online)
  document.getElementById("formLapak")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnSubmitLapak");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      let fotoUrl = state.tempPhotos.lapak || "";
      if (fotoUrl.startsWith("data:image/") && state.firebaseReady && isCloudinaryConfigured()) {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengunggah foto...';
        showToast("Mengunggah foto produk/usaha...", "info");
        fotoUrl = await uploadImageToCloudinary(fotoUrl, "lapak");
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menyimpan lapak...';

      const payload = {
        namaUsaha: document.getElementById("lapakNama").value.trim(),
        jenis: document.getElementById("lapakJenis").value,
        pemilik: document.getElementById("lapakPemilik").value.trim(),
        whatsapp: document.getElementById("lapakWA").value.trim(),
        harga: document.getElementById("lapakHarga").value.trim(),
        alamat: document.getElementById("lapakAlamat").value.trim(),
        deskripsi: document.getElementById("lapakDeskripsi").value.trim(),
        foto: fotoUrl,
        verified: false,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      if (state.firebaseReady && state.db) {
        await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), payload);
      } else {
        state.liveLapak.unshift({ id: "loc-u-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderLapak();
      }
      document.getElementById("formLapak").reset();
      clearPhotoPreview("lapak");
      closeModal("modalLapak");
      showToast("Lapak UMKM berhasil ditayangkan di direktori warga!", "success");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Gagal mendaftarkan lapak usaha.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  // Render ulang grafik saat ukuran layar berubah
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderKeuangan(), 200);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDialog"].forEach(closeModal);
      toggleDrawer(false);
    }
  });
};

// -------------------------------------------------------------------------
// G. API PUBLIK window.siduruApp (Dipanggil oleh index.html & live-overrides.js)
// -------------------------------------------------------------------------
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  clearPhotoPreview,
  openDetailBerita,
  renderStruktur,
  renderBerita,
  renderKeuangan,
  renderTabelKeuangan,
  renderLaporan,
  renderLapak,
  renderAllSections,
  updateHeroStats,
  syncTahunSelect,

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

  toggleChecklist(key) {
    state.checklistState[key] = !state.checklistState[key];
    renderLayanan();
  },

  previewLaporanImage(id) {
    const l = getAllLaporan().find((x) => x.id === id);
    if (!l || !isSafeImageSrc(l.foto)) return;
    showDialog(`
      <div class="space-y-3">
        <img src="${escapeHtml(l.foto)}" alt="Foto bukti laporan" class="w-full max-h-[65vh] object-contain rounded-2xl bg-slate-100" />
        <div>
          <p class="text-xs font-extrabold text-slate-900">${escapeHtml(l.kategori)} — ${escapeHtml(l.alamat)}</p>
          <p class="text-[11px] text-slate-500">Pelapor: ${escapeHtml(l.pelapor)}</p>
        </div>
        <button onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">Tutup</button>
      </div>`);
  },

  async supportLaporan(id, isLive) {
    if (!isLive) {
      showToast("Laporan contoh hanya untuk pratinjau.", "info");
      return;
    }
    const supportedKey = "siduru_supported_ids";
    let supported = [];
    try {
      supported = JSON.parse(localStorage.getItem(supportedKey) || "[]");
    } catch {
      supported = [];
    }
    if (supported.includes(id)) {
      showToast("Anda sudah memberikan dukungan untuk laporan ini.", "info");
      return;
    }

    try {
      if (state.firebaseReady && state.db) {
        await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
          dukungan: increment(1)
        });
      } else {
        const item = state.liveLaporan.find((x) => x.id === id);
        if (item) item.dukungan = (Number(item.dukungan) || 0) + 1;
        saveLocalStore();
        renderLaporan();
      }
      supported.push(id);
      try {
        localStorage.setItem(supportedKey, JSON.stringify(supported));
      } catch {
        // Abaikan jika penyimpanan penuh
      }
      showToast("Dukungan Anda tercatat! Terima kasih.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal mengirim dukungan laporan.", "error");
    }
  },

  confirmDelete(type, id) {
    const label = type === "lapak" ? "Lapak UMKM" : "Laporan";
    showDialog(`
      <div class="text-center space-y-2.5">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-trash-can"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus ${label} Ini?</h3>
        <p class="text-xs text-slate-500">Data yang sudah dihapus tidak dapat dikembalikan.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruApp.closeModal('modalDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruApp.executeDelete('${escapeHtml(type)}', '${escapeHtml(id)}')" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDelete(type, id) {
    closeModal("modalDialog");
    try {
      if (state.firebaseReady && state.db) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS[type], id));
      } else {
        const key = type === "lapak" ? "liveLapak" : "liveLaporan";
        state[key] = state[key].filter((x) => x.id !== id);
        saveLocalStore();
        renderAllSections();
      }
      showToast("Data berhasil dihapus.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menghapus data.", "error");
    }
  },

  exportKeuanganCSV() {
    const sel = document.getElementById("selectTahunKeuangan");
    const year = sel?.value || Object.keys(DATA_KEUANGAN)[0] || "2026";
    const items = DATA_KEUANGAN[year] || [];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const lines = [
      ["Tahun", "Kode Rek", "Jenis", "Bidang", "Uraian", "Pagu (Rp)", "Realisasi (Rp)", "Capaian (%)"].map(esc).join(",")
    ];
    items.forEach((it) => {
      const pct = it.pagu > 0 ? Math.round((it.realisasi / it.pagu) * 100) : 0;
      lines.push([year, it.kode, it.tipe, it.bidang, it.uraian, it.pagu, it.realisasi, `${pct}%`].map(esc).join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `APBDes-${IDENTITAS_DESA.namaDesa.replace(/\s+/g, "-")}-${year}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Data APBDes ${year} (CSV) berhasil diunduh.`, "success");
  }
};

window.addEventListener("DOMContentLoaded", () => {
  applyIdentitasDesa();
  bindEvents();
  renderAllSections();
  navigate("beranda");
  initDataBackend();
});