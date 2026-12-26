/**
 * =========================================================================
 * BERKAS: js/admin.js
 * FUNGSI: Logika penuh Panel Admin SIDURU Desa Sukapura.
 *
 * FITUR LENGKAP:
 * - Autentikasi Firebase Email/Password + whitelist `ADMIN_CONFIG.allowedEmails`
 *   (mengabaikan sesi anonim milik pengunjung portal publik; otomatis fallback
 *   ke mode demo lokal bila ENABLE_FIREBASE = false).
 * - Kelola Laporan Warga (galeri multi-foto, status, tanggapan resmi desa,
 *   notifikasi cepat WA Admin, salin tautan pendek, hapus).
 * - Kelola Lapak UMKM (galeri multi-foto, verifikasi, salin tautan, hapus).
 * - Kelola Pos Darurat (log permintaan siaga + edit daftar kontak & tujuan).
 * - Kelola Berita & Pengumuman (CRUD + upload multi-foto 0–5 ke Cloudinary).
 * - Kelola Billboard / Spanduk Beranda (CRUD + upload foto + urutan + aktif).
 * - Kelola Unduh Formulir Kependudukan (CRUD + upload PDF/DOCX/Gambar ke
 *   Cloudinary atau tempel URL langsung + link referensi INSAN Karawang).
 * - Kelola Pelayanan Online Karawang (CRUD + ikon + warna hex + URL resmi).
 * - Kelola Alur Keperluan Warga (CRUD syarat ceklis & tahapan).
 * - Kelola Data Keuangan APBDes (CRUD multi-tahun + tambah/hapus tahun).
 * - Kelola Struktur Organisasi (CRUD + baganSlot + upload foto ke Cloudinary
 *   + validasi cegah penyimpanan array kosong).
 * - Kelola Identitas Desa, Statistik Hero, & Multi-Nomor WhatsApp Admin.
 * - Keamanan ketat: Anti-XSS, Firebase SDK 11.6.1 seragam, bebas alert/confirm.
 * =========================================================================
 */

import {
  ENABLE_FIREBASE,
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  ADMIN_CONFIG,
  isFirebaseConfigured,
  isCloudinaryConfigured,
  uploadImageToCloudinary,
  uploadDocumentToCloudinary
} from "./firebase-config.js";

import {
  LOCAL_STORAGE_KEY,
  MAX_PHOTOS_BERITA,
  MAX_PHOTOS_LAPAK,
  MAX_PHOTOS_LAPORAN,
  isSafeImageSrc,
  isSafeUrl,
  isSafeHexColor,
  normalizeWaDigits,
  getEffectivePhotos,
  sanitizeStatistik,
  sanitizeIdentitas,
  sanitizeKeuanganMap,
  sanitizeStrukturList,
  sanitizeBillboardList,
  sanitizeLayananOnlineList,
  sanitizeFormulirList,
  sanitizeLayananList,
  sanitizeDaruratKontak,
  sanitizeWaAdmin,
  SIDURU_DEFAULTS
} from "./live-overrides.js";

import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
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
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// -------------------------------------------------------------------------
// 1. KONSTANTA & METADATA TAB
// -------------------------------------------------------------------------
const clone = (v) => JSON.parse(JSON.stringify(v));

const TAB_META = {
  ringkasan: { title: "Ringkasan Panel Admin", sub: "Pantau aktivitas terbaru portal publik SIDURU secara real-time" },
  laporan: { title: "Kelola Laporan Warga", sub: "Verifikasi, beri tanggapan resmi desa, atau teruskan laporan via WhatsApp" },
  lapak: { title: "Kelola Lapak UMKM", sub: "Tinjau usaha warga, berikan lencana Terverifikasi, atau hapus lapak tidak valid" },
  darurat: { title: "Pos Darurat & Kontak Siaga", sub: "Tindak lanjuti permintaan darurat masuk dan perbarui nomor siaga 24 jam" },
  berita: { title: "Berita & Pengumuman", sub: "Terbitkan kabar resmi Desa Sukapura lengkap hingga 5 foto per berita" },
  billboard: { title: "Billboard / Spanduk Beranda", sub: "Atur sambutan Kepala Desa, banner acara, dan pengumuman unggulan beranda" },
  formulir: { title: "Unduh Formulir Kependudukan", sub: "Unggah berkas PDF/DOCX/Gambar atau cantumkan tautan resmi Disdukcapil" },
  online: { title: "Pelayanan Online Karawang", sub: "Kelola pintasan portal digital Pemerintah Kabupaten Karawang & Jawa Barat" },
  layanan: { title: "Alur Keperluan Warga", sub: "Kelola panduan persyaratan berkas dan tahapan pengurusan surat desa" },
  keuangan: { title: "Data Keuangan (APBDes)", sub: "Kelola rincian pendapatan, belanja, dan realisasi multi-tahun" },
  struktur: { title: "Struktur Organisasi Desa", sub: "Kelola profil pejabat, bagan kepemimpinan inti, RT/RW, dan kader posyandu" },
  pengaturan: { title: "Pengaturan & WA Admin", sub: "Ubah identitas desa, statistik hero, serta multi-nomor WhatsApp penerima laporan" }
};

const KATEGORI_BERITA = ["Pengumuman", "Pembangunan", "Sosial & Kesehatan", "Pertanian & UMKM", "Pemerintahan"];
const STATUS_LAPORAN = ["Menunggu Verifikasi", "Sedang Diproses", "Selesai Ditangani"];
const STATUS_DARURAT = ["Menunggu Respon", "Tim Menuju Lokasi", "Selesai Ditangani"];
const KATEGORI_STRUKTUR = ["Pimpinan & Perangkat", "BPD & Lembaga", "Kadus & RT/RW", "Kader Posyandu"];
const BAGAN_SLOTS = [
  { value: "", label: "— Tidak di bagan inti —" },
  { value: "kades", label: "Puncak Bagan (Kepala Desa)" },
  { value: "sekdes", label: "Sekretaris Desa" },
  { value: "staf1", label: "Baris Staf / Kasi 1" },
  { value: "staf2", label: "Baris Staf / Kasi 2" },
  { value: "staf3", label: "Baris Staf / Kasi 3" },
  { value: "staf4", label: "Baris Staf / Kasi 4" }
];
const CTA_TARGET_PRESETS = [
  { value: "layanan", label: "Halaman Alur Layanan & Formulir" },
  { value: "#sectionUnduhFormulir", label: "Bagian Unduh Formulir" },
  { value: "online", label: "Halaman Pelayanan Online" },
  { value: "laporan", label: "Halaman Laporan Warga" },
  { value: "lapak", label: "Halaman Lapak UMKM" },
  { value: "keuangan", label: "Halaman Keuangan APBDes" },
  { value: "berita", label: "Halaman Berita Desa" },
  { value: "struktur", label: "Halaman Struktur Desa" },
  { value: "darurat", label: "Halaman Pos Darurat" }
];

// -------------------------------------------------------------------------
// 2. STATE ADMIN TERPUSAT
// -------------------------------------------------------------------------
const state = {
  app: null,
  auth: null,
  db: null,
  firebaseActive: false,
  adminUser: null,
  activeTab: "ringkasan",
  unsubs: [],

  // Koleksi utama
  berita: [],
  laporan: [],
  lapak: [],
  daruratLog: [],

  // Pengaturan publik (selalu ter-fallback ke SIDURU_DEFAULTS)
  statistik: clone(SIDURU_DEFAULTS.statistik),
  identitas: clone(SIDURU_DEFAULTS.identitas),
  keuangan: clone(SIDURU_DEFAULTS.keuangan),
  struktur: clone(SIDURU_DEFAULTS.struktur),
  billboard: clone(SIDURU_DEFAULTS.billboard),
  layananOnline: clone(SIDURU_DEFAULTS.layananOnline),
  formulir: clone(SIDURU_DEFAULTS.formulir),
  layanan: clone(SIDURU_DEFAULTS.layanan),
  daruratKontak: {
    targetNama: SIDURU_DEFAULTS.daruratTarget.nama,
    targetWa: SIDURU_DEFAULTS.daruratTarget.wa,
    items: clone(SIDURU_DEFAULTS.darurat)
  },
  waAdmin: clone(SIDURU_DEFAULTS.waAdmin),

  // Filter sementara pada tabel admin
  filterLaporanStatus: "Semua",
  filterLaporanSearch: "",
  filterLapakVerify: "Semua",
  filterLapakSearch: "",
  activeKeuanganYear: "2026",
  filterKeuanganTipe: "Semua",
  filterStrukturKat: "Semua",
  filterStrukturSearch: "",

  // Buffer upload foto modal berita
  beritaDraftPhotos: [] // [{ kind: 'url'|'new', value: string }]
};

// -------------------------------------------------------------------------
// 3. HELPER UTILITAS & KEAMANAN (ANTI-XSS)
// -------------------------------------------------------------------------
const esc = (val) =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const safeIconClass = (iconStr, fallback = "fa-circle-info") => {
  const cleaned = String(iconStr || "").trim().replace(/[^a-z0-9-\s]/gi, "");
  if (!cleaned) return `fa-solid ${fallback}`;
  if (/(^|\s)(fa-solid|fa-regular|fa-brands)(\s|$)/.test(cleaned)) return cleaned;
  return `fa-solid ${cleaned}`;
};

const formatRupiah = (n) => "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");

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
    return "-";
  }
};

const getPublicBaseUrl = () => {
  try {
    return new URL("./", window.location.href).href;
  } catch {
    return `${window.location.origin}/`;
  }
};

const buildPublicShareUrl = (type, id) => {
  return `${getPublicBaseUrl()}#${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
};

const getInitials = (name = "") => {
  const parts = String(name || "DS").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

const isEmailWhitelisted = (email) => {
  const clean = String(email || "").trim().toLowerCase();
  const allowed = Array.isArray(ADMIN_CONFIG?.allowedEmails)
    ? ADMIN_CONFIG.allowedEmails.map((e) => String(e || "").trim().toLowerCase()).filter(Boolean)
    : [];
  if (allowed.length === 0) return false;
  return allowed.includes(clean);
};

const mapAuthErrorMessage = (err) => {
  const code = String(err?.code || "");
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email atau kata sandi admin salah.";
  }
  if (code === "auth/too-many-requests") {
    return "Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit lalu coba lagi.";
  }
  if (code === "auth/network-request-failed") {
    return "Koneksi internet bermasalah. Periksa jaringan Anda.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Login Email/Password belum diaktifkan di Firebase Console.";
  }
  return err?.message || "Gagal masuk ke Panel Admin.";
};

const injectLogoFallbacks = () => {
  const k = document.getElementById("admKemendesFb");
  if (k) {
    k.innerHTML = `<svg viewBox="0 0 48 48" class="w-full h-full"><circle cx="24" cy="24" r="22" fill="#064e3b"/><path d="M12 31 L24 14 L36 31 Z" fill="#fbbf24"/></svg>`;
  }
  const kw = document.getElementById("admKarawangFb");
  if (kw) {
    kw.innerHTML = `<svg viewBox="0 0 48 48" class="w-full h-full"><path d="M24 4 L40 10 V24 C40 34 32 41 24 44 C16 41 8 34 8 24 V10 Z" fill="#047857" stroke="#f59e0b" stroke-width="2.5"/></svg>`;
  }
};

// -------------------------------------------------------------------------
// 4. TOAST, CLIPBOARD, & MODAL HELPER (PENGGANTI alert / confirm)
// -------------------------------------------------------------------------
const showToast = (message, type = "success", duration = 3600) => {
  const container = document.getElementById("adminToastContainer");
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

const copyText = async (text, okMsg = "Tautan berhasil disalin!") => {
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
    showToast(okMsg, "success");
  } catch {
    showToast("Gagal menyalin otomatis. Salin secara manual.", "warning");
  }
};

const openModalEl = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove("hidden");
  m.classList.add("flex");
  document.body.style.overflow = "hidden";
};

const closeModalEl = (id) => {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  const anyOpen = ["adminFormModal", "adminDialogModal"].some(
    (mid) => !document.getElementById(mid)?.classList.contains("hidden")
  );
  if (!anyOpen) document.body.style.overflow = "";
};

const openConfirm = ({ title, message, confirmText = "Ya, Hapus", danger = true, onConfirm }) => {
  const box = document.getElementById("adminDialogModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-11 h-11 rounded-2xl ${danger ? "bg-red-100 text-red-600" : "bg-desa-100 text-desa-700"} flex items-center justify-center shrink-0 text-lg">
        <i class="fa-solid ${danger ? "fa-triangle-exclamation" : "fa-circle-question"}"></i>
      </div>
      <div>
        <h3 class="font-extrabold text-base text-slate-900">${esc(title)}</h3>
        <p class="text-xs text-slate-600 mt-1 leading-relaxed">${esc(message)}</p>
      </div>
    </div>
    <div class="flex gap-2 pt-2">
      <button type="button" id="admDlgCancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Batal</button>
      <button type="button" id="admDlgOk" class="flex-1 py-2.5 rounded-xl ${danger ? "bg-red-600 hover:bg-red-700" : "bg-desa-800 hover:bg-desa-900"} text-white font-extrabold text-xs">${esc(confirmText)}</button>
    </div>
  `;
  box.querySelector("#admDlgCancel")?.addEventListener("click", () => closeModalEl("adminDialogModal"));
  box.querySelector("#admDlgOk")?.addEventListener("click", async () => {
    closeModalEl("adminDialogModal");
    if (typeof onConfirm === "function") await onConfirm();
  });
  openModalEl("adminDialogModal");
};

const openLightbox = (photos, startIdx = 0, title = "Galeri Foto") => {
  if (!Array.isArray(photos) || photos.length === 0) return;
  let idx = Math.max(0, Math.min(startIdx, photos.length - 1));
  const box = document.getElementById("adminDialogModalBox");
  if (!box) return;

  const draw = () => {
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <p class="font-bold text-xs text-slate-800 truncate">${esc(title)} (${idx + 1}/${photos.length})</p>
        <button type="button" id="admLbClose" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="relative rounded-2xl overflow-hidden bg-slate-950 min-h-[220px] max-h-[62vh] flex items-center justify-center">
        <img src="${esc(photos[idx])}" alt="${esc(title)}" class="max-h-[62vh] w-auto object-contain" />
        ${photos.length > 1 ? `
          <button type="button" id="admLbPrev" class="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 text-slate-900 shadow flex items-center justify-center"><i class="fa-solid fa-chevron-left text-xs"></i></button>
          <button type="button" id="admLbNext" class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 text-slate-900 shadow flex items-center justify-center"><i class="fa-solid fa-chevron-right text-xs"></i></button>
        ` : ""}
      </div>
      <div class="flex justify-end">
        <a href="${esc(photos[idx])}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5">
          <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Ukuran Penuh
        </a>
      </div>
    `;
    box.querySelector("#admLbClose")?.addEventListener("click", () => closeModalEl("adminDialogModal"));
    box.querySelector("#admLbPrev")?.addEventListener("click", () => { idx = (idx - 1 + photos.length) % photos.length; draw(); });
    box.querySelector("#admLbNext")?.addEventListener("click", () => { idx = (idx + 1) % photos.length; draw(); });
  };
  draw();
  openModalEl("adminDialogModal");
};

const compressImageFile = (file, maxWidth = 1280, quality = 0.82) => {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Berkas yang dipilih harus berupa gambar."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung browser."));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
};

// Upload gambar pintar: Cloudinary bila mode online, data URL bila demo offline
const uploadPhotoSmart = async (dataUrlOrFile, subfolder) => {
  const dataUrl = typeof dataUrlOrFile === "string"
    ? dataUrlOrFile
    : await compressImageFile(dataUrlOrFile);

  if (state.firebaseActive) {
    if (!isCloudinaryConfigured()) {
      throw new Error("Cloudinary belum dikonfigurasi di js/firebase-config.js.");
    }
    return await uploadImageToCloudinary(dataUrl, subfolder);
  }
  return dataUrl;
};

// -------------------------------------------------------------------------
// 5. PENYIMPANAN LOKAL & FIRESTORE HELPER
// -------------------------------------------------------------------------
const readLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const writeLocalStore = (mutator) => {
  try {
    const cur = readLocalStore();
    mutator(cur);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    showToast("Penyimpanan lokal browser penuh.", "warning");
  }
};

/**
 * Menyimpan dokumen pengaturan publik ke Firestore (`siduru_pengaturan/{docId}`)
 * sekaligus menjaga kompatibilitas dengan `loadLocalOverrides()` pada mode demo.
 */
const savePengaturanDoc = async (docId, cloudPayload, localKey, localValue) => {
  if (state.firebaseActive) {
    await setDoc(doc(state.db, FIRESTORE_COLLECTIONS.pengaturan, docId), cloudPayload);
  } else {
    writeLocalStore((store) => {
      store[localKey] = localValue;
    });
  }
};

// -------------------------------------------------------------------------
// 6. NAVIGASI TAB, SIDEBAR MOBILE, & BADGE NOTIFIKASI
// -------------------------------------------------------------------------
const toggleSidebar = (open) => {
  const sb = document.getElementById("adminSidebar");
  const bd = document.getElementById("adminSidebarBackdrop");
  if (!sb || !bd) return;
  sb.classList.toggle("-translate-x-full", !open);
  bd.classList.toggle("hidden", !open);
};

const updateSidebarBadges = () => {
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
  const pendingLap = state.laporan.filter((l) => l.status === "Menunggu Verifikasi").length;
  const unverifiedLpk = state.lapak.filter((u) => !u.verified).length;
  const pendingDrt = state.daruratLog.filter((d) => String(d.status || "").toLowerCase().includes("menunggu")).length;
  setBadge("badgeNavLaporan", pendingLap);
  setBadge("badgeNavLapak", unverifiedLpk);
  setBadge("badgeNavDarurat", pendingDrt);
};

const switchTab = (tab) => {
  const target = TAB_META[tab] ? tab : "ringkasan";
  state.activeTab = target;

  document.querySelectorAll(".adm-tab-section").forEach((sec) => {
    sec.classList.toggle("hidden", sec.id !== `tab-${target}`);
  });
  document.querySelectorAll(".adm-tab-btn").forEach((btn) => {
    const active = btn.dataset.adminTab === target;
    btn.classList.toggle("bg-desa-800", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("shadow", active);
    btn.classList.toggle("text-desa-200", !active);
    btn.classList.toggle("hover:bg-desa-900", !active);
    btn.classList.toggle("hover:text-white", !active);
  });

  const meta = TAB_META[target];
  const hTitle = document.getElementById("adminHeaderTitle");
  const hSub = document.getElementById("adminHeaderSub");
  if (hTitle) hTitle.textContent = meta.title;
  if (hSub) hSub.textContent = meta.sub;

  toggleSidebar(false);
  renderActiveTab();
};

const renderActiveTab = () => {
  updateSidebarBadges();
  switch (state.activeTab) {
    case "ringkasan": renderTabRingkasan(); break;
    case "laporan": renderTabLaporan(); break;
    case "lapak": renderTabLapak(); break;
    case "darurat": renderTabDarurat(); break;
    case "berita": renderTabBerita(); break;
    case "billboard": renderTabBillboard(); break;
    case "formulir": renderTabFormulir(); break;
    case "online": renderTabLayananOnline(); break;
    case "layanan": renderTabLayanan(); break;
    case "keuangan": renderTabKeuangan(); break;
    case "struktur": renderTabStruktur(); break;
    case "pengaturan": renderTabPengaturan(); break;
  }
};

// -------------------------------------------------------------------------
// 7. TAB: RINGKASAN
// -------------------------------------------------------------------------
const renderTabRingkasan = () => {
  const sec = document.getElementById("tab-ringkasan");
  if (!sec) return;

  const pendingLap = state.laporan.filter((l) => l.status === "Menunggu Verifikasi");
  const pendingDrt = state.daruratLog.filter((d) => String(d.status || "").toLowerCase().includes("menunggu"));
  const activeWa = (state.waAdmin?.numbers || []).filter((n) => n.aktif !== false).length;

  sec.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold uppercase text-slate-500">Laporan Warga</span>
          <span class="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center"><i class="fa-solid fa-bullhorn"></i></span>
        </div>
        <p class="text-2xl font-black text-slate-900 mt-2">${state.laporan.length}</p>
        <p class="text-[11px] font-semibold text-orange-700 mt-0.5">${pendingLap.length} menunggu verifikasi</p>
      </div>

      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold uppercase text-slate-500">Lapak UMKM</span>
          <span class="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center"><i class="fa-solid fa-store"></i></span>
        </div>
        <p class="text-2xl font-black text-slate-900 mt-2">${state.lapak.length}</p>
        <p class="text-[11px] font-semibold text-teal-700 mt-0.5">${state.lapak.filter((u) => u.verified).length} terverifikasi</p>
      </div>

      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold uppercase text-slate-500">Pos Darurat</span>
          <span class="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center"><i class="fa-solid fa-truck-medical"></i></span>
        </div>
        <p class="text-2xl font-black text-slate-900 mt-2">${state.daruratLog.length}</p>
        <p class="text-[11px] font-semibold ${pendingDrt.length > 0 ? "text-red-600" : "text-slate-500"} mt-0.5">${pendingDrt.length} menunggu respon</p>
      </div>

      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-soft">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold uppercase text-slate-500">Berita &amp; Formulir</span>
          <span class="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center"><i class="fa-solid fa-newspaper"></i></span>
        </div>
        <p class="text-2xl font-black text-slate-900 mt-2">${state.berita.length} <span class="text-sm font-bold text-slate-400">/ ${state.formulir.length}</span></p>
        <p class="text-[11px] text-slate-500 mt-0.5">Berita / Dokumen formulir</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-extrabold text-base text-slate-900">Laporan Terbaru Menunggu Verifikasi</h2>
          <button type="button" data-goto-tab="laporan" class="text-xs font-bold text-desa-700 hover:underline">Kelola Semua <i class="fa-solid fa-arrow-right ml-1"></i></button>
        </div>
        ${pendingLap.length === 0
          ? `<div class="p-8 rounded-2xl bg-emerald-50/60 border border-dashed border-emerald-200 text-center text-xs text-emerald-800 font-semibold"><i class="fa-solid fa-circle-check mr-1.5"></i>Semua laporan warga sudah diverifikasi!</div>`
          : `<div class="space-y-2.5">
              ${pendingLap.slice(0, 5).map((l) => `
                <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">${esc(l.kategori)}</span>
                    <p class="font-bold text-xs text-slate-900 mt-1 truncate">${esc(l.alamat)}</p>
                    <p class="text-[11px] text-slate-600 line-clamp-1">${esc(l.keterangan)}</p>
                    <p class="text-[10px] text-slate-400 mt-0.5">Oleh ${esc(l.pelapor)} • ${esc(formatTanggalId(l.createdAt || l.createdAtMs, true))}</p>
                  </div>
                  <button type="button" data-edit-laporan="${esc(l.id)}" class="shrink-0 px-3 py-1.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-[11px] font-bold">Proses</button>
                </div>
              `).join("")}
            </div>`
        }
      </div>

      <div class="lg:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
        <h2 class="font-extrabold text-base text-slate-900">Pintasan Pengelolaan Cepat</h2>
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" data-goto-tab="berita" class="p-3.5 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-left transition">
            <i class="fa-solid fa-plus-circle text-sky-700 text-lg"></i>
            <p class="font-bold text-xs text-slate-900 mt-1.5">Tulis Berita</p>
            <p class="text-[10px] text-slate-500">Hingga 5 foto</p>
          </button>
          <button type="button" data-goto-tab="billboard" class="p-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-left transition">
            <i class="fa-solid fa-rectangle-ad text-amber-700 text-lg"></i>
            <p class="font-bold text-xs text-slate-900 mt-1.5">Billboard Beranda</p>
            <p class="text-[10px] text-slate-500">${state.billboard.filter((b) => b.aktif !== false).length} slide aktif</p>
          </button>
          <button type="button" data-goto-tab="formulir" class="p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-left transition">
            <i class="fa-solid fa-file-arrow-up text-emerald-700 text-lg"></i>
            <p class="font-bold text-xs text-slate-900 mt-1.5">Unggah Formulir</p>
            <p class="text-[10px] text-slate-500">PDF / DOCX / JPG</p>
          </button>
          <button type="button" data-goto-tab="pengaturan" class="p-3.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-left transition">
            <i class="fa-brands fa-whatsapp text-emerald-600 text-lg"></i>
            <p class="font-bold text-xs text-slate-900 mt-1.5">WA Admin (${activeWa})</p>
            <p class="text-[10px] text-slate-500">Multi-nomor aktif</p>
          </button>
        </div>

        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
          <p><strong>Cloudinary Upload:</strong> ${isCloudinaryConfigured() ? '<span class="text-emerald-700 font-bold">Siap dipakai</span>' : '<span class="text-red-600 font-bold">Belum dikonfigurasi</span>'}</p>
          <p><strong>Catatan PDF Cloudinary:</strong> Pastikan opsi <em>"Allow delivery of PDF and ZIP files"</em> aktif di Cloudinary Settings → Security agar warga bisa mengunduh berkas PDF yang Anda unggah.</p>
        </div>
      </div>
    </div>
  `;
};

// -------------------------------------------------------------------------
// 8. TAB: LAPORAN WARGA
// -------------------------------------------------------------------------
const getStatusLapBadge = (st = "") => {
  const s = st.toLowerCase();
  if (s.includes("selesai")) return "bg-emerald-100 text-emerald-800";
  if (s.includes("proses")) return "bg-sky-100 text-sky-800";
  return "bg-amber-100 text-amber-800";
};

const renderTabLaporan = () => {
  const sec = document.getElementById("tab-laporan");
  if (!sec) return;
  const q = state.filterLaporanSearch.toLowerCase();
  const list = state.laporan.filter((l) => {
    const mSt = state.filterLaporanStatus === "Semua" || l.status === state.filterLaporanStatus;
    const hay = `${l.pelapor} ${l.kategori} ${l.alamat} ${l.keterangan}`.toLowerCase();
    return mSt && (!q || hay.includes(q));
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-soft flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
      <div class="flex flex-wrap gap-2">
        ${["Semua", ...STATUS_LAPORAN].map((st) => `
          <button type="button" data-lap-status="${esc(st)}"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${state.filterLaporanStatus === st ? "bg-orange-600 text-white shadow" : "bg-slate-100 text-slate-600 hover:bg-orange-50"}">${esc(st)}</button>
        `).join("")}
      </div>
      <input id="admSearchLaporan" type="search" value="${esc(state.filterLaporanSearch)}" placeholder="Cari pelapor, lokasi..."
             class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-desa-500 sm:w-64" />
    </div>

    ${list.length === 0
      ? `<div class="bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Tidak ada laporan warga yang cocok.</div>`
      : `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${list.map((l) => {
            const photos = getEffectivePhotos(l, MAX_PHOTOS_LAPORAN);
            return `
              <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft p-5 flex flex-col justify-between gap-4">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-wrap gap-1.5">
                      <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getStatusLapBadge(l.status)}">${esc(l.status || "Menunggu Verifikasi")}</span>
                      <span class="px-2 py-0.5 rounded bg-orange-50 text-orange-700 text-[10px] font-bold">${esc(l.kategori)}</span>
                    </div>
                    <span class="text-[10px] text-slate-400 shrink-0">${esc(formatTanggalId(l.createdAt || l.createdAtMs, true))}</span>
                  </div>
                  <h3 class="font-extrabold text-sm text-slate-900"><i class="fa-solid fa-location-dot text-orange-500 mr-1"></i>${esc(l.alamat)}</h3>
                  <p class="text-xs text-slate-700 leading-relaxed">${esc(l.keterangan)}</p>
                  <p class="text-[11px] text-slate-500">Pelapor: <strong>${esc(l.pelapor)}</strong> • Dukungan: <strong>${Number(l.dukungan) || 0}</strong></p>

                  ${photos.length > 0 ? `
                    <div class="flex gap-2 overflow-x-auto no-scrollbar pt-1">
                      ${photos.map((u, i) => `
                        <button type="button" data-lb-type="laporan" data-lb-id="${esc(l.id)}" data-lb-idx="${i}"
                                class="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 shrink-0 hover:opacity-85">
                          <img src="${esc(u)}" alt="Foto ${i + 1}" class="w-full h-full object-cover" />
                        </button>
                      `).join("")}
                    </div>
                  ` : ""}

                  ${l.tanggapan ? `
                    <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                      <strong>Tanggapan Resmi:</strong> ${esc(l.tanggapan)}
                    </div>
                  ` : ""}
                </div>

                <div class="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                  <button type="button" data-edit-laporan="${esc(l.id)}" class="flex-1 py-2 px-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold"><i class="fa-solid fa-pen-to-square mr-1"></i> Tindak Lanjut</button>
                  <button type="button" data-copy-link="${esc(buildPublicShareUrl("laporan", l.id))}" class="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold" title="Salin tautan laporan"><i class="fa-solid fa-link"></i></button>
                  <button type="button" data-del-laporan="${esc(l.id)}" class="py-2 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold" title="Hapus laporan"><i class="fa-regular fa-trash-can"></i></button>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
    }
  `;

  sec.querySelector("#admSearchLaporan")?.addEventListener("input", (e) => {
    state.filterLaporanSearch = e.target.value;
    renderTabLaporan();
    const inp = document.getElementById("admSearchLaporan");
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
};

const openModalEditLaporan = (id) => {
  const l = state.laporan.find((x) => x.id === id);
  const box = document.getElementById("adminFormModalBox");
  if (!l || !box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <h3 class="font-extrabold text-base text-slate-900">Tindak Lanjut Laporan Warga</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmEditLaporan" class="p-6 space-y-4">
      <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
        <p><strong>${esc(l.kategori)}</strong> • ${esc(l.alamat)}</p>
        <p class="text-slate-600">${esc(l.keterangan)}</p>
        <p class="text-[11px] text-slate-500">Pelapor: ${esc(l.pelapor)}</p>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Status Penanganan</label>
        <select name="status" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold">
          ${STATUS_LAPORAN.map((st) => `<option value="${esc(st)}" ${l.status === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Tanggapan Resmi Pemerintah Desa</label>
        <textarea name="tanggapan" rows="4" maxlength="600" placeholder="Tulis progres atau penjelasan resmi untuk warga..."
                  class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm">${esc(l.tanggapan || "")}</textarea>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-3 rounded-xl bg-slate-100 font-bold text-xs text-slate-700">Batal</button>
        <button type="submit" class="flex-1 py-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white font-extrabold text-xs shadow">Simpan Perubahan</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmEditLaporan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const status = String(fd.get("status") || "Menunggu Verifikasi");
    const tanggapan = String(fd.get("tanggapan") || "").trim();
    try {
      if (state.firebaseActive) {
        await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), {
          status,
          tanggapan,
          updatedAt: serverTimestamp()
        });
      } else {
        const idx = state.laporan.findIndex((x) => x.id === id);
        if (idx >= 0) {
          state.laporan[idx].status = status;
          state.laporan[idx].tanggapan = tanggapan;
          writeLocalStore((s) => { s.laporan = state.laporan; });
          renderActiveTab();
        }
      }
      closeModalEl("adminFormModal");
      showToast("Status & tanggapan laporan berhasil diperbarui!", "success");
    } catch (err) {
      showToast(`Gagal menyimpan: ${err?.message || err}`, "error");
    }
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 9. TAB: LAPAK UMKM
// -------------------------------------------------------------------------
const renderTabLapak = () => {
  const sec = document.getElementById("tab-lapak");
  if (!sec) return;
  const q = state.filterLapakSearch.toLowerCase();
  const list = state.lapak.filter((u) => {
    const mV = state.filterLapakVerify === "Semua"
      || (state.filterLapakVerify === "Terverifikasi" && u.verified)
      || (state.filterLapakVerify === "Belum" && !u.verified);
    const hay = `${u.namaUsaha} ${u.pemilik} ${u.jenis} ${u.alamat}`.toLowerCase();
    return mV && (!q || hay.includes(q));
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-soft flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
      <div class="flex flex-wrap gap-2">
        ${[["Semua", "Semua Lapak"], ["Belum", "Belum Verifikasi"], ["Terverifikasi", "Terverifikasi"]].map(([val, lbl]) => `
          <button type="button" data-lpk-filter="${esc(val)}"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${state.filterLapakVerify === val ? "bg-teal-700 text-white shadow" : "bg-slate-100 text-slate-600 hover:bg-teal-50"}">${esc(lbl)}</button>
        `).join("")}
      </div>
      <input id="admSearchLapak" type="search" value="${esc(state.filterLapakSearch)}" placeholder="Cari usaha / pemilik..."
             class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-desa-500 sm:w-64" />
    </div>

    ${list.length === 0
      ? `<div class="bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada lapak UMKM sesuai filter.</div>`
      : `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${list.map((u) => {
            const photos = getEffectivePhotos(u, MAX_PHOTOS_LAPAK);
            const wa = normalizeWaDigits(u.whatsapp);
            return `
              <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
                <div>
                  <div class="aspect-[16/9] bg-teal-50 relative overflow-hidden flex items-center justify-center">
                    ${photos[0]
                      ? `<img src="${esc(photos[0])}" alt="${esc(u.namaUsaha)}" class="w-full h-full object-cover cursor-pointer" data-lb-type="lapak" data-lb-id="${esc(u.id)}" data-lb-idx="0" />`
                      : `<i class="fa-solid fa-store text-teal-200 text-4xl"></i>`}
                    <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${u.verified ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-800"}">
                      ${u.verified ? "Terverifikasi" : "Menunggu Review"}
                    </span>
                    ${photos.length > 1 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">${photos.length} foto</span>` : ""}
                  </div>
                  <div class="p-4 space-y-1">
                    <p class="text-[10px] font-bold text-teal-700">${esc(u.jenis)}</p>
                    <h3 class="font-extrabold text-sm text-slate-900">${esc(u.namaUsaha)}</h3>
                    <p class="text-[11px] text-slate-500">${esc(u.pemilik)} • ${esc(u.alamat)}</p>
                    ${u.harga ? `<p class="text-xs font-bold text-desa-800">${esc(u.harga)}</p>` : ""}
                    <p class="text-xs text-slate-600 line-clamp-2 pt-1">${esc(u.deskripsi || "")}</p>
                  </div>
                </div>
                <div class="p-3.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                  <button type="button" data-toggle-lapak="${esc(u.id)}"
                          class="flex-1 py-2 px-2.5 rounded-xl text-[11px] font-bold transition ${u.verified ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200" : "bg-emerald-600 hover:bg-emerald-700 text-white"}">
                    ${u.verified ? "Cabut Verifikasi" : "Verifikasi"}
                  </button>
                  ${wa.length >= 8 ? `<a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer" class="w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm" title="Hubungi WA"><i class="fa-brands fa-whatsapp"></i></a>` : ""}
                  <button type="button" data-copy-link="${esc(buildPublicShareUrl("lapak", u.id))}" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-xs" title="Salin link"><i class="fa-solid fa-link"></i></button>
                  <button type="button" data-del-lapak="${esc(u.id)}" class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center text-xs" title="Hapus"><i class="fa-regular fa-trash-can"></i></button>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
    }
  `;

  sec.querySelector("#admSearchLapak")?.addEventListener("input", (e) => {
    state.filterLapakSearch = e.target.value;
    renderTabLapak();
    const inp = document.getElementById("admSearchLapak");
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
};

// -------------------------------------------------------------------------
// 10. TAB: POS DARURAT (Log + Kontak Siaga 24 Jam)
// -------------------------------------------------------------------------
const renderTabDarurat = () => {
  const sec = document.getElementById("tab-darurat");
  if (!sec) return;
  const dk = state.daruratKontak;

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
      <h2 class="font-extrabold text-base text-slate-900 flex items-center gap-2">
        <i class="fa-solid fa-bell text-red-600"></i> Log Permintaan Darurat Masuk (${state.daruratLog.length})
      </h2>
      ${state.daruratLog.length === 0
        ? `<div class="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">Belum ada permintaan bantuan darurat.</div>`
        : `<div class="space-y-3">
            ${state.daruratLog.map((d) => {
              const wa = normalizeWaDigits(d.kontak);
              return `
                <div class="p-4 rounded-2xl border ${String(d.status).toLowerCase().includes("selesai") ? "bg-emerald-50/40 border-emerald-200" : "bg-red-50/40 border-red-200"} flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-extrabold text-xs text-slate-900">${esc(d.jenis)}</span>
                      <span class="text-[10px] text-slate-400">${esc(formatTanggalId(d.createdAt || d.createdAtMs, true))}</span>
                    </div>
                    <p class="text-xs text-slate-700"><i class="fa-solid fa-location-dot text-red-500 mr-1"></i>${esc(d.lokasi)}</p>
                    <p class="text-xs text-slate-600">${esc(d.keterangan)}</p>
                    <p class="text-[11px] text-slate-500">Pemohon: <strong>${esc(d.nama)}</strong> (${esc(d.kontak)})</p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <select data-drt-status="${esc(d.id)}" class="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold">
                      ${STATUS_DARURAT.map((st) => `<option value="${esc(st)}" ${d.status === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
                    </select>
                    ${wa.length >= 8 ? `<a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer" class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center"><i class="fa-brands fa-whatsapp"></i></a>` : ""}
                    <button type="button" data-del-darurat="${esc(d.id)}" class="w-9 h-9 rounded-xl bg-red-100 hover:bg-red-200 text-red-700 flex items-center justify-center"><i class="fa-regular fa-trash-can text-xs"></i></button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>`
      }
    </div>

    <div class="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="font-extrabold text-base text-slate-900">Kontak &amp; Tujuan Form Pos Darurat</h2>
          <p class="text-xs text-slate-500">Nomor yang tampil di halaman Pos Darurat warga.</p>
        </div>
        <button type="button" id="btnAddDaruratKontak" class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          <i class="fa-solid fa-plus"></i> Tambah Kontak Siaga
        </button>
      </div>

      <form id="formDaruratTarget" class="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">Nama Tujuan WA Form</label>
          <input name="targetNama" value="${esc(dk.targetNama || "")}" required class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">Nomor WA Tujuan Form</label>
          <input name="targetWa" value="${esc(dk.targetWa || "")}" required class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono" />
        </div>
        <button type="submit" class="py-2 px-4 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold">Simpan Tujuan Form</button>
      </form>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${(dk.items || []).map((it, idx) => `
          <div class="p-4 rounded-2xl border border-slate-200 flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center text-sm"><i class="${esc(safeIconClass(it.icon, "fa-phone-volume"))}"></i></span>
                <div class="min-w-0">
                  <p class="font-bold text-xs text-slate-900 truncate">${esc(it.nama)}</p>
                  <p class="text-[10px] text-red-700 font-semibold">${esc(it.siaga || "Siaga 24 Jam")}</p>
                </div>
              </div>
              <p class="text-[11px] text-slate-600 mt-2">${esc(it.deskripsi || "")}</p>
              <p class="text-[11px] font-mono text-slate-700 mt-1.5">Telp: ${esc(it.telepon || "-")} | WA: ${esc(it.wa || "-")}</p>
            </div>
            <div class="flex gap-1.5 pt-2 border-t border-slate-100">
              <button type="button" data-edit-dk="${idx}" class="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Edit</button>
              <button type="button" data-del-dk="${idx}" class="py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  sec.querySelector("#formDaruratTarget")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const next = {
      ...state.daruratKontak,
      targetNama: String(fd.get("targetNama") || "").trim(),
      targetWa: String(fd.get("targetWa") || "").trim()
    };
    await saveDaruratKontak(next, "Tujuan WA form darurat berhasil disimpan!");
  });
  sec.querySelector("#btnAddDaruratKontak")?.addEventListener("click", () => openModalDaruratKontak(-1));
};

const saveDaruratKontak = async (nextObj, msg = "Kontak darurat berhasil disimpan!") => {
  const clean = sanitizeDaruratKontak(nextObj);
  if (!clean) return;
  try {
    await savePengaturanDoc("darurat_kontak", clean, "customDaruratKontak", clean);
    state.daruratKontak = clean;
    renderTabDarurat();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan kontak darurat: ${err?.message || err}`, "error");
  }
};

const openModalDaruratKontak = (idx = -1) => {
  const isEdit = idx >= 0 && state.daruratKontak.items[idx];
  const cur = isEdit ? state.daruratKontak.items[idx] : { nama: "", deskripsi: "", telepon: "", wa: "", siaga: "Siaga 24 Jam", icon: "fa-truck-medical" };
  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Kontak Siaga" : "Tambah Kontak Siaga"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmDK" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Nama Pos / Instansi *</label><input name="nama" required value="${esc(cur.nama)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Jam Siaga</label><input name="siaga" value="${esc(cur.siaga)}" placeholder="Siaga 24 Jam" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">No. Telepon</label><input name="telepon" value="${esc(cur.telepon)}" placeholder="0267-402117" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
        <div><label class="block text-xs font-bold mb-1">No. WhatsApp</label><input name="wa" value="${esc(cur.wa)}" placeholder="085885380809" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Kelas Ikon Font Awesome</label><input name="icon" value="${esc(cur.icon)}" placeholder="fa-truck-medical" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
      <div><label class="block text-xs font-bold mb-1">Deskripsi</label><textarea name="deskripsi" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.deskripsi)}</textarea></div>
      <div class="flex gap-2 pt-1">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold">Simpan Kontak</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmDK")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const item = {
      id: isEdit ? cur.id : `dr-${Date.now()}`,
      nama: String(fd.get("nama") || "").trim(),
      siaga: String(fd.get("siaga") || "Siaga 24 Jam").trim(),
      telepon: String(fd.get("telepon") || "").trim(),
      wa: String(fd.get("wa") || "").trim(),
      icon: String(fd.get("icon") || "fa-phone-volume").trim(),
      deskripsi: String(fd.get("deskripsi") || "").trim()
    };
    const items = clone(state.daruratKontak.items || []);
    if (isEdit) items[idx] = item; else items.push(item);
    closeModalEl("adminFormModal");
    await saveDaruratKontak({ ...state.daruratKontak, items });
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 11. TAB: BERITA & PENGUMUMAN (CRUD + MULTI-FOTO 0–5)
// -------------------------------------------------------------------------
const renderTabBerita = () => {
  const sec = document.getElementById("tab-berita");
  if (!sec) return;

  sec.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-slate-600">Total <strong>${state.berita.length}</strong> berita &amp; pengumuman resmi.</p>
      <button type="button" id="btnAddBerita" class="px-4 py-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow">
        <i class="fa-solid fa-plus"></i> Tulis Berita Baru
      </button>
    </div>

    ${state.berita.length === 0
      ? `<div class="bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada berita. Klik "Tulis Berita Baru" untuk menerbitkan.</div>`
      : `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${state.berita.map((b) => {
            const photos = getEffectivePhotos(b, MAX_PHOTOS_BERITA);
            return `
              <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden flex flex-col justify-between">
                <div>
                  <div class="aspect-[16/9] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                    ${photos[0]
                      ? `<img src="${esc(photos[0])}" alt="${esc(b.judul)}" class="w-full h-full object-cover" />`
                      : `<i class="fa-solid fa-newspaper text-slate-300 text-4xl"></i>`}
                    <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-sky-800 text-[10px] font-bold shadow">${esc(b.kategori || "Berita")}</span>
                    ${photos.length > 0 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">${photos.length} foto</span>` : ""}
                  </div>
                  <div class="p-4 space-y-1.5">
                    <p class="text-[10px] text-slate-400">${esc(formatTanggalId(b.tanggal || b.createdAt))} • ${esc(b.penulis || "Admin Desa")}</p>
                    <h3 class="font-extrabold text-sm text-slate-900 line-clamp-2">${esc(b.judul)}</h3>
                    <p class="text-xs text-slate-600 line-clamp-2">${esc(b.ringkasan || b.isi || "")}</p>
                  </div>
                </div>
                <div class="p-3.5 border-t border-slate-100 flex gap-1.5">
                  <button type="button" data-edit-berita="${esc(b.id)}" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"><i class="fa-solid fa-pen mr-1"></i> Edit</button>
                  <button type="button" data-copy-link="${esc(buildPublicShareUrl("berita", b.id))}" class="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 flex items-center justify-center text-xs" title="Salin link berita"><i class="fa-solid fa-link"></i></button>
                  <button type="button" data-del-berita="${esc(b.id)}" class="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center text-xs" title="Hapus"><i class="fa-regular fa-trash-can"></i></button>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
    }
  `;

  sec.querySelector("#btnAddBerita")?.addEventListener("click", () => openModalBerita(null));
};

const renderBeritaDraftGrid = () => {
  const grid = document.getElementById("admBeritaPhotoGrid");
  const count = document.getElementById("admBeritaPhotoCount");
  if (count) count.textContent = `${state.beritaDraftPhotos.length}/${MAX_PHOTOS_BERITA} foto`;
  if (!grid) return;

  grid.innerHTML = state.beritaDraftPhotos.map((p, idx) => `
    <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <img src="${esc(p.value)}" alt="Foto ${idx + 1}" class="w-full h-full object-cover" />
      <button type="button" data-rm-berita-foto="${idx}" class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center shadow">
        <i class="fa-solid fa-xmark"></i>
      </button>
      ${idx === 0 ? `<span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-desa-900/80 text-padi-400 text-[9px] font-bold">Sampul</span>` : ""}
    </div>
  `).join("");
  grid.querySelectorAll("[data-rm-berita-foto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.beritaDraftPhotos.splice(Number(btn.dataset.rmBeritaFoto), 1);
      renderBeritaDraftGrid();
    });
  });
};

const openModalBerita = (id = null) => {
  const cur = id ? state.berita.find((x) => x.id === id) : null;
  state.beritaDraftPhotos = cur
    ? getEffectivePhotos(cur, MAX_PHOTOS_BERITA).map((url) => ({ kind: "url", value: url }))
    : [];

  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10 rounded-t-3xl">
      <h3 class="font-extrabold text-base text-slate-900">${cur ? "Edit Berita" : "Tulis Berita Baru"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmBerita" class="p-6 space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Judul Berita *</label>
        <input name="judul" required maxlength="160" value="${esc(cur?.judul || "")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
          <select name="kategori" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold">
            ${KATEGORI_BERITA.map((k) => `<option value="${esc(k)}" ${cur?.kategori === k ? "selected" : ""}>${esc(k)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Penulis / Sumber</label>
          <input name="penulis" maxlength="80" value="${esc(cur?.penulis || "Pemdes Sukapura")}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Ringkasan Singkat</label>
        <textarea name="ringkasan" rows="2" maxlength="280" placeholder="Ringkasan yang tampil di kartu & pratinjau share..." class="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur?.ringkasan || "")}</textarea>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Isi Lengkap Berita *</label>
        <textarea name="isi" required rows="5" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm">${esc(cur?.isi || "")}</textarea>
      </div>
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <label class="block text-xs font-bold text-slate-700">Galeri Foto Berita (0–5 foto)</label>
          <span id="admBeritaPhotoCount" class="text-[11px] font-bold text-sky-700">0/5 foto</span>
        </div>
        <label class="flex flex-col items-center justify-center w-full border-2 border-dashed border-sky-300 hover:border-sky-500 rounded-2xl p-4 cursor-pointer bg-sky-50/40">
          <input id="admBeritaPhotoInput" type="file" accept="image/*" multiple class="hidden" />
          <i class="fa-solid fa-cloud-arrow-up text-xl text-sky-600 mb-1"></i>
          <p class="text-xs font-bold text-slate-800">Pilih foto berita (JPG/PNG/WEBP)</p>
        </label>
        <div id="admBeritaPhotoGrid" class="grid grid-cols-5 gap-2 mt-3"></div>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-3 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">Batal</button>
        <button id="btnSaveBerita" type="submit" class="flex-1 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-extrabold shadow disabled:opacity-60">
          ${cur ? "Simpan Perubahan" : "Terbitkan Berita"}
        </button>
      </div>
    </form>
  `;

  renderBeritaDraftGrid();
  box.querySelector("#admBeritaPhotoInput")?.addEventListener("change", async (e) => {
    const files = [...(e.currentTarget.files || [])];
    e.currentTarget.value = "";
    const rem = MAX_PHOTOS_BERITA - state.beritaDraftPhotos.length;
    if (rem <= 0) {
      showToast(`Maksimal ${MAX_PHOTOS_BERITA} foto per berita.`, "warning");
      return;
    }
    for (const f of files.slice(0, rem)) {
      try {
        const dataUrl = await compressImageFile(f);
        state.beritaDraftPhotos.push({ kind: "new", value: dataUrl });
      } catch (err) {
        showToast(err?.message || "Foto gagal diproses.", "error");
      }
    }
    renderBeritaDraftGrid();
  });

  box.querySelector("#formAdmBerita")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = box.querySelector("#btnSaveBerita");
    if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
    try {
      const fd = new FormData(e.currentTarget);
      const finalUrls = [];
      for (const p of state.beritaDraftPhotos) {
        if (p.kind === "url") finalUrls.push(p.value);
        else finalUrls.push(await uploadPhotoSmart(p.value, "berita"));
      }
      const isi = String(fd.get("isi") || "").trim();
      const ringkasan = String(fd.get("ringkasan") || "").trim() || isi.slice(0, 160);
      const payload = {
        judul: String(fd.get("judul") || "").trim(),
        kategori: String(fd.get("kategori") || "Pengumuman"),
        penulis: String(fd.get("penulis") || "Pemdes Sukapura").trim(),
        ringkasan,
        isi,
        fotos: finalUrls,
        foto: finalUrls[0] || ""
      };

      if (state.firebaseActive) {
        if (cur) {
          await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.berita, cur.id), {
            ...payload,
            updatedAt: serverTimestamp()
          });
        } else {
          await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.berita), {
            ...payload,
            tanggal: new Date().toISOString(),
            createdAt: serverTimestamp()
          });
        }
      } else {
        if (cur) {
          const i = state.berita.findIndex((x) => x.id === cur.id);
          if (i >= 0) state.berita[i] = { ...state.berita[i], ...payload };
        } else {
          state.berita.unshift({ id: `lokal-brt-${Date.now()}`, ...payload, tanggal: new Date().toISOString() });
        }
        writeLocalStore((s) => { s.berita = state.berita; });
        renderTabBerita();
      }
      closeModalEl("adminFormModal");
      showToast(cur ? "Berita berhasil diperbarui!" : "Berita baru berhasil diterbitkan!", "success");
    } catch (err) {
      showToast(`Gagal menyimpan berita: ${err?.message || err}`, "error");
      if (btn) { btn.disabled = false; btn.textContent = cur ? "Simpan Perubahan" : "Terbitkan Berita"; }
    }
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 12. TAB: BILLBOARD / SPANDUK BERANDA
// -------------------------------------------------------------------------
const renderTabBillboard = () => {
  const sec = document.getElementById("tab-billboard");
  if (!sec) return;
  const items = state.billboard;

  sec.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-slate-600">Menampilkan <strong>${items.filter((b) => b.aktif !== false).length}</strong> slide aktif di Beranda portal publik.</p>
      <button type="button" id="btnAddBillboard" class="px-4 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow">
        <i class="fa-solid fa-plus"></i> Tambah Slide Billboard
      </button>
    </div>

    ${items.length === 0
      ? `<div class="bg-white rounded-3xl p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300">Belum ada slide billboard.</div>`
      : `<div class="space-y-4">
          ${items.map((b, idx) => `
            <article class="bg-white rounded-3xl border ${b.aktif !== false ? "border-desa-200" : "border-slate-200 opacity-75"} shadow-soft p-5 flex flex-col md:flex-row gap-4">
              <div class="md:w-52 aspect-[16/10] rounded-2xl bg-desa-50 overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
                ${isSafeImageSrc(b.foto)
                  ? `<img src="${esc(b.foto)}" alt="${esc(b.judul)}" class="w-full h-full object-cover" />`
                  : `<i class="fa-solid fa-image text-desa-200 text-3xl"></i>`}
              </div>
              <div class="flex-1 min-w-0 flex flex-col justify-between gap-3">
                <div class="space-y-1.5">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${b.aktif !== false ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}">${b.aktif !== false ? "Aktif" : "Disembunyikan"}</span>
                    <span class="px-2 py-0.5 rounded-full bg-padi-100 text-padi-700 text-[10px] font-bold">${esc(b.badge || "Info Desa")}</span>
                  </div>
                  <h3 class="font-extrabold text-base text-slate-900">${esc(b.judul)}</h3>
                  <p class="text-xs text-slate-600 line-clamp-3">${esc(b.isi)}</p>
                  ${b.ctaLabel ? `<p class="text-[11px] font-semibold text-desa-700"><i class="fa-solid fa-link mr-1"></i>Tombol: "${esc(b.ctaLabel)}" → ${esc(b.ctaTarget)}</p>` : ""}
                </div>
                <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                  <button type="button" data-bb-move="${idx}" data-bb-dir="-1" ${idx === 0 ? "disabled" : ""} class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs"><i class="fa-solid fa-arrow-up"></i></button>
                  <button type="button" data-bb-move="${idx}" data-bb-dir="1" ${idx === items.length - 1 ? "disabled" : ""} class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs"><i class="fa-solid fa-arrow-down"></i></button>
                  <button type="button" data-bb-toggle="${idx}" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">${b.aktif !== false ? "Sembunyikan" : "Tampilkan"}</button>
                  <button type="button" data-bb-edit="${idx}" class="px-3 py-1.5 rounded-lg bg-desa-800 hover:bg-desa-900 text-xs font-bold text-white">Edit</button>
                  <button type="button" data-bb-del="${idx}" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
                </div>
              </div>
            </article>
          `).join("")}
        </div>`
    }
  `;

  sec.querySelector("#btnAddBillboard")?.addEventListener("click", () => openModalBillboard(-1));
};

const saveBillboardList = async (items, msg = "Billboard beranda berhasil disimpan!") => {
  const clean = sanitizeBillboardList(items) || [];
  try {
    await savePengaturanDoc("billboard", { items: clean }, "customBillboard", clean);
    state.billboard = clean;
    renderTabBillboard();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan billboard: ${err?.message || err}`, "error");
  }
};

const openModalBillboard = (idx = -1) => {
  const isEdit = idx >= 0 && state.billboard[idx];
  const cur = isEdit ? state.billboard[idx] : { badge: "Sambutan Kepala Desa", judul: "", isi: "", foto: "", ctaLabel: "", ctaTarget: "layanan", aktif: true };
  let draftFoto = cur.foto || "";
  let pendingNewFotoDataUrl = "";

  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Slide Billboard" : "Tambah Slide Billboard"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmBB" class="p-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Badge Label</label><input name="badge" maxlength="60" value="${esc(cur.badge)}" placeholder="Sambutan Kepala Desa" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div class="flex items-end pb-1">
          <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input type="checkbox" name="aktif" ${cur.aktif !== false ? "checked" : ""} class="rounded accent-desa-700 w-4 h-4" /> Tampilkan di Beranda
          </label>
        </div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Judul Utama *</label><input name="judul" required maxlength="160" value="${esc(cur.judul)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
      <div><label class="block text-xs font-bold mb-1">Isi Artikel / Sambutan *</label><textarea name="isi" required rows="4" maxlength="1200" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.isi)}</textarea></div>
      <div class="space-y-2">
        <label class="block text-xs font-bold">Foto / Banner (Opsional)</label>
        <div class="flex items-center gap-3">
          <div id="bbFotoPrev" class="w-24 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
            ${isSafeImageSrc(draftFoto) ? `<img src="${esc(draftFoto)}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-image text-slate-300"></i>`}
          </div>
          <div class="flex-1 space-y-1.5">
            <input id="bbFotoFile" type="file" accept="image/*" class="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-amber-100 file:text-amber-800 file:font-bold" />
            <button type="button" id="bbClearFoto" class="text-[11px] font-bold text-red-600 hover:underline">Hapus foto</button>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Teks Tombol Aksi (Opsional)</label><input name="ctaLabel" value="${esc(cur.ctaLabel)}" placeholder="Lihat Selengkapnya" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div>
          <label class="block text-xs font-bold mb-1">Tujuan Tombol (Halaman / URL)</label>
          <input name="ctaTarget" list="bbTargetList" value="${esc(cur.ctaTarget)}" placeholder="layanan / https://..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" />
          <datalist id="bbTargetList">${CTA_TARGET_PRESETS.map((p) => `<option value="${esc(p.value)}">${esc(p.label)}</option>`).join("")}</datalist>
        </div>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-3 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button id="btnSaveBB" type="submit" class="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow">Simpan Billboard</button>
      </div>
    </form>
  `;

  const prevEl = box.querySelector("#bbFotoPrev");
  box.querySelector("#bbFotoFile")?.addEventListener("change", async (e) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    try {
      pendingNewFotoDataUrl = await compressImageFile(file, 1400, 0.84);
      if (prevEl) prevEl.innerHTML = `<img src="${esc(pendingNewFotoDataUrl)}" class="w-full h-full object-cover" />`;
    } catch (err) {
      showToast(err?.message || "Foto gagal dibaca.", "error");
    }
  });
  box.querySelector("#bbClearFoto")?.addEventListener("click", () => {
    draftFoto = "";
    pendingNewFotoDataUrl = "";
    if (prevEl) prevEl.innerHTML = `<i class="fa-solid fa-image text-slate-300"></i>`;
  });

  box.querySelector("#formAdmBB")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = box.querySelector("#btnSaveBB");
    if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
    try {
      const fd = new FormData(e.currentTarget);
      const finalFoto = pendingNewFotoDataUrl
        ? await uploadPhotoSmart(pendingNewFotoDataUrl, "billboard")
        : draftFoto;
      const item = {
        id: isEdit ? cur.id : `bb-${Date.now()}`,
        badge: String(fd.get("badge") || "Informasi Desa").trim(),
        judul: String(fd.get("judul") || "").trim(),
        isi: String(fd.get("isi") || "").trim(),
        foto: finalFoto,
        ctaLabel: String(fd.get("ctaLabel") || "").trim(),
        ctaTarget: String(fd.get("ctaTarget") || "").trim(),
        aktif: fd.get("aktif") === "on"
      };
      const next = clone(state.billboard);
      if (isEdit) next[idx] = item; else next.unshift(item);
      closeModalEl("adminFormModal");
      await saveBillboardList(next);
    } catch (err) {
      showToast(`Gagal menyimpan: ${err?.message || err}`, "error");
      if (btn) { btn.disabled = false; btn.textContent = "Simpan Billboard"; }
    }
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 13. TAB: UNDUH FORMULIR KEPENDUDUKAN (UPLOAD PDF/DOCX/GAMBAR / URL)
// -------------------------------------------------------------------------
const renderTabFormulir = () => {
  const sec = document.getElementById("tab-formulir");
  if (!sec) return;
  sec.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <p class="text-xs text-slate-600">Total <strong>${state.formulir.length}</strong> dokumen formulir aktif.</p>
        <a href="${esc(SIDURU_DEFAULTS.referensiFormulirUrl)}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-bold hover:bg-sky-100">
          <i class="fa-solid fa-arrow-up-right-from-square mr-1"></i> Referensi INSAN Karawang
        </a>
      </div>
      <div class="flex gap-2">
        <button type="button" id="btnResetFormulir" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Reset Default</button>
        <button type="button" id="btnAddFormulir" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow">
          <i class="fa-solid fa-plus"></i> Tambah Formulir
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${state.formulir.map((f, idx) => `
        <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft p-5 flex flex-col justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-lg bg-desa-900 text-padi-400 text-[10px] font-black">${esc(f.kode)}</span>
              <span class="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">${esc(f.fileType || "PDF")}${f.fileSize ? ` • ${esc(formatFileSize(f.fileSize))}` : ""}</span>
            </div>
            <h3 class="font-extrabold text-sm text-slate-900">${esc(f.judul)}</h3>
            <p class="text-[11px] font-semibold text-desa-700">${esc(f.kategori)}</p>
            <p class="text-xs text-slate-600 line-clamp-2">${esc(f.deskripsi || "")}</p>
            <p class="text-[10px] text-slate-400 truncate"><i class="fa-solid fa-building mr-1"></i>${esc(f.sumber || "-")}</p>
          </div>
          <div class="flex gap-1.5 pt-2 border-t border-slate-100">
            <a href="${esc(isSafeUrl(f.fileUrl) ? f.fileUrl : "#")}" target="_blank" rel="noopener noreferrer" class="flex-1 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold text-center"><i class="fa-solid fa-download mr-1"></i> Cek File</a>
            <button type="button" data-frm-edit="${idx}" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Edit</button>
            <button type="button" data-frm-del="${idx}" class="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
          </div>
        </article>
      `).join("")}
    </div>
  `;

  sec.querySelector("#btnAddFormulir")?.addEventListener("click", () => openModalFormulir(-1));
  sec.querySelector("#btnResetFormulir")?.addEventListener("click", () => {
    openConfirm({
      title: "Reset Daftar Formulir?",
      message: "Kembalikan seluruh daftar formulir ke 6 tautan PDF resmi Disdukcapil Karawang bawaan.",
      confirmText: "Ya, Reset",
      danger: false,
      onConfirm: () => saveFormulirList(clone(SIDURU_DEFAULTS.formulir), "Daftar formulir dikembalikan ke default.")
    });
  });
};

const saveFormulirList = async (items, msg = "Daftar formulir berhasil disimpan!") => {
  const clean = sanitizeFormulirList(items) || [];
  try {
    await savePengaturanDoc("formulir", { items: clean }, "customFormulir", clean);
    state.formulir = clean;
    renderTabFormulir();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan formulir: ${err?.message || err}`, "error");
  }
};

const openModalFormulir = (idx = -1) => {
  const isEdit = idx >= 0 && state.formulir[idx];
  const cur = isEdit ? state.formulir[idx] : { kode: "", judul: "", kategori: "KK, KTP-el & KIA", deskripsi: "", fileUrl: "", fileName: "", fileType: "PDF", fileSize: 0, sumber: "Pemerintah Desa Sukapura" };
  let selectedDocFile = null;

  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Formulir" : "Tambah Formulir Baru"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmFrm" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><label class="block text-xs font-bold mb-1">Kode *</label><input name="kode" required value="${esc(cur.kode)}" placeholder="F-1.02" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
        <div class="sm:col-span-2"><label class="block text-xs font-bold mb-1">Kategori</label><input name="kategori" value="${esc(cur.kategori)}" placeholder="KK, KTP-el & KIA" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Judul Formulir *</label><input name="judul" required value="${esc(cur.judul)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
      <div><label class="block text-xs font-bold mb-1">Sumber / Instansi</label><input name="sumber" value="${esc(cur.sumber)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      <div><label class="block text-xs font-bold mb-1">Keterangan Singkat</label><textarea name="deskripsi" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.deskripsi)}</textarea></div>
      <div class="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3">
        <p class="text-xs font-extrabold text-emerald-900">Unggah Dokumen ke Cloudinary (PDF/DOC/DOCX/XLSX/Gambar)</p>
        <input id="frmDocFile" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" class="block w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-desa-800 file:text-white file:font-bold" />
        <p class="text-[11px] text-emerald-800">— ATAU tempel tautan langsung (HTTPS) di bawah —</p>
        <input name="fileUrl" type="url" value="${esc(cur.fileUrl)}" placeholder="https://edukcapil.karawangkab.go.id/...pdf" class="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs font-mono" />
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-3 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button id="btnSaveFrm" type="submit" class="flex-1 py-3 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold shadow">Simpan Formulir</button>
      </div>
    </form>
  `;

  box.querySelector("#frmDocFile")?.addEventListener("change", (e) => {
    selectedDocFile = e.currentTarget.files?.[0] || null;
  });

  box.querySelector("#formAdmFrm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = box.querySelector("#btnSaveFrm");
    if (btn) { btn.disabled = true; btn.textContent = selectedDocFile ? "Mengunggah Dokumen..." : "Menyimpan..."; }
    try {
      const fd = new FormData(e.currentTarget);
      let fileUrl = String(fd.get("fileUrl") || "").trim();
      let fileName = cur.fileName || "formulir.pdf";
      let fileType = cur.fileType || "PDF";
      let fileSize = cur.fileSize || 0;

      if (selectedDocFile) {
        if (!state.firebaseActive) {
          throw new Error("Unggah dokumen memerlukan mode online (Cloudinary). Pada mode lokal, tempel URL dokumen HTTPS.");
        }
        const uploaded = await uploadDocumentToCloudinary(selectedDocFile, "formulir");
        fileUrl = uploaded.url;
        fileName = uploaded.fileName;
        fileType = uploaded.fileType;
        fileSize = uploaded.fileSize;
      }

      if (!isSafeUrl(fileUrl)) {
        throw new Error("Unggah berkas atau masukkan tautan HTTPS yang valid.");
      }

      const item = {
        id: isEdit ? cur.id : `frm-${Date.now()}`,
        kode: String(fd.get("kode") || "DOC").trim(),
        judul: String(fd.get("judul") || "").trim(),
        kategori: String(fd.get("kategori") || "Umum").trim(),
        deskripsi: String(fd.get("deskripsi") || "").trim(),
        sumber: String(fd.get("sumber") || "Pemerintah Desa Sukapura").trim(),
        fileUrl,
        fileName,
        fileType,
        fileSize
      };
      const next = clone(state.formulir);
      if (isEdit) next[idx] = item; else next.unshift(item);
      closeModalEl("adminFormModal");
      await saveFormulirList(next);
    } catch (err) {
      showToast(`Gagal menyimpan formulir: ${err?.message || err}`, "error", 5000);
      if (btn) { btn.disabled = false; btn.textContent = "Simpan Formulir"; }
    }
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 14. TAB: PELAYANAN ONLINE KARAWANG
// -------------------------------------------------------------------------
const renderTabLayananOnline = () => {
  const sec = document.getElementById("tab-online");
  if (!sec) return;
  sec.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-slate-600">Total <strong>${state.layananOnline.length}</strong> layanan online terhubung.</p>
      <div class="flex gap-2">
        <button type="button" id="btnResetLO" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">Reset Default</button>
        <button type="button" id="btnAddLO" class="px-4 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow">
          <i class="fa-solid fa-plus"></i> Tambah Layanan
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${state.layananOnline.map((it, idx) => `
        <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft p-5 flex flex-col justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl text-white flex items-center justify-center text-lg shrink-0" style="background-color:${isSafeHexColor(it.warna, "#047857")}">
                <i class="${esc(safeIconClass(it.icon, "fa-globe"))}"></i>
              </div>
              <div class="min-w-0">
                <h3 class="font-extrabold text-sm text-slate-900 truncate">${esc(it.nama)}</h3>
                <p class="text-[11px] text-desa-700 font-semibold truncate">${esc(it.instansi)}</p>
              </div>
            </div>
            <p class="text-xs text-slate-600 line-clamp-2">${esc(it.deskripsi || "")}</p>
            <p class="text-[10px] font-mono text-slate-400 truncate">${esc(it.url)}</p>
          </div>
          <div class="flex gap-1.5 pt-2 border-t border-slate-100">
            <button type="button" data-lo-edit="${idx}" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit</button>
            <button type="button" data-lo-del="${idx}" class="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
          </div>
        </article>
      `).join("")}
    </div>
  `;
  sec.querySelector("#btnAddLO")?.addEventListener("click", () => openModalLayananOnline(-1));
  sec.querySelector("#btnResetLO")?.addEventListener("click", () => {
    openConfirm({
      title: "Reset Layanan Online?",
      message: "Kembalikan daftar ke 5 layanan online resmi Kabupaten Karawang bawaan.",
      confirmText: "Ya, Reset",
      danger: false,
      onConfirm: () => saveLayananOnlineList(clone(SIDURU_DEFAULTS.layananOnline))
    });
  });
};

const saveLayananOnlineList = async (items, msg = "Layanan online berhasil disimpan!") => {
  const clean = sanitizeLayananOnlineList(items);
  if (!clean || clean.length === 0) {
    showToast("Minimal harus ada 1 tautan layanan online yang valid.", "warning");
    return;
  }
  try {
    await savePengaturanDoc("layanan_online", { items: clean }, "customLayananOnline", clean);
    state.layananOnline = clean;
    renderTabLayananOnline();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan: ${err?.message || err}`, "error");
  }
};

const openModalLayananOnline = (idx = -1) => {
  const isEdit = idx >= 0 && state.layananOnline[idx];
  const cur = isEdit ? state.layananOnline[idx] : { nama: "", instansi: "Pemkab Karawang", deskripsi: "", url: "https://", icon: "fa-globe", warna: "#047857" };
  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Layanan Online" : "Tambah Layanan Online"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmLO" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Nama Layanan *</label><input name="nama" required value="${esc(cur.nama)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
        <div><label class="block text-xs font-bold mb-1">Instansi</label><input name="instansi" value="${esc(cur.instansi)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">URL Resmi (HTTPS) *</label><input name="url" type="url" required value="${esc(cur.url)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
      <div><label class="block text-xs font-bold mb-1">Deskripsi</label><textarea name="deskripsi" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.deskripsi)}</textarea></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Ikon Font Awesome</label><input name="icon" value="${esc(cur.icon)}" placeholder="fa-globe" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
        <div><label class="block text-xs font-bold mb-1">Warna Kartu</label><input name="warna" type="color" value="${esc(isSafeHexColor(cur.warna, "#047857"))}" class="w-full h-10 p-1 rounded-xl border border-slate-200 bg-white cursor-pointer" /></div>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="flex-1 py-2.5 rounded-xl bg-cyan-700 text-white text-xs font-extrabold">Simpan</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmLO")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const url = String(fd.get("url") || "").trim();
    if (!isSafeUrl(url)) {
      showToast("URL harus diawali https:// atau http://.", "warning");
      return;
    }
    const item = {
      id: isEdit ? cur.id : `lo-${Date.now()}`,
      nama: String(fd.get("nama") || "").trim(),
      instansi: String(fd.get("instansi") || "").trim(),
      deskripsi: String(fd.get("deskripsi") || "").trim(),
      url,
      icon: String(fd.get("icon") || "fa-globe").trim(),
      warna: isSafeHexColor(fd.get("warna"), "#047857")
    };
    const next = clone(state.layananOnline);
    if (isEdit) next[idx] = item; else next.push(item);
    closeModalEl("adminFormModal");
    await saveLayananOnlineList(next);
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 15. TAB: ALUR KEPERLUAN WARGA (SYARAT & TAHAPAN)
// -------------------------------------------------------------------------
const renderTabLayanan = () => {
  const sec = document.getElementById("tab-layanan");
  if (!sec) return;
  sec.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-slate-600">Total <strong>${state.layanan.length}</strong> panduan layanan administrasi desa.</p>
      <button type="button" id="btnAddLayanan" class="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow">
        <i class="fa-solid fa-plus"></i> Tambah Alur Layanan
      </button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      ${state.layanan.map((l, idx) => `
        <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft p-5 flex flex-col justify-between gap-3">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center"><i class="${esc(safeIconClass(l.icon, "fa-file-lines"))}"></i></span>
              <div class="min-w-0">
                <h3 class="font-extrabold text-sm text-slate-900 truncate">${esc(l.judul || l.nama)}</h3>
                <p class="text-[11px] text-slate-500">${esc(l.estimasi || "-")} • ${esc(l.biaya || "GRATIS")}</p>
              </div>
            </div>
            <p class="text-xs text-slate-600 line-clamp-2">${esc(l.deskripsi || "")}</p>
            <p class="text-[11px] text-indigo-700 font-semibold">${(l.syarat || []).length} syarat • ${(l.alur || []).length} langkah alur</p>
          </div>
          <div class="flex gap-1.5 pt-2 border-t border-slate-100">
            <button type="button" data-lay-edit="${idx}" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit</button>
            <button type="button" data-lay-del="${idx}" class="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
          </div>
        </article>
      `).join("")}
    </div>
  `;
  sec.querySelector("#btnAddLayanan")?.addEventListener("click", () => openModalLayanan(-1));
};

const saveLayananList = async (items, msg = "Alur layanan berhasil disimpan!") => {
  const clean = sanitizeLayananList(items);
  if (!clean || clean.length === 0) {
    showToast("Minimal harus ada 1 panduan layanan.", "warning");
    return;
  }
  try {
    await savePengaturanDoc("layanan", { items: clean }, "customLayanan", clean);
    state.layanan = clean;
    renderTabLayanan();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan: ${err?.message || err}`, "error");
  }
};

const openModalLayanan = (idx = -1) => {
  const isEdit = idx >= 0 && state.layanan[idx];
  const cur = isEdit ? state.layanan[idx] : { judul: "", icon: "fa-file-lines", estimasi: "1 Hari Kerja", biaya: "GRATIS (Rp 0)", petugas: "Kasi Pelayanan", deskripsi: "", syarat: [], alur: [], catatan: "" };
  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Alur Layanan" : "Tambah Alur Layanan"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmLay" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Judul Layanan *</label><input name="judul" required value="${esc(cur.judul || cur.nama || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
        <div><label class="block text-xs font-bold mb-1">Penanggung Jawab</label><input name="petugas" value="${esc(cur.petugas || cur.pj || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Estimasi Waktu</label><input name="estimasi" value="${esc(cur.estimasi || cur.waktu || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Biaya</label><input name="biaya" value="${esc(cur.biaya || "GRATIS (Rp 0)")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Ikon Font Awesome</label><input name="icon" value="${esc(cur.icon || "fa-file-lines")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
      <div><label class="block text-xs font-bold mb-1">Deskripsi Singkat</label><textarea name="deskripsi" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.deskripsi || cur.keterangan || "")}</textarea></div>
      <div><label class="block text-xs font-bold mb-1">Syarat Berkas (1 syarat per baris)</label><textarea name="syarat" rows="4" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs">${esc((cur.syarat || []).join("\n"))}</textarea></div>
      <div><label class="block text-xs font-bold mb-1">Tahapan Alur (1 langkah per baris)</label><textarea name="alur" rows="4" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs">${esc((cur.alur || []).join("\n"))}</textarea></div>
      <div><label class="block text-xs font-bold mb-1">Catatan Tambahan</label><input name="catatan" value="${esc(cur.catatan || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="flex-1 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">Simpan</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmLay")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const toLines = (s) => String(s || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const item = {
      id: isEdit ? cur.id : `lay-${Date.now()}`,
      judul: String(fd.get("judul") || "").trim(),
      icon: String(fd.get("icon") || "fa-file-lines").trim(),
      estimasi: String(fd.get("estimasi") || "1 Hari Kerja").trim(),
      biaya: String(fd.get("biaya") || "GRATIS (Rp 0)").trim(),
      petugas: String(fd.get("petugas") || "Kasi Pelayanan").trim(),
      deskripsi: String(fd.get("deskripsi") || "").trim(),
      syarat: toLines(fd.get("syarat")),
      alur: toLines(fd.get("alur")),
      catatan: String(fd.get("catatan") || "").trim()
    };
    const next = clone(state.layanan);
    if (isEdit) next[idx] = item; else next.push(item);
    closeModalEl("adminFormModal");
    await saveLayananList(next);
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 16. TAB: DATA KEUANGAN (APBDes MULTI-TAHUN)
// -------------------------------------------------------------------------
const renderTabKeuangan = () => {
  const sec = document.getElementById("tab-keuangan");
  if (!sec) return;
  const years = Object.keys(state.keuangan || {}).filter((y) => /^\d{4}$/.test(y)).sort((a, b) => Number(b) - Number(a));
  if (years.length === 0) years.push("2026");
  if (!years.includes(state.activeKeuanganYear)) state.activeKeuanganYear = years[0];

  const rows = Array.isArray(state.keuangan[state.activeKeuanganYear]) ? state.keuangan[state.activeKeuanganYear] : [];
  const filtered = rows.filter((r) => state.filterKeuanganTipe === "Semua" || r.tipe === state.filterKeuanganTipe);

  const paguPend = rows.filter((r) => r.tipe === "Pendapatan").reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const paguBel = rows.filter((r) => r.tipe === "Belanja").reduce((s, r) => s + (Number(r.pagu) || 0), 0);
  const realBel = rows.filter((r) => r.tipe === "Belanja").reduce((s, r) => s + (Number(r.realisasi) || 0), 0);

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-soft flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <select id="admKeuYear" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-xs">
          ${years.map((y) => `<option value="${esc(y)}" ${y === state.activeKeuanganYear ? "selected" : ""}>TA ${esc(y)}</option>`).join("")}
        </select>
        <select id="admKeuTipe" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-xs">
          ${["Semua", "Pendapatan", "Belanja"].map((t) => `<option value="${t}" ${t === state.filterKeuanganTipe ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <button type="button" id="btnAddKeuYear" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">+ Tahun</button>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" id="btnAddKeuRow" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow">+ Tambah Pos Anggaran</button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div class="bg-white rounded-2xl p-4 border border-slate-200/80"><p class="text-[11px] font-bold text-slate-500">Pagu Pendapatan</p><p class="text-lg font-black text-emerald-700">${esc(formatRupiah(paguPend))}</p></div>
      <div class="bg-white rounded-2xl p-4 border border-slate-200/80"><p class="text-[11px] font-bold text-slate-500">Pagu Belanja</p><p class="text-lg font-black text-amber-700">${esc(formatRupiah(paguBel))}</p></div>
      <div class="bg-white rounded-2xl p-4 border border-slate-200/80"><p class="text-[11px] font-bold text-slate-500">Realisasi Belanja</p><p class="text-lg font-black text-desa-900">${esc(formatRupiah(realBel))} <span class="text-xs font-bold text-slate-400">(${paguBel > 0 ? Math.round((realBel / paguBel) * 100) : 0}%)</span></p></div>
    </div>

    <div class="bg-white rounded-3xl border border-slate-200/80 shadow-soft overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse min-w-[680px] text-xs">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
              <th class="py-3 px-4 font-bold">Kode</th>
              <th class="py-3 px-4 font-bold">Jenis / Bidang</th>
              <th class="py-3 px-4 font-bold">Uraian</th>
              <th class="py-3 px-4 font-bold text-right">Pagu</th>
              <th class="py-3 px-4 font-bold text-right">Realisasi</th>
              <th class="py-3 px-4 font-bold text-center">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${filtered.length === 0
              ? `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada pos anggaran pada tahun ini.</td></tr>`
              : filtered.map((r) => {
                  const realIdx = rows.indexOf(r);
                  return `
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-3 px-4 font-mono text-slate-500">${esc(r.kode || "-")}</td>
                      <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${r.tipe === "Pendapatan" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">${esc(r.tipe)}</span><p class="text-[11px] text-slate-500 mt-0.5">${esc(r.bidang)}</p></td>
                      <td class="py-3 px-4 font-semibold text-slate-900">${esc(r.uraian)}</td>
                      <td class="py-3 px-4 text-right font-mono">${esc(formatRupiah(r.pagu))}</td>
                      <td class="py-3 px-4 text-right font-mono font-bold text-desa-900">${esc(formatRupiah(r.realisasi))}</td>
                      <td class="py-3 px-4 text-center whitespace-nowrap">
                        <button type="button" data-keu-edit="${realIdx}" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold mr-1">Edit</button>
                        <button type="button" data-keu-del="${realIdx}" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-bold"><i class="fa-regular fa-trash-can"></i></button>
                      </td>
                    </tr>
                  `;
                }).join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  sec.querySelector("#admKeuYear")?.addEventListener("change", (e) => { state.activeKeuanganYear = e.target.value; renderTabKeuangan(); });
  sec.querySelector("#admKeuTipe")?.addEventListener("change", (e) => { state.filterKeuanganTipe = e.target.value; renderTabKeuangan(); });
  sec.querySelector("#btnAddKeuRow")?.addEventListener("click", () => openModalKeuanganRow(-1));
  sec.querySelector("#btnAddKeuYear")?.addEventListener("click", () => {
    const box = document.getElementById("adminFormModalBox");
    if (!box) return;
    box.innerHTML = `
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between"><h3 class="font-extrabold text-base">Tambah Tahun Anggaran</h3><button type="button" data-adm-close="adminFormModal" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button></div>
      <form id="formAddYear" class="p-6 space-y-4">
        <div><label class="block text-xs font-bold mb-1">Tahun (4 digit)</label><input name="tahun" required pattern="\\d{4}" placeholder="2027" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold" /></div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-desa-800 text-white text-xs font-extrabold">Buat Tahun Baru</button>
      </form>
    `;
    box.querySelector("#formAddYear")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const th = String(new FormData(e.currentTarget).get("tahun") || "").trim();
      if (!/^\d{4}$/.test(th)) return;
      if (!state.keuangan[th]) state.keuangan[th] = [];
      state.activeKeuanganYear = th;
      closeModalEl("adminFormModal");
      await saveKeuanganMap(state.keuangan, `Tahun Anggaran ${th} ditambahkan.`);
    });
    openModalEl("adminFormModal");
  });
};

const saveKeuanganMap = async (byYearMap, msg = "Data keuangan APBDes berhasil disimpan!") => {
  const clean = sanitizeKeuanganMap(byYearMap);
  if (!clean) {
    showToast("Data keuangan tidak valid.", "warning");
    return;
  }
  try {
    await savePengaturanDoc("keuangan", { byYear: clean }, "customKeuangan", clean);
    state.keuangan = clean;
    renderTabKeuangan();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan keuangan: ${err?.message || err}`, "error");
  }
};

const openModalKeuanganRow = (idx = -1) => {
  const rows = state.keuangan[state.activeKeuanganYear] || [];
  const isEdit = idx >= 0 && rows[idx];
  const cur = isEdit ? rows[idx] : { kode: "", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "", pagu: 0, realisasi: 0 };
  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between"><h3 class="font-extrabold text-base">${isEdit ? "Edit Pos Anggaran" : "Tambah Pos Anggaran"} (TA ${esc(state.activeKeuanganYear)})</h3><button type="button" data-adm-close="adminFormModal" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button></div>
    <form id="formAdmKeuRow" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Kode Rekening</label><input name="kode" value="${esc(cur.kode)}" placeholder="5.2.1" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
        <div><label class="block text-xs font-bold mb-1">Jenis *</label><select name="tipe" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"><option value="Pendapatan" ${cur.tipe === "Pendapatan" ? "selected" : ""}>Pendapatan</option><option value="Belanja" ${cur.tipe === "Belanja" ? "selected" : ""}>Belanja</option></select></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Bidang *</label><input name="bidang" required value="${esc(cur.bidang)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      <div><label class="block text-xs font-bold mb-1">Uraian Kegiatan / Sumber *</label><input name="uraian" required value="${esc(cur.uraian)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Anggaran / Pagu (Rp) *</label><input name="pagu" type="number" min="0" required value="${esc(cur.pagu)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
        <div><label class="block text-xs font-bold mb-1">Realisasi (Rp) *</label><input name="realisasi" type="number" min="0" required value="${esc(cur.realisasi)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="flex-1 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-extrabold">Simpan Pos</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmKeuRow")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nextMap = clone(state.keuangan);
    if (!Array.isArray(nextMap[state.activeKeuanganYear])) nextMap[state.activeKeuanganYear] = [];
    const row = {
      kode: String(fd.get("kode") || "").trim(),
      tipe: fd.get("tipe") === "Pendapatan" ? "Pendapatan" : "Belanja",
      bidang: String(fd.get("bidang") || "").trim(),
      uraian: String(fd.get("uraian") || "").trim(),
      pagu: Math.max(0, Math.round(Number(fd.get("pagu")) || 0)),
      realisasi: Math.max(0, Math.round(Number(fd.get("realisasi")) || 0))
    };
    if (isEdit) nextMap[state.activeKeuanganYear][idx] = row;
    else nextMap[state.activeKeuanganYear].push(row);
    closeModalEl("adminFormModal");
    await saveKeuanganMap(nextMap);
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 17. TAB: STRUKTUR ORGANISASI (CRUD + FOTO CLOUDINARY)
// -------------------------------------------------------------------------
const renderTabStruktur = () => {
  const sec = document.getElementById("tab-struktur");
  if (!sec) return;
  const q = state.filterStrukturSearch.toLowerCase();
  const list = state.struktur.filter((m) => {
    const mk = state.filterStrukturKat === "Semua" || m.kategori === state.filterStrukturKat;
    const hay = `${m.nama} ${m.jabatan} ${m.wilayah || ""}`.toLowerCase();
    return mk && (!q || hay.includes(q));
  });

  sec.innerHTML = `
    <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-soft flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
      <div class="flex flex-wrap gap-1.5">
        ${["Semua", ...KATEGORI_STRUKTUR].map((k) => `
          <button type="button" data-str-kat="${esc(k)}" class="px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${state.filterStrukturKat === k ? "bg-desa-800 text-white shadow" : "bg-slate-100 text-slate-600 hover:bg-desa-50"}">${esc(k)}</button>
        `).join("")}
      </div>
      <div class="flex gap-2">
        <input id="admSearchStr" type="search" value="${esc(state.filterStrukturSearch)}" placeholder="Cari nama / jabatan..."
               class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:w-52" />
        <button type="button" id="btnAddStruktur" class="px-4 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold shrink-0">+ Tambah</button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      ${list.map((m) => {
        const realIdx = state.struktur.indexOf(m);
        const c0 = isSafeHexColor(m.color?.[0], "#064e3b");
        const c1 = isSafeHexColor(m.color?.[1], "#047857");
        return `
          <article class="bg-white rounded-3xl border border-slate-200/80 shadow-soft p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-slate-200 flex items-center justify-center text-white font-black" style="background:linear-gradient(135deg,${c0},${c1})">
                ${isSafeImageSrc(m.foto) ? `<img src="${esc(m.foto)}" alt="${esc(m.nama)}" class="foto-pegawai-cover" />` : esc(getInitials(m.nama))}
              </div>
              <div class="min-w-0">
                <p class="text-[10px] font-bold text-desa-700 truncate">${esc(m.jabatan)}</p>
                <h3 class="font-extrabold text-xs text-slate-900 line-clamp-2">${esc(m.nama)}</h3>
                <p class="text-[10px] text-slate-500 mt-0.5 truncate">${esc(m.kategori)}${m.baganSlot ? ` • ★ ${esc(m.baganSlot)}` : ""}</p>
                ${m.wa ? `<p class="text-[10px] font-mono text-emerald-700 mt-0.5">${esc(m.wa)}</p>` : ""}
              </div>
            </div>
            <div class="flex gap-1.5 pt-2 border-t border-slate-100">
              <button type="button" data-str-edit="${realIdx}" class="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">Edit</button>
              <button type="button" data-str-del="${realIdx}" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-bold text-red-600"><i class="fa-regular fa-trash-can"></i></button>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;

  sec.querySelector("#admSearchStr")?.addEventListener("input", (e) => {
    state.filterStrukturSearch = e.target.value;
    renderTabStruktur();
    const inp = document.getElementById("admSearchStr");
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  sec.querySelector("#btnAddStruktur")?.addEventListener("click", () => openModalStruktur(-1));
};

const saveStrukturList = async (members, msg = "Struktur organisasi berhasil disimpan!") => {
  // Cegah penyimpanan array kosong agar bagan desa di publik tidak hilang
  if (!Array.isArray(members) || members.length === 0) {
    showToast("Minimal harus ada 1 anggota struktur organisasi.", "warning");
    return;
  }
  const clean = sanitizeStrukturList(members);
  if (!clean || clean.length === 0) return;
  try {
    await savePengaturanDoc("struktur", { members: clean }, "customStruktur", clean);
    state.struktur = clean;
    renderTabStruktur();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan struktur: ${err?.message || err}`, "error");
  }
};

const openModalStruktur = (idx = -1) => {
  const isEdit = idx >= 0 && state.struktur[idx];
  const cur = isEdit ? state.struktur[idx] : { nama: "", jabatan: "", kategori: "Pimpinan & Perangkat", wilayah: "", tugas: "", wa: "", foto: "", baganSlot: "", color: ["#064e3b", "#047857"] };
  let draftFoto = cur.foto || "";
  let pendingNewFoto = "";
  let clearedFoto = false;

  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="sticky top-0 bg-white px-6 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
      <h3 class="font-extrabold text-base">${isEdit ? "Edit Anggota Struktur" : "Tambah Anggota Struktur"}</h3>
      <button type="button" data-adm-close="adminFormModal" class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <form id="formAdmStr" class="p-6 space-y-3.5">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Nama Lengkap *</label><input name="nama" required value="${esc(cur.nama)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold" /></div>
        <div><label class="block text-xs font-bold mb-1">Jabatan *</label><input name="jabatan" required value="${esc(cur.jabatan)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Kategori</label><select name="kategori" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">${KATEGORI_STRUKTUR.map((k) => `<option value="${esc(k)}" ${cur.kategori === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></div>
        <div><label class="block text-xs font-bold mb-1">Posisi Bagan Inti</label><select name="baganSlot" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">${BAGAN_SLOTS.map((s) => `<option value="${esc(s.value)}" ${(cur.baganSlot || "") === s.value ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></div>
        <div><label class="block text-xs font-bold mb-1">Wilayah / Dusun / RT-RW</label><input name="wilayah" value="${esc(cur.wilayah || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">No. WhatsApp</label><input name="wa" value="${esc(cur.wa || "")}" placeholder="0812xxxxxxxx" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
      </div>
      <div><label class="block text-xs font-bold mb-1">Tugas Pokok</label><textarea name="tugas" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm">${esc(cur.tugas || "")}</textarea></div>
      <div class="flex items-center gap-3">
        <div id="strFotoPrev" class="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
          ${isSafeImageSrc(draftFoto) ? `<img src="${esc(draftFoto)}" class="foto-pegawai-cover" />` : `<i class="fa-solid fa-user text-slate-300 text-xl"></i>`}
        </div>
        <div class="flex-1 space-y-1">
          <input id="strFotoFile" type="file" accept="image/*" class="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-desa-100 file:text-desa-900 file:font-bold" />
          <button type="button" id="strFotoClear" class="text-[11px] font-bold text-red-600 hover:underline">Hapus foto profil</button>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="block text-xs font-bold mb-1">Warna Gradasi 1</label><input name="c0" type="color" value="${esc(isSafeHexColor(cur.color?.[0], "#064e3b"))}" class="w-full h-9 p-1 rounded-xl border border-slate-200 bg-white" /></div>
        <div><label class="block text-xs font-bold mb-1">Warna Gradasi 2</label><input name="c1" type="color" value="${esc(isSafeHexColor(cur.color?.[1], "#047857"))}" class="w-full h-9 p-1 rounded-xl border border-slate-200 bg-white" /></div>
      </div>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button id="btnSaveStr" type="submit" class="flex-1 py-2.5 rounded-xl bg-desa-800 text-white text-xs font-extrabold">Simpan</button>
      </div>
    </form>
  `;

  const prevEl = box.querySelector("#strFotoPrev");
  box.querySelector("#strFotoFile")?.addEventListener("change", async (e) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    try {
      pendingNewFoto = await compressImageFile(file, 720, 0.85);
      clearedFoto = false;
      if (prevEl) prevEl.innerHTML = `<img src="${esc(pendingNewFoto)}" class="foto-pegawai-cover" />`;
    } catch (err) {
      showToast(err?.message || "Foto gagal diproses.", "error");
    }
  });
  box.querySelector("#strFotoClear")?.addEventListener("click", () => {
    draftFoto = "";
    pendingNewFoto = "";
    clearedFoto = true;
    if (prevEl) prevEl.innerHTML = `<i class="fa-solid fa-user text-slate-300 text-xl"></i>`;
  });

  box.querySelector("#formAdmStr")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = box.querySelector("#btnSaveStr");
    if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
    try {
      const fd = new FormData(e.currentTarget);
      const finalFoto = pendingNewFoto
        ? await uploadPhotoSmart(pendingNewFoto, "struktur")
        : clearedFoto ? "" : draftFoto;
      const member = {
        id: isEdit ? cur.id : `s-${Date.now()}`,
        nama: String(fd.get("nama") || "").trim(),
        jabatan: String(fd.get("jabatan") || "").trim(),
        kategori: String(fd.get("kategori") || "Pimpinan & Perangkat"),
        wilayah: String(fd.get("wilayah") || "").trim(),
        tugas: String(fd.get("tugas") || "").trim(),
        wa: String(fd.get("wa") || "").trim(),
        foto: finalFoto,
        color: [isSafeHexColor(fd.get("c0"), "#064e3b"), isSafeHexColor(fd.get("c1"), "#047857")]
      };
      const slot = String(fd.get("baganSlot") || "");
      if (slot) member.baganSlot = slot;
      // Pertahankan fotoDocId lama hanya bila admin tidak mengganti / menghapus foto
      if (!pendingNewFoto && !clearedFoto && cur.fotoDocId) {
        member.fotoDocId = cur.fotoDocId;
        member.fotoVer = cur.fotoVer || 0;
      }

      const next = clone(state.struktur);
      if (isEdit) next[idx] = member; else next.push(member);
      closeModalEl("adminFormModal");
      await saveStrukturList(next);
    } catch (err) {
      showToast(`Gagal menyimpan: ${err?.message || err}`, "error");
      if (btn) { btn.disabled = false; btn.textContent = "Simpan"; }
    }
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 18. TAB: PENGATURAN UMUM (IDENTITAS, STATISTIK, & MULTI-WA ADMIN)
// -------------------------------------------------------------------------
const renderTabPengaturan = () => {
  const sec = document.getElementById("tab-pengaturan");
  if (!sec) return;
  const info = state.identitas;
  const st = state.statistik;
  const wa = state.waAdmin;

  sec.innerHTML = `
    <!-- 1. Multi-Nomor WhatsApp Admin Penerima Laporan -->
    <div class="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200 shadow-soft space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="font-extrabold text-base text-slate-900 flex items-center gap-2"><i class="fa-brands fa-whatsapp text-emerald-600 text-lg"></i> Nomor WhatsApp Admin Penerima Laporan</h2>
          <p class="text-xs text-slate-500">Daftar nomor WA yang ditampilkan otomatis kepada warga seusai mengirim laporan baru.</p>
        </div>
        <button type="button" id="btnAddWaAdmin" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">+ Tambah Nomor WA</button>
      </div>

      <label class="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer">
        <input id="chkWaAutoPrompt" type="checkbox" ${wa.autoPrompt !== false ? "checked" : ""} class="rounded accent-emerald-600 w-4 h-4" />
        Tampilkan otomatis dialog kirim ke WhatsApp Admin setelah warga berhasil mengirim laporan
      </label>

      <div class="space-y-2">
        ${(wa.numbers || []).map((n, idx) => `
          <div class="p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-bold text-xs text-slate-900">${esc(n.nama)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${n.aktif !== false ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}">${n.aktif !== false ? "Aktif" : "Nonaktif"}</span>
              </div>
              <p class="text-xs font-mono text-slate-600">${esc(n.nomor)}</p>
            </div>
            <div class="flex gap-1.5">
              <button type="button" data-wa-toggle="${idx}" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold">${n.aktif !== false ? "Nonaktifkan" : "Aktifkan"}</button>
              <button type="button" data-wa-edit="${idx}" class="px-3 py-1.5 rounded-lg bg-desa-800 text-white text-[11px] font-bold">Edit</button>
              <button type="button" data-wa-del="${idx}" class="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold"><i class="fa-regular fa-trash-can"></i></button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    <!-- 2. Statistik Ringkas Hero Beranda -->
    <form id="formAdmStatistik" class="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
      <h2 class="font-extrabold text-base text-slate-900">Statistik Ringkas Hero Beranda</h2>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div><label class="block text-xs font-bold mb-1">Jumlah Penduduk</label><input name="penduduk" value="${esc(st.penduduk)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
        <div><label class="block text-xs font-bold mb-1">Jumlah KK</label><input name="kk" value="${esc(st.kk)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
        <div><label class="block text-xs font-bold mb-1">Jumlah Dusun</label><input name="dusun" value="${esc(st.dusun)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
        <div><label class="block text-xs font-bold mb-1">RW / RT</label><input name="rwRt" value="${esc(st.rwRt)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold" /></div>
      </div>
      <div class="flex justify-end">
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold shadow">Simpan Statistik</button>
      </div>
    </form>

    <!-- 3. Identitas & Kontak Resmi Desa -->
    <form id="formAdmIdentitas" class="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft space-y-4">
      <h2 class="font-extrabold text-base text-slate-900">Identitas, Alamat &amp; Kontak Kantor Desa</h2>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div><label class="block text-xs font-bold mb-1">Nama Pemerintah Desa</label><input name="namaPemdes" value="${esc(info.namaPemdes)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Nama Desa</label><input name="namaDesa" value="${esc(info.namaDesa)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div class="sm:col-span-2"><label class="block text-xs font-bold mb-1">Kepanjangan Akronim</label><input name="akronimPanjang" value="${esc(info.akronimPanjang)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Alamat Singkat (Topbar)</label><input name="alamatSingkat" value="${esc(info.alamatSingkat)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Wilayah Ringkas (Peta)</label><input name="wilayahRingkas" value="${esc(info.wilayahRingkas)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div class="sm:col-span-2"><label class="block text-xs font-bold mb-1">Alamat Lengkap Kantor Desa</label><input name="alamatLengkap" value="${esc(info.alamatLengkap)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Jam Layanan Topbar</label><input name="jamLayananTopbar" value="${esc(info.jamLayananTopbar)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Jam Layanan Detail</label><input name="jamLayananDetail" value="${esc(info.jamLayananDetail)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Email Resmi</label><input name="emailResmi" type="email" value="${esc(info.emailResmi)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Telepon / WA Kantor</label><input name="teleponKantor" value="${esc(info.teleponKantor || info.waKantor || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
        <div class="sm:col-span-2"><label class="block text-xs font-bold mb-1">Tautan Google Maps Kantor Desa</label><input name="googleMapsUrl" type="url" value="${esc(info.googleMapsUrl)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono" /></div>
        <div><label class="block text-xs font-bold mb-1">Kecamatan</label><input name="kecamatan" value="${esc(info.kecamatan)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
        <div><label class="block text-xs font-bold mb-1">Kabupaten &amp; Kode Pos</label><div class="flex gap-2"><input name="kabupaten" value="${esc(info.kabupaten)}" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /><input name="kodePos" value="${esc(info.kodePos)}" class="w-24 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div></div>
      </div>
      <div class="flex justify-end">
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-extrabold shadow">Simpan Identitas Desa</button>
      </div>
    </form>
  `;

  sec.querySelector("#btnAddWaAdmin")?.addEventListener("click", () => openModalWaAdmin(-1));
  sec.querySelector("#chkWaAutoPrompt")?.addEventListener("change", async (e) => {
    await saveWaAdminConfig({ ...state.waAdmin, autoPrompt: e.currentTarget.checked }, "Pengaturan auto-prompt WA disimpan.");
  });
  sec.querySelector("#formAdmStatistik")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const clean = sanitizeStatistik({
      penduduk: fd.get("penduduk"),
      kk: fd.get("kk"),
      dusun: fd.get("dusun"),
      rwRt: fd.get("rwRt")
    });
    try {
      await savePengaturanDoc("statistik", clean, "customStatistik", clean);
      state.statistik = clean;
      showToast("Statistik Hero berhasil diperbarui!", "success");
    } catch (err) {
      showToast(`Gagal menyimpan statistik: ${err?.message || err}`, "error");
    }
  });
  sec.querySelector("#formAdmIdentitas")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = Object.fromEntries(fd.entries());
    raw.waKantor = raw.teleponKantor;
    const clean = sanitizeIdentitas(raw);
    try {
      await savePengaturanDoc("identitas", clean, "customIdentitas", clean);
      state.identitas = clean;
      showToast("Identitas & kontak desa berhasil diperbarui!", "success");
    } catch (err) {
      showToast(`Gagal menyimpan identitas: ${err?.message || err}`, "error");
    }
  });
};

const saveWaAdminConfig = async (cfg, msg = "Daftar WA Admin berhasil disimpan!") => {
  const clean = sanitizeWaAdmin(cfg);
  try {
    await savePengaturanDoc("wa_admin", clean, "customWaAdmin", clean);
    state.waAdmin = clean;
    renderTabPengaturan();
    showToast(msg, "success");
  } catch (err) {
    showToast(`Gagal menyimpan WA Admin: ${err?.message || err}`, "error");
  }
};

const openModalWaAdmin = (idx = -1) => {
  const isEdit = idx >= 0 && state.waAdmin.numbers[idx];
  const cur = isEdit ? state.waAdmin.numbers[idx] : { nama: "", nomor: "", aktif: true };
  const box = document.getElementById("adminFormModalBox");
  if (!box) return;
  box.innerHTML = `
    <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between"><h3 class="font-extrabold text-base">${isEdit ? "Edit WA Admin" : "Tambah WA Admin"}</h3><button type="button" data-adm-close="adminFormModal" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button></div>
    <form id="formAdmWA" class="p-6 space-y-3.5">
      <div><label class="block text-xs font-bold mb-1">Label / Nama Admin *</label><input name="nama" required value="${esc(cur.nama)}" placeholder="Contoh: Admin Pelayanan / Kasi Pemerintahan" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" /></div>
      <div><label class="block text-xs font-bold mb-1">Nomor WhatsApp *</label><input name="nomor" required type="tel" value="${esc(cur.nomor)}" placeholder="085885380809" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono" /></div>
      <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer"><input type="checkbox" name="aktif" ${cur.aktif !== false ? "checked" : ""} class="rounded accent-emerald-600 w-4 h-4" /> Aktifkan sebagai penerima laporan</label>
      <div class="flex gap-2">
        <button type="button" data-adm-close="adminFormModal" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-xs font-bold">Batal</button>
        <button type="submit" class="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Simpan Nomor</button>
      </div>
    </form>
  `;
  box.querySelector("#formAdmWA")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nomor = String(fd.get("nomor") || "").trim();
    if (normalizeWaDigits(nomor).length < 8) {
      showToast("Masukkan nomor WhatsApp yang valid.", "warning");
      return;
    }
    const entry = {
      id: isEdit ? cur.id : `wa-${Date.now()}`,
      nama: String(fd.get("nama") || "Admin SIDURU").trim(),
      nomor,
      aktif: fd.get("aktif") === "on"
    };
    const nextNums = clone(state.waAdmin.numbers || []);
    if (isEdit) nextNums[idx] = entry; else nextNums.push(entry);
    closeModalEl("adminFormModal");
    await saveWaAdminConfig({ ...state.waAdmin, numbers: nextNums });
  });
  openModalEl("adminFormModal");
};

// -------------------------------------------------------------------------
// 19. LISTENER DATA REAL-TIME FIRESTORE / FALLBACK LOKAL
// -------------------------------------------------------------------------
const detachListeners = () => {
  state.unsubs.forEach((fn) => { try { fn(); } catch { /* noop */ } });
  state.unsubs = [];
};

const attachAdminListeners = () => {
  detachListeners();
  const db = state.db;
  const colP = FIRESTORE_COLLECTIONS.pengaturan;
  const sortTs = (arr) =>
    arr.sort((a, b) => getTimestampMs(b.createdAt || b.tanggal || b.createdAtMs) - getTimestampMs(a.createdAt || a.tanggal || a.createdAtMs));

  const onErr = (label) => (err) => {
    console.warn(`Admin listener (${label}):`, err?.code || err?.message);
    showToast(`Gagal sinkron ${label}: ${err?.code || err?.message}`, "warning");
  };

  // Koleksi utama
  state.unsubs.push(onSnapshot(
    query(collection(db, FIRESTORE_COLLECTIONS.berita), orderBy("createdAt", "desc")),
    (s) => { state.berita = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderActiveTab(); },
    (err) => {
      if (err?.code === "failed-precondition") {
        state.unsubs.push(onSnapshot(collection(db, FIRESTORE_COLLECTIONS.berita), (s2) => {
          state.berita = sortTs(s2.docs.map((d) => ({ id: d.id, ...d.data() })));
          renderActiveTab();
        }, onErr("berita")));
      } else onErr("berita")(err);
    }
  ));

  state.unsubs.push(onSnapshot(
    query(collection(db, FIRESTORE_COLLECTIONS.laporan), orderBy("createdAt", "desc")),
    (s) => { state.laporan = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderActiveTab(); },
    onErr("laporan")
  ));

  state.unsubs.push(onSnapshot(
    query(collection(db, FIRESTORE_COLLECTIONS.lapak), orderBy("createdAt", "desc")),
    (s) => { state.lapak = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderActiveTab(); },
    onErr("lapak")
  ));

  state.unsubs.push(onSnapshot(
    query(collection(db, FIRESTORE_COLLECTIONS.darurat), orderBy("createdAt", "desc")),
    (s) => { state.daruratLog = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderActiveTab(); },
    onErr("darurat")
  ));

  // Dokumen pengaturan publik
  const watchDoc = (name, apply) => {
    state.unsubs.push(onSnapshot(doc(db, colP, name), (snap) => {
      apply(snap.exists() ? snap.data() : null);
      if (state.activeTab === "ringkasan" || state.activeTab === name || (state.activeTab === "pengaturan" && (name === "identitas" || name === "statistik" || name === "wa_admin")) || (state.activeTab === "darurat" && name === "darurat_kontak") || (state.activeTab === "online" && name === "layanan_online")) {
        renderActiveTab();
      }
    }, onErr(`pengaturan/${name}`)));
  };

  watchDoc("statistik", (d) => { state.statistik = sanitizeStatistik(d); });
  watchDoc("identitas", (d) => { state.identitas = sanitizeIdentitas(d); });
  watchDoc("keuangan", (d) => { state.keuangan = sanitizeKeuanganMap(d?.byYear) || clone(SIDURU_DEFAULTS.keuangan); });
  watchDoc("struktur", (d) => { state.struktur = sanitizeStrukturList(d?.members) || clone(SIDURU_DEFAULTS.struktur); });
  watchDoc("billboard", (d) => { state.billboard = sanitizeBillboardList(d?.items) ?? clone(SIDURU_DEFAULTS.billboard); });
  watchDoc("layanan_online", (d) => { state.layananOnline = sanitizeLayananOnlineList(d?.items) || clone(SIDURU_DEFAULTS.layananOnline); });
  watchDoc("formulir", (d) => { state.formulir = sanitizeFormulirList(d?.items) ?? clone(SIDURU_DEFAULTS.formulir); });
  watchDoc("layanan", (d) => { state.layanan = sanitizeLayananList(d?.items) || clone(SIDURU_DEFAULTS.layanan); });
  watchDoc("darurat_kontak", (d) => {
    state.daruratKontak = sanitizeDaruratKontak(d) || {
      targetNama: SIDURU_DEFAULTS.daruratTarget.nama,
      targetWa: SIDURU_DEFAULTS.daruratTarget.wa,
      items: clone(SIDURU_DEFAULTS.darurat)
    };
  });
  watchDoc("wa_admin", (d) => { state.waAdmin = sanitizeWaAdmin(d); });
};

const loadLocalDemoData = () => {
  const s = readLocalStore();
  state.berita = Array.isArray(s.berita) ? s.berita : [];
  state.laporan = Array.isArray(s.laporan) ? s.laporan : [];
  state.lapak = Array.isArray(s.lapak) ? s.lapak : [];
  state.daruratLog = Array.isArray(s.darurat) ? s.darurat : [];
  if (s.customStatistik) state.statistik = sanitizeStatistik(s.customStatistik);
  if (s.customIdentitas) state.identitas = sanitizeIdentitas(s.customIdentitas);
  if (s.customKeuangan) state.keuangan = sanitizeKeuanganMap(s.customKeuangan) || clone(SIDURU_DEFAULTS.keuangan);
  if (s.customStruktur) state.struktur = sanitizeStrukturList(s.customStruktur) || clone(SIDURU_DEFAULTS.struktur);
  if (s.customBillboard) state.billboard = sanitizeBillboardList(s.customBillboard) ?? clone(SIDURU_DEFAULTS.billboard);
  if (s.customLayananOnline) state.layananOnline = sanitizeLayananOnlineList(s.customLayananOnline) || clone(SIDURU_DEFAULTS.layananOnline);
  if (s.customFormulir) state.formulir = sanitizeFormulirList(s.customFormulir) ?? clone(SIDURU_DEFAULTS.formulir);
  if (s.customLayanan) state.layanan = sanitizeLayananList(s.customLayanan) || clone(SIDURU_DEFAULTS.layanan);
  if (s.customDaruratKontak) state.daruratKontak = sanitizeDaruratKontak(s.customDaruratKontak) || state.daruratKontak;
  if (s.customWaAdmin) state.waAdmin = sanitizeWaAdmin(s.customWaAdmin);
};

// -------------------------------------------------------------------------
// 20. TAMPILAN LOGIN vs DASHBOARD & AUTENTIKASI
// -------------------------------------------------------------------------
const setConnBadge = (online, text) => {
  const lb = document.getElementById("loginConnBadge");
  if (lb) {
    lb.innerHTML = `<span class="w-2 h-2 rounded-full ${online ? "bg-emerald-500" : "bg-amber-400"}"></span> ${esc(text)}`;
  }
  const dot = document.getElementById("adminConnDot");
  const txt = document.getElementById("adminConnText");
  if (dot) dot.className = `w-2 h-2 rounded-full ${online ? "bg-emerald-500" : "bg-amber-400"}`;
  if (txt) txt.textContent = text;
};

const showLoginError = (msg) => {
  const box = document.getElementById("loginErrorBox");
  const txt = document.getElementById("loginErrorText");
  if (!box || !txt) return;
  if (!msg) { box.classList.add("hidden"); return; }
  txt.textContent = msg;
  box.classList.remove("hidden");
};

const enterDashboard = (email) => {
  state.adminUser = { email };
  document.getElementById("adminLoginScreen")?.classList.add("hidden");
  document.getElementById("adminDashboard")?.classList.remove("hidden");
  const sideEmail = document.getElementById("sidebarAdminEmail");
  if (sideEmail) sideEmail.textContent = email;

  if (state.firebaseActive) {
    setConnBadge(true, "Online Real-Time");
    attachAdminListeners();
  } else {
    setConnBadge(false, "Mode Demo Lokal");
    loadLocalDemoData();
  }
  switchTab(state.activeTab || "ringkasan");
};

const exitToLogin = () => {
  detachListeners();
  state.adminUser = null;
  document.getElementById("adminDashboard")?.classList.add("hidden");
  document.getElementById("adminLoginScreen")?.classList.remove("hidden");
};

// -------------------------------------------------------------------------
// 21. DELEGASI EVENT TERPUSAT
// -------------------------------------------------------------------------
const bindGlobalEvents = () => {
  // Toggle lihat/sembunyi sandi
  document.getElementById("btnTogglePassword")?.addEventListener("click", (e) => {
    const inp = document.getElementById("loginPassword");
    if (!inp) return;
    const isPwd = inp.type === "password";
    inp.type = isPwd ? "text" : "password";
    e.currentTarget.innerHTML = `<i class="fa-regular ${isPwd ? "fa-eye-slash" : "fa-eye"} text-sm"></i>`;
  });

  // Sidebar mobile
  document.getElementById("btnOpenSidebar")?.addEventListener("click", () => toggleSidebar(true));
  document.getElementById("btnCloseSidebar")?.addEventListener("click", () => toggleSidebar(false));
  document.getElementById("adminSidebarBackdrop")?.addEventListener("click", () => toggleSidebar(false));

  // Tab buttons
  document.querySelectorAll(".adm-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.adminTab));
  });

  // Logout
  document.getElementById("btnAdminLogout")?.addEventListener("click", () => {
    openConfirm({
      title: "Keluar dari Panel Admin?",
      message: "Anda perlu masuk kembali menggunakan email & kata sandi admin untuk mengelola portal.",
      confirmText: "Ya, Keluar",
      danger: false,
      onConfirm: async () => {
        if (state.firebaseActive && state.auth) {
          await signOut(state.auth);
        }
        exitToLogin();
        showToast("Anda telah keluar dari Panel Admin.", "info");
      }
    });
  });

  // Submit Login
  document.getElementById("formAdminLogin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showLoginError("");
    const btn = document.getElementById("btnLoginSubmit");
    const email = String(document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
    const password = String(document.getElementById("loginPassword")?.value || "");

    if (btn) { btn.disabled = true; btn.querySelector("span").textContent = "Memverifikasi..."; }
    try {
      if (state.firebaseActive) {
        if (!isEmailWhitelisted(email)) {
          throw new Error("Email ini tidak terdaftar sebagai Admin resmi SIDURU.");
        }
        const cred = await signInWithEmailAndPassword(state.auth, email, password);
        if (!isEmailWhitelisted(cred.user.email)) {
          await signOut(state.auth);
          throw new Error("Akun ini tidak memiliki izin Admin.");
        }
        showToast("Selamat datang di Panel Admin SIDURU!", "success");
      } else {
        const demo = ADMIN_CONFIG?.demoCredentials || { email: "admin@sukapura.desa.id", password: "demo-lokal-non-produksi" };
        if (email === String(demo.email).toLowerCase() && password === demo.password) {
          enterDashboard(email);
          showToast("Masuk dalam mode demo lokal.", "info");
        } else {
          throw new Error(`Mode lokal aktif. Gunakan email ${demo.email} & sandi demo lokal.`);
        }
      }
    } catch (err) {
      showLoginError(mapAuthErrorMessage(err));
    } finally {
      if (btn) { btn.disabled = false; btn.querySelector("span").textContent = "Masuk ke Dashboard"; }
    }
  });

  // Backdrop click untuk tutup modal
  ["adminFormModal", "adminDialogModal"].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener("click", (e) => { if (e.target === el) closeModalEl(id); });
  });

  // Keyboard Escape
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    toggleSidebar(false);
    closeModalEl("adminDialogModal");
    closeModalEl("adminFormModal");
  });

  // Change status log darurat
  document.addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-drt-status]");
    if (!sel) return;
    const id = sel.dataset.drtStatus;
    const status = sel.value;
    try {
      if (state.firebaseActive) {
        await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.darurat, id), { status, updatedAt: serverTimestamp() });
      } else {
        const item = state.daruratLog.find((d) => d.id === id);
        if (item) item.status = status;
        writeLocalStore((s) => { s.darurat = state.daruratLog; });
        updateSidebarBadges();
      }
      showToast(`Status darurat diubah ke "${status}".`, "success");
    } catch (err) {
      showToast(`Gagal memperbarui status: ${err?.message || err}`, "error");
    }
  });

  // Delegasi klik umum untuk seluruh tab
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("button,a,[data-lb-type]");
    if (!t) return;
    const d = t.dataset;

    if (d.admClose) return closeModalEl(d.admClose);
    if (d.gotoTab) return switchTab(d.gotoTab);
    if (d.copyLink) return copyText(d.copyLink, "Tautan berbagi berhasil disalin!");

    // Lightbox galeri foto
    if (d.lbType) {
      const colArr = d.lbType === "laporan" ? state.laporan : state.lapak;
      const item = colArr.find((x) => x.id === d.lbId);
      if (item) openLightbox(getEffectivePhotos(item, 5), Number(d.lbIdx) || 0, item.namaUsaha || item.kategori || "Foto");
      return;
    }

    // Laporan
    if (d.lapStatus) { state.filterLaporanStatus = d.lapStatus; return renderTabLaporan(); }
    if (d.editLaporan) return openModalEditLaporan(d.editLaporan);
    if (d.delLaporan) {
      return openConfirm({
        title: "Hapus Laporan Warga?",
        message: "Laporan ini akan dihapus permanen dari portal publik.",
        onConfirm: async () => {
          try {
            if (state.firebaseActive) await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, d.delLaporan));
            else {
              state.laporan = state.laporan.filter((x) => x.id !== d.delLaporan);
              writeLocalStore((s) => { s.laporan = state.laporan; });
              renderActiveTab();
            }
            showToast("Laporan dihapus.", "success");
          } catch (err) { showToast(`Gagal hapus: ${err?.message}`, "error"); }
        }
      });
    }

    // Lapak
    if (d.lpkFilter) { state.filterLapakVerify = d.lpkFilter; return renderTabLapak(); }
    if (d.toggleLapak) {
      const u = state.lapak.find((x) => x.id === d.toggleLapak);
      if (!u) return;
      const nextVal = !u.verified;
      try {
        if (state.firebaseActive) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, u.id), { verified: nextVal, updatedAt: serverTimestamp() });
        else { u.verified = nextVal; writeLocalStore((s) => { s.lapak = state.lapak; }); renderActiveTab(); }
        showToast(nextVal ? "Lapak ditandai Terverifikasi!" : "Verifikasi lapak dicabut.", "success");
      } catch (err) { showToast(`Gagal update: ${err?.message}`, "error"); }
      return;
    }
    if (d.delLapak) {
      return openConfirm({
        title: "Hapus Lapak UMKM?",
        message: "Lapak ini akan dihapus permanen dari katalog warga.",
        onConfirm: async () => {
          try {
            if (state.firebaseActive) await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, d.delLapak));
            else {
              state.lapak = state.lapak.filter((x) => x.id !== d.delLapak);
              writeLocalStore((s) => { s.lapak = state.lapak; });
              renderActiveTab();
            }
            showToast("Lapak dihapus.", "success");
          } catch (err) { showToast(`Gagal hapus: ${err?.message}`, "error"); }
        }
      });
    }

    // Darurat
    if (d.delDarurat) {
      return openConfirm({
        title: "Hapus Log Darurat?",
        message: "Catatan permintaan darurat ini akan dihapus permanen.",
        onConfirm: async () => {
          try {
            if (state.firebaseActive) await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.darurat, d.delDarurat));
            else {
              state.daruratLog = state.daruratLog.filter((x) => x.id !== d.delDarurat);
              writeLocalStore((s) => { s.darurat = state.daruratLog; });
              renderActiveTab();
            }
            showToast("Log darurat dihapus.", "success");
          } catch (err) { showToast(`Gagal hapus: ${err?.message}`, "error"); }
        }
      });
    }
    if (d.editDk !== undefined) return openModalDaruratKontak(Number(d.editDk));
    if (d.delDk !== undefined) {
      const i = Number(d.delDk);
      return openConfirm({
        title: "Hapus Kontak Siaga?",
        message: "Kontak ini tidak lagi muncul di halaman Pos Darurat.",
        onConfirm: () => {
          const items = clone(state.daruratKontak.items || []);
          items.splice(i, 1);
          return saveDaruratKontak({ ...state.daruratKontak, items }, "Kontak siaga dihapus.");
        }
      });
    }

    // Berita
    if (d.editBerita) return openModalBerita(d.editBerita);
    if (d.delBerita) {
      return openConfirm({
        title: "Hapus Berita?",
        message: "Berita yang dihapus akan hilang dari portal publik.",
        onConfirm: async () => {
          try {
            if (state.firebaseActive) await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS.berita, d.delBerita));
            else {
              state.berita = state.berita.filter((x) => x.id !== d.delBerita);
              writeLocalStore((s) => { s.berita = state.berita; });
              renderTabBerita();
            }
            showToast("Berita dihapus.", "success");
          } catch (err) { showToast(`Gagal hapus: ${err?.message}`, "error"); }
        }
      });
    }

    // Billboard
    if (d.bbMove !== undefined) {
      const i = Number(d.bbMove);
      const j = i + Number(d.bbDir);
      const next = clone(state.billboard);
      if (j < 0 || j >= next.length) return;
      [next[i], next[j]] = [next[j], next[i]];
      return saveBillboardList(next, "Urutan slide diperbarui.");
    }
    if (d.bbToggle !== undefined) {
      const next = clone(state.billboard);
      const i = Number(d.bbToggle);
      next[i].aktif = next[i].aktif === false;
      return saveBillboardList(next, next[i].aktif ? "Slide ditampilkan di beranda." : "Slide disembunyikan.");
    }
    if (d.bbEdit !== undefined) return openModalBillboard(Number(d.bbEdit));
    if (d.bbDel !== undefined) {
      const i = Number(d.bbDel);
      return openConfirm({
        title: "Hapus Slide Billboard?",
        message: "Slide spanduk ini akan dihapus dari Beranda.",
        onConfirm: () => {
          const next = clone(state.billboard);
          next.splice(i, 1);
          return saveBillboardList(next, "Slide billboard dihapus.");
        }
      });
    }

    // Formulir
    if (d.frmEdit !== undefined) return openModalFormulir(Number(d.frmEdit));
    if (d.frmDel !== undefined) {
      const i = Number(d.frmDel);
      return openConfirm({
        title: "Hapus Formulir?",
        message: "Formulir ini akan dihapus dari halaman Unduh Formulir.",
        onConfirm: () => {
          const next = clone(state.formulir);
          next.splice(i, 1);
          return saveFormulirList(next, "Formulir dihapus.");
        }
      });
    }

    // Pelayanan Online
    if (d.loEdit !== undefined) return openModalLayananOnline(Number(d.loEdit));
    if (d.loDel !== undefined) {
      const i = Number(d.loDel);
      return openConfirm({
        title: "Hapus Tautan Layanan?",
        message: "Layanan online ini akan dihapus dari portal.",
        onConfirm: () => {
          const next = clone(state.layananOnline);
          next.splice(i, 1);
          return saveLayananOnlineList(next, "Layanan online dihapus.");
        }
      });
    }

    // Alur Layanan
    if (d.layEdit !== undefined) return openModalLayanan(Number(d.layEdit));
    if (d.layDel !== undefined) {
      const i = Number(d.layDel);
      return openConfirm({
        title: "Hapus Alur Layanan?",
        message: "Panduan layanan ini akan dihapus dari halaman Layanan & Formulir.",
        onConfirm: () => {
          const next = clone(state.layanan);
          next.splice(i, 1);
          return saveLayananList(next, "Alur layanan dihapus.");
        }
      });
    }

    // Keuangan
    if (d.keuEdit !== undefined) return openModalKeuanganRow(Number(d.keuEdit));
    if (d.keuDel !== undefined) {
      const i = Number(d.keuDel);
      return openConfirm({
        title: "Hapus Pos Anggaran?",
        message: `Hapus baris anggaran dari TA ${state.activeKeuanganYear}?`,
        onConfirm: () => {
          const nextMap = clone(state.keuangan);
          nextMap[state.activeKeuanganYear].splice(i, 1);
          return saveKeuanganMap(nextMap, "Pos anggaran dihapus.");
        }
      });
    }

    // Struktur
    if (d.strKat) { state.filterStrukturKat = d.strKat; return renderTabStruktur(); }
    if (d.strEdit !== undefined) return openModalStruktur(Number(d.strEdit));
    if (d.strDel !== undefined) {
      const i = Number(d.strDel);
      return openConfirm({
        title: "Hapus Anggota Struktur?",
        message: "Anggota ini akan dihapus dari direktori & bagan desa.",
        onConfirm: () => {
          const next = clone(state.struktur);
          next.splice(i, 1);
          return saveStrukturList(next, "Anggota struktur dihapus.");
        }
      });
    }

    // WA Admin
    if (d.waToggle !== undefined) {
      const next = clone(state.waAdmin);
      const i = Number(d.waToggle);
      next.numbers[i].aktif = next.numbers[i].aktif === false;
      return saveWaAdminConfig(next);
    }
    if (d.waEdit !== undefined) return openModalWaAdmin(Number(d.waEdit));
    if (d.waDel !== undefined) {
      const i = Number(d.waDel);
      return openConfirm({
        title: "Hapus Nomor WA Admin?",
        message: "Nomor ini tidak lagi menerima penerusan laporan otomatis.",
        onConfirm: () => {
          const next = clone(state.waAdmin);
          next.numbers.splice(i, 1);
          return saveWaAdminConfig(next, "Nomor WA Admin dihapus.");
        }
      });
    }
  });
};

// -------------------------------------------------------------------------
// 22. BOOTSTRAP PANEL ADMIN
// -------------------------------------------------------------------------
const bootstrapAdmin = () => {
  injectLogoFallbacks();
  bindGlobalEvents();

  if (isFirebaseConfigured() && ENABLE_FIREBASE) {
    try {
      state.app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
      state.auth = getAuth(state.app);
      state.db = getFirestore(state.app);
      state.firebaseActive = true;
      setConnBadge(true, "Firebase Online");

      onAuthStateChanged(state.auth, (user) => {
        // Abaikan sesi anonim dari warga yang sempat membuka index.html
        if (!user || user.isAnonymous) {
          exitToLogin();
          return;
        }
        if (!isEmailWhitelisted(user.email)) {
          signOut(state.auth).catch(() => {});
          showLoginError("Akun ini bukan Admin resmi SIDURU.");
          exitToLogin();
          return;
        }
        enterDashboard(user.email);
      });
    } catch (err) {
      state.firebaseActive = false;
      setConnBadge(false, "Firebase Error");
      showLoginError(`Gagal menghubungkan Firebase: ${err?.message || err}`);
    }
  } else {
    state.firebaseActive = false;
    setConnBadge(false, "Mode Demo Lokal");
    const banner = document.getElementById("loginModeBanner");
    if (banner) {
      banner.classList.remove("hidden");
      banner.innerHTML = `<strong>Mode Demo Lokal aktif.</strong> Gunakan email <code>${esc(ADMIN_CONFIG?.demoCredentials?.email)}</code> dan sandi demo lokal.`;
    }
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapAdmin);
} else {
  bootstrapAdmin();
}