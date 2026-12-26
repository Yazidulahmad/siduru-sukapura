/**
 * =========================================================================
 * BERKAS: js/firebase-config.js
 * FUNGSI: Pusat konfigurasi Firebase (Auth + Firestore), pemetaan nama
 *         koleksi lintas Portal Publik & Panel Admin, serta unggah gambar
 *         ke Cloudinary CDN (unsigned upload preset).
 *
 * CATATAN KEAMANAN REPOSITORI PUBLIK:
 *   - Jangan pernah menaruh Cloudinary `api_secret` atau kata sandi admin
 *     di dalam berkas ini.
 *   - Akun & kata sandi admin produksi dikelola melalui:
 *     Firebase Console → Authentication → Sign-in method (Email/Password).
 *   - Aktifkan juga Sign-in method: Anonymous untuk sesi warga di portal publik.
 *   - Bila konfigurasi masih berisi placeholder (`GANTI_...`), aplikasi
 *     otomatis berjalan dalam Mode Demo Lokal (LocalStorage).
 * =========================================================================
 */

// =========================================================================
// 1. KONFIGURASI PROYEK FIREBASE
//    Salin dari: Firebase Console → Project Settings → Your apps (Web)
// =========================================================================
export const FIREBASE_CONFIG = {
  apiKey: "GANTI_DENGAN_API_KEY_FIREBASE",
  authDomain: "GANTI_DENGAN_PROJECT_ID.firebaseapp.com",
  projectId: "GANTI_DENGAN_PROJECT_ID",
  storageBucket: "GANTI_DENGAN_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "GANTI_DENGAN_SENDER_ID",
  appId: "GANTI_DENGAN_APP_ID"
};

// =========================================================================
// 2. PEMETAAN KOLEKSI FIRESTORE (SELARAS 100% DENGAN app.js & admin.js)
// =========================================================================
export const FIRESTORE_COLLECTIONS = {
  // Koleksi operasional warga (real-time)
  laporan: "siduru_laporan",
  lapak: "siduru_lapak",
  berita: "siduru_berita",
  darurat: "siduru_darurat",

  // Koleksi CMS & data pemerintahan
  billboard: "siduru_billboard",
  struktur: "siduru_struktur",
  kontakDarurat: "siduru_kontak_darurat",
  formulir: "siduru_formulir",
  online: "siduru_online",
  layanan: "siduru_layanan",
  keuangan: "siduru_keuangan",
  pengaturan: "siduru_pengaturan"
};

// =========================================================================
// 3. KONFIGURASI CLOUDINARY (OPSIONAL — DISARANKAN UNTUK MULTI-FOTO)
//    Buat Unsigned Upload Preset di:
//    Cloudinary Dashboard → Settings → Upload → Upload presets
//    Batasi format ke jpg/png/webp dan ukuran file wajar.
// =========================================================================
export const CLOUDINARY_CONFIG = {
  cloudName: "GANTI_DENGAN_CLOUD_NAME",
  uploadPreset: "GANTI_DENGAN_UNSIGNED_UPLOAD_PRESET",
  folderPrefix: "siduru"
};

// =========================================================================
// 4. KONFIGURASI AKSES PANEL ADMIN
//    - Kosongkan `allowedEmails: []` jika semua akun Email/Password di
//      proyek Firebase ini merupakan akun admin resmi.
//    - Isi daftar email (huruf kecil) jika ingin pembatasan tambahan di UI.
// =========================================================================
export const ADMIN_CONFIG = {
  allowedEmails: [],
  enableLocalDemoLogin: true,
  demoEmailHint: "admin@sukapura.desa.id"
};

// =========================================================================
// 5. HELPER DETEKSI KONFIGURASI & UNGGAH CLOUDINARY
// =========================================================================

/**
 * Mengecek apakah sebuah nilai konfigurasi sudah diisi dengan nilai asli
 * (bukan kosong atau teks placeholder).
 */
const isValidConfigValue = (val = "") => {
  const s = String(val || "").trim();
  if (!s) return false;
  return !/^(GANTI_|YOUR_|ISI_|PLACEHOLDER|TODO|XXX)/i.test(s);
};

/**
 * Mengembalikan true bila konfigurasi Firebase dasar sudah lengkap.
 */
export const isFirebaseConfigured = () => {
  if (!FIREBASE_CONFIG || typeof FIREBASE_CONFIG !== "object") return false;
  return (
    isValidConfigValue(FIREBASE_CONFIG.apiKey) &&
    isValidConfigValue(FIREBASE_CONFIG.authDomain) &&
    isValidConfigValue(FIREBASE_CONFIG.projectId) &&
    isValidConfigValue(FIREBASE_CONFIG.appId)
  );
};

/**
 * Mengembalikan true bila Cloud Name dan Unsigned Upload Preset Cloudinary valid.
 */
export const isCloudinaryConfigured = () => {
  if (!CLOUDINARY_CONFIG || typeof CLOUDINARY_CONFIG !== "object") return false;
  return (
    isValidConfigValue(CLOUDINARY_CONFIG.cloudName) &&
    isValidConfigValue(CLOUDINARY_CONFIG.uploadPreset)
  );
};

/**
 * Mengunggah data URI base64 atau File/Blob gambar ke Cloudinary CDN
 * menggunakan unsigned upload preset dan mengembalikan URL HTTPS aman.
 *
 * @param {string|Blob|File} fileOrDataUrl - Sumber gambar yang akan diunggah.
 * @param {string} folder - Nama subfolder (mis: "laporan", "lapak", "berita").
 * @returns {Promise<string>} URL `secure_url` gambar di Cloudinary.
 */
export const uploadImageToCloudinary = async (fileOrDataUrl, folder = "umum") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary belum dikonfigurasi pada js/firebase-config.js.");
  }
  if (!fileOrDataUrl) {
    throw new Error("Berkas gambar kosong dan tidak dapat diunggah.");
  }

  const cloudName = String(CLOUDINARY_CONFIG.cloudName).trim();
  const preset = String(CLOUDINARY_CONFIG.uploadPreset).trim();
  const prefix = String(CLOUDINARY_CONFIG.folderPrefix || "siduru")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const cleanFolder = String(folder || "umum")
    .trim()
    .replace(/[^a-zA-Z0-9/_-]/g, "")
    .replace(/^\/+|\/+$/g, "");

  const formData = new FormData();
  formData.append("file", fileOrDataUrl);
  formData.append("upload_preset", preset);
  formData.append("folder", prefix ? `${prefix}/${cleanFolder}` : cleanFolder);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      body: formData,
      signal: controller.signal
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const msg = data?.error?.message || `Unggah gambar gagal (HTTP ${res.status}).`;
      throw new Error(msg);
    }

    const secureUrl = String(data?.secure_url || data?.url || "").trim();
    if (!secureUrl) {
      throw new Error("Respons Cloudinary tidak menyertakan URL gambar.");
    }
    return secureUrl.replace(/^http:\/\//i, "https://");
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("Unggah foto ke Cloudinary melewati batas waktu. Periksa koneksi internet.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};