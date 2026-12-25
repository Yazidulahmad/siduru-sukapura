/**
 * =========================================================================
 * BERKAS: js/admin.js
 * FUNGSI: Mengelola autentikasi Admin Desa (Firebase Email/Password atau
 *         Mode Demo Lokal), verifikasi & tanggapan laporan warga,
 *         verifikasi UMKM Lapak Warga, CRUD berita + upload foto Cloudinary
 *         + pin, tindak lanjut pos darurat, edit Struktur Organisasi
 *         (+ upload foto Cloudinary), edit Data Keuangan (APBDes),
 *         edit Statistik Desa, ekspor CSV, dan backup JSON.
 * =========================================================================
 */

import {
  IDENTITAS_DESA,
  DATA_KEUANGAN,
  DATA_STRUKTUR,
  SEED_BERITA,
  SEED_LAPORAN,
  SEED_LAPAK
} from "./data.js";

import {
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  ADMIN_CONFIG,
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
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// A. SVG FALLBACK LOGO RESMI
// -------------------------------------------------------------------------
const FALLBACK_KEMENDES_SVG = `
  <svg viewBox="0 0 100 100" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-label="Kemendes PDT">
    <circle cx="50" cy="50" r="46" fill="#047857" stroke="#f59e0b" stroke-width="4"/>
    <path d="M50 20 L74 42 H67 V66 H33 V42 H26 Z" fill="#f59e0b"/>
    <text x="50" y="88" font-size="8.5" font-weight="800" fill="#fef3c7" text-anchor="middle">KEMENDES</text>
  </svg>`;

const FALLBACK_KARAWANG_SVG = `
  <svg viewBox="0 0 100 120" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-label="Karawang">
    <path d="M50 4 L92 18 V62 C92 92 68 108 50 116 C32 108 8 92 8 62 V18 Z" fill="#065f46" stroke="#f59e0b" stroke-width="5"/>
    <rect x="20" y="84" width="60" height="16" rx="4" fill="#f59e0b"/>
    <text x="50" y="95" font-size="8.5" font-weight="900" fill="#022c22" text-anchor="middle">KARAWANG</text>
  </svg>`;

// -------------------------------------------------------------------------
// B. UTILITAS UMUM
// -------------------------------------------------------------------------
const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";
const DEMO_SESSION_KEY = "siduru_demo_admin_session";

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

const cloneData = (obj) => JSON.parse(JSON.stringify(obj));

const DEFAULT_BIDANG_PENDAPATAN = [
  "Pendapatan Asli Desa",
  "Dana Desa (DD)",
  "Alokasi Dana Desa (ADD)",
  "Bagi Hasil Pajak",
  "Bantuan Keuangan Provinsi",
  "Bantuan Keuangan Kabupaten",
  "Pendapatan Lain-lain"
];

const DEFAULT_BIDANG_BELANJA = [
  "Penyelenggaraan Pemerintahan",
  "Pembangunan Desa",
  "Pembinaan Kemasyarakatan",
  "Pemberdayaan Masyarakat",
  "Penanggulangan Bencana/Darurat"
];

const BAGAN_SLOTS = [
  { key: "kades", label: "Puncak (Kades)" },
  { key: "sekdes", label: "Sekretaris Desa" },
  { key: "staf1", label: "Kasi/Kaur 1" },
  { key: "staf2", label: "Kasi/Kaur 2" },
  { key: "staf3", label: "Kasi/Kaur 3" },
  { key: "staf4", label: "Kasi/Kaur 4" }
];

const VALID_KATEGORI_STRUKTUR = [
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];

const AVATAR_COLOR_PRESETS = [
  { label: "Hijau Desa", colors: ["#064e3b", "#047857"] },
  { label: "Zamrud", colors: ["#047857", "#10b981"] },
  { label: "Teal", colors: ["#0f766e", "#0d9488"] },
  { label: "Emas", colors: ["#b45309", "#d97706"] },
  { label: "Biru", colors: ["#0369a1", "#0284c7"] },
  { label: "Indigo", colors: ["#4338ca", "#6366f1"] },
  { label: "Posyandu", colors: ["#be185d", "#ec4899"] },
  { label: "Slate", colors: ["#334155", "#475569"] }
];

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

const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;

const downloadFile = (filename, content, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Tunda pencabutan blob URL agar browser seluler sempat memulai unduhan
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Helper aman agar tidak crash bila ada elemen opsional yang tidak ditemukan
const setElText = (id, val) => {
  const el = document.getElementById(id);
  if (el && val !== undefined && val !== null) el.textContent = String(val);
};

/**
 * Kompresi gambar di sisi browser sebelum pratinjau/unggah.
 * Jika forCloud = true (Cloudinary aktif), resolusi & kualitas dipertahankan
 * lebih tajam karena file disimpan di CDN Cloudinary, bukan di dalam dokumen Firestore.
 */
const compressImageFile = (file, maxWidth = 720, quality = 0.65, forCloud = false) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("File harus berupa gambar (JPG/PNG/WEBP)."));
    }
    if (file.size > 12 * 1024 * 1024) {
      return reject(new Error("Ukuran berkas gambar maksimal 12 MB."));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Gambar tidak valid."));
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
            return reject(new Error("Ukuran foto terlalu besar. Pilih gambar lebih kecil."));
          }
        }
        resolve(dataUrl);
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
  el.innerHTML = `<i class="fa-solid ${icon[type] || icon.info} mt-0.5"></i><span>${escapeHtml(msg)}</span>`;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.remove("translate-x-4", "opacity-0"));
  setTimeout(() => {
    el.classList.add("opacity-0", "translate-x-4");
    setTimeout(() => el.remove(), 300);
  }, 3600);
};

const setLoginError = (msg = "") => {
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

const mapAuthError = (err) => {
  const code = err?.code || "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email atau kata sandi admin salah. Periksa kembali akun di Firebase Console.";
  }
  if (code === "auth/too-many-requests") {
    return "Terlalu banyak percobaan login gagal. Tunggu beberapa saat lalu coba lagi.";
  }
  if (code === "auth/invalid-email") {
    return "Format alamat email tidak valid.";
  }
  if (code === "auth/network-request-failed") {
    return "Koneksi internet bermasalah. Tidak dapat menghubungi server autentikasi.";
  }
  return err?.message || "Gagal masuk. Silakan coba lagi.";
};

const applyIdentitas = () => {
  document.title = `Panel Admin — ${IDENTITAS_DESA.namaPlatform} ${IDENTITAS_DESA.namaDesa}`;
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el && val) el.textContent = val;
  };
  setText("loginNamaDesa", `${IDENTITAS_DESA.namaPemdes}, ${IDENTITAS_DESA.kecamatan}, ${IDENTITAS_DESA.kabupaten}`);
  setText("sideNamaDesa", IDENTITAS_DESA.namaDesa);

  const fbK = document.getElementById("loginLogoKemendesFallback");
  const fbKr = document.getElementById("loginLogoKarawangFallback");
  if (fbK) fbK.innerHTML = FALLBACK_KEMENDES_SVG;
  if (fbKr) fbKr.innerHTML = FALLBACK_KARAWANG_SVG;

  const imgK = document.getElementById("loginLogoKemendes");
  const imgKr = document.getElementById("loginLogoKarawang");
  const sideKr = document.getElementById("sideLogoKarawang");
  if (imgK && IDENTITAS_DESA.logo?.kemendes) imgK.src = IDENTITAS_DESA.logo.kemendes;
  if (imgKr && IDENTITAS_DESA.logo?.karawang) imgKr.src = IDENTITAS_DESA.logo.karawang;
  if (sideKr && IDENTITAS_DESA.logo?.karawang) sideKr.src = IDENTITAS_DESA.logo.karawang;
};

// -------------------------------------------------------------------------
// C. STATE & PENYIMPANAN
// -------------------------------------------------------------------------
const state = {
  activeTab: "ringkasan",
  firebaseEnabled: false,
  firebaseReady: false,
  auth: null,
  db: null,
  user: null,
  unsubs: [],
  tempBeritaFoto: "",

  liveLaporan: [],
  liveLapak: [],
  liveBerita: [],
  liveDarurat: [],

  customStatistik: null,
  customKeuangan: null,
  customStruktur: null,
  selectedTahunKeuangan: "",

  strukturPhotoCache: new Map(),
  tempStrukturFotoData: "",
  tempStrukturFotoMode: "none",
  tempStrukturExistingDocId: "",
  tempStrukturExistingVer: 0,
  tempStrukturColor: ["#064e3b", "#047857"]
};

const TAB_META = {
  ringkasan: ["Ringkasan Operasional", "Pantau laporan, pos darurat, berita, dan lapak warga secara langsung."],
  laporan: ["Kelola Laporan Warga", "Verifikasi status, berikan tanggapan resmi desa, atau hapus spam."],
  darurat: ["Kelola Pos Darurat", "Pantau permintaan Ambulance Desa & perbarui status respon lapangan."],
  lapak: ["Kelola Lapak Warga (UMKM)", "Berikan lencana UMKM Terverifikasi atau bersihkan lapak yang tidak aktif."],
  berita: ["Kelola Berita & Pengumuman", "Terbitkan, sunting, lampirkan foto, atau sematkan pengumuman penting."],
  struktur: ["Kelola Struktur Organisasi", "Tambah, edit nama, jabatan, nomor WA, foto & urutan pegawai/kader."],
  keuangan: ["Kelola Data Keuangan (APBDes)", "Tambah tahun anggaran, ubah pagu/realisasi, atau ekspor CSV."],
  statistik: ["Kelola Statistik Desa", "Perbarui data penduduk, KK, dusun, & RT/RW pada Hero Beranda."],
  pengaturan: ["Backup & Pengaturan", "Unduh cadangan data JSON dan panduan pengelolaan data statis."]
};

const isAuthorizedEmail = (email = "") => {
  const allowed = Array.isArray(ADMIN_CONFIG?.allowedEmails)
    ? ADMIN_CONFIG.allowedEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
    : [];
  if (!allowed.length) return true;
  return allowed.includes(String(email).trim().toLowerCase());
};

const isAuthorizedAdminUser = (user) =>
  Boolean(user && !user.isAnonymous && user.email && isAuthorizedEmail(user.email));

const loadLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    state.liveBerita = Array.isArray(data.liveBerita) ? data.liveBerita : [];
    state.liveLaporan = Array.isArray(data.liveLaporan) ? data.liveLaporan : [];
    state.liveLapak = Array.isArray(data.liveLapak) ? data.liveLapak : [];
    state.liveDarurat = Array.isArray(data.liveDarurat) ? data.liveDarurat : [];
    state.customStatistik =
      data.customStatistik && typeof data.customStatistik === "object"
        ? data.customStatistik
        : null;
    state.customKeuangan =
      data.customKeuangan && typeof data.customKeuangan === "object"
        ? data.customKeuangan
        : null;
    state.customStruktur = Array.isArray(data.customStruktur)
      ? data.customStruktur
      : null;
  } catch {
    // Abaikan error parse
  }
};

const saveLocalStore = () => {
  try {
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        liveBerita: state.liveBerita,
        liveLaporan: state.liveLaporan,
        liveLapak: state.liveLapak,
        liveDarurat: state.liveDarurat,
        customStatistik: state.customStatistik,
        customKeuangan: state.customKeuangan,
        customStruktur: state.customStruktur
      })
    );
  } catch {
    showToast("Penyimpanan lokal browser penuh. Hapus foto berita/laporan lama.", "error");
  }
};

const clearListeners = () => {
  state.unsubs.forEach((fn) => {
    try {
      fn();
    } catch {
      // Abaikan
    }
  });
  state.unsubs = [];
};

const getAllLaporan = () =>
  [...state.liveLaporan, ...SEED_LAPORAN].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const getAllLapak = () =>
  [...state.liveLapak, ...SEED_LAPAK].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const getAllBerita = () =>
  [...state.liveBerita, ...SEED_BERITA].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0)
  );

// -------------------------------------------------------------------------
// D. HELPER STATISTIK, KEUANGAN (APBDES), & STRUKTUR ORGANISASI
// -------------------------------------------------------------------------
const sanitizeStatistik = (raw) => {
  const def = IDENTITAS_DESA.statistik || {};
  if (!raw || typeof raw !== "object") return cloneData(def);
  const pick = (v, fb) => {
    const s = String(v ?? "").trim();
    return s ? s.slice(0, 40) : String(fb || "");
  };
  return {
    penduduk: pick(raw.penduduk, def.penduduk),
    kk: pick(raw.kk, def.kk),
    dusun: pick(raw.dusun, def.dusun),
    rwRt: pick(raw.rwRt, def.rwRt)
  };
};

const sanitizeKeuanganMap = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  Object.keys(raw).forEach((tahun) => {
    if (!/^\d{4}$/.test(tahun) || !Array.isArray(raw[tahun])) return;
    out[tahun] = raw[tahun]
      .filter((x) => x && typeof x === "object")
      .map((x) => ({
        kode: String(x.kode || "").trim().slice(0, 24),
        tipe: x.tipe === "Pendapatan" ? "Pendapatan" : "Belanja",
        bidang: String(x.bidang || "Lainnya").trim().slice(0, 80),
        uraian: String(x.uraian || "-").trim().slice(0, 200),
        pagu: Math.max(0, Math.round(Number(x.pagu) || 0)),
        realisasi: Math.max(0, Math.round(Number(x.realisasi) || 0))
      }));
  });
  return Object.keys(out).length > 0 ? out : null;
};

const getEffectiveStatistik = () =>
  sanitizeStatistik(state.customStatistik || IDENTITAS_DESA.statistik);

const getEffectiveKeuanganMap = () =>
  sanitizeKeuanganMap(state.customKeuangan) || cloneData(DATA_KEUANGAN);

const sanitizeStrukturList = (raw) => {
  if (!Array.isArray(raw)) return null;
  const validSlots = BAGAN_SLOTS.map((s) => s.key);
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const slot = validSlots.includes(item.baganSlot) ? item.baganSlot : "";
      const kategori = VALID_KATEGORI_STRUKTUR.includes(item.kategori)
        ? item.kategori
        : "Pimpinan & Perangkat";
      const color =
        Array.isArray(item.color) && item.color.length >= 2
          ? [String(item.color[0]), String(item.color[1])]
          : ["#064e3b", "#047857"];
      const out = {
        id: String(item.id || `s-adm-${idx}`).trim().slice(0, 48),
        nama: String(item.nama || "Tanpa Nama").trim().slice(0, 80),
        jabatan: String(item.jabatan || "-").trim().slice(0, 80),
        kategori,
        wilayah: String(item.wilayah || "").trim().slice(0, 100),
        tugas: String(item.tugas || "").trim().slice(0, 260),
        wa: String(item.wa || "").trim().slice(0, 24),
        foto: isSafeImageSrc(item.foto) ? String(item.foto).trim() : "",
        color
      };
      if (slot) out.baganSlot = slot;
      if (typeof item.fotoDocId === "string" && item.fotoDocId.startsWith("struktur_foto_")) {
        out.fotoDocId = item.fotoDocId.slice(0, 80);
        out.fotoVer = Number(item.fotoVer) || 0;
      }
      return out;
    });
};

const getEffectiveStrukturList = () =>
  sanitizeStrukturList(state.customStruktur) ?? cloneData(DATA_STRUKTUR);

const getResolvedFotoForMember = (m) => {
  if (!m) return "";
  if (m.fotoDocId) {
    const key = `${m.fotoDocId}:${m.fotoVer || 0}`;
    return state.strukturPhotoCache.get(key) || "";
  }
  return isSafeImageSrc(m.foto) ? m.foto : "";
};

const loadMissingStrukturPhotos = async (members) => {
  if (!state.firebaseReady || !state.db || !Array.isArray(members)) return;
  let loadedAny = false;
  await Promise.all(
    members.map(async (m) => {
      if (!m.fotoDocId) return;
      const key = `${m.fotoDocId}:${m.fotoVer || 0}`;
      if (state.strukturPhotoCache.has(key)) return;
      try {
        const snap = await getDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, m.fotoDocId));
        const dataUrl = snap.exists() ? snap.data()?.dataUrl : "";
        state.strukturPhotoCache.set(key, isSafeImageSrc(dataUrl) ? dataUrl : "");
        loadedAny = true;
      } catch (err) {
        console.warn("Gagal memuat foto pegawai:", err?.code || err?.message);
      }
    })
  );
  if (loadedAny) renderStruktur();
};

const persistStrukturList = async (nextList) => {
  const clean = sanitizeStrukturList(nextList);
  if (!clean) throw new Error("Format daftar struktur tidak valid.");
  if (state.firebaseReady && state.user) {
    await setDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "struktur"), {
      members: clean,
      updatedAt: Date.now(),
      updatedBy: state.user.email || "Admin"
    });
    return;
  }
  state.customStruktur = clean;
  saveLocalStore();
  renderStruktur();
};

const getBackupStrukturList = () =>
  getEffectiveStrukturList().map((m) => ({
    ...m,
    foto: getResolvedFotoForMember(m)
  }));

const getSortedKeuanganYears = (map = getEffectiveKeuanganMap()) =>
  Object.keys(map).sort((a, b) => Number(b) - Number(a));

const ensureSelectedKeuanganYear = (map = getEffectiveKeuanganMap()) => {
  const years = getSortedKeuanganYears(map);
  if (!years.length) {
    state.selectedTahunKeuangan = "";
    return "";
  }
  if (!years.includes(state.selectedTahunKeuangan)) {
    state.selectedTahunKeuangan = years[0];
  }
  return state.selectedTahunKeuangan;
};

const getLatestApbdesSummary = () => {
  const map = getEffectiveKeuanganMap();
  const years = getSortedKeuanganYears(map);
  const latestYear = years[0] || String(new Date().getFullYear());
  const belanja = (map[latestYear] || []).filter((it) => it.tipe === "Belanja");
  const pagu = belanja.reduce((s, it) => s + (Number(it.pagu) || 0), 0);
  const real = belanja.reduce((s, it) => s + (Number(it.realisasi) || 0), 0);
  const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;
  return { latestYear, pagu, real, pct };
};

const persistStatistik = async (payload) => {
  const clean = sanitizeStatistik(payload);
  if (state.firebaseReady && state.user) {
    await setDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "statistik"), {
      ...clean,
      updatedAt: Date.now(),
      updatedBy: state.user.email || "Admin"
    });
    return;
  }
  state.customStatistik = clean;
  saveLocalStore();
  renderStatistik(true);
};

const persistKeuanganMap = async (nextMap) => {
  const clean = sanitizeKeuanganMap(nextMap);
  if (!clean) throw new Error("Minimal harus ada 1 tahun anggaran.");
  if (state.firebaseReady && state.user) {
    await setDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "keuangan"), {
      byYear: clean,
      updatedAt: Date.now(),
      updatedBy: state.user.email || "Admin"
    });
    return;
  }
  state.customKeuangan = clean;
  saveLocalStore();
  renderKeuangan();
  renderStatistik(false);
};

const refreshBidangSuggestions = () => {
  const dl = document.getElementById("listBidangKeuangan");
  const tipe = document.getElementById("keuTipe")?.value || "Belanja";
  if (!dl) return;
  const base = tipe === "Pendapatan" ? DEFAULT_BIDANG_PENDAPATAN : DEFAULT_BIDANG_BELANJA;
  const map = getEffectiveKeuanganMap();
  const year = ensureSelectedKeuanganYear(map);
  const existing = (map[year] || [])
    .filter((it) => it.tipe === tipe)
    .map((it) => it.bidang);
  const unique = [...new Set([...base, ...existing])];
  dl.innerHTML = unique.map((b) => `<option value="${escapeHtml(b)}"></option>`).join("");
};

const showScreen = (screen) => {
  const login = document.getElementById("loginScreen");
  const app = document.getElementById("adminApp");
  if (!login || !app) return;
  if (screen === "app") {
    login.classList.add("hidden");
    app.classList.remove("hidden");
  } else {
    app.classList.add("hidden");
    login.classList.remove("hidden");
  }
};

const updateAdminIdentityUI = () => {
  const email = state.user?.email || "-";
  const uid = state.user?.uid || "-";
  const isOnline = state.firebaseReady;
  const cloudActive = isOnline && isCloudinaryConfigured();

  setElText("activeAdminEmail", email);
  setElText("infoAdminEmail", email);
  setElText("infoAdminUid", uid);
  setElText(
    "infoDbMode",
    cloudActive
      ? "Firebase Firestore + Cloudinary CDN (Online Real-Time)"
      : isOnline
        ? "Firebase Firestore (Online Real-Time)"
        : "Mode Demo Lokal (Browser Ini)"
  );

  const badge = document.getElementById("activeAdminModeBadge");
  if (badge) {
    badge.innerHTML = isOnline
      ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Online Real-Time'
      : '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Demo Lokal';
  }

  document.getElementById("btnResetLocalData")?.classList.toggle("hidden", isOnline);
};

const updateAdminIdentityUI = () => {
  const email = state.user?.email || "-";
  const uid = state.user?.uid || "-";
  const isOnline = state.firebaseReady;
  const cloudActive = isOnline && isCloudinaryConfigured();

  document.getElementById("activeAdminEmail").textContent = email;
  document.getElementById("infoAdminEmail").textContent = email;
  document.getElementById("infoAdminUid").textContent = uid;
  document.getElementById("infoDbMode").textContent = cloudActive
    ? "Firebase Firestore + Cloudinary CDN (Online Real-Time)"
    : isOnline
      ? "Firebase Firestore (Online Real-Time)"
      : "Mode Demo Lokal (Browser Ini)";

  document.getElementById("activeAdminModeBadge").innerHTML = isOnline
    ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Online Real-Time'
    : '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Demo Lokal';

  document.getElementById("btnResetLocalData").classList.toggle("hidden", isOnline);
};

// -------------------------------------------------------------------------
// E. LISTENER REAL-TIME FIREBASE
// -------------------------------------------------------------------------
const attachFirestoreListeners = () => {
  clearListeners();
  if (!state.db || !state.user) return;

  const onErr = (label) => (err) => {
    console.error(`Firestore error (${label}):`, err);
    showToast(`Gagal memuat ${label}: ${err.code || err.message}`, "error");
  };

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.laporan),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.liveLaporan = rows;
        renderAll();
      },
      onErr("Laporan Warga")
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
        renderAll();
      },
      onErr("Lapak Warga")
    )
  );

  state.unsubs.push(
    onSnapshot(
      collection(state.db, FIRESTORE_COLLECTIONS.berita),
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data(), isLive: true }));
        rows.sort(
          (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0)
        );
        state.liveBerita = rows;
        renderAll();
      },
      onErr("Berita")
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
        renderAll();
      },
      onErr("Pos Darurat")
    )
  );

  state.unsubs.push(
    onSnapshot(
      doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "statistik"),
      (snap) => {
        state.customStatistik = snap.exists() ? snap.data() : null;
        renderStatistik(false);
      },
      onErr("Statistik Desa")
    )
  );

  state.unsubs.push(
    onSnapshot(
      doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "keuangan"),
      (snap) => {
        state.customKeuangan = snap.exists() ? snap.data()?.byYear || null : null;
        ensureSelectedKeuanganYear();
        renderKeuangan();
        renderStatistik(false);
      },
      onErr("Data Keuangan (APBDes)")
    )
  );

  state.unsubs.push(
    onSnapshot(
      doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "struktur"),
      (snap) => {
        state.customStruktur = snap.exists() ? snap.data()?.members || null : null;
        renderStruktur();
        if (Array.isArray(state.customStruktur)) {
          loadMissingStrukturPhotos(state.customStruktur);
        }
      },
      onErr("Struktur Organisasi")
    )
  );
};

// -------------------------------------------------------------------------
// F. RENDERER SETIAP TAB ADMIN
// -------------------------------------------------------------------------
const updateSidebarBadges = () => {
  const pendingLaporan = getAllLaporan().filter((l) => l.status === "Menunggu Verifikasi").length;
  const bLap = document.getElementById("badgePendingLaporan");
  if (bLap) {
    if (pendingLaporan > 0) {
      bLap.textContent = pendingLaporan;
      bLap.classList.remove("hidden");
    } else {
      bLap.classList.add("hidden");
    }
  }

  const pendingDarurat = state.liveDarurat.filter(
    (d) => (d.status || "Menunggu Respon") === "Menunggu Respon"
  ).length;
  const bDar = document.getElementById("badgePendingDarurat");
  if (bDar) {
    if (pendingDarurat > 0) {
      bDar.textContent = pendingDarurat;
      bDar.classList.remove("hidden");
    } else {
      bDar.classList.add("hidden");
    }
  }
};

const renderRingkasan = () => {
  const allLap = getAllLaporan();
  const menunggu = allLap.filter((l) => l.status === "Menunggu Verifikasi").length;
  const proses = allLap.filter((l) => l.status === "Sedang Diproses").length;
  const selesai = allLap.filter((l) => l.status === "Selesai Ditangani").length;
  const daruratAktif = state.liveDarurat.filter((d) => (d.status || "Menunggu Respon") !== "Selesai Ditangani").length;
  const totalUmkm = getAllLapak().length;
  const totalBerita = getAllBerita().length;

  const alertEl = document.getElementById("urgentAlertContainer");
  if (alertEl) {
    alertEl.innerHTML =
      daruratAktif > 0
        ? `<div class="rounded-2xl bg-red-600 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
             <div class="flex items-center gap-3">
               <div class="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 animate-pulse">
                 <i class="fa-solid fa-truck-medical text-lg"></i>
               </div>
               <div>
                 <p class="font-extrabold text-sm">Ada ${daruratAktif} Permintaan Pos Darurat Aktif!</p>
                 <p class="text-xs text-red-100">Segera tinjau dan koordinasikan penjemputan / armada siaga.</p>
               </div>
             </div>
             <button onclick="siduruAdmin.switchTab('darurat')"
                     class="shrink-0 px-4 py-2 rounded-xl bg-white text-red-700 font-extrabold text-xs hover:bg-red-50 transition">
               Buka Pos Darurat
             </button>
           </div>`
        : "";
  }

  document.getElementById("summaryKpiGrid").innerHTML = `
    <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Menunggu Verifikasi</p>
      <p class="text-2xl sm:text-3xl font-black text-amber-600 mt-1">${menunggu}</p>
      <p class="text-[11px] text-slate-400 mt-1">dari ${allLap.length} laporan</p>
    </div>
    <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Pos Darurat Aktif</p>
      <p class="text-2xl sm:text-3xl font-black ${daruratAktif ? "text-red-600" : "text-emerald-700"} mt-1">${daruratAktif}</p>
      <p class="text-[11px] text-slate-400 mt-1">${state.liveDarurat.length} total log</p>
    </div>
    <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Lapak UMKM &amp; Jasa</p>
      <p class="text-2xl sm:text-3xl font-black text-teal-700 mt-1">${totalUmkm}</p>
      <p class="text-[11px] text-slate-400 mt-1">${state.liveLapak.length} data live</p>
    </div>
    <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Berita &amp; Info</p>
      <p class="text-2xl sm:text-3xl font-black text-desa-900 mt-1">${totalBerita}</p>
      <p class="text-[11px] text-slate-400 mt-1">${state.liveBerita.length} diterbitkan</p>
    </div>`;

  const total = Math.max(1, allLap.length);
  const rows = [
    { label: "Menunggu Verifikasi", count: menunggu, bar: "bg-slate-400" },
    { label: "Sedang Diproses", count: proses, bar: "bg-amber-500" },
    { label: "Selesai Ditangani", count: selesai, bar: "bg-emerald-600" }
  ];
  document.getElementById("summaryProgressBars").innerHTML = rows
    .map((r) => {
      const pct = Math.round((r.count / total) * 100);
      return `
        <div>
          <div class="flex items-center justify-between text-xs font-bold mb-1">
            <span class="text-slate-700">${r.label}</span>
            <span class="text-slate-900">${r.count} (${pct}%)</span>
          </div>
          <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full ${r.bar} rounded-full transition-all duration-500" style="width:${pct}%"></div>
          </div>
        </div>`;
    })
    .join("");

  const recentLaporan = allLap.slice(0, 4);
  document.getElementById("summaryRecentLaporan").innerHTML = recentLaporan.length
    ? recentLaporan
        .map((l) => {
          const cls =
            l.status === "Selesai Ditangani"
              ? "bg-emerald-100 text-emerald-800"
              : l.status === "Sedang Diproses"
                ? "bg-amber-100 text-amber-800"
                : "bg-slate-200 text-slate-700";
          return `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}">${escapeHtml(l.status)}</span>
              <span class="text-[11px] font-bold text-orange-700">${escapeHtml(l.kategori)}</span>
              <span class="text-[10px] text-slate-400">• ${formatTanggal(l.createdAt)}</span>
            </div>
            <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(l.alamat)}</p>
            <p class="text-[11px] text-slate-500 truncate">${escapeHtml(l.pelapor)}: ${escapeHtml(l.keterangan)}</p>
          </div>
          ${
            l.isLive
              ? `<button onclick="siduruAdmin.openTanggapanModal('${escapeHtml(l.id)}')"
                         class="shrink-0 px-3 py-1.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-[11px] font-bold">
                   Tanggapi
                 </button>`
              : '<span class="shrink-0 text-[10px] font-bold text-slate-400 px-2 py-1 rounded bg-white border border-slate-200">Contoh</span>'
          }
        </div>`;
        })
        .join("")
    : `<div class="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-500">Belum ada laporan warga yang masuk.</div>`;
};

const renderLaporan = () => {
  const q = (document.getElementById("adminSearchLaporan")?.value || "").trim().toLowerCase();
  const st = document.getElementById("adminFilterStatusLaporan")?.value || "Semua";
  const list = getAllLaporan().filter((l) => {
    const mSt = st === "Semua" || l.status === st;
    const mQ =
      !q ||
      [l.pelapor, l.kategori, l.alamat, l.keterangan, l.tanggapanAdmin].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mSt && mQ;
  });

  const wrap = document.getElementById("adminListLaporan");
  if (!wrap) return;
  if (!list.length) {
    wrap.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-slate-200">Tidak ada laporan warga yang cocok dengan filter.</div>`;
    return;
  }

  wrap.innerHTML = list
    .map((l) => {
      const badgeCls =
        l.status === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
          : l.status === "Sedang Diproses"
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : "bg-slate-100 text-slate-700 border-slate-200";
      const hasFoto = isSafeImageSrc(l.foto);

      return `
        <article class="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}">${escapeHtml(l.status)}</span>
                <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
                ${l.isLive ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">LIVE</span>' : '<span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] font-bold">CONTOH</span>'}
              </div>
              <span class="text-[10px] text-slate-400 shrink-0">${formatTanggal(l.createdAt)}</span>
            </div>

            <div class="flex gap-3">
              ${
                hasFoto
                  ? `<img src="${escapeHtml(l.foto)}" alt="Bukti" onclick="siduruAdmin.previewImageByLaporan('${escapeHtml(l.id)}')"
                          class="w-20 h-20 rounded-2xl object-cover shrink-0 cursor-pointer border border-slate-200 hover:opacity-90" />`
                  : `<div class="w-20 h-20 rounded-2xl bg-slate-100 text-slate-300 flex items-center justify-center shrink-0"><i class="fa-solid fa-camera text-xl"></i></div>`
              }
              <div class="min-w-0 flex-1 space-y-1">
                <p class="text-xs font-extrabold text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}</p>
                <p class="text-xs text-slate-600 leading-relaxed whitespace-pre-line line-clamp-4">${escapeHtml(l.keterangan)}</p>
                <p class="text-[11px] font-semibold text-slate-500">Pelapor: ${escapeHtml(l.pelapor)} • <i class="fa-solid fa-thumbs-up text-orange-400 ml-1"></i> ${Number(l.dukungan || 0)} dukungan</p>
              </div>
            </div>

            ${
              l.tanggapanAdmin
                ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-3 text-xs text-desa-950">
                     <p class="font-extrabold text-[10px] uppercase tracking-wider text-desa-700 mb-0.5"><i class="fa-solid fa-reply mr-1"></i> Tanggapan Resmi Desa</p>
                     <p class="whitespace-pre-line">${escapeHtml(l.tanggapanAdmin)}</p>
                   </div>`
                : ""
            }
          </div>

          <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            ${
              l.isLive
                ? `<button onclick="siduruAdmin.openTanggapanModal('${escapeHtml(l.id)}')"
                           class="flex-1 py-2.5 px-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                     <i class="fa-solid fa-pen-to-square"></i> Update Status &amp; Tanggapan
                   </button>
                   <button onclick="siduruAdmin.confirmDelete('laporan', '${escapeHtml(l.id)}')"
                           class="w-10 h-10 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0" title="Hapus Laporan / Spam">
                     <i class="fa-solid fa-trash-can"></i>
                   </button>`
                : `<p class="text-[11px] text-slate-400 italic">Data contoh bawaan (ubah/hapus di file <code>js/data.js</code>).</p>`
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderDarurat = () => {
  const wrap = document.getElementById("adminListDarurat");
  if (!wrap) return;
  if (!state.liveDarurat.length) {
    wrap.innerHTML = `<div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-slate-200">
      <i class="fa-solid fa-shield-heart text-3xl text-emerald-500 mb-2"></i>
      <p class="font-bold text-slate-800 text-sm">Belum ada permintaan darurat yang masuk.</p>
      <p class="mt-1">Semua laporan darurat dari menu Pos Darurat warga akan muncul di sini secara real-time.</p>
    </div>`;
    return;
  }

  wrap.innerHTML = state.liveDarurat
    .map((d) => {
      const st = d.status || "Menunggu Respon";
      const cls =
        st === "Selesai Ditangani"
          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
          : st === "Armada Berangkat"
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : "bg-red-600 text-white border-red-600";
      const waMsg = `Assalamu'alaikum ${d.nama}, kami dari Pos Siaga ${IDENTITAS_DESA.namaDesa} menindaklanjuti permintaan "${d.jenis}" di lokasi ${d.lokasi}.`;

      return `
        <article class="bg-white rounded-3xl p-5 border-2 ${st === "Menunggu Respon" ? "border-red-300" : "border-slate-200/80"} shadow-soft space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cls}">${escapeHtml(st)}</span>
              <span class="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold">${escapeHtml(d.jenis)}</span>
            </div>
            <span class="text-[11px] text-slate-400">${formatTanggal(d.createdAt)}</span>
          </div>

          <div class="space-y-1">
            <p class="text-sm font-black text-slate-900">${escapeHtml(d.nama)} — <span class="font-mono text-desa-700 text-xs">${escapeHtml(d.kontak)}</span></p>
            <p class="text-xs font-semibold text-slate-700"><i class="fa-solid fa-location-dot text-red-500 mr-1"></i>${escapeHtml(d.lokasi)}</p>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(d.keterangan)}</p>
          </div>

          ${
            d.catatanAdmin
              ? `<div class="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                   <strong>Catatan Petugas:</strong> ${escapeHtml(d.catatanAdmin)}
                 </div>`
              : ""
          }

          <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <a href="${makeWaUrl(d.kontak, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <i class="fa-brands fa-whatsapp"></i> WA Pemohon
            </a>
            <a href="tel:${escapeHtml(String(d.kontak).replace(/\D/g, ""))}"
               class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <i class="fa-solid fa-phone"></i> Telepon
            </a>
            <button onclick="siduruAdmin.openDaruratStatusModal('${escapeHtml(d.id)}')"
                    class="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <i class="fa-solid fa-clipboard-check"></i> Update Status
            </button>
            <button onclick="siduruAdmin.confirmDelete('darurat', '${escapeHtml(d.id)}')"
                    class="ml-auto w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center" title="Hapus Log">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </article>`;
    })
    .join("");
};

const renderLapak = () => {
  const q = (document.getElementById("adminSearchLapak")?.value || "").trim().toLowerCase();
  const jenis = document.getElementById("adminFilterJenisLapak")?.value || "Semua";
  const list = getAllLapak().filter((u) => {
    const mJ = jenis === "Semua" || u.jenis === jenis;
    const mQ =
      !q ||
      [u.namaUsaha, u.pemilik, u.alamat, u.deskripsi].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    return mJ && mQ;
  });

  const wrap = document.getElementById("adminListLapak");
  if (!wrap) return;
  if (!list.length) {
    wrap.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-slate-200">Tidak ada lapak UMKM sesuai pencarian.</div>`;
    return;
  }

  wrap.innerHTML = list
    .map((u) => {
      const hasFoto = isSafeImageSrc(u.foto);
      const waMsg = `Assalamu'alaikum ${u.pemilik}, admin SIDURU ${IDENTITAS_DESA.namaDesa} menghubungi terkait lapak "${u.namaUsaha}".`;
      return `
        <article class="bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            <div class="relative h-36 bg-gradient-to-br from-teal-700 to-desa-800 flex items-center justify-center overflow-hidden text-white">
              ${
                hasFoto
                  ? `<img src="${escapeHtml(u.foto)}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover" />`
                  : `<i class="fa-solid fa-store text-4xl opacity-40"></i>`
              }
              <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full bg-white/95 text-desa-900 text-[10px] font-bold">${escapeHtml(u.jenis)}</span>
                ${u.verified ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>' : ""}
              </div>
              ${u.isLive ? '<span class="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/50 text-white text-[9px] font-bold">LIVE</span>' : '<span class="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-white/85 text-slate-700 text-[9px] font-bold">CONTOH</span>'}
            </div>
            <div class="p-4 space-y-1.5">
              <h4 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(u.namaUsaha)}</h4>
              <p class="text-xs font-semibold text-desa-700">${escapeHtml(u.pemilik)} • <span class="font-mono">${escapeHtml(u.whatsapp)}</span></p>
              <p class="text-[11px] text-slate-500">${escapeHtml(u.alamat)}${u.harga ? ` • ${escapeHtml(u.harga)}` : ""}</p>
              <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(u.deskripsi)}</p>
            </div>
          </div>

          <div class="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
            <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold" title="Chat WA Pemilik">
              <i class="fa-brands fa-whatsapp"></i>
            </a>
            ${
              u.isLive
                ? `<button onclick="siduruAdmin.toggleVerifyLapak('${escapeHtml(u.id)}', ${!u.verified})"
                           class="flex-1 py-2 px-3 rounded-xl text-[11px] font-bold border transition ${u.verified ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100" : "bg-desa-700 text-white border-desa-700 hover:bg-desa-800"}">
                     <i class="fa-solid ${u.verified ? "fa-xmark" : "fa-circle-check"} mr-1"></i>
                     ${u.verified ? "Batal Verifikasi" : "Verifikasi UMKM"}
                   </button>
                   <button onclick="siduruAdmin.confirmDelete('lapak', '${escapeHtml(u.id)}')"
                           class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0" title="Hapus Lapak">
                     <i class="fa-solid fa-trash-can"></i>
                   </button>`
                : `<span class="text-[11px] text-slate-400 italic truncate">Data contoh (js/data.js)</span>`
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderBerita = () => {
  const q = (document.getElementById("adminSearchBerita")?.value || "").trim().toLowerCase();
  const list = getAllBerita().filter(
    (b) => !q || b.judul.toLowerCase().includes(q) || b.isi.toLowerCase().includes(q)
  );

  const wrap = document.getElementById("adminListBerita");
  if (!wrap) return;
  if (!list.length) {
    wrap.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-slate-200">Tidak ada berita ditemukan.</div>`;
    return;
  }

  wrap.innerHTML = list
    .map((b) => {
      const hasFoto = isSafeImageSrc(b.foto);
      return `
        <article class="bg-white rounded-3xl p-5 border ${b.pinned ? "border-padi-400 ring-1 ring-padi-400/50" : "border-slate-200/80"} shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 border border-padi-400/40 text-[10px] font-black"><i class="fa-solid fa-thumbtack mr-0.5"></i>PENTING</span>' : ""}
                <span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 text-[10px] font-bold">${escapeHtml(b.kategori)}</span>
                ${b.isLive ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">LIVE</span>' : '<span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] font-bold">CONTOH</span>'}
              </div>
              <span class="text-[10px] text-slate-400 shrink-0">${formatTanggal(b.tanggal)}</span>
            </div>

            <div class="flex gap-3">
              ${
                hasFoto
                  ? `<img src="${escapeHtml(b.foto)}" alt="Foto berita" class="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-200" />`
                  : ""
              }
              <div class="min-w-0 flex-1">
                <h4 class="font-extrabold text-sm text-slate-900 line-clamp-2">${escapeHtml(b.judul)}</h4>
                <p class="text-xs text-slate-600 line-clamp-3 mt-1 whitespace-pre-line">${escapeHtml(b.isi)}</p>
                <p class="text-[11px] text-slate-400 mt-1.5"><i class="fa-solid fa-user-pen mr-1"></i>${escapeHtml(b.penulis)}</p>
              </div>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            ${
              b.isLive
                ? `<button onclick="siduruAdmin.openBeritaModal('${escapeHtml(b.id)}')"
                           class="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">
                     <i class="fa-solid fa-pen mr-1"></i> Edit Berita
                   </button>
                   <button onclick="siduruAdmin.togglePinBerita('${escapeHtml(b.id)}', ${!b.pinned})"
                           class="py-2 px-3 rounded-xl border text-xs font-bold ${b.pinned ? "bg-amber-50 border-amber-300 text-amber-800" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}"
                           title="Sematkan / Lepas Sematan">
                     <i class="fa-solid fa-thumbtack"></i>
                   </button>
                   <button onclick="siduruAdmin.confirmDelete('berita', '${escapeHtml(b.id)}')"
                           class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0" title="Hapus Berita">
                     <i class="fa-solid fa-trash-can"></i>
                   </button>`
                : `<span class="text-[11px] text-slate-400 italic">Berita contoh bawaan (ubah di <code>js/data.js</code>).</span>`
            }
          </div>
        </article>`;
    })
    .join("");
};

const renderStruktur = () => {
  const wrap = document.getElementById("adminListStruktur");
  const kpi = document.getElementById("adminKpiStruktur");
  const baganGrid = document.getElementById("adminBaganSlotsGrid");
  if (!wrap || !kpi || !baganGrid) return;

  const list = getEffectiveStrukturList();
  const isCustom = Array.isArray(state.customStruktur);

  const badge = document.getElementById("badgeSumberStruktur");
  const btnReset = document.getElementById("btnResetStrukturDefault");
  if (badge) {
    badge.textContent = isCustom ? "Data Live (Panel Admin)" : "Default js/data.js";
    badge.className = isCustom
      ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"
      : "px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200";
  }
  btnReset?.classList.toggle("hidden", !isCustom);

  const cPem = list.filter((m) => m.kategori === "Pimpinan & Perangkat").length;
  const cBpd = list.filter((m) => m.kategori === "BPD & Lembaga").length;
  const cRt = list.filter((m) => m.kategori === "Kadus & RT/RW").length;
  const cPos = list.filter((m) => m.kategori === "Kader Posyandu").length;
  kpi.innerHTML = `
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Total Personel</p>
      <p class="text-2xl font-black text-desa-900 mt-1">${list.length}</p>
      <p class="text-[11px] text-slate-400 mt-0.5">Tampil di direktori warga</p>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Pimpinan &amp; Perangkat</p>
      <p class="text-2xl font-black text-emerald-700 mt-1">${cPem}</p>
      <p class="text-[11px] text-slate-400 mt-0.5">${cBpd} BPD &amp; Lembaga</p>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Kadus &amp; RT/RW</p>
      <p class="text-2xl font-black text-sky-700 mt-1">${cRt}</p>
      <p class="text-[11px] text-slate-400 mt-0.5">Wilayah dusun &amp; RT</p>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold text-slate-500 uppercase">Bidan &amp; Kader Posyandu</p>
      <p class="text-2xl font-black text-pink-600 mt-1">${cPos}</p>
      <p class="text-[11px] text-slate-400 mt-0.5">Layanan kesehatan desa</p>
    </div>`;

  baganGrid.innerHTML = BAGAN_SLOTS.map((slot) => {
    const idx = list.findIndex((m) => m.baganSlot === slot.key);
    const m = idx >= 0 ? list[idx] : null;
    if (!m) {
      return `
        <button type="button" onclick="siduruAdmin.openStrukturModal(-1, '${slot.key}')"
                class="p-2.5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-desa-400 bg-slate-50/70 text-left transition">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${escapeHtml(slot.label)}</p>
          <p class="text-xs font-semibold text-slate-400 mt-1">+ Isi Pejabat</p>
        </button>`;
    }
    return `
      <button type="button" onclick="siduruAdmin.openStrukturModal(${idx})"
              class="p-2.5 rounded-2xl border border-desa-200 bg-desa-50/70 hover:bg-desa-100 text-left transition min-w-0">
        <p class="text-[10px] font-extrabold uppercase tracking-wider text-desa-700 truncate">${escapeHtml(slot.label)}</p>
        <p class="text-xs font-bold text-slate-900 truncate mt-0.5">${escapeHtml(m.nama)}</p>
        <p class="text-[10px] text-slate-500 truncate">${escapeHtml(m.jabatan)}</p>
      </button>`;
  }).join("");

  const q = (document.getElementById("adminSearchStruktur")?.value || "").trim().toLowerCase();
  const kat = document.getElementById("adminFilterKategoriStruktur")?.value || "Semua";
  const isFiltered = Boolean(q || kat !== "Semua");

  const hint = document.getElementById("hintReorderStruktur");
  if (hint) {
    hint.textContent = isFiltered
      ? "Matikan pencarian/filter untuk mengatur urutan ↑ / ↓."
      : "Gunakan tombol ↑ / ↓ pada kartu untuk mengatur urutan tampil.";
  }

  const indexed = list
    .map((m, idx) => ({ ...m, _idx: idx }))
    .filter((m) => {
      const mKat = kat === "Semua" || m.kategori === kat;
      const mQ =
        !q ||
        [m.nama, m.jabatan, m.wilayah, m.tugas, m.wa].some((v) =>
          String(v || "").toLowerCase().includes(q)
        );
      return mKat && mQ;
    });

  if (!indexed.length) {
    wrap.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-xs text-slate-500 border border-slate-200">Tidak ada data pegawai atau kader yang cocok. Klik <strong>+ Tambah Pegawai / Kader</strong> untuk menambahkan.</div>`;
    return;
  }

  const slotLabelMap = Object.fromEntries(BAGAN_SLOTS.map((s) => [s.key, s.label]));
  const katBadgeCls = {
    "Pimpinan & Perangkat": "bg-emerald-50 text-emerald-800 border-emerald-200",
    "BPD & Lembaga": "bg-indigo-50 text-indigo-800 border-indigo-200",
    "Kadus & RT/RW": "bg-sky-50 text-sky-800 border-sky-200",
    "Kader Posyandu": "bg-pink-50 text-pink-800 border-pink-200"
  };

  wrap.innerHTML = indexed
    .map((m) => {
      const foto = getResolvedFotoForMember(m);
      const hasFoto = isSafeImageSrc(foto);
      const c1 = m.color?.[0] || "#064e3b";
      const c2 = m.color?.[1] || "#047857";
      const waDigits = String(m.wa || "").replace(/\D/g, "");
      const hasWa = waDigits.length >= 6;
      const waMsg = `Assalamu'alaikum ${m.nama} (${m.jabatan}), saya admin SIDURU ${IDENTITAS_DESA.namaDesa}.`;

      return `
        <article class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-start gap-3">
              <div class="w-14 h-14 rounded-2xl shrink-0 overflow-hidden shadow-inner flex items-center justify-center text-white font-black text-base"
                   style="background: linear-gradient(135deg, ${escapeHtml(c1)}, ${escapeHtml(c2)});">
                ${
                  hasFoto
                    ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(m.nama)}" class="w-full h-full foto-pegawai-cover" />`
                    : escapeHtml(getInitials(m.nama))
                }
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1 mb-1">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${katBadgeCls[m.kategori] || "bg-slate-100 text-slate-700 border-slate-200"}">${escapeHtml(m.kategori)}</span>
                  ${
                    m.baganSlot
                      ? `<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 border border-padi-400/40 text-[9px] font-black"><i class="fa-solid fa-sitemap mr-0.5"></i>${escapeHtml(slotLabelMap[m.baganSlot] || m.baganSlot)}</span>`
                      : ""
                  }
                </div>
                <h4 class="font-extrabold text-sm text-slate-900 leading-tight">${escapeHtml(m.nama)}</h4>
                <p class="text-xs font-semibold text-desa-700">${escapeHtml(m.jabatan)}</p>
              </div>
            </div>

            <div class="space-y-1 text-[11px] text-slate-600">
              ${m.wilayah ? `<p><i class="fa-solid fa-location-dot text-slate-400 w-4 text-center mr-1"></i>${escapeHtml(m.wilayah)}</p>` : ""}
              ${hasWa ? `<p class="font-mono font-semibold text-slate-800"><i class="fa-brands fa-whatsapp text-emerald-600 w-4 text-center mr-1"></i>${escapeHtml(m.wa)}</p>` : `<p class="text-slate-400 italic"><i class="fa-brands fa-whatsapp w-4 text-center mr-1"></i>Belum ada nomor WA</p>`}
              ${m.tugas ? `<p class="text-slate-500 line-clamp-2 pt-0.5">${escapeHtml(m.tugas)}</p>` : ""}
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 flex items-center gap-1.5">
            ${
              hasWa
                ? `<a href="${makeWaUrl(m.wa, waMsg)}" target="_blank" rel="noopener noreferrer"
                      class="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition" title="Hubungi via WA">
                     <i class="fa-brands fa-whatsapp"></i>
                   </a>`
                : ""
            }
            ${
              !isFiltered
                ? `<button type="button" onclick="siduruAdmin.moveStruktur(${m._idx}, -1)" ${m._idx === 0 ? "disabled" : ""}
                           class="w-8 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-slate-700 flex items-center justify-center shrink-0 transition" title="Geser Naik">
                     <i class="fa-solid fa-arrow-up text-[11px]"></i>
                   </button>
                   <button type="button" onclick="siduruAdmin.moveStruktur(${m._idx}, 1)" ${m._idx === list.length - 1 ? "disabled" : ""}
                           class="w-8 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-slate-700 flex items-center justify-center shrink-0 transition" title="Geser Turun">
                     <i class="fa-solid fa-arrow-down text-[11px]"></i>
                   </button>`
                : ""
            }
            <button type="button" onclick="siduruAdmin.openStrukturModal(${m._idx})"
                    class="flex-1 py-2 px-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button type="button" onclick="siduruAdmin.confirmDeleteStruktur(${m._idx})"
                    class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 transition" title="Hapus Personel">
              <i class="fa-solid fa-trash-can text-xs"></i>
            </button>
          </div>
        </article>`;
    })
    .join("");
};

const renderKeuangan = () => {
  const sel = document.getElementById("adminSelectTahunKeuangan");
  const kpi = document.getElementById("adminKpiKeuangan");
  const tbody = document.getElementById("adminTbodyKeuangan");
  if (!sel || !kpi || !tbody) return;

  const map = getEffectiveKeuanganMap();
  const years = getSortedKeuanganYears(map);
  const year = ensureSelectedKeuanganYear(map);
  const isCustom = Boolean(state.customKeuangan);

  sel.innerHTML = years
    .map((y) => `<option value="${escapeHtml(y)}">Tahun Anggaran ${escapeHtml(y)}</option>`)
    .join("");
  if (year) sel.value = year;

  const badge = document.getElementById("badgeSumberKeuangan");
  const btnReset = document.getElementById("btnResetKeuanganDefault");
  if (badge) {
    badge.textContent = isCustom ? "Data Live (Panel Admin)" : "Default js/data.js";
    badge.className = isCustom
      ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"
      : "px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200";
  }
  btnReset?.classList.toggle("hidden", !isCustom);

  const items = map[year] || [];
  const pendPagu = items.filter((x) => x.tipe === "Pendapatan").reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const pendReal = items.filter((x) => x.tipe === "Pendapatan").reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPagu = items.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.pagu) || 0), 0);
  const belReal = items.filter((x) => x.tipe === "Belanja").reduce((s, x) => s + (Number(x.realisasi) || 0), 0);
  const belPct = belPagu > 0 ? Math.round((belReal / belPagu) * 100) : 0;
  const silpa = pendReal - belReal;

  kpi.innerHTML = `
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Pendapatan ${escapeHtml(year)}</p>
      <p class="text-xl font-black text-desa-900 mt-1">${formatRupiahSingkat(pendPagu)}</p>
      <p class="text-[11px] text-emerald-700 font-semibold mt-0.5">Realisasi: ${formatRupiah(pendReal)}</p>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Belanja ${escapeHtml(year)}</p>
      <p class="text-xl font-black text-amber-700 mt-1">${formatRupiahSingkat(belPagu)}</p>
      <p class="text-[11px] text-slate-600 font-semibold mt-0.5">Realisasi: ${formatRupiah(belReal)}</p>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Capaian Belanja</p>
      <p class="text-2xl font-black text-emerald-700 mt-1">${belPct}%</p>
      <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-1.5">
        <div class="h-full bg-emerald-600 rounded-full" style="width:${Math.min(100, belPct)}%"></div>
      </div>
    </div>
    <div class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
      <p class="text-[11px] font-bold uppercase text-slate-500">Sisa / SILPA</p>
      <p class="text-xl font-black ${silpa >= 0 ? "text-sky-700" : "text-red-600"} mt-1">${formatRupiahSingkat(silpa)}</p>
      <p class="text-[11px] text-slate-500 mt-0.5">${items.length} item rekening</p>
    </div>`;

  const q = (document.getElementById("adminSearchKeuangan")?.value || "").trim().toLowerCase();
  const tipe = document.getElementById("adminFilterTipeKeuangan")?.value || "Semua";

  const filtered = items
    .map((it, idx) => ({ ...it, _idx: idx }))
    .filter((it) => {
      const mT = tipe === "Semua" || it.tipe === tipe;
      const mQ =
        !q ||
        [it.kode, it.bidang, it.uraian, it.tipe].some((v) =>
          String(v || "").toLowerCase().includes(q)
        );
      return mT && mQ;
    });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-xs text-slate-500">Belum ada item anggaran yang cocok. Klik <strong>+ Tambah Item Anggaran</strong>.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((it) => {
      const pct = it.pagu > 0 ? Math.round((it.realisasi / it.pagu) * 100) : 0;
      const isPend = it.tipe === "Pendapatan";
      return `
        <tr class="hover:bg-slate-50/90 transition">
          <td class="py-3 px-4 font-mono font-bold text-slate-700">${escapeHtml(it.kode)}</td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isPend ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
            }">${escapeHtml(it.tipe)}</span>
            <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(it.bidang)}</p>
          </td>
          <td class="py-3 px-4 font-medium text-slate-800">${escapeHtml(it.uraian)}</td>
          <td class="py-3 px-4 text-right font-mono font-semibold text-slate-700">${formatRupiah(it.pagu)}</td>
          <td class="py-3 px-4 text-right font-mono font-bold text-desa-800">${formatRupiah(it.realisasi)}</td>
          <td class="py-3 px-4">
            <div class="flex items-center gap-1.5">
              <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${pct >= 90 ? "bg-emerald-600" : pct >= 60 ? "bg-amber-500" : "bg-sky-500"} rounded-full" style="width:${Math.min(100, pct)}%"></div>
              </div>
              <span class="font-bold text-slate-700 w-9 text-right">${pct}%</span>
            </div>
          </td>
          <td class="py-3 px-4">
            <div class="flex items-center justify-center gap-1">
              <button type="button" onclick="siduruAdmin.openKeuanganItemModal(${it._idx})"
                      class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-desa-100 text-desa-800 flex items-center justify-center" title="Edit">
                <i class="fa-solid fa-pen text-[11px]"></i>
              </button>
              <button type="button" onclick="siduruAdmin.confirmDeleteKeuanganItem(${it._idx})"
                      class="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center" title="Hapus">
                <i class="fa-solid fa-trash-can text-[11px]"></i>
              </button>
            </div>
          </td>
        </tr>`;
    })
    .join("");
};

const updateStatistikPreview = () => {
  const penduduk = document.getElementById("statInputPenduduk")?.value.trim() || IDENTITAS_DESA.statistik.penduduk;
  const kk = document.getElementById("statInputKK")?.value.trim() || IDENTITAS_DESA.statistik.kk;
  const dusun = document.getElementById("statInputDusun")?.value.trim() || IDENTITAS_DESA.statistik.dusun;
  const rwRt = document.getElementById("statInputRwRt")?.value.trim() || IDENTITAS_DESA.statistik.rwRt;
  const apb = getLatestApbdesSummary();

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText("previewStatPenduduk", penduduk);
  setText("previewStatKK", kk);
  setText("previewStatDusun", dusun);
  setText("previewStatRwRt", rwRt);
  setText("previewStatLaporan", String(getAllLaporan().length));
  setText("previewStatLapak", String(getAllLapak().length));
  setText("previewStatTahun", `TH ${apb.latestYear}`);
  setText("previewStatLabelApbdes", `Realisasi APBDes ${apb.latestYear}`);
  setText("previewStatPersenApbdes", `${apb.pct}%`);

  const bar = document.getElementById("previewStatBarApbdes");
  if (bar) bar.style.width = `${Math.min(100, apb.pct)}%`;
};

const renderStatistik = (fillInputs = false) => {
  const isCustom = Boolean(state.customStatistik);
  const badge = document.getElementById("badgeSumberStatistik");
  const btnReset = document.getElementById("btnResetStatistikDefault");
  if (badge) {
    badge.textContent = isCustom ? "Data Live (Panel Admin)" : "Default js/data.js";
    badge.className = isCustom
      ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"
      : "px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200";
  }
  btnReset?.classList.toggle("hidden", !isCustom);

  const eff = getEffectiveStatistik();
  const ids = [
    ["statInputPenduduk", eff.penduduk],
    ["statInputKK", eff.kk],
    ["statInputDusun", eff.dusun],
    ["statInputRwRt", eff.rwRt]
  ];
  ids.forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (fillInputs || (document.activeElement !== el && !el.value)) {
      el.value = val;
    }
  });

  updateStatistikPreview();
};

// SATU-SATUNYA fungsi renderAll (bebas duplikasi)
const renderAll = () => {
  updateSidebarBadges();
  renderRingkasan();
  renderLaporan();
  renderDarurat();
  renderLapak();
  renderBerita();
  renderStruktur();
  renderKeuangan();
  renderStatistik(false);
};

// -------------------------------------------------------------------------
// G. INISIALISASI AUTENTIKASI & MODE (ONLINE FIREBASE / DEMO LOKAL)
// -------------------------------------------------------------------------
const initAuthAndMode = () => {
  state.firebaseEnabled = isFirebaseConfigured();

  const dot = document.getElementById("loginModeDot");
  const txt = document.getElementById("loginModeText");
  const demoBox = document.getElementById("demoCredentialsBox");
  const forgotBtn = document.getElementById("btnForgotPassword");

  if (!state.firebaseEnabled) {
    if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-400";
    if (txt) txt.textContent = "Mode Demo Lokal (Belum Online)";
    demoBox?.classList.remove("hidden");
    setElText("demoEmailHint", ADMIN_CONFIG.demoCredentials.email);
    setElText("demoPassHint", ADMIN_CONFIG.demoCredentials.password);

    let savedSession = null;
    try {
      const rawSession = sessionStorage.getItem(DEMO_SESSION_KEY);
      savedSession = rawSession ? JSON.parse(rawSession) : null;
    } catch {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    }
    if (savedSession) {
      state.user = savedSession;
      loadLocalStore();
      updateAdminIdentityUI();
      showScreen("app");
      switchTab("ringkasan");
      renderAll();
      renderStatistik(true);
    } else {
      showScreen("login");
    }
    return;
  }

  if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-400";
  if (txt) {
    txt.textContent = isCloudinaryConfigured()
      ? "Firebase + Cloudinary (Online Aman)"
      : "Firebase Auth (Online Aman)";
  }
  forgotBtn?.classList.remove("hidden");

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(app);
    state.db = getFirestore(app);
    state.firebaseReady = true;

    onAuthStateChanged(
      state.auth,
      async (user) => {
        if (isAuthorizedAdminUser(user)) {
          state.user = user;
          setLoginError("");
          updateAdminIdentityUI();
          showScreen("app");
          switchTab(state.activeTab || "ringkasan");
          attachFirestoreListeners();
        } else {
          clearListeners();
          state.user = null;
          if (user && !user.isAnonymous) {
            setLoginError("Akun ini tidak terdaftar dalam daftar Admin resmi Desa Sukapura.");
            try {
              await signOut(state.auth);
            } catch {
              // Abaikan
            }
          }
          showScreen("login");
        }
      },
      (authErr) => {
        console.error("Auth state listener error:", authErr);
        setLoginError(mapAuthError(authErr));
        showScreen("login");
      }
    );
  } catch (err) {
    console.error("Init Firebase gagal:", err);
    if (dot) dot.className = "w-2 h-2 rounded-full bg-red-400";
    if (txt) txt.textContent = "Konfigurasi Firebase Bermasalah";
    setLoginError("Gagal menghubungkan Firebase. Periksa isi js/firebase-config.js.");
    showScreen("login");
  }
};

// -------------------------------------------------------------------------
// H. NAVIGASI, MODAL & HANDLER FORM
// -------------------------------------------------------------------------
const switchTab = (tab) => {
  state.activeTab = tab;
  document.querySelectorAll(".admin-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`tab-${tab}`)?.classList.remove("hidden");

  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle("bg-padi-500", active);
    btn.classList.toggle("text-desa-950", active);
    btn.classList.toggle("font-extrabold", active);
    btn.classList.toggle("text-desa-100", !active);
    btn.classList.toggle("hover:bg-white/10", !active);
  });

  const meta = TAB_META[tab] || TAB_META.ringkasan;
  setElText("topbarTitle", meta[0]);
  setElText("topbarSubtitle", meta[1]);
  if (tab === "struktur") renderStruktur();
  if (tab === "keuangan") renderKeuangan();
  if (tab === "statistik") renderStatistik(true);
  toggleSidebar(false);
};

const toggleSidebar = (open) => {
  const aside = document.getElementById("adminSidebar");
  const overlay = document.getElementById("sidebarOverlay");
  if (!aside || !overlay) return;
  if (open) {
    aside.classList.remove("-translate-x-full");
    overlay.classList.remove("hidden");
  } else {
    aside.classList.add("-translate-x-full");
    overlay.classList.add("hidden");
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
  document.getElementById("modalAdminDialogContent").innerHTML = html;
  openModal("modalAdminDialog");
};

const clearBeritaPhoto = () => {
  state.tempBeritaFoto = "";
  const input = document.getElementById("inputFotoBerita");
  if (input) input.value = "";
  document.getElementById("previewFotoBeritaImg")?.classList.add("hidden");
  document.getElementById("previewFotoBeritaBox")?.classList.remove("hidden");
  document.getElementById("btnClearFotoBerita")?.classList.add("hidden");
};

const openBeritaModal = (id = "") => {
  clearBeritaPhoto();
  document.getElementById("editBeritaId").value = id;
  if (id) {
    const b = state.liveBerita.find((x) => x.id === id);
    if (!b) return;
    document.getElementById("modalBeritaTitle").textContent = "Edit Berita / Pengumuman";
    document.getElementById("beritaJudul").value = b.judul || "";
    document.getElementById("beritaKategori").value = b.kategori || "Pengumuman";
    document.getElementById("beritaPenulis").value = b.penulis || "Admin Pemdes Sukapura";
    document.getElementById("beritaIsi").value = b.isi || "";
    document.getElementById("beritaPinned").checked = Boolean(b.pinned);
    if (isSafeImageSrc(b.foto)) {
      state.tempBeritaFoto = b.foto;
      const img = document.getElementById("previewFotoBeritaImg");
      img.src = b.foto;
      img.classList.remove("hidden");
      document.getElementById("previewFotoBeritaBox").classList.add("hidden");
      document.getElementById("btnClearFotoBerita").classList.remove("hidden");
    }
  } else {
    document.getElementById("modalBeritaTitle").textContent = "Terbitkan Berita / Pengumuman";
    document.getElementById("formAdminBerita").reset();
    document.getElementById("beritaPenulis").value = "Admin Pemdes Sukapura";
  }
  openModal("modalAdminBerita");
};

const openTanggapanModal = (id) => {
  const l = state.liveLaporan.find((x) => x.id === id);
  if (!l) return;
  document.getElementById("tanggapanLaporanId").value = l.id;
  document.getElementById("tanggapanStatus").value = l.status || "Menunggu Verifikasi";
  document.getElementById("tanggapanCatatan").value = l.tanggapanAdmin || "";
  document.getElementById("tanggapanPreviewBox").innerHTML = `
    <p class="font-bold text-slate-900">${escapeHtml(l.kategori)} — ${escapeHtml(l.alamat)}</p>
    <p class="text-slate-600">${escapeHtml(l.keterangan)}</p>
    <p class="text-slate-400">Pelapor: ${escapeHtml(l.pelapor)}</p>`;
  openModal("modalTanggapan");
};

const openDaruratStatusModal = (id) => {
  const d = state.liveDarurat.find((x) => x.id === id);
  if (!d) return;
  document.getElementById("editDaruratId").value = d.id;
  document.getElementById("daruratStatus").value = d.status || "Menunggu Respon";
  document.getElementById("daruratCatatan").value = d.catatanAdmin || "";
  openModal("modalDaruratStatus");
};

const updateKeuanganPreview = () => {
  const pagu = Math.max(0, Number(document.getElementById("keuPagu")?.value) || 0);
  const real = Math.max(0, Number(document.getElementById("keuRealisasi")?.value) || 0);
  const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;

  document.getElementById("keuPreviewPagu").textContent = formatRupiah(pagu);
  document.getElementById("keuPreviewReal").textContent = formatRupiah(real);
  document.getElementById("keuPreviewPersen").textContent = `${pct}%`;
  document.getElementById("keuPreviewBar").style.width = `${Math.min(100, pct)}%`;
  document.getElementById("keuPreviewWarn").classList.toggle("hidden", !(pagu > 0 && real > pagu));
};

const openKeuanganItemModal = (idx = -1) => {
  const map = getEffectiveKeuanganMap();
  const year = ensureSelectedKeuanganYear(map);
  if (!year) {
    showToast("Tambahkan tahun anggaran terlebih dahulu.", "info");
    return;
  }

  document.getElementById("editKeuanganIdx").value = String(idx);
  document.getElementById("modalKeuanganSub").textContent = `Rincian APBDes Tahun Anggaran ${year}`;

  if (idx >= 0 && map[year]?.[idx]) {
    const it = map[year][idx];
    document.getElementById("modalKeuanganTitle").textContent = "Edit Item Anggaran";
    document.getElementById("keuKode").value = it.kode || "";
    document.getElementById("keuTipe").value = it.tipe || "Belanja";
    document.getElementById("keuBidang").value = it.bidang || "";
    document.getElementById("keuUraian").value = it.uraian || "";
    document.getElementById("keuPagu").value = it.pagu || 0;
    document.getElementById("keuRealisasi").value = it.realisasi || 0;
  } else {
    document.getElementById("modalKeuanganTitle").textContent = "Tambah Item Anggaran";
    document.getElementById("formAdminKeuangan").reset();
    document.getElementById("editKeuanganIdx").value = "-1";
    document.getElementById("keuTipe").value = "Belanja";
    document.getElementById("keuPagu").value = "";
    document.getElementById("keuRealisasi").value = "0";
  }

  refreshBidangSuggestions();
  updateKeuanganPreview();
  openModal("modalAdminKeuangan");
};

const openTambahTahunModal = () => {
  const years = getSortedKeuanganYears().map(Number);
  const nextYear = years.length ? Math.max(...years) + 1 : new Date().getFullYear();
  document.getElementById("inputTahunBaru").value = String(nextYear);
  document.getElementById("selectTemplateTahun").value = "clone-zero";
  openModal("modalTambahTahun");
};

const renderStrukturColorSwatches = () => {
  const wrap = document.getElementById("strColorSwatches");
  if (!wrap) return;
  const activeKey = state.tempStrukturColor.join(",");
  wrap.innerHTML = AVATAR_COLOR_PRESETS.map((p, idx) => {
    const selected = p.colors.join(",") === activeKey;
    return `
      <button type="button" onclick="siduruAdmin.selectStrukturColor(${idx})"
              title="${escapeHtml(p.label)}"
              class="w-8 h-8 rounded-xl border-2 transition ${selected ? "border-slate-900 scale-110 ring-2 ring-slate-300" : "border-white shadow"}"
              style="background: linear-gradient(135deg, ${p.colors[0]}, ${p.colors[1]});">
      </button>`;
  }).join("");
};

const updateStrukturAvatarPreview = () => {
  const wrap = document.getElementById("strAvatarPreviewWrap");
  const img = document.getElementById("strFotoPreviewImg");
  const initEl = document.getElementById("strAvatarInitials");
  const clearBtn = document.getElementById("btnClearFotoStruktur");
  if (!wrap || !img || !initEl) return;

  wrap.style.background = `linear-gradient(135deg, ${state.tempStrukturColor[0]}, ${state.tempStrukturColor[1]})`;
  initEl.textContent = getInitials(document.getElementById("strNama")?.value || "DS");

  const showImg =
    (state.tempStrukturFotoMode === "upload" ||
      state.tempStrukturFotoMode === "url" ||
      state.tempStrukturFotoMode === "existing-doc") &&
    isSafeImageSrc(state.tempStrukturFotoData);

  if (showImg) {
    img.src = state.tempStrukturFotoData;
    img.classList.remove("hidden");
    initEl.classList.add("hidden");
    clearBtn?.classList.remove("hidden");
  } else {
    img.src = "";
    img.classList.add("hidden");
    initEl.classList.remove("hidden");
    clearBtn?.classList.add("hidden");
  }
};

const clearStrukturPhoto = () => {
  state.tempStrukturFotoData = "";
  state.tempStrukturFotoMode = "none";
  const fileEl = document.getElementById("inputFotoStruktur");
  const urlEl = document.getElementById("strFotoUrl");
  if (fileEl) fileEl.value = "";
  if (urlEl) urlEl.value = "";
  updateStrukturAvatarPreview();
};

const openStrukturModal = (idx = -1, preselectSlot = "") => {
  const list = getEffectiveStrukturList();
  document.getElementById("editStrukturIdx").value = String(idx);
  document.getElementById("inputFotoStruktur").value = "";
  state.tempStrukturExistingDocId = "";
  state.tempStrukturExistingVer = 0;

  if (idx >= 0 && list[idx]) {
    const m = list[idx];
    document.getElementById("modalStrukturTitle").textContent = "Edit Pegawai / Kader";
    document.getElementById("strNama").value = m.nama || "";
    document.getElementById("strJabatan").value = m.jabatan || "";
    document.getElementById("strKategori").value = m.kategori || "Pimpinan & Perangkat";
    document.getElementById("strBaganSlot").value = m.baganSlot || "";
    document.getElementById("strWa").value = m.wa || "";
    document.getElementById("strWilayah").value = m.wilayah || "";
    document.getElementById("strTugas").value = m.tugas || "";
    state.tempStrukturColor =
      Array.isArray(m.color) && m.color.length >= 2
        ? [m.color[0], m.color[1]]
        : ["#064e3b", "#047857"];

    if (m.fotoDocId) {
      state.tempStrukturExistingDocId = m.fotoDocId;
      state.tempStrukturExistingVer = Number(m.fotoVer) || 0;
      const resolved = getResolvedFotoForMember(m);
      state.tempStrukturFotoData = resolved;
      state.tempStrukturFotoMode = resolved ? "existing-doc" : "none";
      document.getElementById("strFotoUrl").value = "";
    } else if (isSafeImageSrc(m.foto)) {
      state.tempStrukturFotoData = m.foto;
      state.tempStrukturFotoMode = m.foto.startsWith("data:image/") ? "upload" : "url";
      document.getElementById("strFotoUrl").value = m.foto.startsWith("data:image/") ? "" : m.foto;
    } else {
      state.tempStrukturFotoData = "";
      state.tempStrukturFotoMode = "none";
      document.getElementById("strFotoUrl").value = "";
    }
  } else {
    document.getElementById("modalStrukturTitle").textContent = "Tambah Pegawai / Kader";
    document.getElementById("formAdminStruktur").reset();
    document.getElementById("editStrukturIdx").value = "-1";
    document.getElementById("strKategori").value = "Pimpinan & Perangkat";
    document.getElementById("strBaganSlot").value = preselectSlot || "";
    document.getElementById("strFotoUrl").value = "";
    state.tempStrukturFotoData = "";
    state.tempStrukturFotoMode = "none";
    state.tempStrukturColor = ["#064e3b", "#047857"];
  }

  renderStrukturColorSwatches();
  updateStrukturAvatarPreview();
  openModal("modalAdminStruktur");
};

const updateItem = async (type, id, patch) => {
  if (state.firebaseReady && state.user) {
    await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS[type], id), patch);
    return;
  }
  const mapKey = {
    laporan: "liveLaporan",
    lapak: "liveLapak",
    berita: "liveBerita",
    darurat: "liveDarurat"
  };
  const arr = state[mapKey[type]];
  const item = arr.find((x) => x.id === id);
  if (item) Object.assign(item, patch);
  saveLocalStore();
  renderAll();
};

const bindEvents = () => {
  document.getElementById("formLoginAdmin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setLoginError("");
    const email = document.getElementById("adminEmail").value.trim();
    const pass = document.getElementById("adminPassword").value;
    const btn = document.getElementById("btnSubmitLogin");
    btn.disabled = true;

    try {
      if (!state.firebaseEnabled) {
        if (
          email.toLowerCase() === ADMIN_CONFIG.demoCredentials.email.toLowerCase() &&
          pass === ADMIN_CONFIG.demoCredentials.password
        ) {
          const demoUser = { uid: "demo-admin-local", email, isDemo: true };
          sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
          state.user = demoUser;
          loadLocalStore();
          updateAdminIdentityUI();
          showScreen("app");
          switchTab("ringkasan");
          renderAll();
          renderStatistik(true);
          showToast("Masuk dalam Mode Demo Lokal.", "info");
        } else {
          setLoginError("Email atau kata sandi demo tidak sesuai.");
        }
        return;
      }

      if (!isAuthorizedEmail(email)) {
        setLoginError("Email ini tidak termasuk dalam daftar Admin resmi di js/firebase-config.js.");
        return;
      }

      await signInWithEmailAndPassword(state.auth, email, pass);
      showToast("Berhasil masuk ke Panel Admin SIDURU!", "success");
    } catch (err) {
      setLoginError(mapAuthError(err));
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("inputFotoBerita")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const useCloud = state.firebaseReady && isCloudinaryConfigured();
      showToast("Memproses foto berita...", "info");
      const dataUrl = await compressImageFile(
        file,
        useCloud ? 1280 : 720,
        useCloud ? 0.82 : 0.65,
        useCloud
      );
      state.tempBeritaFoto = dataUrl;
      const img = document.getElementById("previewFotoBeritaImg");
      img.src = dataUrl;
      img.classList.remove("hidden");
      document.getElementById("previewFotoBeritaBox").classList.add("hidden");
      document.getElementById("btnClearFotoBerita").classList.remove("hidden");
      showToast(
        useCloud
          ? "Foto siap diunggah ke Cloudinary saat berita disimpan."
          : "Foto berita siap diterbitkan.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Gagal memproses foto.", "error");
    }
  });

  document.getElementById("inputFotoStruktur")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const useCloud = state.firebaseReady && isCloudinaryConfigured();
      showToast("Memproses foto pegawai...", "info");
      const dataUrl = await compressImageFile(
        file,
        useCloud ? 600 : 320,
        useCloud ? 0.82 : 0.65,
        useCloud
      );
      state.tempStrukturFotoData = dataUrl;
      state.tempStrukturFotoMode = "upload";
      document.getElementById("strFotoUrl").value = "";
      updateStrukturAvatarPreview();
      showToast(
        useCloud
          ? "Foto pegawai siap diunggah ke Cloudinary saat disimpan."
          : "Foto pegawai siap disimpan.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Gagal memproses foto pegawai.", "error");
    }
  });

  document.getElementById("formAdminStruktur")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnSaveStruktur");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      const idx = Number(document.getElementById("editStrukturIdx").value);
      const list = getEffectiveStrukturList();
      const existing = idx >= 0 && list[idx] ? list[idx] : null;
      const memberId = existing?.id || `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const urlInputVal = document.getElementById("strFotoUrl").value.trim();
      if (state.tempStrukturFotoMode === "url" && urlInputVal && !isSafeImageSrc(urlInputVal)) {
        throw new Error("Tautan foto harus diawali ./ , assets/ , https:// , atau http://");
      }

      const newSlot = document.getElementById("strBaganSlot").value || "";
      const memberObj = {
        id: memberId,
        nama: document.getElementById("strNama").value.trim(),
        jabatan: document.getElementById("strJabatan").value.trim(),
        kategori: document.getElementById("strKategori").value,
        wilayah: document.getElementById("strWilayah").value.trim(),
        tugas: document.getElementById("strTugas").value.trim(),
        wa: document.getElementById("strWa").value.trim(),
        foto: "",
        color: [...state.tempStrukturColor]
      };
      if (newSlot) memberObj.baganSlot = newSlot;

      let oldPhotoDocToDelete = "";

      if (state.tempStrukturFotoMode === "upload" && state.tempStrukturFotoData) {
        if (state.firebaseReady && state.user) {
          if (isCloudinaryConfigured() && state.tempStrukturFotoData.startsWith("data:image/")) {
            // Simpan foto ke Cloudinary CDN dan simpan URL-nya di memberObj.foto
            if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto...';
            showToast("Mengunggah foto pegawai ke Cloudinary...", "info");
            const cloudUrl = await uploadImageToCloudinary(state.tempStrukturFotoData, "struktur");
            memberObj.foto = cloudUrl;
            // Hapus dokumen foto lama di Firestore jika sebelumnya memakai penyimpanan base64 lama
            if (existing?.fotoDocId) oldPhotoDocToDelete = existing.fotoDocId;
          } else {
            // Fallback penyimpanan dokumen foto terpisah di Firestore bila Cloudinary nonaktif
            const fotoDocId = existing?.fotoDocId || `struktur_foto_${memberId}`;
            const fotoVer = Date.now();
            await setDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, fotoDocId), {
              dataUrl: state.tempStrukturFotoData,
              updatedAt: fotoVer,
              updatedBy: state.user.email || "Admin"
            });
            memberObj.fotoDocId = fotoDocId;
            memberObj.fotoVer = fotoVer;
            state.strukturPhotoCache.set(`${fotoDocId}:${fotoVer}`, state.tempStrukturFotoData);
          }
        } else {
          memberObj.foto = state.tempStrukturFotoData;
        }
      } else if (state.tempStrukturFotoMode === "existing-doc" && state.tempStrukturExistingDocId) {
        memberObj.fotoDocId = state.tempStrukturExistingDocId;
        memberObj.fotoVer = state.tempStrukturExistingVer;
      } else if (state.tempStrukturFotoMode === "url" && urlInputVal) {
        memberObj.foto = urlInputVal;
        if (existing?.fotoDocId) oldPhotoDocToDelete = existing.fotoDocId;
      } else if (existing?.fotoDocId) {
        oldPhotoDocToDelete = existing.fotoDocId;
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...';

      if (newSlot) {
        list.forEach((item, i) => {
          if (i !== idx && item.baganSlot === newSlot) delete item.baganSlot;
        });
      }

      if (idx >= 0 && list[idx]) {
        list[idx] = memberObj;
      } else {
        list.push(memberObj);
      }

      await persistStrukturList(list);

      if (oldPhotoDocToDelete && state.firebaseReady && state.user) {
        try {
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, oldPhotoDocToDelete));
        } catch (delErr) {
          console.warn("Gagal menghapus foto lama:", delErr?.code || delErr?.message);
        }
      }

      closeModal("modalAdminStruktur");
      showToast(idx >= 0 ? "Data pegawai berhasil diperbarui!" : "Pegawai / kader baru ditambahkan!", "success");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Gagal menyimpan data pegawai.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  document.getElementById("formStatistikDesa")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnSaveStatistik");
    btn.disabled = true;
    try {
      await persistStatistik({
        penduduk: document.getElementById("statInputPenduduk").value.trim(),
        kk: document.getElementById("statInputKK").value.trim(),
        dusun: document.getElementById("statInputDusun").value.trim(),
        rwRt: document.getElementById("statInputRwRt").value.trim()
      });
      showToast("Statistik Hero Beranda berhasil diperbarui!", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menyimpan statistik desa.", "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("formAdminKeuangan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnSaveKeuangan");
    btn.disabled = true;
    try {
      const map = getEffectiveKeuanganMap();
      const year = ensureSelectedKeuanganYear(map);
      if (!year) throw new Error("Pilih tahun anggaran terlebih dahulu.");

      const idx = Number(document.getElementById("editKeuanganIdx").value);
      const item = {
        kode: document.getElementById("keuKode").value.trim(),
        tipe: document.getElementById("keuTipe").value === "Pendapatan" ? "Pendapatan" : "Belanja",
        bidang: document.getElementById("keuBidang").value.trim(),
        uraian: document.getElementById("keuUraian").value.trim(),
        pagu: Math.max(0, Math.round(Number(document.getElementById("keuPagu").value) || 0)),
        realisasi: Math.max(0, Math.round(Number(document.getElementById("keuRealisasi").value) || 0))
      };

      const rows = Array.isArray(map[year]) ? [...map[year]] : [];
      if (idx >= 0 && rows[idx]) {
        rows[idx] = item;
      } else {
        rows.push(item);
      }
      map[year] = rows;

      await persistKeuanganMap(map);
      closeModal("modalAdminKeuangan");
      showToast(idx >= 0 ? "Item anggaran berhasil diperbarui!" : "Item anggaran baru ditambahkan!", "success");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Gagal menyimpan item anggaran.", "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("formTambahTahun")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const tahun = String(document.getElementById("inputTahunBaru").value || "").trim();
      const template = document.getElementById("selectTemplateTahun").value;
      if (!/^\d{4}$/.test(tahun)) {
        showToast("Masukkan tahun 4 digit yang valid (contoh: 2027).", "error");
        return;
      }

      const map = getEffectiveKeuanganMap();
      if (map[tahun]) {
        showToast(`Tahun Anggaran ${tahun} sudah ada.`, "info");
        return;
      }

      const activeYear = ensureSelectedKeuanganYear(map);
      const baseRows = activeYear && Array.isArray(map[activeYear]) ? map[activeYear] : [];

      if (template === "clone-zero") {
        map[tahun] = baseRows.map((x) => ({ ...x, realisasi: 0 }));
      } else if (template === "clone-full") {
        map[tahun] = cloneData(baseRows);
      } else {
        map[tahun] = [];
      }

      state.selectedTahunKeuangan = tahun;
      await persistKeuanganMap(map);
      closeModal("modalTambahTahun");
      showToast(`Tahun Anggaran ${tahun} berhasil dibuat!`, "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menambahkan tahun anggaran baru.", "error");
    }
  });

  document.getElementById("formTanggapan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("tanggapanLaporanId").value;
    const status = document.getElementById("tanggapanStatus").value;
    const tanggapanAdmin = document.getElementById("tanggapanCatatan").value.trim();
    const btn = document.getElementById("btnSaveTanggapan");
    btn.disabled = true;
    try {
      await updateItem("laporan", id, {
        status,
        tanggapanAdmin,
        ditanggapiPada: Date.now(),
        ditanggapiOleh: state.user?.email || "Admin Desa"
      });
      closeModal("modalTanggapan");
      showToast("Status & tanggapan resmi berhasil disimpan!", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menyimpan tanggapan laporan.", "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("formAdminBerita")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("editBeritaId").value;
    const btn = document.getElementById("btnSaveBerita");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    if (btn) btn.disabled = true;

    try {
      let fotoUrl = state.tempBeritaFoto || "";
      // Unggah foto baru ke Cloudinary hanya jika masih berupa Data URL lokal
      if (fotoUrl.startsWith("data:image/") && state.firebaseReady && isCloudinaryConfigured()) {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto...';
        showToast("Mengunggah foto berita ke Cloudinary...", "info");
        fotoUrl = await uploadImageToCloudinary(fotoUrl, "berita");
      }

      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...';

      const payload = {
        judul: document.getElementById("beritaJudul").value.trim(),
        kategori: document.getElementById("beritaKategori").value,
        penulis: document.getElementById("beritaPenulis").value.trim() || "Admin Pemdes Sukapura",
        isi: document.getElementById("beritaIsi").value.trim(),
        foto: fotoUrl,
        pinned: document.getElementById("beritaPinned").checked
      };

      if (editId) {
        await updateItem("berita", editId, { ...payload, updatedAt: Date.now() });
        showToast("Berita berhasil diperbarui!", "success");
      } else {
        const newDoc = { ...payload, authorUid: state.user?.uid || "admin", tanggal: Date.now() };
        if (state.firebaseReady && state.user) {
          await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.berita), newDoc);
        } else {
          state.liveBerita.unshift({ id: "loc-b-" + Date.now(), ...newDoc, isLive: true });
          saveLocalStore();
          renderAll();
        }
        showToast("Berita resmi berhasil diterbitkan!", "success");
      }
      clearBeritaPhoto();
      closeModal("modalAdminBerita");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Gagal menyimpan berita.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }
  });

  document.getElementById("formDaruratStatus")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editDaruratId").value;
    const status = document.getElementById("daruratStatus").value;
    const catatanAdmin = document.getElementById("daruratCatatan").value.trim();
    try {
      await updateItem("darurat", id, { status, catatanAdmin, updatedAt: Date.now() });
      closeModal("modalDaruratStatus");
      showToast("Status Pos Darurat berhasil diperbarui.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal memperbarui status darurat.", "error");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      [
        "modalTanggapan",
        "modalAdminBerita",
        "modalDaruratStatus",
        "modalAdminKeuangan",
        "modalTambahTahun",
        "modalAdminStruktur",
        "modalAdminDialog"
      ].forEach(closeModal);
      toggleSidebar(false);
    }
  });

  // Tutup modal admin ketika area latar belakang (backdrop) diklik
  [
    "modalTanggapan",
    "modalAdminBerita",
    "modalDaruratStatus",
    "modalAdminKeuangan",
    "modalTambahTahun",
    "modalAdminStruktur",
    "modalAdminDialog"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (e) => {
      if (e.target === el) closeModal(id);
    });
  });
};

// -------------------------------------------------------------------------
// I. API PUBLIK window.siduruAdmin
// -------------------------------------------------------------------------
window.siduruAdmin = {
  switchTab,
  toggleSidebar,
  openModal,
  closeModal,
  clearBeritaPhoto,
  openBeritaModal,
  openTanggapanModal,
  openDaruratStatusModal,
  openKeuanganItemModal,
  openTambahTahunModal,
  updateKeuanganPreview,
  refreshBidangSuggestions,
  updateStatistikPreview,
  openStrukturModal,
  clearStrukturPhoto,
  updateStrukturAvatarPreview,
  renderStruktur,
  renderKeuangan,
  renderLaporan,
  renderLapak,
  renderBerita,

  selectStrukturColor(presetIdx) {
    const preset = AVATAR_COLOR_PRESETS[presetIdx];
    if (!preset) return;
    state.tempStrukturColor = [...preset.colors];
    renderStrukturColorSwatches();
    updateStrukturAvatarPreview();
  },

  onStrukturFotoUrlInput() {
    const val = document.getElementById("strFotoUrl")?.value.trim() || "";
    if (!val) {
      if (state.tempStrukturFotoMode === "url") {
        state.tempStrukturFotoData = "";
        state.tempStrukturFotoMode = "none";
      }
      updateStrukturAvatarPreview();
      return;
    }
    state.tempStrukturFotoData = val;
    state.tempStrukturFotoMode = "url";
    updateStrukturAvatarPreview();
  },

  async moveStruktur(idx, dir) {
    const list = getEffectiveStrukturList();
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    try {
      const tmp = list[idx];
      list[idx] = list[target];
      list[target] = tmp;
      await persistStrukturList(list);
      showToast("Urutan pegawai diperbarui.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal mengubah urutan pegawai.", "error");
    }
  },

  confirmDeleteStruktur(idx) {
    const list = getEffectiveStrukturList();
    const m = list[idx];
    if (!m) return;
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-user-xmark"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus Personel dari Struktur?</h3>
        <p class="text-xs text-slate-500"><strong>${escapeHtml(m.nama)}</strong> (${escapeHtml(m.jabatan)}) akan dihapus dari daftar struktur organisasi.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeDeleteStruktur(${idx})" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDeleteStruktur(idx) {
    closeModal("modalAdminDialog");
    try {
      const list = getEffectiveStrukturList();
      const removed = list[idx];
      if (!removed) return;
      list.splice(idx, 1);
      await persistStrukturList(list);
      if (removed.fotoDocId && state.firebaseReady && state.user) {
        try {
          await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, removed.fotoDocId));
        } catch (delErr) {
          console.warn("Gagal menghapus dokumen foto pegawai:", delErr?.code || delErr?.message);
        }
      }
      showToast(`${removed.nama} dihapus dari Struktur Organisasi.`, "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menghapus personel.", "error");
    }
  },

  confirmResetStruktur() {
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-rotate-left"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Kembalikan Struktur ke Default?</h3>
        <p class="text-xs text-slate-500">Seluruh editan &amp; foto upload dari Panel Admin akan dihapus dan website kembali memakai daftar di <code>js/data.js</code>.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeResetStruktur()" class="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-xs text-white">Ya, Reset</button>
      </div>`);
  },

  async executeResetStruktur() {
    closeModal("modalAdminDialog");
    try {
      const oldPhotoIds = Array.isArray(state.customStruktur)
        ? state.customStruktur.map((m) => m.fotoDocId).filter(Boolean)
        : [];
      if (state.firebaseReady && state.user) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "struktur"));
        await Promise.all(
          oldPhotoIds.map((pid) =>
            deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, pid)).catch(() => {})
          )
        );
      } else {
        state.customStruktur = null;
        saveLocalStore();
        renderStruktur();
      }
      state.strukturPhotoCache.clear();
      showToast("Struktur organisasi dikembalikan ke default js/data.js.", "info");
    } catch (err) {
      console.error(err);
      showToast("Gagal mereset struktur organisasi.", "error");
    }
  },

  exportStrukturCSV() {
    const list = getEffectiveStrukturList();
    const lines = [
      ["No", "Nama Lengkap", "Jabatan", "Kategori", "Posisi Bagan", "Wilayah/Unit", "No. WhatsApp", "Tugas Pokok"]
        .map(csvCell)
        .join(",")
    ];
    list.forEach((m, i) => {
      lines.push(
        [i + 1, m.nama, m.jabatan, m.kategori, m.baganSlot || "-", m.wilayah, m.wa, m.tugas]
          .map(csvCell)
          .join(",")
      );
    });
    downloadFile(
      `Struktur-Organisasi-${IDENTITAS_DESA.namaDesa.replace(/\s+/g, "-")}.csv`,
      "\uFEFF" + lines.join("\n"),
      "text/csv;charset=utf-8;"
    );
    showToast("Data Struktur Organisasi (CSV) berhasil diunduh.", "success");
  },

  onChangeTahunKeuangan() {
    state.selectedTahunKeuangan = document.getElementById("adminSelectTahunKeuangan")?.value || "";
    renderKeuangan();
  },

  confirmDeleteKeuanganItem(idx) {
    const map = getEffectiveKeuanganMap();
    const year = ensureSelectedKeuanganYear(map);
    const it = map[year]?.[idx];
    if (!it) return;
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-trash-can"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus Item Anggaran?</h3>
        <p class="text-xs text-slate-500"><strong>${escapeHtml(it.kode)}</strong> — ${escapeHtml(it.uraian)}</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeDeleteKeuanganItem(${idx})" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDeleteKeuanganItem(idx) {
    closeModal("modalAdminDialog");
    try {
      const map = getEffectiveKeuanganMap();
      const year = ensureSelectedKeuanganYear(map);
      if (!year || !map[year]?.[idx]) return;
      map[year].splice(idx, 1);
      await persistKeuanganMap(map);
      showToast("Item anggaran berhasil dihapus.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menghapus item anggaran.", "error");
    }
  },

  confirmDeleteTahunKeuangan() {
    const map = getEffectiveKeuanganMap();
    const years = getSortedKeuanganYears(map);
    const year = ensureSelectedKeuanganYear(map);
    if (years.length <= 1) {
      showToast("Minimal harus tersisa 1 tahun anggaran.", "info");
      return;
    }
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-calendar-xmark"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus Tahun Anggaran ${escapeHtml(year)}?</h3>
        <p class="text-xs text-slate-500">Seluruh ${(map[year] || []).length} item rekening pada tahun ${escapeHtml(year)} akan dihapus.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeDeleteTahunKeuangan('${escapeHtml(year)}')" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDeleteTahunKeuangan(year) {
    closeModal("modalAdminDialog");
    try {
      const map = getEffectiveKeuanganMap();
      if (Object.keys(map).length <= 1) return;
      delete map[year];
      state.selectedTahunKeuangan = "";
      await persistKeuanganMap(map);
      showToast(`Tahun Anggaran ${year} berhasil dihapus.`, "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menghapus tahun anggaran.", "error");
    }
  },

  confirmResetKeuangan() {
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-rotate-left"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Kembalikan APBDes ke Default?</h3>
        <p class="text-xs text-slate-500">Seluruh perubahan data keuangan dari Panel Admin akan dihapus dan kembali memakai isi file <code>js/data.js</code>.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeResetKeuangan()" class="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-xs text-white">Ya, Reset</button>
      </div>`);
  },

  async executeResetKeuangan() {
    closeModal("modalAdminDialog");
    try {
      if (state.firebaseReady && state.user) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "keuangan"));
      } else {
        state.customKeuangan = null;
        saveLocalStore();
        state.selectedTahunKeuangan = "";
        renderKeuangan();
        renderStatistik(false);
      }
      showToast("Data keuangan dikembalikan ke default js/data.js.", "info");
    } catch (err) {
      console.error(err);
      showToast("Gagal mereset data keuangan.", "error");
    }
  },

  exportKeuanganAdminCSV() {
    const map = getEffectiveKeuanganMap();
    const year = ensureSelectedKeuanganYear(map);
    const items = map[year] || [];
    const lines = [
      ["Tahun", "Kode Rek", "Jenis", "Bidang", "Uraian", "Pagu (Rp)", "Realisasi (Rp)", "Capaian (%)"].map(csvCell).join(",")
    ];
    items.forEach((it) => {
      const pct = it.pagu > 0 ? Math.round((it.realisasi / it.pagu) * 100) : 0;
      lines.push([year, it.kode, it.tipe, it.bidang, it.uraian, it.pagu, it.realisasi, `${pct}%`].map(csvCell).join(","));
    });
    downloadFile(`APBDes-Sukapura-${year}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
    showToast(`Rekap APBDes ${year} (CSV) berhasil diunduh.`, "success");
  },

  confirmResetStatistik() {
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-rotate-left"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Kembalikan Statistik ke Default?</h3>
        <p class="text-xs text-slate-500">Angka penduduk, KK, dusun, &amp; RW/RT akan kembali memakai nilai bawaan di <code>js/data.js</code>.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeResetStatistik()" class="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-xs text-white">Ya, Reset</button>
      </div>`);
  },

  async executeResetStatistik() {
    closeModal("modalAdminDialog");
    try {
      if (state.firebaseReady && state.user) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, "statistik"));
      } else {
        state.customStatistik = null;
        saveLocalStore();
        renderStatistik(true);
      }
      showToast("Statistik Hero dikembalikan ke default js/data.js.", "info");
    } catch (err) {
      console.error(err);
      showToast("Gagal mereset statistik.", "error");
    }
  },

  togglePasswordVisibility() {
    const inp = document.getElementById("adminPassword");
    const ico = document.getElementById("eyeIcon");
    if (!inp || !ico) return;
    if (inp.type === "password") {
      inp.type = "text";
      ico.className = "fa-regular fa-eye-slash";
    } else {
      inp.type = "password";
      ico.className = "fa-regular fa-eye";
    }
  },

  fillDemoCredentials() {
    document.getElementById("adminEmail").value = ADMIN_CONFIG.demoCredentials.email;
    document.getElementById("adminPassword").value = ADMIN_CONFIG.demoCredentials.password;
  },

  async requestPasswordReset() {
    if (!state.firebaseReady || !state.auth) return;
    const email = document.getElementById("adminEmail").value.trim();
    if (!email) {
      setLoginError("Masukkan email admin resmi terlebih dahulu untuk kirim tautan reset kata sandi.");
      return;
    }
    try {
      await sendPasswordResetEmail(state.auth, email);
      showToast("Tautan reset password dikirim ke email admin.", "success");
    } catch (err) {
      setLoginError(mapAuthError(err));
    }
  },

  async logout() {
    clearListeners();
    if (state.firebaseReady && state.auth) {
      try {
        await signOut(state.auth);
      } catch (err) {
        console.error(err);
      }
    } else {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    }
    state.user = null;
    document.getElementById("adminPassword").value = "";
    showScreen("login");
    showToast("Anda telah keluar dari Panel Admin.", "info");
  },

  setFilterStatusLaporan(val) {
    const sel = document.getElementById("adminFilterStatusLaporan");
    if (sel) sel.value = val;
    renderLaporan();
  },

  previewImageByLaporan(id) {
    const l = getAllLaporan().find((x) => x.id === id);
    if (!l || !isSafeImageSrc(l.foto)) return;
    showDialog(`
      <div class="space-y-3">
        <img src="${escapeHtml(l.foto)}" alt="Bukti laporan" class="w-full max-h-[65vh] object-contain rounded-2xl bg-slate-100" />
        <p class="text-xs font-bold text-slate-800">${escapeHtml(l.alamat)}</p>
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">Tutup</button>
      </div>`);
  },

  async toggleVerifyLapak(id, nextVerified) {
    try {
      await updateItem("lapak", id, { verified: nextVerified });
      showToast(nextVerified ? "Lapak UMKM ditandai Terverifikasi!" : "Verifikasi lapak dibatalkan.", "success");
    } catch {
      showToast("Gagal memperbarui status verifikasi lapak.", "error");
    }
  },

  async togglePinBerita(id, nextPinned) {
    try {
      await updateItem("berita", id, { pinned: nextPinned });
      showToast(nextPinned ? "Berita disematkan di posisi paling atas!" : "Sematan berita dilepas.", "success");
    } catch {
      showToast("Gagal mengubah sematan berita.", "error");
    }
  },

  confirmDelete(type, id) {
    const labelMap = {
      laporan: "Laporan Warga",
      lapak: "Lapak UMKM",
      berita: "Berita / Pengumuman",
      darurat: "Log Pos Darurat"
    };
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-trash-can"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus ${labelMap[type] || "Data"}?</h3>
        <p class="text-xs text-slate-500">Tindakan ini permanen dan data akan langsung hilang dari website publik.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeDelete('${escapeHtml(type)}', '${escapeHtml(id)}')" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Ya, Hapus</button>
      </div>`);
  },

  async executeDelete(type, id) {
    closeModal("modalAdminDialog");
    try {
      if (state.firebaseReady && state.user) {
        await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS[type], id));
      } else {
        const mapKey = {
          laporan: "liveLaporan",
          lapak: "liveLapak",
          berita: "liveBerita",
          darurat: "liveDarurat"
        };
        state[mapKey[type]] = state[mapKey[type]].filter((x) => x.id !== id);
        saveLocalStore();
        renderAll();
      }
      showToast("Data berhasil dihapus.", "success");
    } catch (err) {
      console.error(err);
      showToast("Gagal menghapus data.", "error");
    }
  },

  exportLaporanCSV() {
    const rows = getAllLaporan();
    const lines = [
      ["Tanggal", "Pelapor", "Kategori", "Lokasi", "Status", "Dukungan", "Keterangan", "Tanggapan Admin"]
        .map(csvCell)
        .join(",")
    ];
    rows.forEach((l) => {
      lines.push(
        [formatTanggal(l.createdAt), l.pelapor, l.kategori, l.alamat, l.status, l.dukungan || 0, l.keterangan, l.tanggapanAdmin || ""]
          .map(csvCell)
          .join(",")
      );
    });
    downloadFile(
      `Rekap-Laporan-SIDURU-${new Date().toISOString().slice(0, 10)}.csv`,
      "\uFEFF" + lines.join("\n"),
      "text/csv;charset=utf-8;"
    );
    showToast("Rekap laporan warga (CSV) berhasil diunduh.", "success");
  },

  exportLapakCSV() {
    const rows = getAllLapak();
    const lines = [
      ["Nama Usaha", "Jenis", "Pemilik", "WhatsApp", "Harga", "Alamat", "Terverifikasi", "Deskripsi"]
        .map(csvCell)
        .join(",")
    ];
    rows.forEach((u) => {
      lines.push(
        [u.namaUsaha, u.jenis, u.pemilik, u.whatsapp, u.harga || "", u.alamat, u.verified ? "Ya" : "Tidak", u.deskripsi]
          .map(csvCell)
          .join(",")
      );
    });
    downloadFile(
      `Data-UMKM-SIDURU-${new Date().toISOString().slice(0, 10)}.csv`,
      "\uFEFF" + lines.join("\n"),
      "text/csv;charset=utf-8;"
    );
    showToast("Data UMKM Lapak Warga (CSV) berhasil diunduh.", "success");
  },

  downloadBackupJSON() {
    const backup = {
      exportedAt: new Date().toISOString(),
      desa: IDENTITAS_DESA.namaDesa,
      mode: state.firebaseReady ? "firebase" : "local-demo",
      statistik: getEffectiveStatistik(),
      struktur: getBackupStrukturList(),
      keuangan: getEffectiveKeuanganMap(),
      laporan: state.liveLaporan,
      lapak: state.liveLapak,
      berita: state.liveBerita,
      darurat: state.liveDarurat
    };
    downloadFile(
      `Backup-SIDURU-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
      "application/json"
    );
    showToast("Backup JSON berhasil diunduh.", "success");
  },

  confirmResetLocalData() {
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl">
          <i class="fa-solid fa-rotate-left"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">Reset Data Demo Lokal?</h3>
        <p class="text-xs text-slate-500">Menghapus seluruh kiriman uji coba, editan struktur, statistik &amp; keuangan yang tersimpan di browser ini.</p>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="siduruAdmin.closeModal('modalAdminDialog')" class="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button onclick="siduruAdmin.executeResetLocalData()" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-xs text-white">Reset Sekarang</button>
      </div>`);
  },

  executeResetLocalData() {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    state.liveBerita = [];
    state.liveLaporan = [];
    state.liveLapak = [];
    state.liveDarurat = [];
    state.customStatistik = null;
    state.customKeuangan = null;
    state.customStruktur = null;
    state.strukturPhotoCache.clear();
    state.selectedTahunKeuangan = "";
    closeModal("modalAdminDialog");
    renderAll();
    renderStatistik(true);
    showToast("Data demo lokal berhasil dibersihkan.", "info");
  }
};

window.addEventListener("DOMContentLoaded", () => {
  applyIdentitas();
  bindEvents();
  initAuthAndMode();
});