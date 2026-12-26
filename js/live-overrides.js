/**
 * =========================================================================
 * BERKAS: js/live-overrides.js
 * FUNGSI: Menyinkronkan seluruh pengaturan & konten dinamis dari Portal
 *         Admin (koleksi Firestore `siduru_pengaturan` atau localStorage)
 *         ke variabel bersama di js/data.js tanpa mengubah referensi objek.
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
  DATA_BILLBOARD,
  WA_ADMIN_LAPORAN_DEFAULT
} from "./data.js";

import { FIRESTORE_COLLECTIONS } from "./firebase-config.js";
import {
  collection,
  doc,
  setDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";

const clone = (v) => {
  try {
    return JSON.parse(JSON.stringify(v));
  } catch {
    return v;
  }
};

// Simpan cadangan data bawaan js/data.js saat modul pertama kali dimuat
const DEFAULTS = {
  identitas: clone(IDENTITAS_DESA),
  statistik: clone(IDENTITAS_DESA.statistik),
  struktur: clone(DATA_STRUKTUR),
  daruratPos: clone(DATA_DARURAT),
  daruratTujuan: clone(KONTAK_TUJUAN_FORM_DARURAT),
  keuangan: clone(DATA_KEUANGAN),
  layanan: clone(DATA_LAYANAN),
  layananOnline: clone(DATA_LAYANAN_ONLINE),
  formulir: clone(DATA_FORMULIR),
  billboard: clone(DATA_BILLBOARD),
  waAdminLaporan: clone(WA_ADMIN_LAPORAN_DEFAULT)
};

export const getDefaultData = (key) => clone(DEFAULTS[key]);

export const loadLocalStoreRaw = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

export const mergeLocalStore = (partial = {}) => {
  const existing = loadLocalStoreRaw();
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ ...existing, ...partial }));
};

const replaceArrayInPlace = (target, next) => {
  if (!Array.isArray(target) || !Array.isArray(next)) return;
  target.splice(0, target.length, ...next.map(clone));
};

const replaceObjectInPlace = (target, next) => {
  if (!target || typeof target !== "object" || !next || typeof next !== "object") return;
  Object.keys(target).forEach((k) => delete target[k]);
  Object.entries(next).forEach(([k, v]) => {
    target[k] = clone(v);
  });
};

// Menyimpan foto override struktur lama (struktur_foto_<id>) bila ada
const legacyStrukturFotos = new Map();

const applyLegacyFotosToStruktur = () => {
  if (!legacyStrukturFotos.size) return;
  DATA_STRUKTUR.forEach((m) => {
    if (m?.id && legacyStrukturFotos.has(m.id)) {
      const f = legacyStrukturFotos.get(m.id);
      if (f) m.foto = f;
    }
  });
};

/**
 * Menerapkan satu paket overrides ke seluruh konstanta js/data.js.
 */
export const applyOverridesObject = (ov = {}) => {
  if (!ov || typeof ov !== "object") return;

  if (ov.identitas && typeof ov.identitas === "object") {
    const prevStats = clone(IDENTITAS_DESA.statistik);
    const prevLogo = clone(IDENTITAS_DESA.logo);
    Object.assign(IDENTITAS_DESA, clone(DEFAULTS.identitas), clone(ov.identitas));
    IDENTITAS_DESA.logo = { ...prevLogo, ...(ov.identitas.logo || {}) };
    IDENTITAS_DESA.statistik = { ...prevStats, ...(ov.identitas.statistik || {}) };
  }

  if (ov.statistik && typeof ov.statistik === "object") {
    IDENTITAS_DESA.statistik = {
      ...clone(DEFAULTS.statistik),
      ...(IDENTITAS_DESA.statistik || {}),
      ...clone(ov.statistik)
    };
  }

  if (Array.isArray(ov.struktur)) {
    replaceArrayInPlace(DATA_STRUKTUR, ov.struktur);
    applyLegacyFotosToStruktur();
  }

  if (Array.isArray(ov.daruratPos)) {
    replaceArrayInPlace(DATA_DARURAT, ov.daruratPos);
  }

  if (ov.daruratTujuan && typeof ov.daruratTujuan === "object") {
    Object.assign(KONTAK_TUJUAN_FORM_DARURAT, clone(DEFAULTS.daruratTujuan), clone(ov.daruratTujuan));
  }

  if (ov.keuangan && typeof ov.keuangan === "object" && Object.keys(ov.keuangan).length) {
    replaceObjectInPlace(DATA_KEUANGAN, ov.keuangan);
  }

  if (Array.isArray(ov.layanan)) {
    replaceArrayInPlace(DATA_LAYANAN, ov.layanan);
  }

  if (Array.isArray(ov.layananOnline)) {
    replaceArrayInPlace(DATA_LAYANAN_ONLINE, ov.layananOnline);
  }

  if (Array.isArray(ov.formulir)) {
    replaceArrayInPlace(DATA_FORMULIR, ov.formulir);
  }

  if (Array.isArray(ov.billboard)) {
    replaceArrayInPlace(DATA_BILLBOARD, ov.billboard);
  }

  if (Array.isArray(ov.waAdminLaporan)) {
    replaceArrayInPlace(WA_ADMIN_LAPORAN_DEFAULT, ov.waAdminLaporan);
  }
};

/**
 * Memuat seluruh override tersimpan dari Mode Demo Lokal (localStorage).
 */
export const applyLocalOverrides = () => {
  const s = loadLocalStoreRaw();
  applyOverridesObject({
    identitas: s.customIdentitas,
    statistik: s.customStatistik,
    struktur: s.customStruktur,
    daruratPos: s.customDaruratPos,
    daruratTujuan: s.customDaruratTujuan,
    keuangan: s.customKeuangan,
    layanan: s.customLayanan,
    layananOnline: s.customLayananOnline,
    formulir: s.customFormulir,
    billboard: s.customBillboard,
    waAdminLaporan: s.customWaAdminLaporan
  });
};

export const getWaAdminList = () => {
  const list = Array.isArray(WA_ADMIN_LAPORAN_DEFAULT) ? WA_ADMIN_LAPORAN_DEFAULT : [];
  const valid = list.filter((x) => x && String(x.nomor || "").replace(/\D/g, "").length >= 8);
  if (!valid.length) {
    return [{ id: "wa-admin-utama", label: "Admin SIDURU Utama", nomor: "085885380809", utama: true }];
  }
  return valid;
};

export const getPrimaryWaAdmin = () => {
  const list = getWaAdminList();
  return list.find((x) => x.utama) || list[0];
};

/**
 * Memasang satu listener real-time ke koleksi `siduru_pengaturan`.
 * Mengembalikan fungsi unsubscribe.
 */
export const attachPengaturanListener = (db, onUpdated, onError) => {
  const colName = FIRESTORE_COLLECTIONS.pengaturan || "siduru_pengaturan";
  return onSnapshot(
    collection(db, colName),
    (snap) => {
      const ov = {};
      legacyStrukturFotos.clear();

      snap.forEach((docSnap) => {
        const id = docSnap.id;
        const d = docSnap.data() || {};

        if (id === "identitas" && (d.data || d.namaDesa)) {
          ov.identitas = d.data || d;
        } else if (id === "statistik" && (d.data || d.penduduk)) {
          ov.statistik = d.data || d;
        } else if (id === "struktur" && Array.isArray(d.data || d.items)) {
          ov.struktur = d.data || d.items;
        } else if (id.startsWith("struktur_foto_")) {
          const targetId = id.replace("struktur_foto_", "");
          if (d.foto || d.dataUrl) legacyStrukturFotos.set(targetId, d.foto || d.dataUrl);
        } else if (id === "darurat_kontak") {
          if (Array.isArray(d.pos)) ov.daruratPos = d.pos;
          if (d.tujuanForm && typeof d.tujuanForm === "object") ov.daruratTujuan = d.tujuanForm;
        } else if (id === "keuangan" && (d.data || d.tahunMap)) {
          ov.keuangan = d.data || d.tahunMap;
        } else if (id === "layanan" && Array.isArray(d.data)) {
          ov.layanan = d.data;
        } else if (id === "layanan_online" && Array.isArray(d.data)) {
          ov.layananOnline = d.data;
        } else if (id === "formulir" && Array.isArray(d.data)) {
          ov.formulir = d.data;
        } else if (id === "billboard" && Array.isArray(d.data)) {
          ov.billboard = d.data;
        } else if (id === "wa_admin_laporan" && Array.isArray(d.data)) {
          ov.waAdminLaporan = d.data;
        }
      });

      applyOverridesObject(ov);
      if (legacyStrukturFotos.size) applyLegacyFotosToStruktur();
      if (typeof onUpdated === "function") onUpdated(ov);
    },
    (err) => {
      if (typeof onError === "function") onError(err);
    }
  );
};

/**
 * Menyimpan satu dokumen pengaturan ke Firestore.
 */
export const savePengaturanDoc = async (db, docId, payload) => {
  const colName = FIRESTORE_COLLECTIONS.pengaturan || "siduru_pengaturan";
  await setDoc(doc(db, colName, docId), {
    ...payload,
    updatedAt: Date.now()
  });
};