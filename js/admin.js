/**
 * =========================================================================
 * BERKAS: js/admin.js
 * FUNGSI: Panel Admin SIDURU Desa Sukapura (Poin A–H):
 *         - Login aman (bebas POST 405 & tanpa kredensial di URL)
 *         - Listener form login dipasang paling awal sebelum init Firebase
 *         - Upload seluruh gambar ke Cloudinary (Berita 0–5, Lapak 0–5, Billboard, Struktur)
 *         - Upload formulir PDF/DOCX via Cloudinary auto ATAU link langsung
 *         - Pengelolaan penuh siduru_pengaturan (Identitas, Statistik, APBDes,
 *           Kepegawaian, Pos Darurat, Layanan & Syarat, Pelayanan Online,
 *           Formulir, Billboard, WA Admin Laporan)
 *         - Escaping jsAttr() untuk onclick + BOM UTF-8 pada seluruh ekspor CSV
 * =========================================================================
 */

import {
  IDENTITAS_DESA,
  DATA_STRUKTUR,
  DATA_DARURAT,
  KONTAK_TUJUAN_FORM_DARURAT,
  DATA_KEUANGAN,
  DATA_LAYANAN,
  DATA_LAYANAN_ONLINE,
  DATA_FORMULIR,
  DATA_BILLBOARD
} from "./data.js";

import {
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  ADMIN_CONFIG,
  isFirebaseConfigured,
  isCloudinaryConfigured,
  uploadImageToCloudinary,
  uploadFileToCloudinary
} from "./firebase-config.js";

import {
  applyLocalOverrides,
  attachPengaturanListener,
  getWaAdminList,
  loadLocalStoreRaw,
  mergeLocalStore,
  savePengaturanDoc
} from "./live-overrides.js";

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const MAX_PHOTOS = 5;

// SVG fallback logo identik dengan portal publik (js/app.js)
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

const escapeHtml = (str = "") =>
  String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const jsAttr = (val = "") =>
  escapeHtml(String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, " "));

const resolveAssetSrc = (src = "") => {
  const s = String(src || "").trim();
  if (!s) return "";
  if (s.startsWith("./assets/") && window.location.pathname.includes("/admin/")) {
    return "." + s;
  }
  return s;
};

const isSafeSrc = (src = "") => {
  const s = String(src || "").trim();
  return s.startsWith("https://") || s.startsWith("http://") || s.startsWith("data:image/") || s.startsWith("./") || s.startsWith("../") || s.startsWith("assets/");
};

const getItemPhotos = (item) => {
  if (!item) return [];
  if (Array.isArray(item.fotos) && item.fotos.length) return item.fotos.filter(isSafeSrc).slice(0, MAX_PHOTOS);
  return isSafeSrc(item.foto) ? [item.foto] : [];
};

const normalizeWA = (p = "") => {
  let c = String(p).replace(/\D/g, "");
  if (c.startsWith("0")) c = "62" + c.slice(1);
  else if (c.startsWith("8")) c = "62" + c;
  return c;
};

const makeWaUrl = (p, msg = "") => `https://wa.me/${normalizeWA(p)}?text=${encodeURIComponent(msg)}`;
const formatRp = (n = 0) => "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
const formatTgl = (ms) => {
  if (!ms) return "-";
  try { return new Date(ms).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  catch { return "-"; }
};

const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;

const downloadFile = (filename, content, mimeType) => {
  const withBom = mimeType.includes("csv") && !content.startsWith("\uFEFF") ? "\uFEFF" + content : content;
  const blob = new Blob([withBom], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const toast = (msg, type = "success") => {
  const wrap = document.getElementById("adminToast");
  if (!wrap) return;
  const cls = type === "error" ? "bg-red-700 border-red-400" : type === "info" ? "bg-slate-800 border-sky-400" : "bg-desa-900 border-emerald-400";
  const el = document.createElement("div");
  el.className = `pointer-events-auto px-4 py-3 rounded-2xl border text-white text-xs font-semibold shadow-xl ${cls}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3600);
};

const mapAuthErrorMessage = (err) => {
  const code = String(err?.code || "");
  if (code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password") {
    return "Email atau kata sandi salah, atau akun belum dibuat di Firebase Console → Authentication → Users.";
  }
  if (code === "auth/invalid-email") {
    return "Format email admin tidak valid. Pastikan tidak ada spasi ekstra.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Metode login Email/Password belum diaktifkan di Firebase Console → Authentication → Sign-in method.";
  }
  if (code === "auth/unauthorized-domain") {
    return `Domain "${window.location.hostname}" belum terdaftar di Authorized Domains Firebase Authentication.`;
  }
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid") {
    return "API Key pada js/firebase-config.js tidak valid.";
  }
  if (code === "auth/network-request-failed") {
    return "Gagal menghubungi server Firebase. Periksa koneksi internet Anda.";
  }
  if (code === "auth/too-many-requests") {
    return "Terlalu banyak percobaan login gagal. Tunggu beberapa menit lalu coba lagi.";
  }
  return `Login gagal: ${code || err?.message || "Kesalahan tidak diketahui"}`;
};

const compressImageFile = (file, maxWidth = 1200, quality = 0.78, forCloud = false) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("Berkas harus berupa gambar."));
    if (file.size > 12 * 1024 * 1024) return reject(new Error("Ukuran berkas maksimal 12 MB."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas."));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Gambar gagal dimuat."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > maxWidth) { height = Math.round((height * maxWidth) / width); width = maxWidth; }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        let url = canvas.toDataURL("image/jpeg", quality);
        if (!forCloud && url.length > 180000) url = canvas.toDataURL("image/jpeg", 0.45);
        resolve(url);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

const state = {
  online: false,
  db: null,
  auth: null,
  user: null,
  firebaseInitError: "",
  unsubs: [],
  activeTab: "ringkasan",
  laporan: [],
  lapak: [],
  berita: [],
  darurat: [],
  modalPhotos: [],
  modalSinglePhoto: "",
  modalUploadFile: null
};

const isEmailAllowed = (email = "") => {
  const list = Array.isArray(ADMIN_CONFIG?.allowedEmails) ? ADMIN_CONFIG.allowedEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean) : [];
  if (!list.length) return true;
  return list.includes(String(email || "").trim().toLowerCase());
};

const saveSetting = async (docId, localKey, payload, localValue) => {
  if (state.online && state.db) {
    await savePengaturanDoc(state.db, docId, payload);
  } else {
    mergeLocalStore({ [localKey]: localValue });
  }
};

const uploadIfDataUrl = async (src, folder) => {
  if (src && src.startsWith("data:image/") && state.online && isCloudinaryConfigured()) {
    return await uploadImageToCloudinary(src, folder);
  }
  return src || "";
};

const openModal = (title, bodyHtml) => {
  const m = document.getElementById("adminModal");
  const b = document.getElementById("adminModalBox");
  if (!m || !b) return;
  b.innerHTML = `
    <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
      <h3 class="font-black text-base text-slate-900">${escapeHtml(title)}</h3>
      <button type="button" onclick="siduruAdmin.closeModal()" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="p-5 overflow-y-auto">${bodyHtml}</div>`;
  m.classList.remove("hidden");
  m.classList.add("flex");
};

const closeModal = () => {
  const m = document.getElementById("adminModal");
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  state.modalPhotos = [];
  state.modalSinglePhoto = "";
  state.modalUploadFile = null;
};

const renderModalMultiPhotoGrid = () => {
  const grid = document.getElementById("admPhotoGrid");
  const cnt = document.getElementById("admPhotoCnt");
  if (cnt) cnt.textContent = `${state.modalPhotos.length}/${MAX_PHOTOS} foto`;
  if (!grid) return;
  grid.innerHTML = state.modalPhotos
    .map(
      (src, i) => `
      <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <img src="${escapeHtml(resolveAssetSrc(src))}" class="w-full h-full object-cover" />
        ${i === 0 ? '<span class="absolute top-1 left-1 px-1 py-0.5 rounded bg-desa-900/80 text-white text-[9px] font-bold">Utama</span>' : ""}
        <button type="button" onclick="siduruAdmin.removeModalPhoto(${i})" class="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
      </div>`
    )
    .join("");
};

const bindModalMultiPhotoInput = () => {
  const inp = document.getElementById("admPhotoInput");
  if (!inp) return;
  inp.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    const rem = MAX_PHOTOS - state.modalPhotos.length;
    if (rem <= 0) { toast(`Maksimal ${MAX_PHOTOS} foto.`, "error"); inp.value = ""; return; }
    const useCloud = state.online && isCloudinaryConfigured();
    for (const f of files.slice(0, rem)) {
      try {
        const dUrl = await compressImageFile(f, useCloud ? 1200 : 560, useCloud ? 0.78 : 0.45, useCloud);
        state.modalPhotos.push(dUrl);
      } catch (err) { toast(err.message, "error"); }
    }
    inp.value = "";
    renderModalMultiPhotoGrid();
  });
};

const bindModalSinglePhotoInput = () => {
  const inp = document.getElementById("admSinglePhotoInput");
  if (!inp) return;
  inp.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const useCloud = state.online && isCloudinaryConfigured();
    try {
      state.modalSinglePhoto = await compressImageFile(f, useCloud ? 1200 : 560, useCloud ? 0.78 : 0.45, useCloud);
      const prev = document.getElementById("admSinglePhotoPreview");
      if (prev) { prev.src = state.modalSinglePhoto; prev.classList.remove("hidden"); }
    } catch (err) { toast(err.message, "error"); }
  });
};

// -------------------------------------------------------------------------
// RENDERERS PANEL ADMIN
// -------------------------------------------------------------------------
const switchTab = (tab = "ringkasan") => {
  state.activeTab = tab;
  document.querySelectorAll(".atab-panel").forEach((p) => p.classList.add("hidden"));
  document.getElementById(`atab-${tab}`)?.classList.remove("hidden");
  document.querySelectorAll(".atab-btn").forEach((b) => {
    const active = b.dataset.atab === tab;
    b.classList.toggle("bg-desa-700", active);
    b.classList.toggle("text-white", active);
    b.classList.toggle("text-desa-200", !active);
    b.classList.toggle("hover:bg-white/10", !active);
  });
  renderAll();
};

const fillStaticForms = () => {
  const st = document.getElementById("formAdminStatistik");
  if (st && IDENTITAS_DESA.statistik) {
    st.elements.penduduk.value = IDENTITAS_DESA.statistik.penduduk || "";
    st.elements.kk.value = IDENTITAS_DESA.statistik.kk || "";
    st.elements.dusun.value = IDENTITAS_DESA.statistik.dusun || "";
    st.elements.rwRt.value = IDENTITAS_DESA.statistik.rwRt || "";
  }
  const dt = document.getElementById("formAdminDaruratTujuan");
  if (dt) {
    dt.elements.waAmbulance.value = KONTAK_TUJUAN_FORM_DARURAT.waAmbulance || "";
    dt.elements.waKoordinatorDamkar.value = KONTAK_TUJUAN_FORM_DARURAT.waKoordinatorDamkar || "";
    dt.elements.telDamkarResmi.value = KONTAK_TUJUAN_FORM_DARURAT.telDamkarResmi || "";
  }
  const idf = document.getElementById("formAdminIdentitas");
  if (idf) {
    ["namaDesa", "namaPemdes", "emailResmi", "teleponResmi", "alamatLengkap", "alamatSingkat", "googleMapsUrl", "jamLayananTopbar", "jamLayananDetail"].forEach((k) => {
      if (idf.elements[k]) idf.elements[k].value = IDENTITAS_DESA[k] || "";
    });
  }
};

/**
 * Menyinkronkan logo Kemendes PDT & Kab. Karawang pada layar login dan sidebar
 * admin agar selalu sama dengan logo di portal publik index.html.
 */
const applyAdminLogos = () => {
  const logoPairs = [
    {
      imgId: "adminLogoKemendes",
      fbId: "adminLogoKemendesFallback",
      src: IDENTITAS_DESA?.logo?.kemendes || "",
      svg: FALLBACK_KEMENDES_SVG
    },
    {
      imgId: "adminLogoKarawang",
      fbId: "adminLogoKarawangFallback",
      src: IDENTITAS_DESA?.logo?.karawang || "",
      svg: FALLBACK_KARAWANG_SVG
    },
    {
      imgId: "adminSidebarLogoKemendes",
      fbId: "adminSidebarLogoKemendesFallback",
      src: IDENTITAS_DESA?.logo?.kemendes || "",
      svg: FALLBACK_KEMENDES_SVG
    },
    {
      imgId: "adminSidebarLogoKarawang",
      fbId: "adminSidebarLogoKarawangFallback",
      src: IDENTITAS_DESA?.logo?.karawang || "",
      svg: FALLBACK_KARAWANG_SVG
    }
  ];

  logoPairs.forEach(({ imgId, fbId, src, svg }) => {
    const imgEl = document.getElementById(imgId);
    const fbEl = document.getElementById(fbId);
    if (fbEl) fbEl.innerHTML = svg;
    if (!imgEl) return;
    if (src && isSafeSrc(src)) {
      imgEl.classList.remove("hidden");
      fbEl?.classList.add("hidden");
      if (imgEl.getAttribute("src") !== src) imgEl.src = src;
    } else {
      imgEl.classList.add("hidden");
      fbEl?.classList.remove("hidden");
    }
  });

  const sub = document.getElementById("adminLoginSubtitle");
  if (sub && IDENTITAS_DESA?.namaPemdes) {
    sub.textContent = `${IDENTITAS_DESA.namaPemdes} • URL aman tanpa ID/password di tautan`;
  }
};

const renderRingkasan = () => {
  const pending = state.laporan.filter((x) => x.status === "Menunggu Verifikasi").length;
  const badge = document.getElementById("badgePendingLaporan");
  if (badge) { badge.textContent = String(pending); badge.classList.toggle("hidden", pending === 0); }

  const kpi = document.getElementById("adminKpiGrid");
  if (!kpi) return;
  kpi.innerHTML = [
    { label: "Laporan Masuk", val: state.laporan.length, sub: `${pending} menunggu`, cls: "text-orange-600" },
    { label: "Lapak UMKM", val: state.lapak.length, sub: `${state.lapak.filter((x) => x.verified).length} terverifikasi`, cls: "text-teal-700" },
    { label: "Berita & Billboard", val: `${state.berita.length} / ${DATA_BILLBOARD.length}`, sub: "Artikel / Slide", cls: "text-sky-700" },
    { label: "Pegawai & Formulir", val: `${DATA_STRUKTUR.length} / ${DATA_FORMULIR.length}`, sub: "Perangkat / Form", cls: "text-desa-800" }
  ].map((c) => `
    <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-soft">
      <p class="text-[10px] font-bold uppercase text-slate-400">${c.label}</p>
      <p class="text-2xl font-black ${c.cls} mt-1">${escapeHtml(c.val)}</p>
      <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(c.sub)}</p>
    </div>`).join("");
};

const renderLaporan = () => {
  const box = document.getElementById("adminListLaporan");
  if (!box) return;
  const filter = document.getElementById("adminFilterLaporan")?.value || "Semua";
  const rows = state.laporan.filter((l) => filter === "Semua" || l.status === filter);
  if (!rows.length) {
    box.innerHTML = `<div class="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">Belum ada laporan pada status ini.</div>`;
    return;
  }
  const admins = getWaAdminList();
  const primary = admins.find((a) => a.utama) || admins[0];

  box.innerHTML = rows.map((l) => {
    const photos = getItemPhotos(l);
    const waText = `*TINDAK LANJUT LAPORAN SIDURU*\nID: ${l.id}\nKategori: ${l.kategori}\nLokasi: ${l.alamat}\nStatus: ${l.status}\nUraian: ${l.keterangan}`;
    return `
      <div class="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-soft space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">${escapeHtml(l.kategori)}</span>
            <h3 class="font-extrabold text-sm text-slate-900 mt-1">${escapeHtml(l.alamat)}</h3>
            <p class="text-[11px] text-slate-500">Pelapor: ${escapeHtml(l.pelapor)} • ${formatTgl(l.createdAt)} • ${photos.length} foto</p>
          </div>
          <div class="flex items-center gap-1.5">
            <a href="${makeWaUrl(primary.nomor, waText)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold"><i class="fa-brands fa-whatsapp mr-1"></i>WA Admin</a>
            <button type="button" onclick="siduruAdmin.deleteCollectionDoc('laporan', '${jsAttr(l.id)}')" class="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>
          </div>
        </div>
        <p class="text-xs text-slate-700 whitespace-pre-line">${escapeHtml(l.keterangan)}</p>
        ${photos.length ? `<div class="flex gap-2 overflow-x-auto no-scrollbar">${photos.map((p) => `<a href="${escapeHtml(p)}" target="_blank" rel="noopener noreferrer" class="w-16 h-16 rounded-xl overflow-hidden border shrink-0"><img src="${escapeHtml(p)}" class="w-full h-full object-cover" /></a>`).join("")}</div>` : ""}
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100">
          <select id="st-lap-${escapeHtml(l.id)}" class="sm:col-span-3 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
            ${["Menunggu Verifikasi", "Sedang Diproses", "Selesai Ditangani"].map((s) => `<option ${l.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <input id="tg-lap-${escapeHtml(l.id)}" value="${escapeHtml(l.tanggapanAdmin || "")}" placeholder="Tulis tanggapan resmi desa..." class="sm:col-span-7 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
          <button type="button" onclick="siduruAdmin.saveLaporanUpdate('${jsAttr(l.id)}')" class="sm:col-span-2 py-2 rounded-xl bg-desa-800 hover:bg-desa-900 text-white text-xs font-bold">Simpan</button>
        </div>
      </div>`;
  }).join("");
};

const renderDarurat = () => {
  const posBox = document.getElementById("adminListDaruratPos");
  if (posBox) {
    posBox.innerHTML = DATA_DARURAT.map((d, i) => `
      <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-2">
        <div>
          <span class="text-[10px] font-black text-red-700">${escapeHtml(d.badge || "SIAGA")} ${d.isWA ? "• WA AKTIF" : ""}</span>
          <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(d.nama)}</h3>
          <p class="text-[11px] font-mono text-slate-600">${escapeHtml(d.tampilNomor || d.nomor || "")} ${d.pj ? "• " + escapeHtml(d.pj) : ""}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="siduruAdmin.openModalDaruratPos(${i})" class="flex-1 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
          <button type="button" onclick="siduruAdmin.deleteDaruratPos(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
        </div>
      </div>`).join("");
  }
  const logBox = document.getElementById("adminListDaruratLog");
  if (!logBox) return;
  logBox.innerHTML = state.darurat.length
    ? state.darurat.map((d) => `
      <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2">
        <div class="flex justify-between gap-2">
          <div>
            <p class="text-xs font-black text-red-700">${escapeHtml(d.jenis)} • ${escapeHtml(d.status || "Menunggu Respon")}</p>
            <p class="text-xs font-bold text-slate-900">${escapeHtml(d.nama)} (${escapeHtml(d.kontak || "-")}) — ${escapeHtml(d.lokasi)}</p>
            <p class="text-[11px] text-slate-600">${escapeHtml(d.keterangan)}</p>
          </div>
          <button type="button" onclick="siduruAdmin.deleteCollectionDoc('darurat', '${jsAttr(d.id)}')" class="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0"><i class="fa-solid fa-trash-can text-xs"></i></button>
        </div>
        <div class="flex flex-wrap gap-2">
          <select id="st-dar-${escapeHtml(d.id)}" class="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
            ${["Menunggu Respon", "Armada Berangkat", "Selesai Ditangani"].map((s) => `<option ${d.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <input id="cat-dar-${escapeHtml(d.id)}" value="${escapeHtml(d.catatanAdmin || "")}" placeholder="Catatan petugas..." class="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
          <button type="button" onclick="siduruAdmin.saveDaruratLog('${jsAttr(d.id)}')" class="px-3.5 py-1.5 rounded-xl bg-desa-800 text-white text-xs font-bold">Simpan</button>
        </div>
      </div>`).join("")
    : `<div class="bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border">Belum ada log permintaan darurat.</div>`;
};

const renderLapak = () => {
  const box = document.getElementById("adminListLapak");
  if (!box) return;
  box.innerHTML = state.lapak.length
    ? state.lapak.map((u) => {
      const photos = getItemPhotos(u);
      return `
        <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
          <div class="flex gap-3">
            <div class="w-16 h-16 rounded-xl bg-teal-50 overflow-hidden shrink-0 flex items-center justify-center text-teal-600">
              ${photos.length ? `<img src="${escapeHtml(photos[0])}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-store text-xl"></i>`}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h3 class="font-extrabold text-sm text-slate-900 truncate">${escapeHtml(u.namaUsaha)}</h3>
                ${u.verified ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-black">VERIFIED</span>' : ""}
              </div>
              <p class="text-[11px] text-slate-600">${escapeHtml(u.pemilik)} • ${escapeHtml(u.jenis)} • ${photos.length} foto</p>
              <p class="text-[11px] font-mono text-emerald-700">${escapeHtml(u.whatsapp)}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            <button type="button" onclick="siduruAdmin.toggleVerifyLapak('${jsAttr(u.id)}', ${!u.verified})" class="flex-1 py-1.5 rounded-xl text-xs font-bold ${u.verified ? "bg-amber-100 text-amber-800" : "bg-emerald-600 text-white"}">${u.verified ? "Batal Verif" : "Verifikasi"}</button>
            <button type="button" onclick="siduruAdmin.openModalEditLapak('${jsAttr(u.id)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
            <button type="button" onclick="siduruAdmin.deleteCollectionDoc('lapak', '${jsAttr(u.id)}')" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
          </div>
        </div>`;
    }).join("")
    : `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border">Belum ada lapak warga yang masuk.</div>`;
};

const renderBeritaAndBillboard = () => {
  const bbBox = document.getElementById("adminListBillboard");
  if (bbBox) {
    bbBox.innerHTML = DATA_BILLBOARD.length
      ? DATA_BILLBOARD.map((b, i) => `
        <div class="bg-white rounded-2xl p-4 border ${b.aktif !== false ? "border-padi-400" : "border-slate-200 opacity-70"} shadow-sm flex flex-col justify-between gap-2.5">
          <div class="flex gap-3">
            <div class="w-20 h-14 rounded-xl bg-desa-900 overflow-hidden shrink-0 flex items-center justify-center text-padi-400">
              ${isSafeSrc(b.foto) ? `<img src="${escapeHtml(resolveAssetSrc(b.foto))}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-image"></i>`}
            </div>
            <div class="min-w-0">
              <p class="text-[10px] font-black text-padi-700">#${escapeHtml(b.urutan || i + 1)} • ${b.aktif !== false ? "AKTIF" : "NONAKTIF"} • ${escapeHtml(b.badge || "BANNER")}</p>
              <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(b.judul)}</h3>
            </div>
          </div>
          <div class="flex gap-1.5">
            <button type="button" onclick="siduruAdmin.toggleBillboard(${i})" class="flex-1 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">${b.aktif !== false ? "Nonaktifkan" : "Aktifkan"}</button>
            <button type="button" onclick="siduruAdmin.openModalBillboard(${i})" class="px-3 py-1.5 rounded-xl bg-desa-50 text-desa-800 text-xs font-bold">Edit</button>
            <button type="button" onclick="siduruAdmin.deleteBillboard(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
          </div>
        </div>`).join("")
      : `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border">Belum ada billboard beranda.</div>`;
  }

  const bBox = document.getElementById("adminListBerita");
  if (!bBox) return;
  bBox.innerHTML = state.berita.length
    ? state.berita.map((b) => {
      const photos = getItemPhotos(b);
      return `
        <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex gap-3 min-w-0">
            <div class="w-16 h-16 rounded-xl bg-sky-50 overflow-hidden shrink-0 flex items-center justify-center text-sky-600">
              ${photos.length ? `<img src="${escapeHtml(photos[0])}" class="w-full h-full object-cover" />` : `<i class="fa-solid fa-newspaper text-xl"></i>`}
            </div>
            <div class="min-w-0">
              <p class="text-[10px] font-bold text-sky-700">${escapeHtml(b.kategori)} ${b.pinned ? "• PENTING" : ""} • ${photos.length} foto • ${formatTgl(b.tanggal)}</p>
              <h3 class="font-extrabold text-sm text-slate-900 line-clamp-1">${escapeHtml(b.judul)}</h3>
              <p class="text-xs text-slate-500 line-clamp-1">${escapeHtml(b.isi)}</p>
            </div>
          </div>
          <div class="flex gap-1.5 shrink-0">
            <button type="button" onclick="siduruAdmin.openModalBerita('${jsAttr(b.id)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
            <button type="button" onclick="siduruAdmin.deleteCollectionDoc('berita', '${jsAttr(b.id)}')" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
          </div>
        </div>`;
    }).join("")
    : `<div class="bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border">Belum ada berita dipublikasikan.</div>`;
};

const renderLayananTab = () => {
  const lBox = document.getElementById("adminListLayanan");
  if (lBox) {
    lBox.innerHTML = DATA_LAYANAN.map((l, i) => `
      <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-2">
        <div>
          <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(l.judul)}</h3>
          <p class="text-[11px] text-slate-500">${(l.syarat || []).length} syarat • ${(l.alur || []).length} langkah • ${escapeHtml(l.petugas || "-")}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="siduruAdmin.openModalLayanan(${i})" class="flex-1 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
          <button type="button" onclick="siduruAdmin.deleteLayanan(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
        </div>
      </div>`).join("");
  }

  const olBox = document.getElementById("adminListLayananOnline");
  if (olBox) {
    olBox.innerHTML = DATA_LAYANAN_ONLINE.map((x, i) => `
      <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-2">
        <div>
          <span class="text-[10px] font-black ${x.eksternal ? "text-amber-700" : "text-emerald-700"}">${x.eksternal ? "EKSTERNAL" : "RESMI"} • ${escapeHtml(x.kategori || "")}</span>
          <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(x.nama)}</h3>
          <p class="text-[11px] text-slate-500 truncate">${escapeHtml(x.url)}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="siduruAdmin.openModalLayananOnline(${i})" class="flex-1 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
          <button type="button" onclick="siduruAdmin.deleteLayananOnline(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
        </div>
      </div>`).join("");
  }

  const fBox = document.getElementById("adminListFormulir");
  if (fBox) {
    fBox.innerHTML = DATA_FORMULIR.map((f, i) => `
      <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-2">
        <div>
          <span class="text-[10px] font-black text-indigo-700">${escapeHtml(f.format || "PDF")} • ${escapeHtml(f.kategori || "Umum")}</span>
          <h3 class="font-extrabold text-sm text-slate-900">${escapeHtml(f.judul)}</h3>
          <p class="text-[11px] text-slate-500 truncate">${escapeHtml(f.url)}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="siduruAdmin.openModalFormulir(${i})" class="flex-1 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
          <button type="button" onclick="siduruAdmin.deleteFormulir(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
        </div>
      </div>`).join("");
  }
};

const renderStruktur = () => {
  const box = document.getElementById("adminListStruktur");
  if (!box) return;
  box.innerHTML = DATA_STRUKTUR.map((m, i) => `
    <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-12 h-12 rounded-xl overflow-hidden bg-desa-800 text-white font-black text-xs flex items-center justify-center shrink-0">
          ${isSafeSrc(m.foto) ? `<img src="${escapeHtml(resolveAssetSrc(m.foto))}" class="w-full h-full foto-pegawai-cover" />` : escapeHtml((m.nama || "DS").slice(0, 2).toUpperCase())}
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold text-desa-700">${escapeHtml(m.kategori)} ${m.baganSlot ? `• [${escapeHtml(m.baganSlot)}]` : ""}</p>
          <h3 class="font-extrabold text-sm text-slate-900 truncate">${escapeHtml(m.nama)}</h3>
          <p class="text-[11px] text-slate-500 truncate">${escapeHtml(m.jabatan)} • ${escapeHtml(m.wa || "-")}</p>
        </div>
      </div>
      <div class="flex gap-1.5 shrink-0">
        <button type="button" onclick="siduruAdmin.openModalStruktur(${i})" class="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold">Edit</button>
        <button type="button" onclick="siduruAdmin.deleteStruktur(${i})" class="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold"><i class="fa-solid fa-trash-can"></i></button>
      </div>
    </div>`).join("");
};

const renderKeuangan = () => {
  const sel = document.getElementById("adminTahunKeuangan");
  const tbody = document.getElementById("adminTbodyKeuangan");
  if (!sel || !tbody) return;
  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  const prev = sel.value;
  sel.innerHTML = years.map((y) => `<option value="${escapeHtml(y)}">TA ${escapeHtml(y)}</option>`).join("");
  const activeYear = years.includes(prev) ? prev : years[0];
  sel.value = activeYear || "";
  const items = activeYear ? DATA_KEUANGAN[activeYear] || [] : [];
  tbody.innerHTML = items.length
    ? items.map((it, i) => `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono font-bold">${escapeHtml(it.kode)}</td>
        <td class="py-2.5 px-4"><span class="font-bold">${escapeHtml(it.tipe)}</span><br/><span class="text-[10px] text-slate-500">${escapeHtml(it.bidang)}</span></td>
        <td class="py-2.5 px-4">${escapeHtml(it.uraian)}</td>
        <td class="py-2.5 px-4 text-right font-mono">${formatRp(it.pagu)}</td>
        <td class="py-2.5 px-4 text-right font-mono font-bold text-desa-800">${formatRp(it.realisasi)}</td>
        <td class="py-2.5 px-4 text-right whitespace-nowrap">
          <button type="button" onclick="siduruAdmin.openModalKeuangan(${i})" class="px-2.5 py-1 rounded-lg bg-slate-100 font-bold mr-1">Edit</button>
          <button type="button" onclick="siduruAdmin.deleteKeuanganItem(${i})" class="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-bold">Hapus</button>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada baris APBDes.</td></tr>`;
};

const renderWaAdminLaporan = () => {
  const box = document.getElementById("adminListWaLaporan");
  if (!box) return;
  const list = getWaAdminList();
  box.innerHTML = list.map((a, i) => `
    <div class="p-3.5 rounded-2xl bg-slate-50 border ${a.utama ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200"} flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="flex items-center gap-2">
          <p class="font-extrabold text-sm text-slate-900">${escapeHtml(a.label)}</p>
          ${a.utama ? '<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black">UTAMA</span>' : ""}
        </div>
        <p class="text-xs font-mono text-emerald-800">${escapeHtml(a.nomor)}</p>
      </div>
      <div class="flex gap-1.5">
        ${!a.utama ? `<button type="button" onclick="siduruAdmin.setPrimaryWaAdmin(${i})" class="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">Jadikan Utama</button>` : ""}
        <button type="button" onclick="siduruAdmin.openModalWaAdmin(${i})" class="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold">Edit</button>
        <button type="button" onclick="siduruAdmin.deleteWaAdmin(${i})" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Hapus</button>
      </div>
    </div>`).join("");
};

const renderAll = () => {
  applyAdminLogos();
  renderRingkasan();
  renderLaporan();
  renderDarurat();
  renderLapak();
  renderBeritaAndBillboard();
  renderLayananTab();
  renderStruktur();
  renderKeuangan();
  renderWaAdminLaporan();
  fillStaticForms();
};

// -------------------------------------------------------------------------
// KONEKSI DATA & LOGIN AMAN
// -------------------------------------------------------------------------
const attachAdminListeners = () => {
  state.unsubs.forEach((f) => { try { f(); } catch { /* ignore */ } });
  state.unsubs = [];

  if (!state.online || !state.db) {
    applyLocalOverrides();
    const raw = loadLocalStoreRaw();
    state.laporan = Array.isArray(raw.liveLaporan) ? raw.liveLaporan : [];
    state.lapak = Array.isArray(raw.liveLapak) ? raw.liveLapak : [];
    state.berita = Array.isArray(raw.liveBerita) ? raw.liveBerita : [];
    state.darurat = Array.isArray(raw.liveDarurat) ? raw.liveDarurat : [];
    renderAll();
    return;
  }

  state.unsubs.push(
    attachPengaturanListener(state.db, () => renderAll(), (e) => toast(`Pengaturan: ${e.code || e.message}`, "error"))
  );
  ["laporan", "lapak", "berita", "darurat"].forEach((key) => {
    state.unsubs.push(
      onSnapshot(collection(state.db, FIRESTORE_COLLECTIONS[key]), (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
        rows.sort((a, b) => ((b.createdAt || b.tanggal || 0) - (a.createdAt || a.tanggal || 0)));
        state[key] = rows;
        renderAll();
      }, (e) => toast(`Gagal memuat ${key}: ${e.code || e.message}`, "error"))
    );
  });
};

const showDashboard = (emailLabel) => {
  document.getElementById("adminLoginScreen")?.classList.add("hidden");
  document.getElementById("adminAppScreen")?.classList.remove("hidden");
  document.getElementById("adminUserEmail").textContent = emailLabel;
  document.getElementById("adminStatusBadge").textContent = state.online
    ? (isCloudinaryConfigured() ? "Online • Cloudinary Aktif" : "Online • Firestore")
    : "Mode Demo Lokal (Offline)";
  attachAdminListeners();
  switchTab("ringkasan");
};

const initAdmin = () => {
  // Tandai modul siap agar penjaga non-module di admin.html mengetahui JS berhasil jalan
  window.__siduruAdminReady = true;
  applyLocalOverrides();
  applyAdminLogos();

  const note = document.getElementById("loginModeNote");
  const demoBtn = document.getElementById("btnDemoLogin");
  const errEl = document.getElementById("loginError");
  const fbOk = isFirebaseConfigured();

  // Pasang event listener login & UI PALING AWAL agar tidak pernah terhalang error init Firebase
  document.getElementById("btnTogglePass")?.addEventListener("click", () => {
    const inp = document.getElementById("loginPassword");
    if (inp) inp.type = inp.type === "password" ? "text" : "password";
  });

  document.getElementById("formAdminLogin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail")?.value.trim() || "";
    const passEl = document.getElementById("loginPassword");
    const pass = passEl?.value || "";
    if (errEl) errEl.classList.add("hidden");

    if (!fbOk) {
      state.online = false;
      showDashboard(email || "admin-lokal@demo");
      return;
    }

    if (state.firebaseInitError || !state.auth) {
      if (errEl) {
        errEl.textContent = state.firebaseInitError || "Koneksi Firebase Auth belum siap. Muat ulang halaman.";
        errEl.classList.remove("hidden");
      }
      return;
    }

    if (!email || !pass) {
      if (errEl) {
        errEl.textContent = "Masukkan email dan kata sandi admin.";
        errEl.classList.remove("hidden");
      }
      return;
    }

    const btn = document.getElementById("btnSubmitLogin");
    const prevBtn = btn ? btn.innerHTML : "";
    try {
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Memeriksa akun...';
      }
      await signInWithEmailAndPassword(state.auth, email, pass);
      if (passEl) passEl.value = "";
    } catch (err) {
      if (passEl) passEl.value = "";
      if (errEl) {
        errEl.textContent = mapAuthErrorMessage(err);
        errEl.classList.remove("hidden");
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = prevBtn;
      }
    }
  });

  const doLogout = async () => {
    state.unsubs.forEach((f) => { try { f(); } catch { /* ignore */ } });
    state.unsubs = [];
    if (state.auth && state.online) {
      try { await signOut(state.auth); } catch { /* ignore */ }
    }
    state.online = false;
    state.user = null;
    document.getElementById("adminAppScreen")?.classList.add("hidden");
    document.getElementById("adminLoginScreen")?.classList.remove("hidden");
  };
  document.getElementById("btnLogoutDesktop")?.addEventListener("click", doLogout);
  document.getElementById("btnLogoutMobile")?.addEventListener("click", doLogout);

  // Inisialisasi Firebase secara aman dengan try/catch
  if (!fbOk) {
    if (note) {
      note.className = "rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900";
      note.innerHTML = "<strong>Mode Demo Lokal:</strong> Tempelkan kunci asli di <code>js/firebase-config.js</code> untuk mengaktifkan login Firebase &amp; sinkronisasi online.";
    }
    demoBtn?.classList.remove("hidden");
    demoBtn?.addEventListener("click", () => { state.online = false; showDashboard("admin-lokal@demo"); });
  } else {
    try {
      const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
      state.auth = getAuth(app);
      state.db = getFirestore(app);
      state.firebaseInitError = "";

      if (note) {
        note.className = "rounded-2xl bg-sky-50 border border-sky-200 p-3 text-[11px] text-sky-900";
        note.innerHTML = "Masuk menggunakan akun <strong>Email &amp; Kata Sandi Admin</strong> yang terdaftar di Firebase Authentication." + (isCloudinaryConfigured() ? " Upload foto menggunakan <strong>Cloudinary CDN</strong>." : "");
      }

      onAuthStateChanged(state.auth, async (u) => {
        if (u && !u.isAnonymous) {
          if (!isEmailAllowed(u.email)) {
            await signOut(state.auth);
            if (errEl) {
              errEl.textContent = "Email ini tidak terdaftar dalam daftar admin resmi (ADMIN_CONFIG.allowedEmails).";
              errEl.classList.remove("hidden");
            }
            return;
          }
          state.user = u;
          state.online = true;
          showDashboard(u.email || u.uid);
        } else {
          document.getElementById("adminLoginScreen")?.classList.remove("hidden");
          document.getElementById("adminAppScreen")?.classList.add("hidden");
        }
      });
    } catch (err) {
      console.error("SIDURU Admin init Firebase gagal:", err);
      state.firebaseInitError = `Gagal menginisialisasi Firebase: ${err?.code || err?.message || "cek js/firebase-config.js"}`;
      if (note) {
        note.className = "rounded-2xl bg-red-50 border border-red-200 p-3 text-[11px] text-red-800 font-semibold";
        note.textContent = state.firebaseInitError;
      }
      if (errEl) {
        errEl.textContent = state.firebaseInitError;
        errEl.classList.remove("hidden");
      }
    }
  }

  // Form Statistik Hero
  document.getElementById("formAdminStatistik")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements;
    const data = { penduduk: f.penduduk.value.trim(), kk: f.kk.value.trim(), dusun: f.dusun.value.trim(), rwRt: f.rwRt.value.trim() };
    IDENTITAS_DESA.statistik = { ...data };
    try { await saveSetting("statistik", "customStatistik", { data }, data); toast("Statistik berhasil disimpan."); renderRingkasan(); }
    catch (err) { toast(err.message, "error"); }
  });

  // Form Tujuan Darurat
  document.getElementById("formAdminDaruratTujuan")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements;
    KONTAK_TUJUAN_FORM_DARURAT.waAmbulance = f.waAmbulance.value.trim();
    KONTAK_TUJUAN_FORM_DARURAT.waKoordinatorDamkar = f.waKoordinatorDamkar.value.trim();
    KONTAK_TUJUAN_FORM_DARURAT.telDamkarResmi = f.telDamkarResmi.value.trim();
    try {
      await saveSetting("darurat_kontak", "customDaruratTujuan", { pos: DATA_DARURAT, tujuanForm: KONTAK_TUJUAN_FORM_DARURAT }, KONTAK_TUJUAN_FORM_DARURAT);
      toast("Nomor tujuan formulir darurat disimpan.");
    } catch (err) { toast(err.message, "error"); }
  });

  // Form Identitas & Kontak Kantor Desa
  document.getElementById("formAdminIdentitas")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements;
    const data = {
      ...IDENTITAS_DESA,
      namaDesa: f.namaDesa.value.trim(),
      namaPemdes: f.namaPemdes.value.trim(),
      emailResmi: f.emailResmi.value.trim(),
      teleponResmi: f.teleponResmi.value.trim(),
      alamatLengkap: f.alamatLengkap.value.trim(),
      alamatSingkat: f.alamatSingkat.value.trim(),
      googleMapsUrl: f.googleMapsUrl.value.trim(),
      jamLayananTopbar: f.jamLayananTopbar.value.trim(),
      jamLayananDetail: f.jamLayananDetail.value.trim()
    };
    Object.assign(IDENTITAS_DESA, data);
    try { await saveSetting("identitas", "customIdentitas", { data }, data); toast("Identitas & kontak kantor desa disimpan."); }
    catch (err) { toast(err.message, "error"); }
  });

  document.getElementById("adminModal")?.addEventListener("click", (e) => { if (e.target.id === "adminModal") closeModal(); });
};

// -------------------------------------------------------------------------
// API PUBLIK window.siduruAdmin
// -------------------------------------------------------------------------
window.siduruAdmin = {
  switchTab,
  closeModal,
  renderLaporan,
  renderKeuangan,

  removeModalPhoto(i) { state.modalPhotos.splice(i, 1); renderModalMultiPhotoGrid(); },

  async deleteCollectionDoc(key, id) {
    if (!confirm("Yakin menghapus data ini secara permanen?")) return;
    try {
      if (state.online && state.db) await deleteDoc(doc(state.db, FIRESTORE_COLLECTIONS[key], id));
      else {
        state[key] = state[key].filter((x) => x.id !== id);
        mergeLocalStore({ [`live${key[0].toUpperCase()}${key.slice(1)}`]: state[key] });
        renderAll();
      }
      toast("Data berhasil dihapus.");
    } catch (err) { toast(err.message, "error"); }
  },

  async saveLaporanUpdate(id) {
    const status = document.getElementById(`st-lap-${id}`)?.value || "Menunggu Verifikasi";
    const tanggapanAdmin = document.getElementById(`tg-lap-${id}`)?.value.trim() || "";
    try {
      if (state.online && state.db) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.laporan, id), { status, tanggapanAdmin });
      else {
        const t = state.laporan.find((x) => x.id === id);
        if (t) { t.status = status; t.tanggapanAdmin = tanggapanAdmin; }
        mergeLocalStore({ liveLaporan: state.laporan });
        renderAll();
      }
      toast("Status & tanggapan laporan diperbarui.");
    } catch (err) { toast(err.message, "error"); }
  },

  async saveDaruratLog(id) {
    const status = document.getElementById(`st-dar-${id}`)?.value || "Menunggu Respon";
    const catatanAdmin = document.getElementById(`cat-dar-${id}`)?.value.trim() || "";
    try {
      if (state.online && state.db) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.darurat, id), { status, catatanAdmin });
      else {
        const t = state.darurat.find((x) => x.id === id);
        if (t) { t.status = status; t.catatanAdmin = catatanAdmin; }
        mergeLocalStore({ liveDarurat: state.darurat });
        renderAll();
      }
      toast("Log darurat diperbarui.");
    } catch (err) { toast(err.message, "error"); }
  },

  async toggleVerifyLapak(id, verified) {
    try {
      if (state.online && state.db) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, id), { verified });
      else {
        const t = state.lapak.find((x) => x.id === id);
        if (t) t.verified = verified;
        mergeLocalStore({ liveLapak: state.lapak });
        renderAll();
      }
      toast(verified ? "Lapak diverifikasi." : "Status verifikasi dicabut.");
    } catch (err) { toast(err.message, "error"); }
  },

  openModalEditLapak(id) {
    const u = state.lapak.find((x) => x.id === id);
    if (!u) return;
    state.modalPhotos = [...getItemPhotos(u)];
    openModal("Edit Lapak UMKM", `
      <form id="fEditLapak" class="space-y-3 text-xs">
        <input name="namaUsaha" required value="${escapeHtml(u.namaUsaha)}" placeholder="Nama Usaha" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <div class="grid grid-cols-2 gap-2">
          <input name="pemilik" required value="${escapeHtml(u.pemilik)}" placeholder="Pemilik" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="whatsapp" required value="${escapeHtml(u.whatsapp)}" placeholder="WhatsApp" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input name="jenis" value="${escapeHtml(u.jenis)}" placeholder="Kategori" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="harga" value="${escapeHtml(u.harga || "")}" placeholder="Harga" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <input name="alamat" value="${escapeHtml(u.alamat || "")}" placeholder="Alamat" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <textarea name="deskripsi" rows="3" class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(u.deskripsi || "")}</textarea>
        <div class="flex justify-between"><span class="font-bold">Foto (0–5)</span><span id="admPhotoCnt" class="font-bold text-desa-700"></span></div>
        <input id="admPhotoInput" type="file" accept="image/*" multiple class="block w-full text-xs" />
        <div id="admPhotoGrid" class="grid grid-cols-5 gap-2"></div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-desa-800 text-white font-bold">Simpan Perubahan</button>
      </form>`);
    renderModalMultiPhotoGrid();
    bindModalMultiPhotoInput();
    document.getElementById("fEditLapak").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      try {
        toast("Menyimpan lapak...", "info");
        const fotos = [];
        for (const src of state.modalPhotos.slice(0, MAX_PHOTOS)) fotos.push(await uploadIfDataUrl(src, "lapak"));
        const payload = { namaUsaha: f.namaUsaha.value.trim(), pemilik: f.pemilik.value.trim(), whatsapp: f.whatsapp.value.trim(), jenis: f.jenis.value.trim(), harga: f.harga.value.trim(), alamat: f.alamat.value.trim(), deskripsi: f.deskripsi.value.trim(), fotos, foto: fotos[0] || "" };
        if (state.online && state.db) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.lapak, id), payload);
        else { Object.assign(u, payload); mergeLocalStore({ liveLapak: state.lapak }); renderAll(); }
        closeModal(); toast("Lapak berhasil diperbarui.");
      } catch (err) { toast(err.message, "error"); }
    });
  },

  // BERITA (0–5 FOTO CLOUDINARY)
  openModalBerita(editId = "") {
    const b = editId ? state.berita.find((x) => x.id === editId) : null;
    state.modalPhotos = b ? [...getItemPhotos(b)] : [];
    openModal(b ? "Edit Berita" : "Tulis Berita Baru", `
      <form id="fBerita" class="space-y-3 text-xs">
        <input name="judul" required value="${escapeHtml(b?.judul || "")}" placeholder="Judul Berita / Pengumuman" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <div class="grid grid-cols-2 gap-2">
          <select name="kategori" class="px-3 py-2 rounded-xl bg-slate-50 border font-bold">
            ${["Pengumuman", "Pemerintahan", "Pembangunan", "Kesehatan", "Ekonomi & UMKM"].map((k) => `<option ${b?.kategori === k ? "selected" : ""}>${k}</option>`).join("")}
          </select>
          <input name="penulis" value="${escapeHtml(b?.penulis || "Admin Desa Sukapura")}" placeholder="Penulis" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <textarea name="isi" rows="5" required placeholder="Isi lengkap berita..." class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(b?.isi || "")}</textarea>
        <label class="inline-flex items-center gap-2 font-bold"><input name="pinned" type="checkbox" ${b?.pinned ? "checked" : ""} /> Sematkan sebagai PENTING</label>
        <div class="flex justify-between pt-1"><span class="font-bold">Foto Berita (0–5, otomatis ke Cloudinary)</span><span id="admPhotoCnt" class="font-bold text-sky-700"></span></div>
        <input id="admPhotoInput" type="file" accept="image/*" multiple class="block w-full text-xs" />
        <div id="admPhotoGrid" class="grid grid-cols-5 gap-2"></div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-sky-700 text-white font-bold">Publikasikan Berita</button>
      </form>`);
    renderModalMultiPhotoGrid();
    bindModalMultiPhotoInput();
    document.getElementById("fBerita").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      try {
        toast("Mengunggah & menyimpan berita...", "info");
        const fotos = [];
        for (const src of state.modalPhotos.slice(0, MAX_PHOTOS)) fotos.push(await uploadIfDataUrl(src, "berita"));
        const payload = { judul: f.judul.value.trim(), kategori: f.kategori.value, penulis: f.penulis.value.trim() || "Admin Desa Sukapura", isi: f.isi.value.trim(), pinned: f.pinned.checked, fotos, foto: fotos[0] || "", tanggal: b?.tanggal || Date.now() };
        if (state.online && state.db) {
          if (b) await updateDoc(doc(state.db, FIRESTORE_COLLECTIONS.berita, b.id), payload);
          else await addDoc(collection(state.db, FIRESTORE_COLLECTIONS.berita), payload);
        } else {
          if (b) Object.assign(b, payload);
          else state.berita.unshift({ id: "loc-b-" + Date.now(), ...payload });
          mergeLocalStore({ liveBerita: state.berita });
          renderAll();
        }
        closeModal(); toast("Berita berhasil dipublikasikan.");
      } catch (err) { toast(err.message, "error"); }
    });
  },

  // BILLBOARD (POIN F)
  openModalBillboard(idx = -1) {
    const b = idx >= 0 ? DATA_BILLBOARD[idx] : null;
    state.modalSinglePhoto = b?.foto || "";
    openModal(b ? "Edit Billboard" : "Tambah Billboard Beranda", `
      <form id="fBB" class="space-y-3 text-xs">
        <input name="judul" required value="${escapeHtml(b?.judul || "")}" placeholder="Judul Utama Spanduk" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <div class="grid grid-cols-2 gap-2">
          <input name="badge" value="${escapeHtml(b?.badge || "INFORMASI UTAMA")}" placeholder="Label Atas" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="urutan" type="number" value="${escapeHtml(b?.urutan || DATA_BILLBOARD.length + 1)}" placeholder="Urutan" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <textarea name="ringkasan" rows="4" placeholder="Ringkasan artikel di samping foto..." class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(b?.ringkasan || "")}</textarea>
        <div class="grid grid-cols-2 gap-2">
          <input name="tombolLabel" value="${escapeHtml(b?.tombolLabel || "")}" placeholder="Teks Tombol (opsional)" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="tombolUrl" value="${escapeHtml(b?.tombolUrl || "#layanan")}" placeholder="#layanan atau https://..." class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <label class="inline-flex items-center gap-2 font-bold"><input name="aktif" type="checkbox" ${b?.aktif !== false ? "checked" : ""} /> Tampilkan di Beranda</label>
        <div class="space-y-1.5">
          <label class="font-bold block">Foto Billboard (Cloudinary)</label>
          <input id="admSinglePhotoInput" type="file" accept="image/*" class="block w-full text-xs" />
          <img id="admSinglePhotoPreview" src="${escapeHtml(resolveAssetSrc(state.modalSinglePhoto))}" class="${state.modalSinglePhoto ? "" : "hidden"} w-full max-h-40 object-cover rounded-xl border" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-padi-500 text-desa-950 font-black">Simpan Billboard</button>
      </form>`);
    bindModalSinglePhotoInput();
    document.getElementById("fBB").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      try {
        const foto = await uploadIfDataUrl(state.modalSinglePhoto, "billboard");
        const obj = { id: b?.id || "bb-" + Date.now(), judul: f.judul.value.trim(), badge: f.badge.value.trim(), urutan: Number(f.urutan.value) || 1, ringkasan: f.ringkasan.value.trim(), tombolLabel: f.tombolLabel.value.trim(), tombolUrl: f.tombolUrl.value.trim(), aktif: f.aktif.checked, foto };
        if (idx >= 0) DATA_BILLBOARD[idx] = obj; else DATA_BILLBOARD.push(obj);
        await saveSetting("billboard", "customBillboard", { data: DATA_BILLBOARD }, DATA_BILLBOARD);
        closeModal(); renderBeritaAndBillboard(); toast("Billboard disimpan.");
      } catch (err) { toast(err.message, "error"); }
    });
  },
  async toggleBillboard(i) {
    DATA_BILLBOARD[i].aktif = DATA_BILLBOARD[i].aktif === false;
    await saveSetting("billboard", "customBillboard", { data: DATA_BILLBOARD }, DATA_BILLBOARD);
    renderBeritaAndBillboard();
  },
  async deleteBillboard(i) {
    if (!confirm("Hapus billboard ini?")) return;
    DATA_BILLBOARD.splice(i, 1);
    await saveSetting("billboard", "customBillboard", { data: DATA_BILLBOARD }, DATA_BILLBOARD);
    renderBeritaAndBillboard();
  },

  // POS DARURAT
  openModalDaruratPos(idx = -1) {
    const d = idx >= 0 ? DATA_DARURAT[idx] : null;
    openModal(d ? "Edit Pos Darurat" : "Tambah Pos Darurat", `
      <form id="fPos" class="space-y-3 text-xs">
        <input name="nama" required value="${escapeHtml(d?.nama || "")}" placeholder="Nama Pos / Instansi" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <div class="grid grid-cols-2 gap-2">
          <input name="badge" value="${escapeHtml(d?.badge || "SIAGA 24 JAM")}" placeholder="Badge" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="pj" value="${escapeHtml(d?.pj || "")}" placeholder="Penanggung Jawab" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input name="nomor" required value="${escapeHtml(d?.nomor || "")}" placeholder="Nomor (tanpa spasi)" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="tampilNomor" value="${escapeHtml(d?.tampilNomor || "")}" placeholder="Teks Tampil" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <input name="altTel" value="${escapeHtml(d?.altTel || "")}" placeholder="Nomor Darurat Pendek (mis. 113)" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <textarea name="deskripsi" rows="2" placeholder="Deskripsi" class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(d?.deskripsi || "")}</textarea>
        <label class="inline-flex items-center gap-2 font-bold"><input name="isWA" type="checkbox" ${d?.isWA ? "checked" : ""} /> Aktifkan tombol WhatsApp</label>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-red-600 text-white font-bold">Simpan Pos Darurat</button>
      </form>`);
    document.getElementById("fPos").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      const obj = { id: d?.id || "d-" + Date.now(), nama: f.nama.value.trim(), badge: f.badge.value.trim(), pj: f.pj.value.trim(), nomor: f.nomor.value.trim(), tampilNomor: f.tampilNomor.value.trim() || f.nomor.value.trim(), altTel: f.altTel.value.trim(), deskripsi: f.deskripsi.value.trim(), isWA: f.isWA.checked, icon: d?.icon || "fa-phone-volume", warna: d?.warna || "border-red-400 bg-white", btnWarna: d?.btnWarna || "bg-red-600 hover:bg-red-700" };
      if (idx >= 0) DATA_DARURAT[idx] = obj; else DATA_DARURAT.push(obj);
      await saveSetting("darurat_kontak", "customDaruratPos", { pos: DATA_DARURAT, tujuanForm: KONTAK_TUJUAN_FORM_DARURAT }, DATA_DARURAT);
      closeModal(); renderDarurat(); toast("Pos darurat disimpan.");
    });
  },
  async deleteDaruratPos(i) {
    if (!confirm("Hapus kartu pos darurat ini?")) return;
    DATA_DARURAT.splice(i, 1);
    await saveSetting("darurat_kontak", "customDaruratPos", { pos: DATA_DARURAT, tujuanForm: KONTAK_TUJUAN_FORM_DARURAT }, DATA_DARURAT);
    renderDarurat();
  },

  // LAYANAN, SYARAT & ALUR
  openModalLayanan(idx = -1) {
    const l = idx >= 0 ? DATA_LAYANAN[idx] : null;
    openModal(l ? "Edit Layanan" : "Tambah Layanan Baru", `
      <form id="fLay" class="space-y-3 text-xs">
        <input name="judul" required value="${escapeHtml(l?.judul || "")}" placeholder="Nama Layanan" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <input name="sub" value="${escapeHtml(l?.sub || "")}" placeholder="Deskripsi singkat" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <div class="grid grid-cols-2 gap-2">
          <input name="estimasi" value="${escapeHtml(l?.estimasi || "1 Hari Kerja")}" placeholder="Estimasi" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="biaya" value="${escapeHtml(l?.biaya || "GRATIS (Rp 0)")}" placeholder="Biaya" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input name="petugas" value="${escapeHtml(l?.petugas || "")}" placeholder="Nama Petugas" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="wa" value="${escapeHtml(l?.wa || "")}" placeholder="WA Petugas" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <div><label class="font-bold">Persyaratan (1 baris = 1 syarat)</label><textarea name="syarat" rows="4" class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml((l?.syarat || []).join("\n"))}</textarea></div>
        <div><label class="font-bold">Alur Tahapan (1 baris = 1 langkah)</label><textarea name="alur" rows="4" class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml((l?.alur || []).join("\n"))}</textarea></div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-indigo-700 text-white font-bold">Simpan Layanan</button>
      </form>`);
    document.getElementById("fLay").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      const lines = (v) => v.split("\n").map((s) => s.trim()).filter(Boolean);
      const obj = { id: l?.id || "lay-" + Date.now(), icon: l?.icon || "fa-file-lines", judul: f.judul.value.trim(), sub: f.sub.value.trim(), estimasi: f.estimasi.value.trim(), biaya: f.biaya.value.trim(), petugas: f.petugas.value.trim(), wa: f.wa.value.trim(), syarat: lines(f.syarat.value), alur: lines(f.alur.value) };
      if (idx >= 0) DATA_LAYANAN[idx] = obj; else DATA_LAYANAN.push(obj);
      await saveSetting("layanan", "customLayanan", { data: DATA_LAYANAN }, DATA_LAYANAN);
      closeModal(); renderLayananTab(); toast("Layanan disimpan.");
    });
  },
  async deleteLayanan(i) {
    if (!confirm("Hapus layanan ini?")) return;
    DATA_LAYANAN.splice(i, 1);
    await saveSetting("layanan", "customLayanan", { data: DATA_LAYANAN }, DATA_LAYANAN);
    renderLayananTab();
  },

  // PELAYANAN ONLINE (POIN A)
  openModalLayananOnline(idx = -1) {
    const x = idx >= 0 ? DATA_LAYANAN_ONLINE[idx] : null;
    openModal(x ? "Edit Tautan Online" : "Tambah Tautan Online", `
      <form id="fOL" class="space-y-3 text-xs">
        <input name="nama" required value="${escapeHtml(x?.nama || "")}" placeholder="Nama Layanan" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <input name="url" required value="${escapeHtml(x?.url || "https://")}" placeholder="https://..." class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <div class="grid grid-cols-2 gap-2">
          <input name="instansi" value="${escapeHtml(x?.instansi || "")}" placeholder="Instansi" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="kategori" value="${escapeHtml(x?.kategori || "Layanan")}" placeholder="Kategori" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <textarea name="deskripsi" rows="2" placeholder="Deskripsi singkat" class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(x?.deskripsi || "")}</textarea>
        <label class="inline-flex items-center gap-2 font-bold"><input name="eksternal" type="checkbox" ${x?.eksternal ? "checked" : ""} /> Tandai sebagai Situs Eksternal</label>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-teal-700 text-white font-bold">Simpan Tautan</button>
      </form>`);
    document.getElementById("fOL").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      const obj = { id: x?.id || "ol-" + Date.now(), nama: f.nama.value.trim(), url: f.url.value.trim(), instansi: f.instansi.value.trim(), kategori: f.kategori.value.trim(), deskripsi: f.deskripsi.value.trim(), eksternal: f.eksternal.checked, icon: x?.icon || "fa-globe", warna: x?.warna || "from-teal-600 to-emerald-700" };
      if (idx >= 0) DATA_LAYANAN_ONLINE[idx] = obj; else DATA_LAYANAN_ONLINE.push(obj);
      await saveSetting("layanan_online", "customLayananOnline", { data: DATA_LAYANAN_ONLINE }, DATA_LAYANAN_ONLINE);
      closeModal(); renderLayananTab(); toast("Tautan online disimpan.");
    });
  },
  async deleteLayananOnline(i) {
    if (!confirm("Hapus tautan online ini?")) return;
    DATA_LAYANAN_ONLINE.splice(i, 1);
    await saveSetting("layanan_online", "customLayananOnline", { data: DATA_LAYANAN_ONLINE }, DATA_LAYANAN_ONLINE);
    renderLayananTab();
  },

  // UNDUH FORMULIR (POIN B — LINK ATAU UPLOAD CLOUDINARY)
  openModalFormulir(idx = -1) {
    const f0 = idx >= 0 ? DATA_FORMULIR[idx] : null;
    state.modalUploadFile = null;
    openModal(f0 ? "Edit Formulir" : "Tambah Formulir Kependudukan", `
      <form id="fFrm" class="space-y-3 text-xs">
        <input name="judul" required value="${escapeHtml(f0?.judul || "")}" placeholder="Nama Formulir (mis. Formulir F-1.01 Biodata KK)" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <div class="grid grid-cols-3 gap-2">
          <input name="kode" value="${escapeHtml(f0?.kode || "")}" placeholder="Kode" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="kategori" value="${escapeHtml(f0?.kategori || "Kependudukan")}" placeholder="Kategori" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <select name="format" class="px-3 py-2 rounded-xl bg-slate-50 border font-bold">
            ${["PDF", "DOCX", "DOC", "PORTAL"].map((fmt) => `<option ${String(f0?.format || "PDF").toUpperCase() === fmt ? "selected" : ""}>${fmt}</option>`).join("")}
          </select>
        </div>
        <textarea name="keterangan" rows="2" placeholder="Keterangan kegunaan formulir" class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(f0?.keterangan || "")}</textarea>
        <div class="p-3 rounded-2xl bg-slate-50 border space-y-2">
          <p class="font-bold text-slate-700">Cara 1: Tempel Link Unduhan Langsung (Rekomendasi)</p>
          <input name="url" value="${escapeHtml(f0?.url || "")}" placeholder="https://drive.google.com/... atau ./formulir/f101.pdf" class="w-full px-3 py-2 rounded-xl bg-white border" />
          <p class="font-bold text-slate-700 pt-1">Cara 2: Atau Unggah File PDF/DOC/DOCX (Cloudinary)</p>
          <input id="admRawFile" type="file" accept=".pdf,.doc,.docx,application/pdf" class="block w-full text-xs" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-desa-800 text-white font-bold">Simpan Formulir</button>
      </form>`);
    document.getElementById("admRawFile")?.addEventListener("change", (e) => { state.modalUploadFile = e.target.files?.[0] || null; });
    document.getElementById("fFrm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      let url = f.url.value.trim();
      let ukuran = f0?.ukuran || "";
      let format = f.format.value;
      try {
        if (state.modalUploadFile) {
          toast("Mengunggah berkas formulir...", "info");
          const up = await uploadFileToCloudinary(state.modalUploadFile, "formulir");
          url = up.url;
          format = up.format || format;
          ukuran = `${Math.max(1, Math.round(up.bytes / 1024))} KB`;
        }
        if (!url) { toast("Isi link unduhan atau pilih berkas PDF/DOCX.", "error"); return; }
        const obj = { id: f0?.id || "frm-" + Date.now(), judul: f.judul.value.trim(), kode: f.kode.value.trim(), kategori: f.kategori.value.trim() || "Kependudukan", format, ukuran, keterangan: f.keterangan.value.trim(), url };
        if (idx >= 0) DATA_FORMULIR[idx] = obj; else DATA_FORMULIR.push(obj);
        await saveSetting("formulir", "customFormulir", { data: DATA_FORMULIR }, DATA_FORMULIR);
        closeModal(); renderLayananTab(); toast("Formulir disimpan.");
      } catch (err) { toast(err.message, "error"); }
    });
  },
  async deleteFormulir(i) {
    if (!confirm("Hapus formulir ini?")) return;
    DATA_FORMULIR.splice(i, 1);
    await saveSetting("formulir", "customFormulir", { data: DATA_FORMULIR }, DATA_FORMULIR);
    renderLayananTab();
  },

  // KEPEGAWAIAN / STRUKTUR (CLOUDINARY)
  openModalStruktur(idx = -1) {
    const m = idx >= 0 ? DATA_STRUKTUR[idx] : null;
    state.modalSinglePhoto = m?.foto || "";
    openModal(m ? "Edit Pegawai" : "Tambah Pegawai / Kader", `
      <form id="fStr" class="space-y-3 text-xs">
        <input name="nama" required value="${escapeHtml(m?.nama || "")}" placeholder="Nama Lengkap" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <input name="jabatan" required value="${escapeHtml(m?.jabatan || "")}" placeholder="Jabatan" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <div class="grid grid-cols-2 gap-2">
          <select name="kategori" class="px-3 py-2 rounded-xl bg-slate-50 border font-bold">
            ${["Pimpinan & Perangkat", "BPD & Lembaga", "Kadus & RT/RW", "Kader Posyandu"].map((k) => `<option ${m?.kategori === k ? "selected" : ""}>${k}</option>`).join("")}
          </select>
          <select name="baganSlot" class="px-3 py-2 rounded-xl bg-slate-50 border">
            <option value="">Tidak di Bagan Pimpinan</option>
            ${["kades", "sekdes", "staf1", "staf2", "staf3", "staf4"].map((sl) => `<option value="${sl}" ${m?.baganSlot === sl ? "selected" : ""}>Slot Bagan: ${sl}</option>`).join("")}
          </select>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input name="wilayah" value="${escapeHtml(m?.wilayah || "")}" placeholder="Wilayah" class="px-3 py-2 rounded-xl bg-slate-50 border" />
          <input name="wa" value="${escapeHtml(m?.wa || "")}" placeholder="Nomor WhatsApp" class="px-3 py-2 rounded-xl bg-slate-50 border" />
        </div>
        <textarea name="tugas" rows="2" placeholder="Uraian tugas pokok" class="w-full px-3 py-2 rounded-xl bg-slate-50 border">${escapeHtml(m?.tugas || "")}</textarea>
        <div class="space-y-1.5">
          <label class="font-bold block">Foto Pegawai (Cloudinary)</label>
          <input id="admSinglePhotoInput" type="file" accept="image/*" class="block w-full text-xs" />
          <img id="admSinglePhotoPreview" src="${escapeHtml(resolveAssetSrc(state.modalSinglePhoto))}" class="${state.modalSinglePhoto ? "" : "hidden"} w-20 h-20 foto-pegawai-cover rounded-xl border" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-desa-800 text-white font-bold">Simpan Data Pegawai</button>
      </form>`);
    bindModalSinglePhotoInput();
    document.getElementById("fStr").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      try {
        toast("Menyimpan pegawai...", "info");
        const foto = await uploadIfDataUrl(state.modalSinglePhoto, "struktur");
        const obj = { id: m?.id || "s-" + Date.now(), nama: f.nama.value.trim(), jabatan: f.jabatan.value.trim(), kategori: f.kategori.value, baganSlot: f.baganSlot.value || undefined, wilayah: f.wilayah.value.trim(), wa: f.wa.value.trim(), tugas: f.tugas.value.trim(), foto, color: m?.color || ["#064e3b", "#047857"] };
        if (!obj.baganSlot) delete obj.baganSlot;
        if (idx >= 0) DATA_STRUKTUR[idx] = obj; else DATA_STRUKTUR.push(obj);
        await saveSetting("struktur", "customStruktur", { data: DATA_STRUKTUR }, DATA_STRUKTUR);
        closeModal(); renderStruktur(); toast("Data pegawai disimpan.");
      } catch (err) { toast(err.message, "error"); }
    });
  },
  async deleteStruktur(i) {
    if (!confirm("Hapus pegawai ini?")) return;
    DATA_STRUKTUR.splice(i, 1);
    await saveSetting("struktur", "customStruktur", { data: DATA_STRUKTUR }, DATA_STRUKTUR);
    renderStruktur();
  },

  // APBDES
  async addTahunKeuangan() {
    const y = (prompt("Masukkan tahun anggaran baru (mis. 2027):") || "").trim();
    if (!/^\d{4}$/.test(y)) return;
    if (!DATA_KEUANGAN[y]) DATA_KEUANGAN[y] = [];
    await saveSetting("keuangan", "customKeuangan", { data: DATA_KEUANGAN }, DATA_KEUANGAN);
    renderKeuangan();
    document.getElementById("adminTahunKeuangan").value = y;
    renderKeuangan();
  },
  openModalKeuangan(idx = -1) {
    const year = document.getElementById("adminTahunKeuangan")?.value;
    if (!year) return toast("Pilih atau buat tahun anggaran terlebih dahulu.", "error");
    const it = idx >= 0 ? DATA_KEUANGAN[year][idx] : null;
    openModal(it ? `Edit Rekening TA ${year}` : `Tambah Rekening TA ${year}`, `
      <form id="fKeu" class="space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <input name="kode" required value="${escapeHtml(it?.kode || "5.2.1")}" placeholder="Kode Rek" class="px-3 py-2 rounded-xl bg-slate-50 border font-mono font-bold" />
          <select name="tipe" class="px-3 py-2 rounded-xl bg-slate-50 border font-bold">
            <option ${it?.tipe === "Pendapatan" ? "selected" : ""}>Pendapatan</option>
            <option ${it?.tipe !== "Pendapatan" ? "selected" : ""}>Belanja</option>
          </select>
        </div>
        <input name="bidang" required value="${escapeHtml(it?.bidang || "")}" placeholder="Bidang (mis. Pembangunan Desa)" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <input name="uraian" required value="${escapeHtml(it?.uraian || "")}" placeholder="Uraian rekening" class="w-full px-3 py-2 rounded-xl bg-slate-50 border" />
        <div class="grid grid-cols-2 gap-2">
          <input name="pagu" type="number" required value="${escapeHtml(it?.pagu ?? 0)}" placeholder="Pagu (Rp)" class="px-3 py-2 rounded-xl bg-slate-50 border font-mono" />
          <input name="realisasi" type="number" required value="${escapeHtml(it?.realisasi ?? 0)}" placeholder="Realisasi (Rp)" class="px-3 py-2 rounded-xl bg-slate-50 border font-mono" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-amber-600 text-white font-bold">Simpan Baris APBDes</button>
      </form>`);
    document.getElementById("fKeu").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      const obj = { kode: f.kode.value.trim(), tipe: f.tipe.value, bidang: f.bidang.value.trim(), uraian: f.uraian.value.trim(), pagu: Number(f.pagu.value) || 0, realisasi: Number(f.realisasi.value) || 0 };
      if (idx >= 0) DATA_KEUANGAN[year][idx] = obj; else DATA_KEUANGAN[year].push(obj);
      await saveSetting("keuangan", "customKeuangan", { data: DATA_KEUANGAN }, DATA_KEUANGAN);
      closeModal(); renderKeuangan(); toast("Baris APBDes disimpan.");
    });
  },
  async deleteKeuanganItem(idx) {
    const year = document.getElementById("adminTahunKeuangan")?.value;
    if (!year || !confirm("Hapus baris APBDes ini?")) return;
    DATA_KEUANGAN[year].splice(idx, 1);
    await saveSetting("keuangan", "customKeuangan", { data: DATA_KEUANGAN }, DATA_KEUANGAN);
    renderKeuangan();
  },

  // WA ADMIN LAPORAN (POIN E)
  openModalWaAdmin(idx = -1) {
    const list = getWaAdminList();
    const a = idx >= 0 ? list[idx] : null;
    openModal(a ? "Edit Nomor WA Admin" : "Tambah Nomor WA Admin", `
      <form id="fWaAdm" class="space-y-3 text-xs">
        <input name="label" required value="${escapeHtml(a?.label || "")}" placeholder="Nama / Jabatan Admin" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-bold" />
        <input name="nomor" required value="${escapeHtml(a?.nomor || "")}" placeholder="0858xxxxxxxx" class="w-full px-3 py-2 rounded-xl bg-slate-50 border font-mono" />
        <label class="inline-flex items-center gap-2 font-bold"><input name="utama" type="checkbox" ${a?.utama || !list.length ? "checked" : ""} /> Jadikan nomor WA utama</label>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Simpan Nomor WA Admin</button>
      </form>`);
    document.getElementById("fWaAdm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      const next = [...list];
      const obj = { id: a?.id || "wa-" + Date.now(), label: f.label.value.trim(), nomor: f.nomor.value.trim(), utama: f.utama.checked };
      if (obj.utama) next.forEach((x) => { x.utama = false; });
      if (idx >= 0) next[idx] = obj; else next.push(obj);
      if (!next.some((x) => x.utama) && next.length) next[0].utama = true;
      await saveSetting("wa_admin_laporan", "customWaAdminLaporan", { data: next }, next);
      closeModal(); renderWaAdminLaporan(); toast("Nomor WA Admin disimpan.");
    });
  },
  async setPrimaryWaAdmin(idx) {
    const next = getWaAdminList().map((x, i) => ({ ...x, utama: i === idx }));
    await saveSetting("wa_admin_laporan", "customWaAdminLaporan", { data: next }, next);
    renderWaAdminLaporan();
  },
  async deleteWaAdmin(idx) {
    const next = getWaAdminList();
    if (next.length <= 1) return toast("Minimal 1 nomor WA admin harus aktif.", "error");
    if (!confirm("Hapus nomor WA admin ini?")) return;
    next.splice(idx, 1);
    if (!next.some((x) => x.utama)) next[0].utama = true;
    await saveSetting("wa_admin_laporan", "customWaAdminLaporan", { data: next }, next);
    renderWaAdminLaporan();
  },

  // EKSPOR CSV (DENGAN BOM UTF-8)
  exportLaporanCSV() {
    const lines = [["ID", "Tanggal", "Pelapor", "Kategori", "Lokasi", "Status", "Dukungan", "Jumlah Foto", "Keterangan", "Tanggapan"].map(csvCell).join(",")];
    state.laporan.forEach((l) => lines.push([l.id, formatTgl(l.createdAt), l.pelapor, l.kategori, l.alamat, l.status, l.dukungan || 0, getItemPhotos(l).length, l.keterangan, l.tanggapanAdmin || ""].map(csvCell).join(",")));
    downloadFile("SIDURU-Laporan-Warga.csv", lines.join("\n"), "text/csv;charset=utf-8;");
    toast("CSV Laporan Warga diunduh.");
  },
  exportLapakCSV() {
    const lines = [["ID", "Usaha", "Pemilik", "Jenis", "WhatsApp", "Harga", "Alamat", "Terverifikasi"].map(csvCell).join(",")];
    state.lapak.forEach((u) => lines.push([u.id, u.namaUsaha, u.pemilik, u.jenis, u.whatsapp, u.harga || "", u.alamat, u.verified ? "Ya" : "Tidak"].map(csvCell).join(",")));
    downloadFile("SIDURU-Lapak-UMKM.csv", lines.join("\n"), "text/csv;charset=utf-8;");
    toast("CSV Lapak UMKM diunduh.");
  },
  exportKeuanganCSV() {
    const year = document.getElementById("adminTahunKeuangan")?.value;
    const items = year ? DATA_KEUANGAN[year] || [] : [];
    const lines = [["Tahun", "Kode", "Jenis", "Bidang", "Uraian", "Pagu", "Realisasi"].map(csvCell).join(",")];
    items.forEach((it) => lines.push([year, it.kode, it.tipe, it.bidang, it.uraian, it.pagu, it.realisasi].map(csvCell).join(",")));
    downloadFile(`SIDURU-APBDes-${year}.csv`, lines.join("\n"), "text/csv;charset=utf-8;");
    toast(`CSV APBDes ${year} diunduh.`);
  }
};

if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", initAdmin);
else initAdmin();