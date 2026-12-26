/**
 * =========================================================================
 * BERKAS: js/firebase-config.js
 * FUNGSI: Konfigurasi koneksi online Firebase (project: sududu-suka),
 *         Cloudinary unsigned upload (cloud: e2nxropk), daftar koleksi
 *         Firestore, serta whitelist email Admin resmi.
 *
 * CATATAN KEAMANAN GITHUB PAGES:
 * - apiKey Firebase di sisi klien bersifat publik (normal pada web statis).
 * - JANGAN PERNAH menulis kata sandi Admin produksi di berkas ini.
 *   Buat akun admin@sukapura.desa.id beserta kata sandinya langsung di:
 *   Firebase Console -> Build -> Authentication -> Users -> Add user.
 * - Matikan fitur pendaftaran akun baru (User sign-up) & kunci
 *   Firestore Rules memakai berkas firestore.rules yang disediakan.
 * =========================================================================
 */

// -------------------------------------------------------------------------
// 1. SAKELAR UTAMA KONEKSI FIREBASE
// -------------------------------------------------------------------------
export const ENABLE_FIREBASE = true;

// -------------------------------------------------------------------------
// 2. KONFIGURASI PROYEK FIREBASE (sududu-suka)
// -------------------------------------------------------------------------
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA205_to-G8jxKDqB449bj4dMstzxBg3MI",
  authDomain: "sududu-suka.firebaseapp.com",
  projectId: "sududu-suka",
  storageBucket: "sududu-suka.firebasestorage.app",
  messagingSenderId: "915550870989",
  appId: "1:915550870989:web:294f8e51cc9dce7787b884"
};

// -------------------------------------------------------------------------
// 3. KONFIGURASI CLOUDINARY (Unggah Foto & Dokumen Formulir)
// -------------------------------------------------------------------------
export const CLOUDINARY_CONFIG = {
  cloudName: "e2nxropk",
  uploadPreset: "siduru_upload",
  folder: "siduru"
};

// -------------------------------------------------------------------------
// 4. NAMA KOLEKSI FIRESTORE
// -------------------------------------------------------------------------
export const FIRESTORE_COLLECTIONS = {
  laporan: "siduru_laporan",
  lapak: "siduru_lapak",
  berita: "siduru_berita",
  darurat: "siduru_darurat",
  pengaturan: "siduru_pengaturan"
};

// -------------------------------------------------------------------------
// 5. KONFIGURASI PANEL ADMIN RESMI
//    demoCredentials hanya dipakai bila ENABLE_FIREBASE = false (offline).
//    Kata sandi produksi TIDAK disimpan di repositori publik.
// -------------------------------------------------------------------------
export const ADMIN_CONFIG = {
  allowedEmails: ["admin@sukapura.desa.id"],
  demoCredentials: {
    email: "admin@sukapura.desa.id",
    password: "demo-lokal-non-produksi"
  }
};

// -------------------------------------------------------------------------
// 6. HELPER PEMERIKSAAN KONFIGURASI
// -------------------------------------------------------------------------
export const isFirebaseConfigured = () => {
  if (!ENABLE_FIREBASE) return false;
  const apiKey = String(FIREBASE_CONFIG?.apiKey || "").trim();
  const projectId = String(FIREBASE_CONFIG?.projectId || "").trim();
  return Boolean(
    apiKey &&
      projectId &&
      !apiKey.includes("GANTI_DENGAN") &&
      !projectId.includes("GANTI_DENGAN")
  );
};

export const isCloudinaryConfigured = () => {
  const cloudName = String(CLOUDINARY_CONFIG?.cloudName || "").trim();
  const uploadPreset = String(CLOUDINARY_CONFIG?.uploadPreset || "").trim();
  return Boolean(
    cloudName &&
      uploadPreset &&
      !cloudName.includes("GANTI_DENGAN") &&
      !uploadPreset.includes("GANTI_DENGAN")
  );
};

// -------------------------------------------------------------------------
// 7. HELPER KONVERSI DATA URL -> BLOB (Mendeteksi JPG / PNG / WEBP / GIF)
// -------------------------------------------------------------------------
const dataUrlToBlobInfo = (dataUrl) => {
  const str = String(dataUrl || "");
  const match = str.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
  if (!match) {
    throw new Error("Format gambar tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.");
  }
  const rawSubtype = match[1].toLowerCase();
  const mime = rawSubtype === "jpg" ? "image/jpeg" : `image/${rawSubtype}`;
  const ext = rawSubtype === "jpeg" ? "jpg" : rawSubtype;

  const byteString = atob(match[2]);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    bytes[i] = byteString.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mime }), ext };
};

// -------------------------------------------------------------------------
// 8. UNGGAH GAMBAR KE CLOUDINARY (Laporan, Lapak, Berita, Billboard, Pegawai)
// -------------------------------------------------------------------------
export const uploadImageToCloudinary = async (source, subfolder = "umum") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary belum dikonfigurasi di js/firebase-config.js.");
  }

  let filePayload = null;
  let fileName = `siduru-${Date.now()}.jpg`;

  if (typeof source === "string" && source.startsWith("data:image/")) {
    const { blob, ext } = dataUrlToBlobInfo(source);
    filePayload = blob;
    fileName = `siduru-${subfolder}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  } else if (source instanceof Blob) {
    const rawName = typeof source.name === "string" ? source.name : "";
    const extMatch = rawName.match(/\.(jpe?g|png|webp|gif)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
    filePayload = source;
    fileName = `siduru-${subfolder}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  } else {
    throw new Error("Berkas gambar tidak valid.");
  }

  if (filePayload.size > 8 * 1024 * 1024) {
    throw new Error("Ukuran gambar melebihi batas 8 MB setelah kompresi.");
  }

  const cleanFolder = `${CLOUDINARY_CONFIG.folder}/${String(subfolder || "umum").replace(/[^a-z0-9/_-]/gi, "")}`;
  const formData = new FormData();
  formData.append("file", filePayload, fileName);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  formData.append("folder", cleanFolder);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CONFIG.cloudName)}/image/upload`;
  const resp = await fetch(endpoint, { method: "POST", body: formData });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || !data.secure_url) {
    const errMsg = data?.error?.message || `Gagal mengunggah gambar (HTTP ${resp.status}).`;
    throw new Error(errMsg);
  }

  return data.secure_url;
};

// -------------------------------------------------------------------------
// 9. UNGGAH DOKUMEN FORMULIR KE CLOUDINARY (PDF / DOC / DOCX / JPG / PNG)
//    Catatan: Pada akun Cloudinary gratis, aktifkan opsi
//    "Allow delivery of PDF and ZIP files" di Settings -> Security.
// -------------------------------------------------------------------------
const ALLOWED_DOC_EXT = /\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png|webp)$/i;

export const uploadDocumentToCloudinary = async (file, subfolder = "formulir") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary belum dikonfigurasi di js/firebase-config.js.");
  }
  if (!file || !(file instanceof Blob)) {
    throw new Error("Pilih berkas dokumen terlebih dahulu.");
  }

  const origName = String(file.name || `formulir-${Date.now()}.pdf`);
  if (!ALLOWED_DOC_EXT.test(origName)) {
    throw new Error("Format berkas harus PDF, DOC, DOCX, XLS, XLSX, JPG, PNG, atau WEBP.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Ukuran maksimal dokumen adalah 10 MB.");
  }

  const cleanFolder = `${CLOUDINARY_CONFIG.folder}/${String(subfolder || "formulir").replace(/[^a-z0-9/_-]/gi, "")}`;
  const formData = new FormData();
  formData.append("file", file, origName);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  formData.append("folder", cleanFolder);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CONFIG.cloudName)}/auto/upload`;
  const resp = await fetch(endpoint, { method: "POST", body: formData });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || !data.secure_url) {
    const errMsg = data?.error?.message || `Gagal mengunggah dokumen (HTTP ${resp.status}).`;
    throw new Error(errMsg);
  }

  const extMatch = origName.match(/\.([a-z0-9]+)$/i);
  return {
    url: data.secure_url,
    fileName: origName,
    fileType: (data.format || (extMatch ? extMatch[1] : "PDF")).toUpperCase(),
    fileSize: Number(data.bytes || file.size || 0)
  };
};