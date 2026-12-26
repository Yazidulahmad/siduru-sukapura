/**
 * =========================================================================
 * BERKAS: js/firebase-config.js
 * PENTING: Salin nilai asli FIREBASE_CONFIG dan CLOUDINARY_CONFIG.cloudName
 *          dari berkas js/firebase-config.js lama Anda ke bawah ini.
 * =========================================================================
 */

// Ubah ke true setelah nilai FIREBASE_CONFIG asli ditempelkan
export const ENABLE_FIREBASE = true;

export const FIREBASE_CONFIG = {
  apiKey: "GANTI_DENGAN_API_KEY_ASLI",
  authDomain: "GANTI_DENGAN_AUTH_DOMAIN_ASLI",
  projectId: "GANTI_DENGAN_PROJECT_ID_ASLI",
  storageBucket: "GANTI_DENGAN_STORAGE_BUCKET_ASLI",
  messagingSenderId: "GANTI_DENGAN_SENDER_ID_ASLI",
  appId: "GANTI_DENGAN_APP_ID_ASLI"
};

export const FIRESTORE_COLLECTIONS = {
  laporan: "siduru_laporan",
  lapak: "siduru_lapak",
  berita: "siduru_berita",
  darurat: "siduru_darurat",
  pengaturan: "siduru_pengaturan"
};

/**
 * Daftar email admin resmi yang diizinkan mengakses Portal Admin (/admin/).
 * Biarkan kosong [] hanya sementara saat pengujian.
 * Contoh: ["admin.sukapura@gmail.com", "sekdes.sukapura@gmail.com"]
 */
export const ADMIN_CONFIG = {
  allowedEmails: []
};

// Ubah ke true setelah cloudName asli ditempelkan
export const ENABLE_CLOUDINARY = true;

export const CLOUDINARY_CONFIG = {
  cloudName: "GANTI_DENGAN_CLOUD_NAME_ASLI",
  uploadPreset: "siduru_upload",
  folderPrefix: "siduru-sukapura"
};

const hasPlaceholder = (val = "") => {
  const s = String(val || "").trim();
  return !s || s.startsWith("GANTI_") || s.includes("YOUR_");
};

export const isFirebaseConfigured = () =>
  Boolean(
    ENABLE_FIREBASE &&
      FIREBASE_CONFIG &&
      !hasPlaceholder(FIREBASE_CONFIG.apiKey) &&
      !hasPlaceholder(FIREBASE_CONFIG.projectId) &&
      !hasPlaceholder(FIREBASE_CONFIG.authDomain)
  );

export const isCloudinaryConfigured = () =>
  Boolean(
    ENABLE_CLOUDINARY &&
      CLOUDINARY_CONFIG &&
      !hasPlaceholder(CLOUDINARY_CONFIG.cloudName) &&
      !hasPlaceholder(CLOUDINARY_CONFIG.uploadPreset)
  );

/**
 * Mengunggah gambar (dataUrl Base64 atau File/Blob) ke Cloudinary Unsigned Preset.
 */
export const uploadImageToCloudinary = async (source, category = "umum") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary belum dikonfigurasi pada js/firebase-config.js.");
  }
  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    CLOUDINARY_CONFIG.cloudName
  )}/image/upload`;

  const fd = new FormData();
  fd.append("file", source);
  fd.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  const folder = `${CLOUDINARY_CONFIG.folderPrefix || "siduru"}/${category}`.replace(
    /[^a-zA-Z0-9/_-]/g,
    ""
  );
  fd.append("folder", folder);

  const res = await fetch(url, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    throw new Error(data?.error?.message || "Gagal mengunggah foto ke Cloudinary.");
  }
  return data.secure_url;
};

/**
 * Mengunggah dokumen formulir (PDF/DOC/DOCX) ke Cloudinary endpoint auto.
 * Catatan: Preset unsigned 'siduru_upload' harus mengizinkan tipe raw/auto.
 */
export const uploadFileToCloudinary = async (file, category = "formulir") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary belum dikonfigurasi. Gunakan opsi Link Unduhan Langsung.");
  }
  if (!file) throw new Error("Pilih berkas dokumen terlebih dahulu.");
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Ukuran berkas formulir maksimal 10 MB.");
  }

  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    CLOUDINARY_CONFIG.cloudName
  )}/auto/upload`;

  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  const folder = `${CLOUDINARY_CONFIG.folderPrefix || "siduru"}/${category}`.replace(
    /[^a-zA-Z0-9/_-]/g,
    ""
  );
  fd.append("folder", folder);

  const res = await fetch(url, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    const msg = data?.error?.message || "Upload dokumen ditolak oleh preset Cloudinary.";
    throw new Error(
      `${msg} — Tip: Anda dapat menyimpan PDF di Google Drive atau folder /formulir/ GitHub lalu tempel tautannya.`
    );
  }
  return {
    url: data.secure_url,
    bytes: data.bytes || file.size,
    format: data.format || (file.name.split(".").pop() || "file").toUpperCase()
  };
};