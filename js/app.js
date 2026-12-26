/**
 * =========================================================================
 * BERKAS: js/app.js
 * FUNGSI: Logika utama website publik SIDURU Desa Sukapura (Poin A–H):
 *         - Billboard / Spanduk Beranda multi-slide
 *         - Pelayanan Online (Resmi & Situs Eksternal)
 *         - Unduh Formulir Kependudukan + Pintas INSAN Karawang
 *         - Galeri 0–5 foto (Berita & Lapak) dan wajib 1–5 foto (Laporan)
 *         - Deep link pendek (?b=, ?l=, ?r=) + Share (Salin, WA, FB, Email, IG)
 *         - Notifikasi WA Admin Laporan (default 085885380809, dikelola di Admin)
 *         - Perbaikan penuh sinkronisasi Pos Darurat, Layanan, & siduru_pengaturan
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
  DATA_LAYANAN_ONLINE,
  INSAN_FORMULIR_URL,
  DATA_FORMULIR,
  DATA_BILLBOARD,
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
  LOCAL_STORAGE_KEY,
  applyLocalOverrides,
  attachPengaturanListener,
  getPrimaryWaAdmin,
  getWaAdminList,
  loadLocalStoreRaw,
  mergeLocalStore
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
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  increment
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
  <svg viewBox="0 0 100 120" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-label="Kabupaten Karawang">
    <path d="M50 4 L92 18 V62 C92 92 68 108 50 116 C32 108 8 92 8 62 V18 Z" fill="#065f46" stroke="#f59e0b" stroke-width="5"/>
    <rect x="20" y="84" width="60" height="16" rx="4" fill="#f59e0b"/>
    <text x="50" y="95" font-size="8.5" font-weight="900" fill="#022c22" text-anchor="middle">KARAWANG</text>
  </svg>`;

// -------------------------------------------------------------------------
// B. KONSTANTA & UTILITAS
// -------------------------------------------------------------------------
const SUPPORTED_STORAGE_KEY = "siduru_supported_laporan_v1";
const CHECKLIST_STORAGE_KEY = "siduru_layanan_checklist_v1";
const LOCAL_UID_KEY = "siduru_local_uid";
const MAX_PHOTOS = 5;

const KATEGORI_STRUKTUR = ["Semua", "Pimpinan & Perangkat", "BPD & Lembaga", "Kadus & RT/RW", "Kader Posyandu"];
const KATEGORI_BERITA = ["Semua", "Pengumuman", "Pemerintahan", "Pembangunan", "Kesehatan", "Ekonomi & UMKM"];
const KATEGORI_LAPORAN = ["Semua", "Penerangan Jalan (PJU)", "Perbaikan Jalan", "Pengerukan / Irigasi", "Kebersihan & Sampah", "Keamanan & Sosial", "Aspirasi Lainnya"];
const JENIS_LAPAK = ["Semua", "Kuliner & Makanan", "Jasa & Bengkel", "Pertanian & Hasil Bumi", "Warung & Fashion", "Kerajinan & Lainnya"];
const DONUT_COLORS = ["#047857", "#f59e0b", "#0284c7", "#7c3aed", "#dc2626", "#0d9488", "#ea580c"];

const escapeHtml = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const jsAttr = (val = "") =>
  escapeHtml(String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, " "));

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

const isSafeUrl = (url = "") => {
  const s = String(url || "").trim();
  if (!s) return false;
  return (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("#") ||
    s.startsWith("./")
  );
};

const getItemPhotos = (item) => {
  if (!item) return [];
  if (Array.isArray(item.fotos) && item.fotos.length) {
    return item.fotos.filter(isSafeImageSrc).slice(0, MAX_PHOTOS);
  }
  if (isSafeImageSrc(item.foto)) return [item.foto];
  return [];
};

const normalizeWA = (phone = "") => {
  let clean = String(phone ?? "").replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "62" + clean.slice(1);
  else if (clean.startsWith("8")) clean = "62" + clean;
  return clean;
};

const makeWaUrl = (phone, msg = "") =>
  `https://wa.me/${normalizeWA(phone)}?text=${encodeURIComponent(msg)}`;

const buildShareUrl = (type, id) => {
  const key = type === "berita" ? "b" : type === "lapak" ? "l" : "r";
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?${key}=${encodeURIComponent(id)}`;
};

const formatRupiah = (val = 0) => "Rp " + Math.round(Number(val) || 0).toLocaleString("id-ID");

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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const getInitials = (name = "") => {
  const skip = new Set(["h.", "hj.", "bd.", "dr.", "drs.", "ir.", "kh."]);
  const words = String(name || "").trim().split(/\s+/).filter((w) => w && !skip.has(w.toLowerCase()));
  const pool = words.length ? words : String(name || "DS").trim().split(/\s+/);
  return pool.slice(0, 2).map((w) => (w[0] || "").toUpperCase()).join("") || "DS";
};

const setElText = (id, val) => {
  const el = document.getElementById(id);
  if (el && val !== undefined && val !== null) el.textContent = String(val);
};

const setElHref = (id, val) => {
  const el = document.getElementById(id);
  if (el && val && isSafeUrl(val)) el.href = val;
};

const readArrayProp = (obj, keys = []) => {
  if (!obj || typeof obj !== "object") return [];
  for (const k of keys) if (Array.isArray(obj[k])) return obj[k];
  return [];
};

/**
 * Perbaikan Bug A: Membaca kunci waAmbulance, waKoordinatorDamkar, telDamkarResmi
 * secara sinkron dengan js/data.js.
 */
const getDaruratTargetContact = (jenis = "") => {
  const j = String(jenis || "").toLowerCase();
  const isFire = j.includes("kebakaran") || j.includes("damkar") || j.includes("api");

  if (KONTAK_TUJUAN_FORM_DARURAT && typeof KONTAK_TUJUAN_FORM_DARURAT === "object") {
    if (isFire) {
      return {
        nama: "Koordinator Damkar / Pos Desa",
        wa: String(
          KONTAK_TUJUAN_FORM_DARURAT.waKoordinatorDamkar ||
            KONTAK_TUJUAN_FORM_DARURAT.waAmbulance ||
            ""
        ),
        tel: String(KONTAK_TUJUAN_FORM_DARURAT.telDamkarResmi || "113")
      };
    }
    return {
      nama: "Sopir / PJ Ambulance Desa",
      wa: String(
        KONTAK_TUJUAN_FORM_DARURAT.waAmbulance ||
          KONTAK_TUJUAN_FORM_DARURAT.wa ||
          KONTAK_TUJUAN_FORM_DARURAT.whatsapp ||
          KONTAK_TUJUAN_FORM_DARURAT.waKoordinatorDamkar ||
          KONTAK_TUJUAN_FORM_DARURAT.telepon ||
          KONTAK_TUJUAN_FORM_DARURAT.nomor ||
          ""
      ),
      tel: "112"
    };
  }
  const fallbackPos = Array.isArray(DATA_DARURAT)
    ? DATA_DARURAT.find((d) => d.isWA && d.nomor)
    : null;
  return {
    nama: fallbackPos?.nama || `Pos Siaga ${IDENTITAS_DESA.namaDesa}`,
    wa: String(fallbackPos?.nomor || fallbackPos?.wa || ""),
    tel: "112"
  };
};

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
        if (!forCloud && dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.42);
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

const copyTextSafe = async (text, label = "Tautan") => {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} berhasil disalin!`, "success");
    return true;
  } catch {
    showDialog(`
      <div class="space-y-3 text-center">
        <h3 class="font-extrabold text-sm text-slate-900">Salin ${escapeHtml(label)}</h3>
        <textarea readonly rows="3" class="w-full text-xs bg-slate-100 rounded-xl p-3 select-all text-slate-700 border border-slate-200">${escapeHtml(text)}</textarea>
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Tutup</button>
      </div>`);
    return false;
  }
};

// -------------------------------------------------------------------------
// C. STATE & PENYIMPANAN LOKAL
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
    // Abaikan jika penyimpanan browser penuh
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
  layananTab: "surat",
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
  filterFormulirKategori: "Semua",
  activeLayananId: Array.isArray(DATA_LAYANAN) && DATA_LAYANAN[0]?.id ? DATA_LAYANAN[0].id : "kk",
  checklistState: loadJsonSafe(CHECKLIST_STORAGE_KEY, {}),
  supportedIds: new Set(Array.isArray(loadJsonSafe(SUPPORTED_STORAGE_KEY, [])) ? loadJsonSafe(SUPPORTED_STORAGE_KEY, []) : []),

  tempPhotos: { laporan: [], lapak: [] },
  galleries: {},
  billboardIdx: 0,
  billboardTimer: null,
  deepLinkPending: null,
  deepLinkOpened: false
};

const loadLocalStore = () => {
  applyLocalOverrides();
  const data = loadLocalStoreRaw();
  state.liveBerita = Array.isArray(data.liveBerita) ? data.liveBerita : [];
  state.liveLaporan = Array.isArray(data.liveLaporan) ? data.liveLaporan : [];
  state.liveLapak = Array.isArray(data.liveLapak) ? data.liveLapak : [];
  state.liveDarurat = Array.isArray(data.liveDarurat) ? data.liveDarurat : [];
};

const saveLocalStore = () => {
  try {
    mergeLocalStore({
      liveBerita: state.liveBerita,
      liveLaporan: state.liveLaporan,
      liveLapak: state.liveLapak,
      liveDarurat: state.liveDarurat
    });
  } catch {
    showToast("Memori lokal browser penuh. Hapus sebagian foto lama.", "error");
  }
};

const getAllBerita = () =>
  [...state.liveBerita, ...(Array.isArray(SEED_BERITA) ? SEED_BERITA : [])].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0)
  );

const getAllLaporan = () =>
  [...state.liveLaporan, ...(Array.isArray(SEED_LAPORAN) ? SEED_LAPORAN : [])].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );

const getAllLapak = () =>
  [...state.liveLapak, ...(Array.isArray(SEED_LAPAK) ? SEED_LAPAK : [])].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );

const getActiveBillboards = () =>
  (Array.isArray(DATA_BILLBOARD) ? DATA_BILLBOARD : [])
    .filter((b) => b && b.aktif !== false && (b.judul || b.foto))
    .sort((a, b) => (Number(a.urutan) || 99) - (Number(b.urutan) || 99));

const setConnectionBadge = (mode, text) => {
  const dot = document.getElementById("connDot");
  const txt = document.getElementById("connText");
  if (!dot || !txt) return;
  txt.textContent = text;
  if (mode === "online") dot.className = "w-2 h-2 rounded-full bg-emerald-400";
  else if (mode === "connecting") dot.className = "w-2 h-2 rounded-full bg-amber-300 animate-pulse";
  else if (mode === "local") dot.className = "w-2 h-2 rounded-full bg-amber-400";
  else dot.className = "w-2 h-2 rounded-full bg-red-400";
};

// -------------------------------------------------------------------------
// D. IDENTITAS DESA & KONEKSI REAL-TIME FIREBASE
// -------------------------------------------------------------------------
const applyIdentitasDesa = () => {
  const id = IDENTITAS_DESA;
  setElText("topAlamatText", id.alamatSingkat);
  setElHref("topAlamatLink", id.googleMapsUrl);
  setElText("topJamLayanan", id.jamLayananTopbar);

  const telClean = String(id.teleponResmi || "").replace(/\D/g, "");
  const topKontak = document.getElementById("topKontakLink");
  if (topKontak) {
    if (telClean.length >= 6) {
      topKontak.classList.remove("hidden");
      topKontak.href = makeWaUrl(telClean, `Halo ${id.namaPemdes}, saya ingin bertanya melalui portal SIDURU.`);
      setElText("topKontakText", id.teleponResmi);
    } else {
      topKontak.classList.add("hidden");
    }
  }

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

  const kantorTelWrap = document.getElementById("kantorTeleponWrap");
  if (kantorTelWrap) {
    if (telClean.length >= 6) {
      kantorTelWrap.classList.remove("hidden");
      setElText("kantorTeleponText", id.teleponResmi);
      setElHref("kantorTeleponLink", makeWaUrl(telClean, `Assalamu'alaikum ${id.namaPemdes}, saya menghubungi melalui SIDURU.`));
    } else {
      kantorTelWrap.classList.add("hidden");
    }
  }

  setElHref("kantorMapsBtn", id.googleMapsUrl);
  setElText("petaCardTitle", `Kantor ${id.namaDesa}`);
  setElText("petaCardSub", id.wilayahRingkas);
  setElHref("petaCardLink", id.googleMapsUrl);

  setElText("footerNamaDesa", id.namaDesa);
  setElHref("footerMapsLink", id.googleMapsUrl);
  setElText("footerEmailText", id.emailResmi || "-");
  setElText("footerKontakText", id.teleponResmi || "-");

  const footerDesc = document.getElementById("footerDeskripsi");
  if (footerDesc) {
    footerDesc.innerHTML = `<strong>${escapeHtml(id.akronimPanjang)}</strong> — Platform keterbukaan informasi publik, layanan masyarakat, pos tanggap darurat, dan katalog UMKM ${escapeHtml(id.alamatLengkap)}.`;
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
  if (imgK) {
    if (id.logo?.kemendes && isSafeImageSrc(id.logo.kemendes)) {
      imgK.classList.remove("hidden");
      fbK?.classList.add("hidden");
      if (imgK.getAttribute("src") !== id.logo.kemendes) imgK.src = id.logo.kemendes;
    } else {
      imgK.classList.add("hidden");
      fbK?.classList.remove("hidden");
    }
  }
  if (imgKr) {
    if (id.logo?.karawang && isSafeImageSrc(id.logo.karawang)) {
      imgKr.classList.remove("hidden");
      fbKr?.classList.add("hidden");
      if (imgKr.getAttribute("src") !== id.logo.karawang) imgKr.src = id.logo.karawang;
    } else {
      imgKr.classList.add("hidden");
      fbKr?.classList.remove("hidden");
    }
  }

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
  sel.innerHTML = years.map((y) => `<option value="${escapeHtml(y)}">Tahun Anggaran ${escapeHtml(y)}</option>`).join("");
  sel.value = years.includes(prev) ? prev : years[0];
};

const updateHeroStats = () => {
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
  const belanja = (Array.isArray(DATA_KEUANGAN[latest]) ? DATA_KEUANGAN[latest] : []).filter((x) => x.tipe === "Belanja");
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
    try { fn(); } catch { /* ignore */ }
  });
  state.unsubs = [];
};

const withTimeout = (promise, ms, timeoutMessage) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
    Promise.resolve(promise).then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });

const waitForInitialAuthUser = async (auth, timeoutMs = 6000) => {
  if (auth.currentUser) return auth.currentUser;
  if (typeof auth.authStateReady === "function") {
    try { await withTimeout(auth.authStateReady(), timeoutMs, "timeout: auth"); } catch { /* ignore */ }
    return auth.currentUser || null;
  }
  return new Promise((resolve) => {
    let settled = false;
    let unsub = null;
    const finish = (u) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof unsub === "function") try { unsub(); } catch { /* ignore */ }
      resolve(u || null);
    };
    const timer = setTimeout(() => finish(auth.currentUser || null), timeoutMs);
    try { unsub = onAuthStateChanged(auth, (u) => finish(u), () => finish(null)); } catch { finish(null); }
  });
};

const mapFirebaseInitError = (err) => {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
    return { badge: "Aktifkan Anonim", message: "Login Anonymous belum aktif di Firebase Console (Authentication → Sign-in method → Anonymous)." };
  }
  if (code === "auth/unauthorized-domain") {
    return { badge: "Domain Ditolak", message: `Domain "${window.location.hostname}" belum terdaftar di Authorized Domains Firebase.` };
  }
  if (code === "auth/network-request-failed") {
    return { badge: "Cek Internet", message: "Gagal menghubungi server Firebase Auth. Periksa koneksi internet Anda." };
  }
  if (code.includes("invalid-api-key") || code.includes("api-key-not-valid")) {
    return { badge: "API Key Salah", message: "Konfigurasi apiKey pada js/firebase-config.js tidak valid." };
  }
  if (msg.startsWith("timeout:")) {
    return { badge: "Koneksi Lambat", message: "Koneksi ke Firebase melewati batas waktu. Ketuk status koneksi untuk mencoba lagi." };
  }
  return { badge: "Koneksi Terputus", message: `Gagal terhubung ke Firebase (${code || msg || "error"}).` };
};

const attachFirestoreListeners = () => {
  if (!state.db) return;
  clearFirestoreListeners();
  state.deniedCollections = [];

  const onErr = (label) => (err) => {
    console.warn(`SIDURU listener (${label}):`, err?.code || err?.message);
    if (err?.code === "permission-denied") {
      if (!state.deniedCollections.includes(label)) state.deniedCollections.push(label);
      state.connectionError = `Akses ditolak pada koleksi: ${state.deniedCollections.join(", ")}.`;
      setConnectionBadge("error", "Cek Rules Firestore");
    }
  };

  state.unsubs.push(
    attachPengaturanListener(
      state.db,
      () => {
        applyIdentitasDesa();
        renderBillboard();
        renderStruktur();
        renderKeuangan();
        renderLayanan();
        renderLayananOnline();
        renderFormulir();
        renderDarurat();
      },
      onErr("pengaturan")
    )
  );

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
        tryOpenPendingDeepLink();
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
        tryOpenPendingDeepLink();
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
        rows.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.tanggal || 0) - (a.tanggal || 0));
        state.liveBerita = rows;
        renderHomePreview();
        renderBerita();
        tryOpenPendingDeepLink();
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
    applyIdentitasDesa();
    renderAllSections();
    tryOpenPendingDeepLink();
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
      const cred = await withTimeout(signInAnonymously(state.auth), 15000, "timeout: Login anonim Firebase");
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
    applyIdentitasDesa();
    renderAllSections();
    tryOpenPendingDeepLink();
  } finally {
    state.isConnecting = false;
  }
};

// -------------------------------------------------------------------------
// E. KOMPONEN BERSAMA: GALERI FOTO & TOMBOL BAGIKAN (POIN C, D, E)
// -------------------------------------------------------------------------
const renderGalleryHtml = (galleryId, photos = [], title = "") => {
  if (!photos.length) return "";
  state.galleries[galleryId] = { photos, idx: 0, title };

  return `
    <div id="gal-${escapeHtml(galleryId)}" class="space-y-2.5">
      <div class="relative rounded-2xl overflow-hidden bg-slate-900/95 border border-slate-200 aspect-[16/10] sm:aspect-[16/9] flex items-center justify-center group">
        <img id="gal-img-${escapeHtml(galleryId)}" src="${escapeHtml(photos[0])}" alt="${escapeHtml(title)}"
             onclick="siduruApp.zoomGallery('${jsAttr(galleryId)}')"
             class="w-full h-full object-contain cursor-zoom-in transition duration-200" />
        ${
          photos.length > 1
            ? `<button type="button" onclick="siduruApp.galleryStep('${jsAttr(galleryId)}', -1)"
                       class="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition" aria-label="Foto sebelumnya">
                 <i class="fa-solid fa-chevron-left text-xs"></i>
               </button>
               <button type="button" onclick="siduruApp.galleryStep('${jsAttr(galleryId)}', 1)"
                       class="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition" aria-label="Foto berikutnya">
                 <i class="fa-solid fa-chevron-right text-xs"></i>
               </button>
               <span id="gal-cnt-${escapeHtml(galleryId)}" class="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px] font-bold">1 / ${photos.length}</span>`
            : `<button type="button" onclick="siduruApp.zoomGallery('${jsAttr(galleryId)}')" class="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold"><i class="fa-solid fa-magnifying-glass-plus mr-1"></i>Perbesar</button>`
        }
      </div>
      ${
        photos.length > 1
          ? `<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
               ${photos
                 .map(
                   (src, i) => `
                   <button type="button" id="gal-th-${escapeHtml(galleryId)}-${i}"
                           onclick="siduruApp.galleryGo('${jsAttr(galleryId)}', ${i})"
                           class="w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition ${i === 0 ? "border-desa-700 opacity-100" : "border-transparent opacity-60 hover:opacity-90"}">
                     <img src="${escapeHtml(src)}" alt="Thumb ${i + 1}" class="w-full h-full object-cover" />
                   </button>`
                 )
                 .join("")}
             </div>`
          : ""
      }
    </div>`;
};

const renderShareBar = (type, id, title = "", summary = "") => {
  const shareUrl = buildShareUrl(type, id);
  const fullText = `${title}\n\n${summary ? summary.slice(0, 180) + (summary.length > 180 ? "…" : "") + "\n\n" : ""}Lihat selengkapnya: ${shareUrl}\n— SIDURU ${IDENTITAS_DESA.namaDesa}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(`[SIDURU ${IDENTITAS_DESA.namaDesa}] ${title}`)}&body=${encodeURIComponent(fullText)}`;

  return `
    <div class="pt-4 border-t border-slate-100 space-y-2">
      <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500"><i class="fa-solid fa-share-nodes mr-1"></i>Bagikan Tautan</p>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" onclick="siduruApp.copyShare('${jsAttr(shareUrl)}', 'Tautan')"
                class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-link"></i> Salin Link
        </button>
        <a href="${waHref}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
        </a>
        <a href="${fbHref}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-facebook"></i> Facebook
        </a>
        <a href="${mailHref}"
           class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-solid fa-envelope"></i> Email
        </a>
        <button type="button" onclick="siduruApp.shareInstagram('${jsAttr(fullText)}', '${jsAttr(shareUrl)}', '${jsAttr(title)}')"
                class="px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
          <i class="fa-brands fa-instagram text-sm"></i> Instagram
        </button>
      </div>
    </div>`;
};

// -------------------------------------------------------------------------
// F. RENDERER BILLBOARD BERANDA (POIN F)
// -------------------------------------------------------------------------
const renderBillboard = () => {
  const sec = document.getElementById("billboardSection");
  const track = document.getElementById("billboardTrack");
  const dots = document.getElementById("billboardDots");
  if (!sec || !track || !dots) return;

  const slides = getActiveBillboards();
  if (state.billboardTimer) {
    clearInterval(state.billboardTimer);
    state.billboardTimer = null;
  }

  if (!slides.length) {
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  if (state.billboardIdx >= slides.length) state.billboardIdx = 0;

  const s = slides[state.billboardIdx];
  const hasFoto = isSafeImageSrc(s.foto);
  const rawUrl = String(s.tombolUrl || "").trim();
  let ctaHtml = "";
  if (s.tombolLabel && rawUrl) {
    if (rawUrl.startsWith("#")) {
      const page = rawUrl.slice(1);
      ctaHtml = `<button type="button" onclick="siduruApp.navigate('${jsAttr(page)}')" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold transition shadow-sm">${escapeHtml(s.tombolLabel)} <i class="fa-solid fa-arrow-right text-[11px]"></i></button>`;
    } else if (isSafeUrl(rawUrl)) {
      ctaHtml = `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold transition shadow-sm">${escapeHtml(s.tombolLabel)} <i class="fa-solid fa-arrow-up-right-from-square text-[11px]"></i></a>`;
    }
  }

  track.innerHTML = `
    <div class="billboard-slide grid grid-cols-1 lg:grid-cols-12 items-stretch">
      <div class="lg:col-span-5 relative min-h-[210px] sm:min-h-[250px] bg-gradient-to-br from-desa-900 via-desa-800 to-emerald-700 overflow-hidden flex items-center justify-center">
        ${
          hasFoto
            ? `<img src="${escapeHtml(s.foto)}" alt="${escapeHtml(s.judul)}" class="w-full h-full object-cover absolute inset-0" />`
            : `<div class="p-8 text-center text-white space-y-2 relative z-10">
                 <div class="w-16 h-16 mx-auto rounded-2xl bg-padi-500/20 border border-padi-400/40 text-padi-400 flex items-center justify-center text-3xl">
                   <i class="fa-solid fa-landmark"></i>
                 </div>
                 <p class="text-xs font-black tracking-widest uppercase text-padi-400">${escapeHtml(IDENTITAS_DESA.namaPlatform)}</p>
                 <p class="text-sm font-bold text-white/90">${escapeHtml(IDENTITAS_DESA.namaDesa)}</p>
               </div>`
        }
      </div>
      <div class="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3.5 bg-white">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-1 rounded-full bg-padi-100 text-padi-700 text-[10px] font-black tracking-wider uppercase">
            <i class="fa-solid fa-star mr-1"></i>${escapeHtml(s.badge || "PENGUMUMAN UTAMA")}
          </span>
          ${
            slides.length > 1
              ? `<span class="text-[11px] font-bold text-slate-400">${state.billboardIdx + 1} / ${slides.length}</span>`
              : ""
          }
        </div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(s.judul)}</h2>
        ${s.ringkasan ? `<p class="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(s.ringkasan)}</p>` : ""}
        <div class="flex flex-wrap items-center gap-2.5 pt-1">
          ${ctaHtml}
          ${
            slides.length > 1
              ? `<div class="ml-auto flex items-center gap-1.5">
                   <button type="button" onclick="siduruApp.billboardStep(-1)" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition" aria-label="Spanduk sebelumnya"><i class="fa-solid fa-chevron-left text-xs"></i></button>
                   <button type="button" onclick="siduruApp.billboardStep(1)" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition" aria-label="Spanduk berikutnya"><i class="fa-solid fa-chevron-right text-xs"></i></button>
                 </div>`
              : ""
          }
        </div>
      </div>
    </div>`;

  dots.innerHTML =
    slides.length > 1
      ? slides
          .map(
            (_, i) =>
              `<button type="button" onclick="siduruApp.billboardGo(${i})" aria-label="Slide ${i + 1}" class="h-2 rounded-full transition-all ${
                i === state.billboardIdx ? "w-7 bg-desa-700" : "w-2 bg-slate-300 hover:bg-slate-400"
              }"></button>`
          )
          .join("")
      : "";

  if (slides.length > 1) {
    state.billboardTimer = setInterval(() => {
      if (state.currentPage !== "beranda") return;
      const box = document.getElementById("billboardSection");
      if (box && box.matches(":hover")) return;
      state.billboardIdx = (state.billboardIdx + 1) % slides.length;
      renderBillboard();
    }, 6500);
  }
};

// -------------------------------------------------------------------------
// G. RENDERER HALAMAN BERANDA, STRUKTUR, BERITA
// -------------------------------------------------------------------------
const renderHomePreview = () => {
  const olBox = document.getElementById("homeLayananOnlinePreview");
  if (olBox) {
    const olList = Array.isArray(DATA_LAYANAN_ONLINE) ? DATA_LAYANAN_ONLINE : [];
    olBox.innerHTML = olList
      .filter((x) => isSafeUrl(x.url))
      .slice(0, 5)
      .map(
        (x) => `
      <a href="${escapeHtml(x.url)}" target="_blank" rel="noopener noreferrer"
         class="card-hover p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br ${escapeHtml(x.warna || "from-desa-700 to-emerald-600")} text-white flex items-center justify-center shrink-0">
          <i class="fa-solid ${escapeHtml(x.icon || "fa-globe")}"></i>
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-extrabold text-slate-900 line-clamp-1">${escapeHtml(x.nama)}</p>
          <p class="text-[10px] font-semibold ${x.eksternal ? "text-amber-700" : "text-emerald-700"}">${x.eksternal ? "Situs Eksternal" : "Resmi"} • ${escapeHtml(x.kategori || "Online")}</p>
        </div>
        <i class="fa-solid fa-arrow-up-right-from-square text-[10px] text-slate-400 mt-1"></i>
      </a>`
      )
      .join("");
  }

  const bBox = document.getElementById("homeBeritaPreview");
  if (bBox) {
    const beritaPreview = getAllBerita().slice(0, 3);
    bBox.innerHTML = beritaPreview.length
      ? beritaPreview
          .map(
            (b) => `
      <button type="button" onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')"
              class="w-full text-left p-3.5 rounded-2xl bg-slate-50 hover:bg-desa-50 border border-slate-100 hover:border-desa-200 transition flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-white border border-slate-200 text-desa-700 flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
          ${
            getItemPhotos(b).length
              ? `<img src="${escapeHtml(getItemPhotos(b)[0])}" alt="" class="w-full h-full object-cover" />`
              : `<i class="fa-solid ${b.pinned ? "fa-thumbtack text-padi-600" : "fa-newspaper"}"></i>`
          }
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
      <button type="button" onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')"
              class="w-full text-left p-3.5 rounded-2xl bg-slate-50 hover:bg-orange-50 border border-slate-100 hover:border-orange-200 transition space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${stCls}">${escapeHtml(l.status)}</span>
          <span class="text-[10px] text-slate-400">${formatTanggal(l.createdAt)}</span>
        </div>
        <p class="text-xs font-extrabold text-slate-900 line-clamp-1">${escapeHtml(l.alamat)}</p>
        <p class="text-[11px] text-slate-600 line-clamp-2">${escapeHtml(l.keterangan)}</p>
      </button>`;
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
      ${hasFoto ? `<img src="${escapeHtml(m.foto)}" alt="${escapeHtml(m.nama)}" class="w-full h-full foto-pegawai-cover" />` : escapeHtml(getInitials(m?.nama || "DS"))}
    </div>`;
};

const renderStruktur = () => {
  const fBox = document.getElementById("filterStruktur");
  if (fBox) {
    fBox.innerHTML = KATEGORI_STRUKTUR.map((k) => {
      const active = state.filterStruktur === k;
      return `<button type="button" onclick="siduruApp.setFilterStruktur('${jsAttr(k)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${active ? "bg-desa-800 text-white border-desa-800 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:bg-desa-50"}">${escapeHtml(k)}</button>`;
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
        <div class="inline-flex flex-col items-center text-center p-3.5 rounded-2xl border ${highlight ? "bg-gradient-to-br from-desa-900 to-desa-700 text-white border-desa-800 shadow-lg min-w-[200px]" : "bg-desa-50/60 border-desa-200 text-slate-900 min-w-[165px] max-w-[210px]"}">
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

  const grid = document.getElementById("gridStruktur");
  if (!grid) return;
  const q = (document.getElementById("searchStruktur")?.value || "").trim().toLowerCase();
  const list = strukturList.filter((m) => {
    const mKat = state.filterStruktur === "Semua" || m.kategori === state.filterStruktur;
    const mQ = !q || [m.nama, m.jabatan, m.wilayah, m.tugas, m.kategori].some((v) => String(v || "").toLowerCase().includes(q));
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
      return `<button type="button" onclick="siduruApp.setFilterBerita('${jsAttr(k)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${active ? "bg-sky-700 text-white border-sky-700 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:bg-sky-50"}">${escapeHtml(k)}</button>`;
    }).join("");
  }

  const grid = document.getElementById("gridBerita");
  if (!grid) return;
  const q = (document.getElementById("searchBerita")?.value || "").trim().toLowerCase();
  const list = getAllBerita().filter((b) => {
    const mKat = state.filterBerita === "Semua" || b.kategori === state.filterBerita;
    const mQ = !q || [b.judul, b.isi, b.penulis, b.kategori].some((v) => String(v || "").toLowerCase().includes(q));
    return mKat && mQ;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada berita atau pengumuman yang cocok.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((b) => {
      const photos = getItemPhotos(b);
      const cover = photos[0] || "";
      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border ${b.pinned ? "border-padi-400 ring-1 ring-padi-400/50" : "border-slate-200/80"} shadow-soft flex flex-col justify-between">
          <div>
            <div onclick="siduruApp.openDetailBerita('${jsAttr(b.id)}')" class="cursor-pointer relative h-44 bg-gradient-to-br from-desa-900 to-sky-800 text-white p-4 flex flex-col justify-between overflow-hidden">
              ${
                cover
                  ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(b.judul)}" class="absolute inset-0 w-full h-full object-cover" />
                     <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/25"></div>`
                  : `<i class="fa-solid fa-newspaper text-6xl opacity-15 absolute right-4 bottom-2"></i>`
              }
              <div class="relative z-10 flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2.5 py-1 rounded-full bg-black/35 backdrop-blur text-[10px] font-bold uppercase tracking-wider">${escapeHtml(b.kategori)}</span>
                  ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-500 text-desa-950 text-[10px] font-black"><i class="fa-solid fa-thumbtack mr-0.5"></i>PENTING</span>' : ""}
                </div>
                ${photos.length > 1 ? `<span class="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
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
              Baca &amp; Bagikan <i class="fa-solid fa-arrow-right ml-1"></i>
            </button>
          </div>
        </article>`;
    })
    .join("");
};

const openDetailBerita = (id) => {
  const b = getAllBerita().find((x) => x.id === id);
  if (!b) return;
  const photos = getItemPhotos(b);
  const box = document.getElementById("detailBeritaContent");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 text-[11px] font-bold">${escapeHtml(b.kategori)}</span>
        ${b.pinned ? '<span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 text-[10px] font-black">PENTING</span>' : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="p-5 sm:p-6 space-y-4">
      ${renderGalleryHtml("berita-" + b.id, photos, b.judul)}
      <h2 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">${escapeHtml(b.judul)}</h2>
      <p class="text-xs text-slate-500"><i class="fa-solid fa-user-pen mr-1"></i>${escapeHtml(b.penulis)} • <i class="fa-regular fa-clock ml-2 mr-1"></i>${formatTanggal(b.tanggal)}</p>
      <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">${escapeHtml(b.isi)}</div>
      ${renderShareBar("berita", b.id, b.judul, b.isi)}
      <div class="pt-1 flex justify-end">
        <button type="button" onclick="siduruApp.closeModal('modalDetailBerita')" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">Tutup</button>
      </div>
    </div>`;
  openModal("modalDetailBerita");
};

// -------------------------------------------------------------------------
// H. DATA KEUANGAN DESA (APBDES) + D3.JS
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
  tip.style.left = `${Math.min(window.innerWidth - 220, Math.max(12, (event.clientX || 0) + 14))}px`;
  tip.style.top = `${Math.min(window.innerHeight - 90, Math.max(12, (event.clientY || 0) + 14))}px`;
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
  const data = Array.from(grouped.entries()).map(([label, value]) => ({ label, value })).filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((s, d) => s + d.value, 0);

  if (!data.length || total <= 0) {
    container.innerHTML = `<p class="text-xs text-slate-400">Belum ada data belanja.</p>`;
    legend.innerHTML = "";
    return;
  }

  if (typeof window.d3 !== "undefined") {
    container.innerHTML = "";
    const d3 = window.d3;
    const size = 240;
    const radius = size / 2;
    const inner = radius * 0.58;
    const svg = d3.select(container).append("svg").attr("viewBox", `0 0 ${size} ${size}`).attr("class", "w-full max-w-[240px] h-auto overflow-visible");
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
      .on("mousemove", (event, d) => {
        const pct = ((d.data.value / total) * 100).toFixed(1).replace(".", ",");
        showD3Tooltip(event, `<p class="font-bold text-padi-400">${escapeHtml(d.data.label)}</p><p class="mt-0.5">${formatRupiah(d.data.value)} (${pct}%)</p>`);
      })
      .on("mouseleave", function () {
        d3.select(this).transition().duration(140).attr("d", arc);
        hideD3Tooltip();
      });

    g.append("text").attr("text-anchor", "middle").attr("y", -4).attr("class", "fill-slate-400 text-[10px] font-bold").text("TOTAL BELANJA");
    g.append("text").attr("text-anchor", "middle").attr("y", 15).attr("class", "fill-slate-900 text-[15px] font-black").text(formatRupiahSingkat(total));
  } else {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center">Grafik membutuhkan koneksi D3.js.</p>`;
  }

  legend.innerHTML = data
    .map((d, i) => {
      const pct = ((d.value / total) * 100).toFixed(1).replace(".", ",");
      return `<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-100">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-3 h-3 rounded-full shrink-0" style="background:${DONUT_COLORS[i % DONUT_COLORS.length]}"></span>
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
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-10">Belum ada data pendapatan.</p>`;
    return;
  }
  if (typeof window.d3 === "undefined") {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-10">Grafik membutuhkan koneksi D3.js.</p>`;
    return;
  }

  container.innerHTML = "";
  const d3 = window.d3;
  const wrapWidth = Math.max(320, Math.min(680, container.clientWidth || 540));
  const margin = { top: 28, right: 16, bottom: 72, left: 60 };
  const width = wrapWidth - margin.left - margin.right;
  const height = 270 - margin.top - margin.bottom;

  const svg = d3.select(container).append("svg").attr("viewBox", `0 0 ${wrapWidth} 270`).attr("class", "w-full h-auto");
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

  g.append("g").call(d3.axisLeft(y).ticks(4).tickSize(-width).tickFormat("")).selectAll("line").attr("stroke", "#e2e8f0").attr("stroke-dasharray", "3 3");
  g.select(".domain").remove();
  g.append("g")
    .call(d3.axisLeft(y).ticks(4).tickFormat((v) => (v >= 1e9 ? `${(v / 1e9).toFixed(1).replace(".", ",")}M` : v >= 1e6 ? `${Math.round(v / 1e6)}Jt` : v >= 1e3 ? `${Math.round(v / 1e3)}Rb` : v)))
    .selectAll("text").attr("class", "fill-slate-500 text-[10px] font-semibold");

  g.append("g")
    .attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x0).tickFormat((s) => (s.length > 14 ? s.slice(0, 13) + "…" : s)))
    .selectAll("text").attr("transform", "rotate(-24)").style("text-anchor", "end").attr("class", "fill-slate-600 text-[10px] font-semibold");

  const groups = g.selectAll(".bar-group").data(data).enter().append("g").attr("transform", (d) => `translate(${x0(d.label)}, 0)`);
  ["pagu", "realisasi"].forEach((key) => {
    groups.append("rect")
      .attr("x", x1(key)).attr("y", (d) => y(d[key])).attr("width", x1.bandwidth())
      .attr("height", (d) => Math.max(0, height - y(d[key]))).attr("rx", 4)
      .attr("fill", key === "pagu" ? "#cbd5e1" : "#059669").style("cursor", "pointer")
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
  const items = Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : [];
  const tipe = document.getElementById("filterTipeKeuangan")?.value || "Semua";
  const q = (document.getElementById("searchKeuangan")?.value || "").trim().toLowerCase();
  const list = items.filter((it) => (tipe === "Semua" || it.tipe === tipe) && (!q || [it.kode, it.tipe, it.bidang, it.uraian].some((v) => String(v || "").toLowerCase().includes(q))));

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-xs text-slate-500">Tidak ada rincian anggaran yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((it) => {
      const pagu = Number(it.pagu) || 0;
      const real = Number(it.realisasi) || 0;
      const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;
      return `
        <tr class="hover:bg-slate-50/90 transition">
          <td class="py-3.5 px-4 font-mono font-bold text-slate-700 text-xs">${escapeHtml(it.kode)}</td>
          <td class="py-3.5 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${it.tipe === "Pendapatan" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}">${escapeHtml(it.tipe)}</span>
            <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(it.bidang)}</p>
          </td>
          <td class="py-3.5 px-4 font-medium text-slate-800 text-xs sm:text-sm">${escapeHtml(it.uraian)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 text-xs">${formatRupiah(pagu)}</td>
          <td class="py-3.5 px-4 text-right font-mono font-bold text-desa-800 text-xs">${formatRupiah(real)}</td>
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-1.5">
              <div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${pct >= 90 ? "bg-emerald-600" : pct >= 60 ? "bg-amber-500" : "bg-sky-500"} rounded-full" style="width:${Math.min(100, pct)}%"></div>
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
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2"><div class="h-full bg-emerald-600 rounded-full" style="width:${Math.min(100, belPct)}%"></div></div>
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
  if (!items.length) return showToast("Tidak ada data APBDes untuk diunduh.", "info");
  const lines = [["Tahun", "Kode Rek", "Jenis", "Bidang", "Uraian", "Anggaran (Rp)", "Realisasi (Rp)", "Capaian (%)"].map(csvCell).join(",")];
  items.forEach((it) => {
    const pagu = Number(it.pagu) || 0;
    const real = Number(it.realisasi) || 0;
    const pct = pagu > 0 ? Math.round((real / pagu) * 100) : 0;
    lines.push([year, it.kode, it.tipe, it.bidang, it.uraian, pagu, real, `${pct}%`].map(csvCell).join(","));
  });
  downloadFile(`APBDes-${IDENTITAS_DESA.namaDesa.replace(/\s+/g, "-")}-${year}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
  showToast(`Rekap APBDes ${year} (CSV) berhasil diunduh.`, "success");
};

// -------------------------------------------------------------------------
// I. LAYANAN SURAT, PELAYANAN ONLINE (POIN A), & UNDUH FORMULIR (POIN B)
// -------------------------------------------------------------------------
const switchLayananTab = (tab = "surat") => {
  state.layananTab = ["surat", "online", "formulir"].includes(tab) ? tab : "surat";
  ["surat", "online", "formulir"].forEach((t) => {
    const cap = t[0].toUpperCase() + t.slice(1);
    const panel = document.getElementById(`panelLayanan${cap}`);
    const btn = document.getElementById(`tabLayanan${cap}`);
    if (panel) panel.classList.toggle("hidden", t !== state.layananTab);
    if (btn) {
      btn.classList.toggle("bg-desa-800", t === state.layananTab);
      btn.classList.toggle("text-white", t === state.layananTab);
      btn.classList.toggle("shadow-sm", t === state.layananTab);
      btn.classList.toggle("text-slate-700", t !== state.layananTab);
      btn.classList.toggle("hover:bg-slate-100", t !== state.layananTab);
    }
  });
};

const renderLayanan = () => {
  const menuBox = document.getElementById("listLayananMenu");
  const detailBox = document.getElementById("detailLayananBox");
  if (!menuBox || !detailBox) return;

  const list = Array.isArray(DATA_LAYANAN) ? DATA_LAYANAN : [];
  if (!list.length) {
    menuBox.innerHTML = `<div class="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500">Daftar layanan belum tersedia.</div>`;
    detailBox.innerHTML = "";
    return;
  }

  const active = list.find((x) => x.id === state.activeLayananId) || list[0];
  state.activeLayananId = active.id;

  menuBox.innerHTML = list
    .map((l) => {
      const isActive = l.id === active.id;
      return `
        <button type="button" onclick="siduruApp.selectLayanan('${jsAttr(l.id)}')"
                class="w-full text-left p-4 rounded-2xl border transition flex items-center gap-3 ${isActive ? "bg-desa-800 text-white border-desa-800 shadow-md" : "bg-white text-slate-800 border-slate-200 hover:bg-desa-50"}">
          <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isActive ? "bg-white/20 text-padi-400" : "bg-indigo-50 text-indigo-700"}">
            <i class="fa-solid ${escapeHtml(l.icon || "fa-file-lines")}"></i>
          </span>
          <div class="min-w-0 flex-1">
            <p class="font-extrabold text-sm truncate">${escapeHtml(l.judul || l.nama || l.id)}</p>
            <p class="text-[11px] ${isActive ? "text-desa-100" : "text-slate-500"} truncate">${escapeHtml(l.sub || l.estimasi || "")}</p>
          </div>
          <i class="fa-solid fa-chevron-right text-xs ${isActive ? "text-padi-400" : "text-slate-300"}"></i>
        </button>`;
    })
    .join("");

  const title = active.judul || active.nama || "Layanan Desa";
  // Perbaikan Bug C: membaca sub, deskripsi, keterangan + tombol WA petugas
  const desc = active.sub || active.deskripsi || active.keterangan || "";
  const estimasi = active.estimasi || active.waktu || "1 Hari Kerja";
  const biaya = active.biaya || "GRATIS (Rp 0)";
  const pic = active.petugas || active.pj || "Kasi Pelayanan / Kantor Desa";
  const picWa = String(active.wa || "").replace(/\D/g, "");
  const syarat = readArrayProp(active, ["syarat", "persyaratan", "dokumen", "berkas"]);
  const alur = readArrayProp(active, ["alur", "langkah", "tahapan", "prosedur"]);
  const checkedMap = state.checklistState[active.id] || {};
  const checkedCount = syarat.reduce((s, _, i) => s + (checkedMap[i] ? 1 : 0), 0);
  const progressPct = syarat.length ? Math.round((checkedCount / syarat.length) * 100) : 0;

  detailBox.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold mb-2"><i class="fa-solid fa-clipboard-list"></i> Panduan Pengurusan</span>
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
                   ${checkedCount > 0 ? `<button type="button" onclick="siduruApp.resetChecklist('${jsAttr(active.id)}')" class="text-[11px] font-semibold text-red-600 hover:underline">Reset</button>` : ""}
                 </div>
               </div>
               <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-emerald-600 rounded-full transition-all duration-300" style="width:${progressPct}%"></div></div>
               <div class="space-y-2">
                 ${syarat.map((s, i) => {
                   const checked = Boolean(checkedMap[i]);
                   const text = typeof s === "string" ? s : s?.teks || s?.nama || String(s);
                   return `<label class="flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${checked ? "bg-emerald-50 border-emerald-200 text-emerald-950" : "bg-slate-50 border-slate-200/70 hover:bg-slate-100 text-slate-800"}">
                     <input type="checkbox" ${checked ? "checked" : ""} onchange="siduruApp.toggleChecklist('${jsAttr(active.id)}', ${i})" class="mt-0.5 w-4 h-4 rounded accent-emerald-600 shrink-0" />
                     <span class="text-xs sm:text-sm ${checked ? "line-through opacity-75" : "font-medium"}">${escapeHtml(text)}</span>
                   </label>`;
                 }).join("")}
               </div>
             </div>`
          : ""
      }
      ${
        alur.length
          ? `<div class="space-y-3">
               <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-route text-indigo-600 mr-1.5"></i>Alur Tahapan Pengurusan</h3>
               <ol class="space-y-2.5">
                 ${alur.map((step, i) => {
                   const text = typeof step === "string" ? step : step?.teks || step?.deskripsi || String(step);
                   return `<li class="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                     <span class="w-7 h-7 rounded-lg bg-desa-800 text-white font-black text-xs flex items-center justify-center shrink-0">${i + 1}</span>
                     <p class="text-xs sm:text-sm text-slate-700 leading-relaxed pt-0.5">${escapeHtml(text)}</p>
                   </li>`;
                 }).join("")}
               </ol>
             </div>`
          : ""
      }
      <div class="rounded-2xl bg-desa-50 border border-desa-200 p-4 text-xs text-desa-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p><i class="fa-solid fa-user-tie text-desa-700 mr-1.5"></i><strong>Penanggung Jawab:</strong> ${escapeHtml(pic)}</p>
        ${
          picWa.length >= 8
            ? `<a href="${makeWaUrl(picWa, `Assalamu'alaikum ${pic}, saya warga ${IDENTITAS_DESA.namaDesa} ingin bertanya terkait pengurusan "${title}".`)}" target="_blank" rel="noopener noreferrer"
                  class="shrink-0 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1.5 transition">
                 <i class="fa-brands fa-whatsapp text-sm"></i> Tanya Petugas via WA
               </a>`
            : ""
        }
      </div>
    </div>`;
};

const renderLayananOnline = () => {
  const grid = document.getElementById("gridLayananOnline");
  if (!grid) return;
  const list = (Array.isArray(DATA_LAYANAN_ONLINE) ? DATA_LAYANAN_ONLINE : []).filter((x) => isSafeUrl(x.url));
  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-slate-200">Belum ada tautan pelayanan online.</div>`;
    return;
  }
  grid.innerHTML = list
    .map(
      (x) => `
      <a href="${escapeHtml(x.url)}" target="_blank" rel="noopener noreferrer"
         class="card-hover bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4 group">
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${escapeHtml(x.warna || "from-desa-700 to-emerald-600")} text-white flex items-center justify-center text-xl shadow-sm">
              <i class="fa-solid ${escapeHtml(x.icon || "fa-globe")}"></i>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
              x.eksternal
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : "bg-emerald-50 text-emerald-800 border-emerald-200"
            }">${x.eksternal ? "Situs Eksternal" : "Portal Resmi"}</span>
          </div>
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${escapeHtml(x.kategori || "Online")} • ${escapeHtml(x.instansi || "")}</p>
            <h3 class="font-extrabold text-base text-slate-900 mt-0.5 group-hover:text-desa-800 transition">${escapeHtml(x.nama)}</h3>
            <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${escapeHtml(x.deskripsi || "")}</p>
          </div>
        </div>
        <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-desa-800">
          <span>Buka Layanan</span>
          <i class="fa-solid fa-arrow-up-right-from-square group-hover:translate-x-0.5 transition"></i>
        </div>
      </a>`
    )
    .join("");
};

const renderFormulir = () => {
  setElHref("linkInsanKarawang", INSAN_FORMULIR_URL);
  const fBox = document.getElementById("filterFormulir");
  const grid = document.getElementById("gridFormulir");
  if (!grid) return;

  const listAll = Array.isArray(DATA_FORMULIR) ? DATA_FORMULIR : [];
  const kats = ["Semua", ...new Set(listAll.map((x) => x.kategori || "Umum").filter(Boolean))];
  if (!kats.includes(state.filterFormulirKategori)) state.filterFormulirKategori = "Semua";

  if (fBox) {
    fBox.innerHTML = kats
      .map((k) => {
        const active = state.filterFormulirKategori === k;
        return `<button type="button" onclick="siduruApp.setFilterFormulir('${jsAttr(k)}')"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${active ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-200 hover:bg-indigo-50"}">${escapeHtml(k)}</button>`;
      })
      .join("");
  }

  const q = (document.getElementById("searchFormulir")?.value || "").trim().toLowerCase();
  const list = listAll.filter((f) => {
    const mK = state.filterFormulirKategori === "Semua" || (f.kategori || "Umum") === state.filterFormulirKategori;
    const mQ = !q || [f.judul, f.kode, f.kategori, f.keterangan, f.format].some((v) => String(v || "").toLowerCase().includes(q));
    return mK && mQ && isSafeUrl(f.url);
  });

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-slate-200">Tidak ada formulir yang cocok. Silakan cek halaman resmi INSAN Karawang di atas.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((f) => {
      const fmt = String(f.format || "PDF").toUpperCase();
      const isPortal = fmt === "PORTAL";
      return `
        <article class="card-hover bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between gap-4">
          <div class="space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="w-11 h-11 rounded-2xl ${isPortal ? "bg-indigo-100 text-indigo-700" : "bg-red-50 text-red-600"} flex items-center justify-center text-lg shrink-0">
                <i class="fa-solid ${isPortal ? "fa-globe" : fmt.includes("DOC") ? "fa-file-word" : "fa-file-pdf"}"></i>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black">${escapeHtml(fmt)}</span>
                ${f.ukuran ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">${escapeHtml(f.ukuran)}</span>` : ""}
              </div>
            </div>
            <div>
              <p class="text-[10px] font-bold uppercase text-slate-400">${escapeHtml(f.kategori || "Umum")}${f.kode ? ` • ${escapeHtml(f.kode)}` : ""}</p>
              <h3 class="font-extrabold text-sm text-slate-900 mt-0.5 leading-snug">${escapeHtml(f.judul)}</h3>
              ${f.keterangan ? `<p class="text-xs text-slate-600 mt-1 leading-relaxed">${escapeHtml(f.keterangan)}</p>` : ""}
            </div>
          </div>
          <a href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer"
             class="w-full py-2.5 px-3 rounded-xl ${isPortal ? "bg-indigo-700 hover:bg-indigo-800" : "bg-desa-800 hover:bg-desa-900"} text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
            <i class="fa-solid ${isPortal ? "fa-arrow-up-right-from-square" : "fa-download"}"></i>
            ${isPortal ? "Buka Portal Formulir" : "Unduh Formulir"}
          </a>
        </article>`;
    })
    .join("");
};

// -------------------------------------------------------------------------
// J. POS DARURAT (PERBAIKAN BUG B)
// -------------------------------------------------------------------------
const renderDarurat = () => {
  const grid = document.getElementById("gridPosDarurat");
  if (grid) {
    const list = Array.isArray(DATA_DARURAT) ? DATA_DARURAT : [];
    grid.innerHTML = list.length
      ? list
          .map((d) => {
            const nama = d.nama || d.judul || "Pos Siaga";
            const badge = d.badge || d.siaga || d.jam || "Siaga 24 Jam";
            const pj = d.pj || "";
            const desc = d.deskripsi || d.keterangan || "";
            const rawNomor = d.nomor || d.telepon || d.telp || d.wa || d.whatsapp || "";
            const tampilNomor = d.tampilNomor || rawNomor;
            const waNumber = d.isWA ? rawNomor : d.wa || d.whatsapp || "";
            const cleanTel = String(rawNomor || waNumber).replace(/\D/g, "");
            const hasWa = String(waNumber).replace(/\D/g, "").length >= 8;
            const altTel = String(d.altTel || "").replace(/\D/g, "");
            const waMsg = `DARURAT: Halo ${nama}, saya warga ${IDENTITAS_DESA.namaDesa} membutuhkan bantuan segera.`;
            return `
              <article class="bg-white rounded-3xl p-5 border-2 ${escapeHtml(d.warna || "border-red-200")} shadow-soft flex flex-col justify-between gap-4">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-lg shrink-0">
                      <i class="fa-solid ${escapeHtml(d.icon || "fa-phone-volume")}"></i>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-black">${escapeHtml(badge)}</span>
                  </div>
                  <div>
                    <h3 class="font-extrabold text-base text-slate-900 leading-snug">${escapeHtml(nama)}</h3>
                    ${pj ? `<p class="text-[11px] font-semibold text-desa-800 mt-0.5">${escapeHtml(pj)}</p>` : ""}
                    ${desc ? `<p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${escapeHtml(desc)}</p>` : ""}
                    ${tampilNomor ? `<p class="font-mono text-sm font-black text-red-700 mt-2">${escapeHtml(tampilNomor)}</p>` : ""}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  ${
                    cleanTel
                      ? `<a href="tel:${escapeHtml(cleanTel)}" class="flex-1 min-w-[95px] py-2.5 px-3 rounded-xl ${escapeHtml(d.btnWarna || "bg-red-600 hover:bg-red-700")} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                           <i class="fa-solid fa-phone"></i> Telepon
                         </a>`
                      : ""
                  }
                  ${
                    hasWa
                      ? `<a href="${makeWaUrl(waNumber, waMsg)}" target="_blank" rel="noopener noreferrer" class="flex-1 min-w-[100px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                           <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
                         </a>`
                      : ""
                  }
                  ${
                    altTel
                      ? `<a href="tel:${escapeHtml(altTel)}" class="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold inline-flex items-center gap-1 transition" title="Nomor Darurat Alternatif">
                           <i class="fa-solid fa-bolt text-orange-600"></i> ${escapeHtml(altTel)}
                         </a>`
                      : ""
                  }
                </div>
              </article>`;
          })
          .join("")
      : `<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-500 border border-slate-200">Kontak pos darurat belum diatur.</div>`;
  }

  const logBox = document.getElementById("listLogDarurat");
  if (!logBox) return;
  if (!state.liveDarurat.length) {
    logBox.innerHTML = `<div class="p-8 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-500"><i class="fa-solid fa-shield-heart text-2xl text-emerald-500 mb-1.5 block"></i>Belum ada permintaan darurat yang masuk.</div>`;
    return;
  }

  // Privasi: tidak menampilkan field kontak/HP pemohon di log publik
  logBox.innerHTML = state.liveDarurat
    .map((d) => {
      const st = d.status || "Menunggu Respon";
      const cls = st === "Selesai Ditangani" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : st === "Armada Berangkat" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-red-600 text-white border-red-600";
      return `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black border ${cls}">${escapeHtml(st)}</span>
            <span class="text-[10px] text-slate-400">${formatTanggal(d.createdAt)}</span>
          </div>
          <p class="text-xs font-extrabold text-red-700">${escapeHtml(d.jenis)}</p>
          <p class="text-xs font-bold text-slate-900">${escapeHtml(d.nama)} — <span class="text-slate-600 font-semibold">${escapeHtml(d.lokasi)}</span></p>
          <p class="text-[11px] text-slate-600">${escapeHtml(d.keterangan)}</p>
          ${d.catatanAdmin ? `<p class="text-[11px] text-desa-900 bg-desa-50 border border-desa-200 rounded-xl px-2.5 py-1.5"><strong>Catatan Pos:</strong> ${escapeHtml(d.catatanAdmin)}</p>` : ""}
        </div>`;
    })
    .join("");
};

// -------------------------------------------------------------------------
// K. LAPORAN WARGA (POIN E: FOTO 1–5 + SHARE + WA ADMIN)
// -------------------------------------------------------------------------
const renderLaporan = () => {
  const fBox = document.getElementById("filterLaporanKategori");
  if (fBox) {
    fBox.innerHTML = KATEGORI_LAPORAN.map((k) => {
      const active = state.filterLaporanKategori === k;
      return `<button type="button" onclick="siduruApp.setFilterLaporanKategori('${jsAttr(k)}')"
                class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${active ? "bg-orange-600 text-white border-orange-600 shadow-sm" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50"}">${escapeHtml(k)}</button>`;
    }).join("");
  }

  const grid = document.getElementById("gridLaporan");
  if (!grid) return;
  const statusFilter = document.getElementById("filterLaporanStatus")?.value || "Semua";
  const list = getAllLaporan().filter((l) => (state.filterLaporanKategori === "Semua" || l.kategori === state.filterLaporanKategori) && (statusFilter === "Semua" || l.status === statusFilter));

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada laporan warga pada kategori/status ini.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((l) => {
      const badgeCls = l.status === "Selesai Ditangani" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : l.status === "Sedang Diproses" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-slate-100 text-slate-700 border-slate-200";
      const photos = getItemPhotos(l);
      const isOwner = Boolean(l.isLive && l.authorUid && l.authorUid === state.userId);
      const alreadySupported = state.supportedIds.has(l.id);

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            ${
              photos.length
                ? `<div class="h-44 bg-slate-100 overflow-hidden cursor-pointer relative group" onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')">
                     <img src="${escapeHtml(photos[0])}" alt="Foto laporan" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                     <span class="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/60 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length} foto</span>
                   </div>`
                : `<div onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')" class="cursor-pointer h-24 bg-gradient-to-br from-orange-50 to-amber-50 flex items-center justify-center text-orange-300"><i class="fa-solid fa-bullhorn text-3xl"></i></div>`
            }
            <div class="p-5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}">${escapeHtml(l.status)}</span>
                <span class="text-[10px] text-slate-400">${formatTanggal(l.createdAt)}</span>
              </div>
              <span class="inline-block px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
              <p class="text-xs font-extrabold text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${escapeHtml(l.alamat)}</p>
              <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(l.keterangan)}</p>
              <p class="text-[11px] font-semibold text-slate-500"><i class="fa-solid fa-user mr-1"></i>Pelapor: ${escapeHtml(l.pelapor)}</p>
              ${l.tanggapanAdmin ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-3 text-xs text-desa-950"><p class="font-extrabold text-[10px] uppercase text-desa-700 mb-0.5"><i class="fa-solid fa-reply mr-1"></i> Tanggapan Desa</p><p class="line-clamp-2">${escapeHtml(l.tanggapanAdmin)}</p></div>` : ""}
            </div>
          </div>
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-1.5">
            ${
              l.isLive
                ? `<button type="button" onclick="siduruApp.supportLaporan('${jsAttr(l.id)}')" ${alreadySupported ? "disabled" : ""}
                           class="px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition ${alreadySupported ? "bg-orange-100 text-orange-800 border-orange-200" : "bg-white hover:bg-orange-50 text-slate-700 border-slate-200"}">
                     <i class="fa-solid fa-thumbs-up ${alreadySupported ? "text-orange-600" : "text-orange-400"}"></i> ${Number(l.dukungan || 0)}
                   </button>`
                : `<span class="text-xs text-slate-400"><i class="fa-solid fa-thumbs-up mr-1"></i>${Number(l.dukungan || 0)}</span>`
            }
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="siduruApp.openDetailLaporan('${jsAttr(l.id)}')" class="px-3 py-1.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold transition">Detail &amp; Bagikan</button>
              ${
                isOwner
                  ? `<button type="button" onclick="siduruApp.confirmDelete('laporan', '${jsAttr(l.id)}')" class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center transition" title="Hapus laporan"><i class="fa-solid fa-trash-can text-xs"></i></button>`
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
  const badgeCls = l.status === "Selesai Ditangani" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : l.status === "Sedang Diproses" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-slate-100 text-slate-700 border-slate-200";
  const box = document.getElementById("detailLaporanContent");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}">${escapeHtml(l.status)}</span>
        <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLaporan')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="p-5 sm:p-6 space-y-4">
      ${renderGalleryHtml("laporan-" + l.id, photos, l.alamat)}
      <div>
        <h2 class="text-lg sm:text-xl font-black text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1.5"></i>${escapeHtml(l.alamat)}</h2>
        <p class="text-xs text-slate-500 mt-1">Pelapor: <strong>${escapeHtml(l.pelapor)}</strong> • ${formatTanggal(l.createdAt)}</p>
      </div>
      <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-3">${escapeHtml(l.keterangan)}</p>
      ${
        l.tanggapanAdmin
          ? `<div class="rounded-2xl bg-desa-50 border border-desa-200 p-4 text-xs sm:text-sm text-desa-950">
               <p class="font-extrabold text-[10px] uppercase text-desa-700 mb-1"><i class="fa-solid fa-reply mr-1"></i>Tanggapan Resmi Pemerintah Desa</p>
               <p class="whitespace-pre-line">${escapeHtml(l.tanggapanAdmin)}</p>
             </div>`
          : ""
      }
      ${renderShareBar("laporan", l.id, `Laporan Warga: ${l.kategori} — ${l.alamat}`, `${l.status} • ${l.keterangan}`)}
      <div class="pt-1 flex justify-end">
        <button type="button" onclick="siduruApp.closeModal('modalDetailLaporan')" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">Tutup</button>
      </div>
    </div>`;
  openModal("modalDetailLaporan");
};

// -------------------------------------------------------------------------
// L. LAPAK WARGA / UMKM (POIN D: FOTO 0–5 + SHARE)
// -------------------------------------------------------------------------
const renderLapak = () => {
  const fBox = document.getElementById("filterLapak");
  if (fBox) {
    fBox.innerHTML = JENIS_LAPAK.map((j) => {
      const active = state.filterLapak === j;
      return `<button type="button" onclick="siduruApp.setFilterLapak('${jsAttr(j)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-bold border transition ${active ? "bg-desa-800 text-white border-desa-800 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:bg-teal-50"}">${escapeHtml(j)}</button>`;
    }).join("");
  }

  const grid = document.getElementById("gridLapak");
  if (!grid) return;
  const q = (document.getElementById("searchLapak")?.value || "").trim().toLowerCase();
  const list = getAllLapak().filter((u) => (state.filterLapak === "Semua" || u.jenis === state.filterLapak) && (!q || [u.namaUsaha, u.pemilik, u.alamat, u.deskripsi, u.jenis, u.harga].some((v) => String(v || "").toLowerCase().includes(q))));

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-slate-200">Belum ada usaha atau jasa warga yang cocok.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((u) => {
      const photos = getItemPhotos(u);
      const isOwner = Boolean(u.isLive && u.authorUid && u.authorUid === state.userId);
      const waMsg = `Assalamu'alaikum ${u.pemilik}, saya tertarik dengan "${u.namaUsaha}" di Lapak Warga SIDURU ${IDENTITAS_DESA.namaDesa}. Link: ${buildShareUrl("lapak", u.id)}`;

      return `
        <article class="card-hover bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft flex flex-col justify-between">
          <div>
            <div onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')" class="cursor-pointer relative h-40 bg-gradient-to-br from-teal-700 to-desa-800 flex items-center justify-center overflow-hidden text-white">
              ${photos.length ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(u.namaUsaha)}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-store text-4xl opacity-40"></i>`}
              <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full bg-white/95 text-desa-900 text-[10px] font-bold">${escapeHtml(u.jenis)}</span>
                ${u.verified ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>' : ""}
              </div>
              ${photos.length > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold"><i class="fa-regular fa-images mr-1"></i>${photos.length}</span>` : ""}
            </div>
            <div class="p-4 space-y-1.5">
              <button type="button" onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')" class="text-left font-extrabold text-sm text-slate-900 hover:text-desa-800 line-clamp-1">${escapeHtml(u.namaUsaha)}</button>
              <p class="text-xs font-semibold text-desa-700"><i class="fa-solid fa-user mr-1"></i>${escapeHtml(u.pemilik)}</p>
              <p class="text-[11px] text-slate-500"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtml(u.alamat)}</p>
              ${u.harga ? `<p class="text-xs font-extrabold text-amber-700">${escapeHtml(u.harga)}</p>` : ""}
              <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${escapeHtml(u.deskripsi)}</p>
            </div>
          </div>
          <div class="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5">
            <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
               class="flex-1 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i class="fa-brands fa-whatsapp text-sm"></i> Chat WA
            </a>
            <button type="button" onclick="siduruApp.openDetailLapak('${jsAttr(u.id)}')" class="px-2.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition" title="Detail & Bagikan">
              <i class="fa-solid fa-share-nodes"></i>
            </button>
            ${
              isOwner
                ? `<button type="button" onclick="siduruApp.confirmDelete('lapak', '${jsAttr(u.id)}')" class="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 transition" title="Hapus lapak"><i class="fa-solid fa-trash-can text-xs"></i></button>`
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
  const waMsg = `Assalamu'alaikum ${u.pemilik}, saya tertarik dengan "${u.namaUsaha}" di Lapak Warga SIDURU ${IDENTITAS_DESA.namaDesa}. Link: ${buildShareUrl("lapak", u.id)}`;
  const box = document.getElementById("detailLapakContent");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold">${escapeHtml(u.jenis)}</span>
        ${u.verified ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black"><i class="fa-solid fa-circle-check mr-0.5"></i>Terverifikasi</span>' : ""}
      </div>
      <button type="button" onclick="siduruApp.closeModal('modalDetailLapak')" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="p-5 sm:p-6 space-y-4">
      ${renderGalleryHtml("lapak-" + u.id, photos, u.namaUsaha)}
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900">${escapeHtml(u.namaUsaha)}</h2>
        ${u.harga ? `<p class="text-base font-black text-amber-700 mt-1">${escapeHtml(u.harga)}</p>` : ""}
        <p class="text-xs text-slate-600 mt-1.5"><i class="fa-solid fa-user text-desa-700 mr-1"></i><strong>${escapeHtml(u.pemilik)}</strong> • <i class="fa-solid fa-location-dot text-teal-600 ml-2 mr-1"></i>${escapeHtml(u.alamat)}</p>
      </div>
      <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-3">${escapeHtml(u.deskripsi)}</p>
      <a href="${makeWaUrl(u.whatsapp, waMsg)}" target="_blank" rel="noopener noreferrer"
         class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition">
        <i class="fa-brands fa-whatsapp text-base"></i> Pesan / Hubungi Pemilik via WhatsApp
      </a>
      ${renderShareBar("lapak", u.id, `${u.namaUsaha} (${u.jenis})`, `${u.harga ? u.harga + " • " : ""}${u.deskripsi}`)}
    </div>`;
  openModal("modalDetailLapak");
};

const renderAllSections = () => {
  updateHeroStats();
  renderBillboard();
  renderHomePreview();
  renderStruktur();
  renderBerita();
  renderKeuangan();
  renderLayanan();
  renderLayananOnline();
  renderFormulir();
  renderDarurat();
  renderLaporan();
  renderLapak();
};

// -------------------------------------------------------------------------
// M. NAVIGASI, DEEP LINK (?b=, ?l=, ?r=), & MULTI-FOTO
// -------------------------------------------------------------------------
const parseDeepLink = () => {
  const sp = new URLSearchParams(window.location.search);
  if (sp.get("b")) state.deepLinkPending = { type: "berita", id: sp.get("b") };
  else if (sp.get("l")) state.deepLinkPending = { type: "lapak", id: sp.get("l") };
  else if (sp.get("r")) state.deepLinkPending = { type: "laporan", id: sp.get("r") };
};

const tryOpenPendingDeepLink = () => {
  if (!state.deepLinkPending || state.deepLinkOpened) return;
  const { type, id } = state.deepLinkPending;
  if (type === "berita" && getAllBerita().some((x) => x.id === id)) {
    state.deepLinkOpened = true;
    navigate("berita");
    openDetailBerita(id);
  } else if (type === "lapak" && getAllLapak().some((x) => x.id === id)) {
    state.deepLinkOpened = true;
    navigate("lapak");
    openDetailLapak(id);
  } else if (type === "laporan" && getAllLaporan().some((x) => x.id === id)) {
    state.deepLinkOpened = true;
    navigate("laporan");
    openDetailLaporan(id);
  }
};

const navigate = (page = "beranda") => {
  const validPages = ["beranda", "struktur", "berita", "keuangan", "layanan", "darurat", "laporan", "lapak"];
  const target = validPages.includes(page) ? page : "beranda";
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

  if (target === "keuangan") requestAnimationFrame(() => renderKeuangan());
  else if (target === "struktur") renderStruktur();
  else if (target === "beranda") {
    updateHeroStats();
    renderBillboard();
    renderHomePreview();
  }

  hideD3Tooltip();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const toggleDrawer = (open) => {
  const drawer = document.getElementById("mobileDrawer");
  if (!drawer) return;
  drawer.classList.toggle("hidden", !open);
  document.body.style.overflow = open ? "hidden" : "";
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

const renderTempPhotoGrid = (type) => {
  const list = state.tempPhotos[type] || [];
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const grid = document.getElementById(`${type}FotoGrid`);
  const counter = document.getElementById(`${type}FotoCounter`);
  const errEl = document.getElementById(`${type}FotoError`);

  if (counter) {
    counter.textContent =
      type === "laporan"
        ? `${list.length}/${MAX_PHOTOS} foto (wajib min. 1 foto)`
        : `${list.length}/${MAX_PHOTOS} foto (opsional)`;
    counter.className = `text-[11px] font-bold ${
      type === "laporan" && list.length < 1 ? "text-red-600" : "text-emerald-700"
    }`;
  }
  if (errEl && list.length >= 1) errEl.classList.add("hidden");
  if (!grid) return;

  grid.innerHTML = list
    .map(
      (src, i) => `
      <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <img src="${escapeHtml(src)}" alt="Pratinjau ${cap} ${i + 1}" class="w-full h-full object-cover" />
        ${i === 0 ? '<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-desa-900/80 text-white text-[9px] font-bold">Utama</span>' : ""}
        <button type="button" onclick="siduruApp.removeTempPhoto('${jsAttr(type)}', ${i})"
                class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow" aria-label="Hapus foto">
          <i class="fa-solid fa-xmark text-[10px]"></i>
        </button>
      </div>`
    )
    .join("");
};

const clearTempPhotos = (type) => {
  state.tempPhotos[type] = [];
  const input = document.getElementById(`inputFoto${type === "laporan" ? "Laporan" : "Lapak"}`);
  if (input) input.value = "";
  renderTempPhotoGrid(type);
};

const bindMultiPhotoInput = (type) => {
  const cap = type === "laporan" ? "Laporan" : "Lapak";
  const input = document.getElementById(`inputFoto${cap}`);
  if (!input) return;

  input.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const current = state.tempPhotos[type];
    const remaining = MAX_PHOTOS - current.length;
    if (remaining <= 0) {
      showToast(`Maksimal ${MAX_PHOTOS} foto sudah tercapai.`, "error");
      input.value = "";
      return;
    }
    const chosen = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Hanya ${remaining} foto tambahan yang dimasukkan (maksimal ${MAX_PHOTOS}).`, "info");
    }
    const useCloud = state.firebaseReady && isCloudinaryConfigured();
    showToast(`Memproses ${chosen.length} foto...`, "info");
    for (const file of chosen) {
      try {
        const dataUrl = await compressImageFile(file, useCloud ? 1200 : 560, useCloud ? 0.78 : 0.45, useCloud);
        state.tempPhotos[type].push(dataUrl);
      } catch (err) {
        showToast(err.message || "Gagal memproses salah satu foto.", "error");
      }
    }
    input.value = "";
    renderTempPhotoGrid(type);
  });
};

const uploadPhotosIfCloud = async (photos = [], folder = "umum", btn = null) => {
  const useCloud = state.firebaseReady && isCloudinaryConfigured();
  if (!useCloud) return [...photos];
  const out = [];
  for (let i = 0; i < photos.length; i++) {
    const src = photos[i];
    if (src.startsWith("data:image/")) {
      if (btn) btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah foto ${i + 1}/${photos.length}...`;
      const url = await uploadImageToCloudinary(src, folder);
      out.push(url);
    } else {
      out.push(src);
    }
  }
  return out;
};

// -------------------------------------------------------------------------
// N. EVENT BINDINGS
// -------------------------------------------------------------------------
const bindEvents = () => {
  document.getElementById("btnConnectionInfo")?.addEventListener("click", () => {
    const isOnline = state.firebaseReady;
    const hasDenied = state.deniedCollections.length > 0;
    const hasConnError = !isOnline && Boolean(state.connectionError);
    const cloudActive = isOnline && isCloudinaryConfigured();
    showDialog(`
      <div class="text-center space-y-2.5">
        <div class="w-12 h-12 mx-auto rounded-2xl ${hasDenied || hasConnError ? "bg-red-100 text-red-700" : isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"} flex items-center justify-center text-xl">
          <i class="fa-solid ${hasDenied ? "fa-shield-halved" : hasConnError ? "fa-triangle-exclamation" : isOnline ? "fa-wifi" : "fa-hard-drive"}"></i>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">${hasDenied ? "Akses Firestore Ditolak" : hasConnError ? "Gagal Terhubung ke Firebase" : isOnline ? "Terhubung Online Real-Time" : "Mode Demo Lokal"}</h3>
        <p class="text-xs text-slate-600 leading-relaxed">${
          hasDenied
            ? `Koleksi ditolak: <strong>${escapeHtml(state.deniedCollections.join(", "))}</strong>. Publish ulang <code>firestore.rules</code> di Firebase Console.`
            : hasConnError
              ? escapeHtml(state.connectionError)
              : cloudActive
                ? "Terhubung ke <strong>Firebase Firestore</strong> dan penyimpanan foto <strong>Cloudinary CDN</strong>."
                : isOnline
                  ? "Terhubung ke <strong>Firebase Firestore</strong>."
                  : "Data disimpan sementara di browser perangkat ini (localStorage). Tempelkan kunci Firebase asli di <code>js/firebase-config.js</code> untuk mode online."
        }</p>
        <p class="text-[11px] font-mono text-slate-500 bg-slate-100 rounded-xl py-2 px-3 break-all">ID Sesi: ${escapeHtml(state.userId)}</p>
        ${hasConnError || hasDenied ? `<button type="button" onclick="siduruApp.retryConnection()" class="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">Coba Hubungkan Ulang</button>` : ""}
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Mengerti</button>
      </div>`);
  });

  document.getElementById("searchStruktur")?.addEventListener("input", renderStruktur);
  document.getElementById("searchBerita")?.addEventListener("input", renderBerita);
  document.getElementById("searchLapak")?.addEventListener("input", renderLapak);
  document.getElementById("searchFormulir")?.addEventListener("input", renderFormulir);

  document.getElementById("btnSalinAlamat")?.addEventListener("click", () => copyTextSafe(IDENTITAS_DESA.alamatLengkap, "Alamat Kantor Desa"));

  bindMultiPhotoInput("laporan");
  bindMultiPhotoInput("lapak");

  // SUBMIT LAPORAN WARGA (WAJIB 1–5 FOTO + NOTIFIKASI WA ADMIN)
  document.getElementById("formLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById("btnSubmitLaporan");
    const originalBtnHtml = btn ? btn.innerHTML : "";
    const errEl = document.getElementById("laporanFotoError");

    const fotosRaw = state.tempPhotos.laporan || [];
    if (fotosRaw.length < 1) {
      if (errEl) {
        errEl.textContent = "Wajib melampirkan minimal 1 foto laporan (maksimal 5 foto).";
        errEl.classList.remove("hidden");
      }
      showToast("Tambahkan minimal 1 foto laporan terlebih dahulu.", "error");
      return;
    }

    const pelapor = form.elements.pelapor?.value.trim() || "";
    const kategori = form.elements.kategori?.value.trim() || "Aspirasi Lainnya";
    const alamat = form.elements.alamat?.value.trim() || "";
    const keterangan = form.elements.keterangan?.value.trim() || "";
    if (!pelapor || !alamat || !keterangan) {
      showToast("Lengkapi semua kolom wajib laporan.", "error");
      return;
    }

    if (btn) btn.disabled = true;
    try {
      const fotosFinal = await uploadPhotosIfCloud(fotosRaw.slice(0, MAX_PHOTOS), "laporan", btn);
      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengirim laporan...';

      const payload = {
        pelapor,
        kategori,
        alamat,
        keterangan,
        foto: fotosFinal[0] || "",
        fotos: fotosFinal,
        status: "Menunggu Verifikasi",
        dukungan: 0,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      let savedId = "loc-l-" + Date.now();
      if (state.firebaseReady && state.user) {
        const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.laporan), payload);
        savedId = ref.id;
      } else {
        state.liveLaporan.unshift({ id: savedId, ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
      }

      form.reset();
      clearTempPhotos("laporan");
      closeModal("modalLaporan");

      // Bangun notifikasi WA Admin (Poin E — default 085885380809, bisa ditambah di Admin)
      const admins = getWaAdminList();
      const primary = getPrimaryWaAdmin();
      const shareUrl = buildShareUrl("laporan", savedId);
      const waMsg = [
        `*LAPORAN WARGA BARU — SIDURU ${IDENTITAS_DESA.namaDesa}*`,
        `ID Laporan: ${savedId}`,
        `Kategori: ${kategori}`,
        `Lokasi: ${alamat}`,
        `Pelapor: ${pelapor}`,
        `Jumlah Foto: ${fotosFinal.length} foto`,
        `Uraian: ${keterangan}`,
        `Lihat & Tindak Lanjut: ${shareUrl}`
      ].join("\n");

      const otherButtons = admins
        .filter((a) => a.id !== primary.id)
        .map(
          (a) =>
            `<a href="${makeWaUrl(a.nomor, waMsg)}" target="_blank" rel="noopener noreferrer"
                class="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition">
               <i class="fa-brands fa-whatsapp"></i> Kirim ke ${escapeHtml(a.label || a.nomor)} (${escapeHtml(a.nomor)})
             </a>`
        )
        .join("");

      showToast("Laporan berhasil terkirim! Lanjutkan kirim notifikasi WA ke Admin.", "success");
      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl">
            <i class="fa-solid fa-circle-check"></i>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">Laporan Warga Terkirim!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Laporan telah tampil di portal dengan <strong>${fotosFinal.length} foto</strong>. Agar langsung dibaca petugas, ketuk tombol di bawah untuk mengirim notifikasi WhatsApp ke <strong>${escapeHtml(primary.label)} (${escapeHtml(primary.nomor)})</strong>.
          </p>
          <a href="${makeWaUrl(primary.nomor, waMsg)}" target="_blank" rel="noopener noreferrer"
             onclick="siduruApp.closeModal('modalDialog')"
             class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
            <i class="fa-brands fa-whatsapp text-base"></i> Kirim Notifikasi ke WA Admin
          </a>
          ${otherButtons}
          <button type="button" onclick="siduruApp.copyShare('${jsAttr(shareUrl)}', 'Tautan Laporan')"
                  class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5">
            <i class="fa-solid fa-link"></i> Salin Tautan Laporan
          </button>
          <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800">Tutup</button>
        </div>`);
    } catch (err) {
      console.error("Gagal kirim laporan:", err);
      showToast(err.message || "Gagal mengirim laporan warga.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalBtnHtml; }
    }
  });

  // SUBMIT LAPAK UMKM (0–5 FOTO + SHARE)
  document.getElementById("formLapak")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById("btnSubmitLapak");
    const originalBtnHtml = btn ? btn.innerHTML : "";

    const jenis = form.elements.jenis?.value.trim() || "Kuliner & Makanan";
    const namaUsaha = form.elements.namaUsaha?.value.trim() || "";
    const pemilik = form.elements.pemilik?.value.trim() || "";
    const whatsapp = form.elements.whatsapp?.value.trim() || "";
    const alamat = form.elements.alamat?.value.trim() || "";
    const harga = form.elements.harga?.value.trim() || "";
    const deskripsi = form.elements.deskripsi?.value.trim() || "";
    if (!namaUsaha || !pemilik || !whatsapp || !alamat || !deskripsi) {
      showToast("Lengkapi semua kolom wajib lapak UMKM.", "error");
      return;
    }

    if (btn) btn.disabled = true;
    try {
      const fotosFinal = await uploadPhotosIfCloud((state.tempPhotos.lapak || []).slice(0, MAX_PHOTOS), "lapak", btn);
      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan lapak...';

      const payload = {
        jenis,
        namaUsaha,
        pemilik,
        whatsapp,
        alamat,
        harga,
        deskripsi,
        foto: fotosFinal[0] || "",
        fotos: fotosFinal,
        verified: false,
        authorUid: state.userId,
        createdAt: Date.now()
      };

      let savedId = "loc-u-" + Date.now();
      if (state.firebaseReady && state.user) {
        const ref = await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.lapak), payload);
        savedId = ref.id;
      } else {
        state.liveLapak.unshift({ id: savedId, ...payload, isLive: true });
        saveLocalStore();
        updateHeroStats();
        renderLapak();
      }

      form.reset();
      clearTempPhotos("lapak");
      closeModal("modalLapak");
      showToast("Usaha Anda berhasil tampil di Lapak Warga!", "success");

      const shareUrl = buildShareUrl("lapak", savedId);
      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center text-2xl"><i class="fa-solid fa-store"></i></div>
          <h3 class="font-extrabold text-base text-slate-900">Lapak Berhasil Didaftarkan!</h3>
          <p class="text-xs text-slate-600">Promosikan lapak <strong>${escapeHtml(namaUsaha)}</strong> ke keluarga &amp; grup WhatsApp.</p>
          <a href="https://wa.me/?text=${encodeURIComponent(`Yuk dukung UMKM Desa Sukapura!\n*${namaUsaha}* (${jenis})\n${harga ? harga + "\n" : ""}${shareUrl}`)}" target="_blank" rel="noopener noreferrer"
             class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2">
            <i class="fa-brands fa-whatsapp text-base"></i> Bagikan ke WhatsApp
          </a>
          <button type="button" onclick="siduruApp.copyShare('${jsAttr(shareUrl)}', 'Tautan Lapak')" class="w-full py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Salin Tautan</button>
          <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2 text-xs font-semibold text-slate-500">Tutup</button>
        </div>`);
    } catch (err) {
      console.error("Gagal daftar lapak:", err);
      showToast(err.message || "Gagal mendaftarkan usaha.", "error");
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalBtnHtml; }
    }
  });

  // SUBMIT FORMULIR POS DARURAT (PERBAIKAN BUG A)
  document.getElementById("formDarurat")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const nama = form.elements.nama?.value.trim() || "";
      const kontak = form.elements.kontak?.value.trim() || "";
      const jenis = form.elements.jenis?.value.trim() || "Ambulance Desa (Medis / Rujukan RS)";
      const lokasi = form.elements.lokasi?.value.trim() || "";
      const keterangan = form.elements.keterangan?.value.trim() || "";
      if (!nama || !kontak || !lokasi || !keterangan) {
        showToast("Lengkapi seluruh kolom permintaan darurat.", "error");
        return;
      }

      const payload = {
        nama, kontak, jenis, lokasi, keterangan,
        status: "Menunggu Respon",
        authorUid: state.userId,
        createdAt: Date.now()
      };

      let savedOnline = false;
      if (state.firebaseReady && state.user) {
        try {
          await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.darurat), payload);
          savedOnline = true;
        } catch {
          state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
          saveLocalStore();
          renderDarurat();
        }
      } else {
        state.liveDarurat.unshift({ id: "loc-d-" + Date.now(), ...payload, isLive: true });
        saveLocalStore();
        renderDarurat();
      }

      const target = getDaruratTargetContact(jenis);
      const waMsg = [
        `*PERMINTAAN DARURAT — SIDURU ${IDENTITAS_DESA.namaDesa}*`,
        `Jenis: ${jenis}`,
        `Pemohon: ${nama}`,
        `Kontak: ${kontak}`,
        `Lokasi: ${lokasi}`,
        `Kondisi: ${keterangan}`
      ].join("\n");

      form.reset();
      showToast(savedOnline ? "Permintaan tercatat di Pos Siaga online!" : "Permintaan dicatat lokal. Segera hubungi WA/Telepon petugas.", savedOnline ? "success" : "info");

      showDialog(`
        <div class="text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-2xl"><i class="fa-solid fa-truck-medical"></i></div>
          <h3 class="font-extrabold text-base text-slate-900">Permintaan Darurat Tercatat!</h3>
          <p class="text-xs text-slate-600 leading-relaxed">Ketuk tombol di bawah untuk langsung mengirim pesan darurat ke WhatsApp <strong>${escapeHtml(target.nama)}</strong>.</p>
          ${
            normalizeWA(target.wa).length >= 8
              ? `<a href="${makeWaUrl(target.wa, waMsg)}" target="_blank" rel="noopener noreferrer" onclick="siduruApp.closeModal('modalDialog')"
                    class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition">
                   <i class="fa-brands fa-whatsapp text-base"></i> Kirim WhatsApp ke Petugas Sekarang
                 </a>`
              : ""
          }
          <a href="tel:${escapeHtml(String(target.tel || "112").replace(/\D/g, ""))}" class="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2">
            <i class="fa-solid fa-phone-volume"></i> Panggil Nomor Darurat ${escapeHtml(target.tel || "112")}
          </a>
          <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Tutup</button>
        </div>`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDetailLapak", "modalDetailLaporan", "modalDialog"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      if (e.target.id === id) closeModal(id);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["modalLaporan", "modalLapak", "modalDetailBerita", "modalDetailLapak", "modalDetailLaporan", "modalDialog"].forEach(closeModal);
      toggleDrawer(false);
    }
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (state.currentPage !== "keuangan") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const year = getSelectedTahunKeuangan();
      renderBarPendapatan((Array.isArray(DATA_KEUANGAN[year]) ? DATA_KEUANGAN[year] : []).filter((x) => x.tipe === "Pendapatan"));
    }, 180);
  });

  // Sinkron antar tab browser pada Mode Demo Lokal
  window.addEventListener("storage", (e) => {
    if (e.key === LOCAL_STORAGE_KEY && !state.firebaseReady) {
      loadLocalStore();
      applyIdentitasDesa();
      renderAllSections();
    }
  });
};

// -------------------------------------------------------------------------
// O. API PUBLIK window.siduruApp
// -------------------------------------------------------------------------
window.siduruApp = {
  navigate,
  toggleDrawer,
  openModal,
  closeModal,
  switchLayananTab,
  openDetailBerita,
  openDetailLapak,
  openDetailLaporan,
  renderStruktur,
  renderBerita,
  renderKeuangan,
  renderTabelKeuangan,
  exportKeuanganCSV,
  renderLayanan,
  renderLayananOnline,
  renderFormulir,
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

  removeTempPhoto(type, idx) {
    if (!state.tempPhotos[type]) return;
    state.tempPhotos[type].splice(idx, 1);
    renderTempPhotoGrid(type);
  },

  clearTempPhotos,

  billboardGo(idx) {
    const slides = getActiveBillboards();
    if (!slides.length) return;
    state.billboardIdx = ((idx % slides.length) + slides.length) % slides.length;
    renderBillboard();
  },

  billboardStep(delta) {
    this.billboardGo(state.billboardIdx + delta);
  },

  galleryGo(galleryId, idx) {
    const g = state.galleries[galleryId];
    if (!g || !g.photos.length) return;
    g.idx = ((idx % g.photos.length) + g.photos.length) % g.photos.length;
    const img = document.getElementById(`gal-img-${galleryId}`);
    if (img) img.src = g.photos[g.idx];
    const cnt = document.getElementById(`gal-cnt-${galleryId}`);
    if (cnt) cnt.textContent = `${g.idx + 1} / ${g.photos.length}`;
    g.photos.forEach((_, i) => {
      const th = document.getElementById(`gal-th-${galleryId}-${i}`);
      if (!th) return;
      th.classList.toggle("border-desa-700", i === g.idx);
      th.classList.toggle("opacity-100", i === g.idx);
      th.classList.toggle("border-transparent", i !== g.idx);
      th.classList.toggle("opacity-60", i !== g.idx);
    });
  },

  galleryStep(galleryId, delta) {
    const g = state.galleries[galleryId];
    if (!g) return;
    this.galleryGo(galleryId, g.idx + delta);
  },

  zoomGallery(galleryId) {
    const g = state.galleries[galleryId];
    if (!g || !g.photos[g.idx]) return;
    showDialog(`
      <div class="space-y-3">
        <img src="${escapeHtml(g.photos[g.idx])}" alt="${escapeHtml(g.title)}" class="w-full max-h-[72vh] object-contain rounded-2xl bg-slate-900" />
        <p class="text-xs font-bold text-slate-800 text-center">${escapeHtml(g.title)} (${g.idx + 1}/${g.photos.length})</p>
        <button type="button" onclick="siduruApp.closeModal('modalDialog')" class="w-full py-2.5 rounded-xl bg-desa-900 text-white text-xs font-bold">Tutup</button>
      </div>`);
  },

  copyShare(url, label = "Tautan") {
    copyTextSafe(url, label);
  },

  async shareInstagram(fullText, url, title) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: fullText, url });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    const ok = await copyTextSafe(fullText, "Ringkasan & tautan");
    if (ok) {
      showToast("Disalin! Buka Instagram lalu tempel di Story, DM, atau Bio.", "info");
    }
  },

  setFilterStruktur(kat) { state.filterStruktur = kat; renderStruktur(); },
  setFilterBerita(kat) { state.filterBerita = kat; renderBerita(); },
  setFilterLaporanKategori(kat) { state.filterLaporanKategori = kat; renderLaporan(); },
  setFilterLapak(jenis) { state.filterLapak = jenis; renderLapak(); },
  setFilterFormulir(kat) { state.filterFormulirKategori = kat; renderFormulir(); },
  selectLayanan(id) { state.activeLayananId = id; renderLayanan(); },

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

  async supportLaporan(id) {
    if (state.supportedIds.has(id)) return;
    try {
      if (state.firebaseReady && state.user) {
        await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), { dukungan: increment(1) });
      } else {
        const target = state.liveLaporan.find((x) => x.id === id);
        if (target) target.dukungan = (Number(target.dukungan) || 0) + 1;
        saveLocalStore();
        renderLaporan();
      }
      state.supportedIds.add(id);
      saveJsonSafe(SUPPORTED_STORAGE_KEY, Array.from(state.supportedIds));
      showToast("Terima kasih atas dukungan aspirasi warga!", "success");
    } catch {
      showToast("Gagal mengirim dukungan. Periksa koneksi internet.", "error");
    }
  },

  confirmDelete(type, id) {
    const label = type === "laporan" ? "Laporan Saya" : "Lapak Saya";
    showDialog(`
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-xl"><i class="fa-solid fa-trash-can"></i></div>
        <h3 class="font-extrabold text-base text-slate-900">Hapus ${label}?</h3>
        <p class="text-xs text-slate-500">Data ini akan dihapus permanen dari tampilan publik.</p>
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
        if (type === "laporan") state.liveLaporan = state.liveLaporan.filter((x) => x.id !== id);
        else state.liveLapak = state.liveLapak.filter((x) => x.id !== id);
        saveLocalStore();
        updateHeroStats();
        renderHomePreview();
        renderLaporan();
        renderLapak();
      }
      showToast("Data berhasil dihapus.", "success");
    } catch {
      showToast("Gagal menghapus data. Pastikan Anda pemilik kiriman ini.", "error");
    }
  }
};

// -------------------------------------------------------------------------
// P. BOOTSTRAP
// -------------------------------------------------------------------------
const bootstrapApp = () => {
  parseDeepLink();
  applyLocalOverrides();
  try { applyIdentitasDesa(); } catch (err) { console.error(err); }
  try { bindEvents(); } catch (err) { console.error(err); }
  try { renderTempPhotoGrid("laporan"); renderTempPhotoGrid("lapak"); } catch (err) { console.error(err); }
  try { renderAllSections(); } catch (err) { console.error(err); }
  try { navigate("beranda"); } catch (err) { console.error(err); }
  initDataBackend();
};

if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", bootstrapApp);
else bootstrapApp();