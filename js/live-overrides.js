/**
 * =========================================================================
 * BERKAS: js/live-overrides.js
 * FUNGSI:
 * 1. Menyediakan nilai default untuk fitur baru SIDURU:
 *    - Billboard / Spanduk Beranda
 *    - 5 Layanan Online Resmi Kabupaten Karawang
 *    - 6 Formulir Resmi Disdukcapil Karawang (PDF edukcapil.karawangkab.go.id)
 *    - Nomor WhatsApp Admin (default: 085885380809)
 * 2. Menyinkronkan seluruh pengaturan dari koleksi Firestore
 *    `siduru_pengaturan` secara real-time (Statistik, Keuangan, Struktur,
 *    Identitas, Billboard, Pelayanan Online, Formulir, Alur Layanan,
 *    Kontak Darurat, dan WA Admin).
 * 3. PERBAIKAN KOMPATIBILITAS (vs js/app.js & js/admin.js):
 *    - `attachPengaturanListeners(db, callbacks)` kini menerima object
 *      `callbacks` dari `js/app.js` dan SELALU mengembalikan array `unsubs`
 *      sehingga `state.unsubs.push(...pengaturanUnsubs)` tidak crash lagi.
 *    - Pemetaan alias dua arah agar kompatibel dengan `admin.js` & `app.js`:
 *      • formulir: `judul` <-> `nama`, `fileUrl` <-> `url`
 *      • layanan:  `judul` <-> `nama`, pertahankan `petugasId` & `petugas`
 *      • darurat:  `deskripsi` <-> `catatan`, lengkapi `jenis`, `color`, `mapsUrl`
 *    - Memulihkan `DATA_DARURAT` ke default bila dokumen Firestore kosong/dihapus.
 *    - Mempertahankan cache Promise Map untuk foto struktur & sanitasi ketat XSS.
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

// -------------------------------------------------------------------------
// 1. KONSTANTA & SANITIZER KEAMANAN
// -------------------------------------------------------------------------
export const LOCAL_STORAGE_KEY = "siduru_sukapura_local_v1";
export const MAX_PHOTOS_BERITA = 5;
export const MAX_PHOTOS_LAPAK = 5;
export const MAX_PHOTOS_LAPORAN = 5;
export const MIN_PHOTOS_LAPORAN = 1;

/**
 * Validasi sumber gambar yang aman — MENOLAK data:image/svg+xml untuk mencegah XSS.
 */
export const isSafeImageSrc = (src = "") => {
  const s = String(src || "").trim();
  if (!s) return false;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s)) {
    return true;
  }
  return (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("./") ||
    s.startsWith("assets/")
  );
};

/**
 * Validasi tautan dokumen/web eksternal yang aman (menolak javascript: / data:).
 */
export const isSafeUrl = (url = "") => {
  const s = String(url || "").trim();
  if (!s) return false;
  return (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("./") ||
    s.startsWith("assets/")
  );
};

/**
 * Validasi data URL aman khusus lampiran dokumen lokal (PDF / gambar non-SVG).
 */
const isSafeDocumentDataUrl = (url = "") => {
  const s = String(url || "").trim();
  return /^data:(application\/pdf|image\/(jpeg|jpg|png|webp));base64,[a-z0-9+/=\s]+$/i.test(s);
};

/**
 * Validasi format warna HEX agar aman disisipkan ke inline style.
 */
export const isSafeHexColor = (val = "", fallback = "#064e3b") => {
  const s = String(val || "").trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
};

/**
 * Normalisasi nomor WhatsApp Indonesia menjadi format 62xxxxxxxxx.
 */
export const normalizeWaDigits = (phone = "") => {
  let clean = String(phone || "").replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "62" + clean.slice(1);
  else if (clean.startsWith("8")) clean = "62" + clean;
  return clean;
};

/**
 * Mengambil daftar foto (array string aman) dengan kompatibilitas mundur
 * terhadap field lama `foto` (string tunggal).
 */
export const getEffectivePhotos = (item, maxCount = 5) => {
  if (!item || typeof item !== "object") return [];
  const rawList = Array.isArray(item.fotos) && item.fotos.length > 0
    ? item.fotos
    : item.foto
      ? [item.foto]
      : [];
  return rawList
    .map((u) => String(u || "").trim())
    .filter((u) => isSafeImageSrc(u))
    .slice(0, maxCount);
};

// -------------------------------------------------------------------------
// 2. DATA DEFAULT FITUR BARU (A, B, E, F)
// -------------------------------------------------------------------------
export const DEFAULT_LAYANAN_ONLINE = [
  {
    id: "lo-1",
    nama: "Info Loker Karawang",
    instansi: "Disnakertrans Kab. Karawang",
    deskripsi: "Portal lowongan kerja resmi, pelatihan kerja, dan bursa karier Kabupaten Karawang.",
    url: "https://infoloker.karawangkab.go.id/Home",
    icon: "fa-briefcase",
    warna: "#047857"
  },
  {
    id: "lo-2",
    nama: "e-Dukcapil Karawang",
    instansi: "Disdukcapil Kab. Karawang",
    deskripsi: "Layanan administrasi kependudukan online: KK, KTP-el, KIA, Akta Kelahiran & Pindah.",
    url: "https://edukcapil.karawangkab.go.id/",
    icon: "fa-id-card",
    warna: "#0284c7"
  },
  {
    id: "lo-3",
    nama: "Cek Pajak Karawang",
    instansi: "Info Pajak Daerah Jawa Barat",
    deskripsi: "Pengecekan informasi pajak kendaraan bermotor wilayah Kabupaten Karawang.",
    url: "https://cek-pajak.com/provinsi/jawa-barat/kabupaten-karawang",
    icon: "fa-file-invoice-dollar",
    warna: "#d97706"
  },
  {
    id: "lo-4",
    nama: "Mal Pelayanan Publik (MPP)",
    instansi: "Pemkab Karawang",
    deskripsi: "Antrean dan informasi layanan perizinan serta instansi terpadu di MPP Karawang.",
    url: "https://mpp.karawangkab.go.id/",
    icon: "fa-building-shield",
    warna: "#4f46e5"
  },
  {
    id: "lo-5",
    nama: "Info Harga Pasar Karawang",
    instansi: "Disperindag Kab. Karawang",
    deskripsi: "Pantau perkembangan harga bahan pokok harian di pasar Kabupaten Karawang.",
    url: "https://hargapasar.karawangkab.go.id/",
    icon: "fa-basket-shopping",
    warna: "#0d9488"
  }
];

export const REFERENSI_FORMULIR_INSAN_URL =
  "https://infosadaradmindukkarawang.id/insankarawang/page/jenis-formulir";

// Dilengkapi alias `nama` & `url` agar langsung terbaca oleh js/app.js dan `judul` & `fileUrl` oleh js/admin.js
const RAW_DEFAULT_FORMULIR = [
  {
    id: "frm-f102",
    kode: "F-1.02",
    judul: "Formulir Pendaftaran Peristiwa Kependudukan",
    kategori: "KK, KTP-el & KIA",
    deskripsi: "Digunakan untuk permohonan Kartu Keluarga (KK), KTP-el baru/rusak/hilang, dan Kartu Identitas Anak (KIA).",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/a6173ab918e2563b611b9951ed9c25e1.pdf",
    fileName: "Formulir-F102-Disdukcapil-Karawang.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "Disdukcapil Kab. Karawang"
  },
  {
    id: "frm-f103",
    kode: "F-1.03",
    judul: "Formulir Pendaftaran Perpindahan Penduduk",
    kategori: "Pindah Datang",
    deskripsi: "Digunakan untuk pengajuan Surat Keterangan Pindah (SKP) antar desa, kecamatan, maupun kabupaten/kota.",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/bcd70a9aff6f5c7ffa04b53246981ee6.pdf",
    fileName: "Formulir-F103-Pindah-Penduduk.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "Disdukcapil Kab. Karawang"
  },
  {
    id: "frm-f106",
    kode: "F-1.06",
    judul: "Surat Pernyataan Perubahan Elemen Data",
    kategori: "Perubahan Data",
    deskripsi: "Formulir INSAN Karawang (Permendagri No. 109/2019) untuk perbaikan/perubahan data pada KK atau KTP-el.",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/a0049ceffd5b5a6af876c2bcdb1ba73d.pdf",
    fileName: "Formulir-F106-Perubahan-Elemen-Data.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "INSAN Karawang / Disdukcapil"
  },
  {
    id: "frm-f203",
    kode: "F-2.03",
    judul: "SPTJM Kebenaran Data Kelahiran",
    kategori: "Akta Kelahiran",
    deskripsi: "Lampiran Akta Kelahiran apabila pemohon belum memiliki surat keterangan lahir asli dari dokter/bidan.",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/09bb061f63141cadc70ac54617aebb0c.pdf",
    fileName: "Formulir-F203-SPTJM-Kelahiran.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "Disdukcapil Kab. Karawang"
  },
  {
    id: "frm-f204",
    kode: "F-2.04",
    judul: "SPTJM Kebenaran Pasangan Suami Istri",
    kategori: "Akta Kelahiran",
    deskripsi: "Pernyataan tanggung jawab mutlak status pasangan suami istri bila buku nikah/akta perkawinan belum tercatat.",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/d325fe848990dab31e7fb56f70f5ccd0.pdf",
    fileName: "Formulir-F204-SPTJM-Suami-Istri.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "Disdukcapil Kab. Karawang"
  },
  {
    id: "frm-sptjm-mati",
    kode: "SPTJM",
    judul: "SPTJM Kebenaran Data Kematian",
    kategori: "Akta Kematian",
    deskripsi: "Lampiran pengurusan Akta Kematian apabila data kependudukan/surat keterangan meninggal perlu diperkuat.",
    fileUrl: "https://edukcapil.karawangkab.go.id/w/d_s/0b4ef9a889d590287c01f501bd05dd23.pdf",
    fileName: "SPTJM-Kebenaran-Data-Kematian.pdf",
    fileType: "PDF",
    fileSize: 0,
    sumber: "Disdukcapil Kab. Karawang"
  }
];

export const DEFAULT_FORMULIR = RAW_DEFAULT_FORMULIR.map((f) => ({
  ...f,
  nama: f.judul,
  url: f.fileUrl
}));

export const DEFAULT_BILLBOARD = [
  {
    id: "bb-sambutan",
    badge: "Sambutan Kepala Desa",
    judul: "Bersama Membangun Desa Sukapura yang Unggul & Transparan",
    isi: "Assalamu'alaikum Warahmatullahi Wabarakatuh. Selamat datang di portal resmi SIDURU Desa Sukapura. Melalui layanan digital ini, kami berkomitmen menghadirkan keterbukaan anggaran, kemudahan administrasi, layanan darurat yang tanggap, serta ruang promosi bagi UMKM warga. Spanduk ini dapat diubah dan ditambah langsung dari Panel Admin SIDURU.",
    foto: "",
    ctaLabel: "Lihat Alur Layanan & Formulir",
    ctaTarget: "layanan",
    aktif: true
  }
];

export const DEFAULT_WA_ADMIN = {
  numbers: [
    {
      id: "wa-default-1",
      nama: "Admin Siaga SIDURU",
      nomor: "085885380809",
      aktif: true
    }
  ],
  autoPrompt: true
};

// -------------------------------------------------------------------------
// 3. HELPER MUTASI AMAN PADA OBJECT/ARRAY HASIL IMPORT js/data.js
// -------------------------------------------------------------------------
const clone = (val) => JSON.parse(JSON.stringify(val));

const DEFAULT_STATISTIK_SNAPSHOT = clone(IDENTITAS_DESA.statistik || {});
const DEFAULT_IDENTITAS_SNAPSHOT = clone({
  namaPemdes: IDENTITAS_DESA.namaPemdes || "Pemerintah Desa Sukapura",
  namaDesa: IDENTITAS_DESA.namaDesa || "Desa Sukapura",
  akronimPanjang: IDENTITAS_DESA.akronimPanjang || "Sistem Informasi Desa Unggul Rempug Uninga",
  alamatSingkat: IDENTITAS_DESA.alamatSingkat || "Desa Sukapura, Kec. Rawamerta, Kab. Karawang 41382",
  alamatLengkap: IDENTITAS_DESA.alamatLengkap || "Desa Sukapura, Kecamatan Rawamerta, Kabupaten Karawang, Jawa Barat 41382",
  jamLayananTopbar: IDENTITAS_DESA.jamLayananTopbar || "Senin–Jumat: 08.00–15.00 WIB",
  jamLayananDetail: IDENTITAS_DESA.jamLayananDetail || "Senin – Jumat, 08.00 – 15.00 WIB (Pos Ambulance Siaga 24 Jam)",
  emailResmi: IDENTITAS_DESA.emailResmi || "pemdes.sukapura@rawamerta.karawangkab.go.id",
  teleponKantor: IDENTITAS_DESA.teleponKantor || "",
  waKantor: IDENTITAS_DESA.waKantor || "085885380809",
  googleMapsUrl: IDENTITAS_DESA.googleMapsUrl || "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9",
  wilayahRingkas: IDENTITAS_DESA.wilayahRingkas || "Rawamerta, Kabupaten Karawang 41382",
  kecamatan: IDENTITAS_DESA.kecamatan || "Kec. Rawamerta",
  kabupaten: IDENTITAS_DESA.kabupaten || "Kab. Karawang",
  kodePos: IDENTITAS_DESA.kodePos || "41382"
});
const DEFAULT_KEUANGAN_SNAPSHOT = clone(DATA_KEUANGAN || {});
const DEFAULT_STRUKTUR_SNAPSHOT = clone(Array.isArray(DATA_STRUKTUR) ? DATA_STRUKTUR : []);
const DEFAULT_LAYANAN_SNAPSHOT = clone(Array.isArray(DATA_LAYANAN) ? DATA_LAYANAN : []);
const DEFAULT_DARURAT_SNAPSHOT = clone(Array.isArray(DATA_DARURAT) ? DATA_DARURAT : []);
const DEFAULT_DARURAT_TARGET = typeof KONTAK_TUJUAN_FORM_DARURAT === "object" && KONTAK_TUJUAN_FORM_DARURAT
  ? clone(KONTAK_TUJUAN_FORM_DARURAT)
  : { nama: "Pos Siaga Desa Sukapura", wa: String(KONTAK_TUJUAN_FORM_DARURAT || "085885380809") };

/**
 * State live terpusat yang dibaca oleh js/app.js.
 */
export const LIVE_PORTAL = {
  identitas: clone(DEFAULT_IDENTITAS_SNAPSHOT),
  billboard: clone(DEFAULT_BILLBOARD),
  layananOnline: clone(DEFAULT_LAYANAN_ONLINE),
  formulir: clone(DEFAULT_FORMULIR),
  layanan: clone(DEFAULT_LAYANAN_SNAPSHOT),
  darurat: clone(DEFAULT_DARURAT_SNAPSHOT),
  daruratTarget: clone(DEFAULT_DARURAT_TARGET),
  waAdmin: clone(DEFAULT_WA_ADMIN)
};

window.SIDURU_LIVE = LIVE_PORTAL;

// Callback UI dari js/app.js (opsional — fallback ke window.siduruApp bila kosong)
let activeCallbacks = {};

// Cache foto terpisah struktur dengan Promise Map (BEBAS race condition)
const strukturPhotoCache = new Map();
const inFlightPhotoPromises = new Map();
const BAGAN_SLOTS = ["kades", "sekdes", "staf1", "staf2", "staf3", "staf4"];
const VALID_KATEGORI_STRUKTUR = [
  "Pimpinan & Perangkat",
  "BPD & Lembaga",
  "Kadus & RT/RW",
  "Kader Posyandu"
];

const inferDaruratMeta = (nama = "") => {
  const s = String(nama || "").toLowerCase();
  if (/polsek|polisi|bhabinkamtibmas|keamanan/.test(s)) {
    return { jenis: "Keamanan & Polisi", color: "#1d4ed8" };
  }
  if (/damkar|kebakaran|bpbd|bencana/.test(s)) {
    return { jenis: "Pemadam & Bencana", color: "#ea580c" };
  }
  if (/ambulan|medis|puskesmas|bidan|rs\b|rumah sakit/.test(s)) {
    return { jenis: "Medis & Ambulance", color: "#dc2626" };
  }
  return { jenis: "Pos Siaga", color: "#dc2626" };
};

// -------------------------------------------------------------------------
// 4. FUNGSI SANITASI SETIAP DOKUMEN PENGATURAN
// -------------------------------------------------------------------------
export const sanitizeStatistik = (raw) => {
  const def = DEFAULT_STATISTIK_SNAPSHOT;
  if (!raw || typeof raw !== "object") return clone(def);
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

export const sanitizeIdentitas = (raw) => {
  const def = DEFAULT_IDENTITAS_SNAPSHOT;
  if (!raw || typeof raw !== "object") return clone(def);
  const pick = (v, fb, max = 180) => {
    const s = String(v ?? "").trim();
    return s ? s.slice(0, max) : String(fb || "");
  };
  const maps = String(raw.googleMapsUrl ?? "").trim();
  return {
    namaPemdes: pick(raw.namaPemdes, def.namaPemdes, 100),
    namaDesa: pick(raw.namaDesa, def.namaDesa, 80),
    akronimPanjang: pick(raw.akronimPanjang, def.akronimPanjang, 140),
    alamatSingkat: pick(raw.alamatSingkat, def.alamatSingkat, 140),
    alamatLengkap: pick(raw.alamatLengkap, def.alamatLengkap, 240),
    jamLayananTopbar: pick(raw.jamLayananTopbar, def.jamLayananTopbar, 100),
    jamLayananDetail: pick(raw.jamLayananDetail, def.jamLayananDetail, 160),
    emailResmi: pick(raw.emailResmi, def.emailResmi, 120),
    teleponKantor: String(raw.teleponKantor ?? def.teleponKantor ?? "").trim().slice(0, 32),
    waKantor: String(raw.waKantor ?? def.waKantor ?? "").trim().slice(0, 32),
    googleMapsUrl: isSafeUrl(maps) ? maps : def.googleMapsUrl,
    wilayahRingkas: pick(raw.wilayahRingkas, def.wilayahRingkas, 120),
    kecamatan: pick(raw.kecamatan, def.kecamatan, 60),
    kabupaten: pick(raw.kabupaten, def.kabupaten, 60),
    kodePos: pick(raw.kodePos, def.kodePos, 12)
  };
};

export const sanitizeKeuanganMap = (raw) => {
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

export const sanitizeStrukturList = (raw) => {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const slot = BAGAN_SLOTS.includes(item.baganSlot) ? item.baganSlot : "";
      const kategori = VALID_KATEGORI_STRUKTUR.includes(item.kategori)
        ? item.kategori
        : "Pimpinan & Perangkat";
      const c0 = isSafeHexColor(item.color?.[0], "#064e3b");
      const c1 = isSafeHexColor(item.color?.[1], "#047857");
      const out = {
        id: String(item.id || `s-adm-${idx}`).trim().slice(0, 48),
        nama: String(item.nama || "Tanpa Nama").trim().slice(0, 80),
        jabatan: String(item.jabatan || "-").trim().slice(0, 80),
        kategori,
        wilayah: String(item.wilayah || "").trim().slice(0, 100),
        tugas: String(item.tugas || "").trim().slice(0, 260),
        wa: String(item.wa || "").trim().slice(0, 24),
        foto: isSafeImageSrc(item.foto) ? String(item.foto).trim() : "",
        color: [c0, c1]
      };
      if (slot) out.baganSlot = slot;
      if (typeof item.fotoDocId === "string" && item.fotoDocId.startsWith("struktur_foto_")) {
        out.fotoDocId = item.fotoDocId.slice(0, 80);
        out.fotoVer = Number(item.fotoVer) || 0;
      }
      return out;
    });
};

export const sanitizeBillboardList = (raw) => {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((b) => b && typeof b === "object")
    .map((b, idx) => ({
      id: String(b.id || `bb-${idx}`).trim().slice(0, 48),
      badge: String(b.badge || "Informasi Desa").trim().slice(0, 60),
      judul: String(b.judul || "Informasi Resmi Desa Sukapura").trim().slice(0, 160),
      isi: String(b.isi || "").trim().slice(0, 1200),
      foto: isSafeImageSrc(b.foto) ? String(b.foto).trim() : "",
      ctaLabel: String(b.ctaLabel || "").trim().slice(0, 50),
      ctaTarget: String(b.ctaTarget || "").trim().slice(0, 240),
      aktif: b.aktif !== false
    }));
};

export const sanitizeLayananOnlineList = (raw) => {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw
    .filter((it) => it && typeof it === "object" && isSafeUrl(it.url))
    .map((it, idx) => ({
      id: String(it.id || `lo-${idx}`).trim().slice(0, 48),
      nama: String(it.nama || "Layanan Online").trim().slice(0, 80),
      instansi: String(it.instansi || "Instansi Resmi").trim().slice(0, 80),
      deskripsi: String(it.deskripsi || "").trim().slice(0, 240),
      url: String(it.url).trim(),
      icon: String(it.icon || "fa-globe").replace(/[^a-z0-9-\s]/gi, "").trim() || "fa-globe",
      warna: isSafeHexColor(it.warna, "#047857")
    }));
};

export const sanitizeFormulirList = (raw) => {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((f) => {
      if (!f || typeof f !== "object") return false;
      const candidateUrl = String(f.fileUrl || f.url || "").trim();
      const candidateData = String(f.fileDataUrl || "").trim();
      return isSafeUrl(candidateUrl) || isSafeDocumentDataUrl(candidateData);
    })
    .map((f, idx) => {
      const judul = String(f.judul || f.nama || "Formulir Kependudukan").trim().slice(0, 140);
      const rawUrl = String(f.fileUrl || f.url || "").trim();
      const fileUrl = isSafeUrl(rawUrl) ? rawUrl : "";
      const rawData = String(f.fileDataUrl || "").trim();
      const fileDataUrl = isSafeDocumentDataUrl(rawData) ? rawData : "";
      const out = {
        id: String(f.id || `frm-${idx}`).trim().slice(0, 48),
        kode: String(f.kode || "DOC").trim().slice(0, 24),
        judul,
        nama: judul, // Alias untuk kompatibilitas js/app.js
        kategori: String(f.kategori || "Umum").trim().slice(0, 60),
        deskripsi: String(f.deskripsi || "").trim().slice(0, 280),
        fileUrl,
        url: fileUrl, // Alias untuk kompatibilitas js/app.js
        fileName: String(f.fileName || "formulir.pdf").trim().slice(0, 120),
        fileType: String(f.fileType || "PDF").trim().slice(0, 12).toUpperCase(),
        fileSize: Math.max(0, Number(f.fileSize) || 0),
        sumber: String(f.sumber || "Pemerintah Desa Sukapura").trim().slice(0, 80)
      };
      if (fileDataUrl) out.fileDataUrl = fileDataUrl;
      return out;
    });
};

export const sanitizeLayananList = (raw) => {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const defById = new Map(DEFAULT_LAYANAN_SNAPSHOT.map((d) => [d.id, d]));

  return raw
    .filter((l) => l && typeof l === "object")
    .map((l, idx) => {
      const id = String(l.id || `lay-${idx}`).trim().slice(0, 48);
      const def = defById.get(id);
      const judul = String(l.judul || l.nama || def?.nama || def?.judul || "Layanan Desa").trim().slice(0, 100);
      const deskripsi = String(l.deskripsi || l.keterangan || def?.deskripsi || "").trim().slice(0, 320);
      const petugasId = String(l.petugasId || def?.petugasId || "").trim().slice(0, 48);
      const out = {
        id,
        judul,
        nama: judul, // Alias untuk kompatibilitas js/app.js
        icon: String(l.icon || def?.icon || "fa-file-lines").replace(/[^a-z0-9-\s]/gi, "").trim() || "fa-file-lines",
        estimasi: String(l.estimasi || l.waktu || def?.estimasi || "1 Hari Kerja").trim().slice(0, 60),
        biaya: String(l.biaya || def?.biaya || "GRATIS (Rp 0)").trim().slice(0, 60),
        petugas: String(l.petugas || l.pj || def?.petugas || "Kasi Pelayanan").trim().slice(0, 100),
        deskripsi,
        syarat: Array.isArray(l.syarat)
          ? l.syarat.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 30)
          : [],
        alur: Array.isArray(l.alur)
          ? l.alur.map((a) => String(a || "").trim()).filter(Boolean).slice(0, 20)
          : [],
        catatan: String(l.catatan || "").trim().slice(0, 240)
      };
      if (petugasId) out.petugasId = petugasId;
      return out;
    });
};

export const sanitizeDaruratKontak = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const defById = new Map(DEFAULT_DARURAT_SNAPSHOT.map((d) => [d.id, d]));

  const items = Array.isArray(raw.items)
    ? raw.items
        .filter((d) => d && typeof d === "object")
        .map((d, idx) => {
          const id = String(d.id || `dr-${idx}`).trim().slice(0, 48);
          const def = defById.get(id);
          const nama = String(d.nama || def?.nama || "Pos Siaga").trim().slice(0, 80);
          const meta = inferDaruratMeta(nama);
          const deskripsi = String(d.deskripsi || d.catatan || def?.catatan || def?.deskripsi || "").trim().slice(0, 200);
          const mapsRaw = String(d.mapsUrl || def?.mapsUrl || "").trim();
          const out = {
            id,
            nama,
            jenis: String(d.jenis || def?.jenis || meta.jenis).trim().slice(0, 60),
            deskripsi,
            catatan: deskripsi, // Alias untuk kompatibilitas js/app.js
            telepon: String(d.telepon || def?.telepon || "").trim().slice(0, 30),
            wa: String(d.wa || def?.wa || "").trim().slice(0, 30),
            siaga: String(d.siaga || def?.siaga || "Siaga 24 Jam").trim().slice(0, 40),
            icon: String(d.icon || def?.icon || "fa-phone-volume").replace(/[^a-z0-9-\s]/gi, "").trim() || "fa-phone-volume",
            color: isSafeHexColor(d.color || def?.color, meta.color)
          };
          if (isSafeUrl(mapsRaw)) out.mapsUrl = mapsRaw;
          return out;
        })
    : null;
  return {
    targetNama: String(raw.targetNama || DEFAULT_DARURAT_TARGET.nama).trim().slice(0, 80),
    targetWa: String(raw.targetWa || DEFAULT_DARURAT_TARGET.wa).trim().slice(0, 30),
    items: items && items.length > 0 ? items : clone(DEFAULT_DARURAT_SNAPSHOT)
  };
};

export const sanitizeWaAdmin = (raw) => {
  if (!raw || typeof raw !== "object") return clone(DEFAULT_WA_ADMIN);
  const numbers = Array.isArray(raw.numbers)
    ? raw.numbers
        .filter((n) => n && typeof n === "object" && normalizeWaDigits(n.nomor).length >= 8)
        .map((n, idx) => ({
          id: String(n.id || `wa-${idx}`).trim().slice(0, 48),
          nama: String(n.nama || `Admin ${idx + 1}`).trim().slice(0, 60),
          nomor: String(n.nomor).trim().slice(0, 24),
          aktif: n.aktif !== false
        }))
    : [];
  return {
    numbers: numbers.length > 0 ? numbers : clone(DEFAULT_WA_ADMIN.numbers),
    autoPrompt: raw.autoPrompt !== false
  };
};

// -------------------------------------------------------------------------
// 5. PENERAPAN OVERRIDE KE OBJEK DATA & UI PUBLIK
// -------------------------------------------------------------------------
const notifyApp = (fnName) => {
  try {
    if (typeof window.siduruApp?.[fnName] === "function") {
      window.siduruApp[fnName]();
    }
  } catch (err) {
    console.warn(`SIDURU notify ${fnName}:`, err?.message || err);
  }
};

const invokeCallback = (cbKey, fallbackFns = []) => {
  const fn = activeCallbacks?.[cbKey];
  if (typeof fn === "function") {
    try {
      fn();
    } catch (err) {
      console.warn(`SIDURU callback ${cbKey}:`, err?.message || err);
    }
    return;
  }
  fallbackFns.forEach((name) => notifyApp(name));
};

const applyIdentitasOverride = (raw) => {
  const clean = sanitizeIdentitas(raw);
  LIVE_PORTAL.identitas = clean;
  Object.assign(IDENTITAS_DESA, clean);
  invokeCallback("onIdentitas", ["applyIdentitasDesa", "updateHeroStats"]);
};

const applyStatistikOverride = (raw) => {
  const clean = sanitizeStatistik(raw);
  IDENTITAS_DESA.statistik = clean;
  invokeCallback("onIdentitas", ["updateHeroStats"]);
};

const applyKeuanganOverride = (rawByYear) => {
  const nextMap = sanitizeKeuanganMap(rawByYear) || clone(DEFAULT_KEUANGAN_SNAPSHOT);
  Object.keys(DATA_KEUANGAN).forEach((k) => delete DATA_KEUANGAN[k]);
  Object.keys(nextMap).forEach((y) => {
    DATA_KEUANGAN[y] = nextMap[y];
  });
  invokeCallback("onKeuangan", ["syncTahunSelect", "renderKeuangan", "updateHeroStats"]);
};

const resolveStrukturPhotos = (db, members) => {
  if (!db || !Array.isArray(members)) return;
  members.forEach((m) => {
    if (!m.fotoDocId) return;
    const cacheKey = `${m.fotoDocId}:${m.fotoVer || 0}`;

    if (strukturPhotoCache.has(cacheKey)) {
      m.foto = strukturPhotoCache.get(cacheKey);
      return;
    }

    let reqPromise = inFlightPhotoPromises.get(cacheKey);
    if (!reqPromise) {
      reqPromise = getDoc(doc(db, FIRESTORE_COLLECTIONS.pengaturan, m.fotoDocId))
        .then((snap) => {
          const dataUrl = snap.exists() ? snap.data()?.dataUrl : "";
          const safe = isSafeImageSrc(dataUrl) ? dataUrl : "";
          strukturPhotoCache.set(cacheKey, safe);
          return safe;
        })
        .catch((err) => {
          console.warn("Gagal memuat foto struktur:", err?.code || err?.message);
          return "";
        })
        .finally(() => {
          inFlightPhotoPromises.delete(cacheKey);
        });
      inFlightPhotoPromises.set(cacheKey, reqPromise);
    }

    // Perbarui langsung setiap anggota DATA_STRUKTUR aktif dengan cacheKey cocok
    reqPromise.then((safeUrl) => {
      if (!safeUrl || !Array.isArray(DATA_STRUKTUR)) return;
      let updated = false;
      DATA_STRUKTUR.forEach((cur) => {
        if (`${cur.fotoDocId}:${cur.fotoVer || 0}` === cacheKey && cur.foto !== safeUrl) {
          cur.foto = safeUrl;
          updated = true;
        }
      });
      if (updated) invokeCallback("onStruktur", ["renderStruktur"]);
    });
  });
};

const applyStrukturOverride = (rawMembers, db = null) => {
  const nextList = sanitizeStrukturList(rawMembers) || clone(DEFAULT_STRUKTUR_SNAPSHOT);
  nextList.forEach((m) => {
    if (m.fotoDocId) {
      const cached = strukturPhotoCache.get(`${m.fotoDocId}:${m.fotoVer || 0}`);
      if (cached) m.foto = cached;
    }
  });
  DATA_STRUKTUR.splice(0, DATA_STRUKTUR.length, ...nextList);
  invokeCallback("onStruktur", ["renderStruktur"]);
  if (db) resolveStrukturPhotos(db, DATA_STRUKTUR);
};

const applyBillboardOverride = (rawItems) => {
  const cleaned = sanitizeBillboardList(rawItems);
  LIVE_PORTAL.billboard = cleaned !== null ? cleaned : clone(DEFAULT_BILLBOARD);
  invokeCallback("onBillboard", ["renderBillboard"]);
};

const applyLayananOnlineOverride = (rawItems) => {
  const cleaned = sanitizeLayananOnlineList(rawItems);
  LIVE_PORTAL.layananOnline = cleaned !== null ? cleaned : clone(DEFAULT_LAYANAN_ONLINE);
  invokeCallback("onOnline", ["renderLayananOnline"]);
};

const applyFormulirOverride = (rawItems) => {
  const cleaned = sanitizeFormulirList(rawItems);
  LIVE_PORTAL.formulir = cleaned !== null ? cleaned : clone(DEFAULT_FORMULIR);
  invokeCallback("onFormulir", ["renderFormulir"]);
};

const applyLayananOverride = (rawItems) => {
  const cleaned = sanitizeLayananList(rawItems) || clone(DEFAULT_LAYANAN_SNAPSHOT);
  LIVE_PORTAL.layanan = cleaned;
  DATA_LAYANAN.splice(0, DATA_LAYANAN.length, ...cleaned);
  invokeCallback("onLayanan", ["renderLayanan"]);
};

const applyDaruratKontakOverride = (raw) => {
  const cleaned = sanitizeDaruratKontak(raw);
  if (cleaned) {
    LIVE_PORTAL.darurat = cleaned.items;
    LIVE_PORTAL.daruratTarget = { nama: cleaned.targetNama, wa: cleaned.targetWa };
    DATA_DARURAT.splice(0, DATA_DARURAT.length, ...cleaned.items);
    if (typeof KONTAK_TUJUAN_FORM_DARURAT === "object" && KONTAK_TUJUAN_FORM_DARURAT) {
      KONTAK_TUJUAN_FORM_DARURAT.nama = cleaned.targetNama;
      KONTAK_TUJUAN_FORM_DARURAT.wa = cleaned.targetWa;
    }
  } else {
    const defItems = clone(DEFAULT_DARURAT_SNAPSHOT);
    LIVE_PORTAL.darurat = defItems;
    LIVE_PORTAL.daruratTarget = clone(DEFAULT_DARURAT_TARGET);
    DATA_DARURAT.splice(0, DATA_DARURAT.length, ...defItems);
    if (typeof KONTAK_TUJUAN_FORM_DARURAT === "object" && KONTAK_TUJUAN_FORM_DARURAT) {
      KONTAK_TUJUAN_FORM_DARURAT.nama = DEFAULT_DARURAT_TARGET.nama;
      KONTAK_TUJUAN_FORM_DARURAT.wa = DEFAULT_DARURAT_TARGET.wa;
    }
  }
  invokeCallback("onDarurat", ["renderDarurat"]);
};

const applyWaAdminOverride = (raw) => {
  LIVE_PORTAL.waAdmin = sanitizeWaAdmin(raw);
  invokeCallback("onWaAdmin", []);
};

// -------------------------------------------------------------------------
// 6. BACA OVERRIDE LOKAL (MODE DEMO OFFLINE)
// -------------------------------------------------------------------------
export const loadLocalOverrides = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.customStatistik) applyStatistikOverride(data.customStatistik);
    if (data.customIdentitas) applyIdentitasOverride(data.customIdentitas);
    if (data.customKeuangan) applyKeuanganOverride(data.customKeuangan);
    if (data.customStruktur) applyStrukturOverride(data.customStruktur);
    if (data.customBillboard) applyBillboardOverride(data.customBillboard);
    if (data.customLayananOnline) applyLayananOnlineOverride(data.customLayananOnline);
    if (data.customFormulir) applyFormulirOverride(data.customFormulir);
    if (data.customLayanan) applyLayananOverride(data.customLayanan);
    if (data.customDaruratKontak) applyDaruratKontakOverride(data.customDaruratKontak);
    if (data.customWaAdmin) applyWaAdminOverride(data.customWaAdmin);
  } catch {
    // Abaikan parse error
  }
};

// -------------------------------------------------------------------------
// 7. PASANG LISTENER FIRESTORE `siduru_pengaturan` (Return array `unsubs`)
// -------------------------------------------------------------------------
let attached = false;
const unsubs = [];

export const attachPengaturanListeners = (existingDb = null, callbacks = {}) => {
  if (callbacks && typeof callbacks === "object") {
    activeCallbacks = callbacks;
  }
  if (attached) return [];

  if (!isFirebaseConfigured()) {
    loadLocalOverrides();
    return [];
  }

  let db = existingDb;
  if (!db) {
    try {
      const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
      db = getFirestore(app);
    } catch (err) {
      console.warn("SIDURU live-overrides gagal init Firebase:", err?.message || err);
      loadLocalOverrides();
      return [];
    }
  }

  attached = true;
  const col = FIRESTORE_COLLECTIONS.pengaturan;
  const onErr = (label) => (err) => {
    console.warn(`SIDURU pengaturan (${label}):`, err?.code || err?.message);
  };

  const watchDoc = (docName, handler) => {
    unsubs.push(
      onSnapshot(
        doc(db, col, docName),
        (snap) => handler(snap.exists() ? snap.data() : null),
        onErr(docName)
      )
    );
  };

  watchDoc("statistik", (d) => applyStatistikOverride(d));
  watchDoc("identitas", (d) => applyIdentitasOverride(d));
  watchDoc("keuangan", (d) => applyKeuanganOverride(d?.byYear || null));
  watchDoc("struktur", (d) => applyStrukturOverride(d?.members || null, db));
  watchDoc("billboard", (d) => applyBillboardOverride(d?.items ?? null));
  watchDoc("layanan_online", (d) => applyLayananOnlineOverride(d?.items ?? null));
  watchDoc("formulir", (d) => applyFormulirOverride(d?.items ?? null));
  watchDoc("layanan", (d) => applyLayananOverride(d?.items ?? null));
  watchDoc("darurat_kontak", (d) => applyDaruratKontakOverride(d));
  watchDoc("wa_admin", (d) => applyWaAdminOverride(d));

  return unsubs;
};

// Re-export defaults untuk dipakai admin.js tanpa duplikasi
export const SIDURU_DEFAULTS = {
  identitas: DEFAULT_IDENTITAS_SNAPSHOT,
  statistik: DEFAULT_STATISTIK_SNAPSHOT,
  keuangan: DEFAULT_KEUANGAN_SNAPSHOT,
  struktur: DEFAULT_STRUKTUR_SNAPSHOT,
  layanan: DEFAULT_LAYANAN_SNAPSHOT,
  darurat: DEFAULT_DARURAT_SNAPSHOT,
  daruratTarget: DEFAULT_DARURAT_TARGET,
  billboard: DEFAULT_BILLBOARD,
  layananOnline: DEFAULT_LAYANAN_ONLINE,
  formulir: DEFAULT_FORMULIR,
  waAdmin: DEFAULT_WA_ADMIN,
  referensiFormulirUrl: REFERENSI_FORMULIR_INSAN_URL
};