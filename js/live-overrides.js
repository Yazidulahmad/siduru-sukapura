/**
 * =========================================================================
 * BERKAS: js/live-overrides.js
 * FUNGSI: Menyinkronkan perubahan Data Keuangan (APBDes), Statistik Hero,
 *         dan Struktur Organisasi (+ foto pegawai terpisah) dari Panel Admin
 *         (admin.html) ke website publik (index.html) secara otomatis.
 * =========================================================================
 */

import { IDENTITAS_DESA, DATA_KEUANGAN, DATA_STRUKTUR } from "./data.js";
import {
  FIREBASE_CONFIG,
  FIRESTORE_COLLECTIONS,
  isFirebaseConfigured
} from "./firebase-config.js";
import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";

// Simpan salinan data bawaan dari js/data.js agar bisa di-reset kapan saja
const cloneObj = (obj) => JSON.parse(JSON.stringify(obj));
const DEFAULT_STATISTIK = cloneObj(IDENTITAS_DESA.statistik || {});
const DEFAULT_KEUANGAN = cloneObj(DATA_KEUANGAN || {});
const DEFAULT_STRUKTUR = cloneObj(DATA_STRUKTUR || []);

const VALID_KATEGORI_STRUKTUR = [
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];
const VALID_BAGAN_SLOTS = ["kades", "sekdes", "staf1", "staf2", "staf3", "staf4"];

// Cache foto pegawai dari Firestore (key: "fotoDocId:fotoVer")
const strukturPhotoCache = new Map();
const pendingStrukturPhotos = new Set();
let strukturSyncVersion = 0;

/**
 * Validasi keamanan URL / path foto agar mencegah skema berbahaya.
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
 * Validasi & bersihkan data statistik Hero Beranda.
 */
const sanitizeStatistik = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const pick = (v, fb) => {
    const s = String(v ?? "").trim();
    return s ? s.slice(0, 40) : String(fb || "");
  };
  return {
    penduduk: pick(raw.penduduk, DEFAULT_STATISTIK.penduduk),
    kk: pick(raw.kk, DEFAULT_STATISTIK.kk),
    dusun: pick(raw.dusun, DEFAULT_STATISTIK.dusun),
    rwRt: pick(raw.rwRt, DEFAULT_STATISTIK.rwRt)
  };
};

/**
 * Validasi & bersihkan array struktur organisasi desa.
 */
const sanitizeStrukturList = (raw) => {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const slot = VALID_BAGAN_SLOTS.includes(item.baganSlot) ? item.baganSlot : "";
      const kategori = VALID_KATEGORI_STRUKTUR.includes(item.kategori)
        ? item.kategori
        : "Pimpinan & Perangkat";
      const colors =
        Array.isArray(item.color) && item.color.length >= 2
          ? [String(item.color[0]), String(item.color[1])]
          : ["#064e3b", "#047857"];
      const safeFoto = isSafeImageSrc(item.foto) ? String(item.foto).trim() : "";
      const out = {
        id: String(item.id || `s-live-${idx}`).trim().slice(0, 48),
        nama: String(item.nama || "Tanpa Nama").trim().slice(0, 80),
        jabatan: String(item.jabatan || "-").trim().slice(0, 80),
        kategori,
        wilayah: String(item.wilayah || "").trim().slice(0, 100),
        tugas: String(item.tugas || "").trim().slice(0, 260),
        wa: String(item.wa || "").trim().slice(0, 24),
        foto: safeFoto,
        color: colors
      };
      if (slot) out.baganSlot = slot;
      if (typeof item.fotoDocId === "string" && item.fotoDocId.startsWith("struktur_foto_")) {
        out.fotoDocId = item.fotoDocId.slice(0, 80);
        out.fotoVer = Number(item.fotoVer) || 0;
      }
      return out;
    });
};

/**
 * Validasi & bersihkan struktur data APBDes per tahun.
 */
const sanitizeKeuanganMap = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result = {};
  Object.keys(raw).forEach((tahun) => {
    if (!/^\d{4}$/.test(tahun)) return;
    if (!Array.isArray(raw[tahun])) return;
    result[tahun] = raw[tahun]
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        kode: String(item.kode || "").trim().slice(0, 24),
        tipe: item.tipe === "Pendapatan" ? "Pendapatan" : "Belanja",
        bidang: String(item.bidang || "Lainnya").trim().slice(0, 80),
        uraian: String(item.uraian || "-").trim().slice(0, 200),
        pagu: Math.max(0, Math.round(Number(item.pagu) || 0)),
        realisasi: Math.max(0, Math.round(Number(item.realisasi) || 0))
      }));
  });
  return Object.keys(result).length > 0 ? result : null;
};

/**
 * Terapkan statistik terbaru ke objek IDENTITAS_DESA.statistik (in-place)
 * dan langsung perbarui elemen Hero pada DOM.
 */
const applyStatistikOverride = (customStat) => {
  const effective = sanitizeStatistik(customStat) || cloneObj(DEFAULT_STATISTIK);
  Object.assign(IDENTITAS_DESA.statistik, effective);

  const elPenduduk = document.getElementById("statPenduduk");
  const elKK = document.getElementById("statKK");
  const elWilayah = document.getElementById("statWilayah");
  const elRwRt = document.getElementById("statRwRt");

  if (elPenduduk) elPenduduk.textContent = effective.penduduk;
  if (elKK) elKK.textContent = effective.kk;
  if (elWilayah) elWilayah.textContent = effective.dusun;
  if (elRwRt) elRwRt.textContent = effective.rwRt;
};

/**
 * Perbarui opsi dropdown tahun APBDes & bar realisasi pada Hero Beranda.
 */
const syncKeuanganDOM = () => {
  const years = Object.keys(DATA_KEUANGAN).sort((a, b) => Number(b) - Number(a));
  if (!years.length) return;

  const latestYear = years[0];
  const sel = document.getElementById("selectTahunKeuangan");
  if (sel) {
    const prevValue = sel.value;
    sel.innerHTML = years
      .map((y) => `<option value="${y}">Tahun Anggaran ${y}</option>`)
      .join("");
    sel.value = years.includes(prevValue) ? prevValue : latestYear;
  }

  const items = Array.isArray(DATA_KEUANGAN[latestYear]) ? DATA_KEUANGAN[latestYear] : [];
  const belanjaItems = items.filter((it) => it.tipe === "Belanja");
  const totalPagu = belanjaItems.reduce((acc, it) => acc + (Number(it.pagu) || 0), 0);
  const totalReal = belanjaItems.reduce((acc, it) => acc + (Number(it.realisasi) || 0), 0);
  const pct = totalPagu > 0 ? Math.round((totalReal / totalPagu) * 100) : 0;

  const elBadge = document.getElementById("heroBadgeTahun");
  const elLabel = document.getElementById("heroLabelApbdes");
  const elPersen = document.getElementById("heroPersenApbdes");
  const elBar = document.getElementById("heroBarApbdes");

  if (elBadge) elBadge.textContent = `TH ${latestYear}`;
  if (elLabel) elLabel.textContent = `Realisasi APBDes ${latestYear}`;
  if (elPersen) elPersen.textContent = `${pct}%`;
  if (elBar) elBar.style.width = `${Math.min(100, pct)}%`;

  const pageKeuangan = document.getElementById("page-keuangan");
  if (pageKeuangan && !pageKeuangan.classList.contains("hidden")) {
    try {
      window.siduruApp?.renderKeuangan?.();
    } catch {
      // Abaikan bila siduruApp belum siap
    }
  }
};

/**
 * Terapkan map APBDes terbaru ke objek DATA_KEUANGAN (in-place).
 */
const applyKeuanganOverride = (customMap) => {
  const effective = sanitizeKeuanganMap(customMap) || cloneObj(DEFAULT_KEUANGAN);
  Object.keys(DATA_KEUANGAN).forEach((k) => delete DATA_KEUANGAN[k]);
  Object.keys(effective).forEach((k) => {
    DATA_KEUANGAN[k] = effective[k];
  });
  syncKeuanganDOM();
};

/**
 * Perbarui bagan pimpinan & grid direktori pada halaman publik Struktur Desa.
 */
const refreshStrukturDOM = () => {
  if (typeof window.siduruApp?.renderStruktur === "function") {
    try {
      window.siduruApp.renderStruktur();
      return;
    } catch {
      // Lanjut ke fallback bila siduruApp belum siap
    }
  }
  const pageStruktur = document.getElementById("page-struktur");
  if (pageStruktur && !pageStruktur.classList.contains("hidden")) {
    const searchEl = document.getElementById("searchStruktur");
    if (searchEl) searchEl.dispatchEvent(new Event("input", { bubbles: true }));
  }
};

/**
 * Muat foto pegawai terpisah (dokumen struktur_foto_*) dari Firestore dengan cache.
 */
const resolveStrukturPhotos = async (db, members, reqVersion) => {
  if (!db || !Array.isArray(members)) return;
  let updatedAny = false;

  await Promise.all(
    members.map(async (m) => {
      if (!m.fotoDocId) return;
      const cacheKey = `${m.fotoDocId}:${m.fotoVer || 0}`;
      if (strukturPhotoCache.has(cacheKey)) {
        const cached = strukturPhotoCache.get(cacheKey);
        if (m.foto !== cached) {
          m.foto = cached;
          updatedAny = true;
        }
        return;
      }
      if (pendingStrukturPhotos.has(cacheKey)) return;
      pendingStrukturPhotos.add(cacheKey);
      try {
        const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.pengaturan, m.fotoDocId));
        const dataUrl = snap.exists() ? snap.data()?.dataUrl : "";
        const safe = isSafeImageSrc(dataUrl) ? dataUrl : "";
        strukturPhotoCache.set(cacheKey, safe);
        if (reqVersion === strukturSyncVersion && safe) {
          m.foto = safe;
          updatedAny = true;
        }
      } catch (err) {
        console.warn("SIDURU live-overrides (foto struktur):", err?.code || err?.message);
      } finally {
        pendingStrukturPhotos.delete(cacheKey);
      }
    })
  );

  if (updatedAny && reqVersion === strukturSyncVersion) {
    refreshStrukturDOM();
  }
};

/**
 * Terapkan daftar struktur organisasi terbaru ke DATA_STRUKTUR (in-place).
 */
const applyStrukturOverride = (customList, db = null) => {
  strukturSyncVersion += 1;
  const reqVersion = strukturSyncVersion;
  const sanitized = sanitizeStrukturList(customList);
  const effective = sanitized !== null ? sanitized : cloneObj(DEFAULT_STRUKTUR);

  effective.forEach((m) => {
    if (m.fotoDocId) {
      const cacheKey = `${m.fotoDocId}:${m.fotoVer || 0}`;
      if (strukturPhotoCache.has(cacheKey)) {
        m.foto = strukturPhotoCache.get(cacheKey);
      }
    }
  });

  DATA_STRUKTUR.length = 0;
  effective.forEach((m) => DATA_STRUKTUR.push(m));
  refreshStrukturDOM();

  if (db && sanitized !== null) {
    resolveStrukturPhotos(db, DATA_STRUKTUR, reqVersion);
  }
};

/**
 * Muat override dari LocalStorage (digunakan pada Mode Demo Lokal).
 */
const applyFromLocalStorage = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      applyStatistikOverride(null);
      applyKeuanganOverride(null);
      applyStrukturOverride(null);
      return;
    }
    const parsed = JSON.parse(raw);
    applyStatistikOverride(parsed.customStatistik || null);
    applyKeuanganOverride(parsed.customKeuangan || null);
    applyStrukturOverride(parsed.customStruktur || null);
  } catch {
    // Biarkan nilai default jika JSON lokal tidak valid
  }
};

/**
 * Pasang listener real-time Firebase Firestore untuk dokumen pengaturan desa.
 */
const attachFirebasePengaturanListeners = () => {
  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    const db = getFirestore(app);

    onSnapshot(
      doc(db, FIRESTORE_COLLECTIONS.pengaturan, "statistik"),
      (snap) => {
        if (snap.exists()) {
          applyStatistikOverride(snap.data());
        } else {
          applyStatistikOverride(null);
        }
      },
      (err) => {
        console.warn("SIDURU live-overrides (statistik):", err?.code || err?.message);
      }
    );

    onSnapshot(
      doc(db, FIRESTORE_COLLECTIONS.pengaturan, "keuangan"),
      (snap) => {
        if (snap.exists()) {
          applyKeuanganOverride(snap.data()?.byYear || null);
        } else {
          applyKeuanganOverride(null);
        }
      },
      (err) => {
        console.warn("SIDURU live-overrides (keuangan):", err?.code || err?.message);
      }
    );

    onSnapshot(
      doc(db, FIRESTORE_COLLECTIONS.pengaturan, "struktur"),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.members)) {
          applyStrukturOverride(snap.data().members, db);
        } else {
          applyStrukturOverride(null);
        }
      },
      (err) => {
        console.warn("SIDURU live-overrides (struktur):", err?.code || err?.message);
      }
    );
  } catch (err) {
    console.warn("SIDURU live-overrides init gagal:", err);
  }
};

// 1. Jika Mode Demo Lokal, patch data secepat mungkin sebelum app.js merender
if (!isFirebaseConfigured()) {
  applyFromLocalStorage();
  window.addEventListener("storage", (ev) => {
    if (ev.key === LOCAL_STORAGE_KEY) {
      applyFromLocalStorage();
    }
  });
}

// 2. Pastikan DOM ikut tersinkron setelah seluruh halaman selesai dimuat
window.addEventListener("DOMContentLoaded", () => {
  if (isFirebaseConfigured()) {
    setTimeout(attachFirebasePengaturanListeners, 150);
  } else {
    applyFromLocalStorage();
  }
});