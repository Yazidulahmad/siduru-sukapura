/**
 * =========================================================================
 * BERKAS: js/firebase-config.js
 * FUNGSI: Menghubungkan website GitHub Pages ke database ONLINE Firebase
 *         Firestore serta penyimpanan gambar Cloudinary (Unsigned Upload)
 *         agar unggahan warga (Laporan, Lapak UMKM, Berita, Struktur, &
 *         Pos Darurat) langsung terlihat oleh seluruh warga lainnya.
 * =========================================================================
 *
 * CHECKLIST AKTIVASI MODE ONLINE (100% Gratis — Spark Plan & Cloudinary Free):
 * 1. Di Firebase Console (project: sududu-suka):
 *    - Build -> Authentication -> Get started -> Aktifkan "Anonymous" (untuk warga)
 *      dan "Email/Password" (untuk login Admin di admin.html).
 *    - Build -> Authentication -> Users -> Add user (buat akun email & password admin).
 *    - Build -> Firestore Database -> Create database -> Pasang Security Rules.
 * 2. Di Dashboard Cloudinary (cloud name: e2nxropk):
 *    - Settings -> Upload -> Upload presets -> Pastikan preset "siduru_upload"
 *      memiliki Signing Mode: "Unsigned".
 *
 * CATATAN: Jika ENABLE_FIREBASE diubah ke false, website otomatis kembali
 * ke "Mode Demo Lokal" (data tersimpan di browser perangkat sendiri).
 */

export const ENABLE_FIREBASE = true; // Mode Online Firebase AKTIF

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA205_to-G8jxKDqB449bj4dMstzxBg3MI",
  authDomain: "sududu-suka.firebaseapp.com",
  projectId: "sududu-suka",
  storageBucket: "sududu-suka.firebasestorage.app",
  messagingSenderId: "915550870989",
  appId: "1:915550870989:web:294f8e51cc9dce7787b884"
};

/**
 * Konfigurasi Cloudinary untuk penyimpanan foto (Laporan, Lapak, Berita, & Pegawai).
 * Menggunakan Unsigned Upload Preset agar aman digunakan di GitHub Pages (tanpa API Secret).
 */
export const ENABLE_CLOUDINARY = true; // Mode Upload Cloudinary AKTIF

export const CLOUDINARY_CONFIG = {
  cloudName: "e2nxropk",
  uploadPreset: "siduru_upload",
  folder: "siduru_sukapura" // Subfolder otomatis di Media Library Cloudinary
};

/**
 * Nama koleksi di Firestore Database.
 * Tidak perlu diubah kecuali Anda ingin memisahkan data uji coba vs produksi.
 */
export const FIRESTORE_COLLECTIONS = {
  laporan: "siduru_laporan",
  lapak: "siduru_lapak",
  berita: "siduru_berita",
  darurat: "siduru_darurat",
  pengaturan: "siduru_pengaturan" // Data Keuangan (APBDes), Struktur, & Statistik Desa live
};

/**
 * Pengaturan khusus Halaman Admin (admin.html).
 *
 * - allowedEmails: Kosongkan [] jika semua akun Email/Password yang Anda buat
 *   manual di Firebase Console boleh masuk. Untuk keamanan ekstra, isi email
 *   admin resmi desa, contoh: ["admin@sukapura.desa.id", "sekdes@sukapura.desa.id"].
 * - demoCredentials: HANYA berlaku saat ENABLE_FIREBASE = false (Mode Demo Lokal).
 *   Ketika Firebase aktif, kredensial demo ini otomatis tidak dipakai sama sekali.
 */
export const ADMIN_CONFIG = {
  allowedEmails: [],
  demoCredentials: {
    email: "admin@sukapura.desa.id",
    password: "sukapura2026"
  }
};

/**
 * Fungsi bantu pengecekan apakah admin sudah mengisi konfigurasi Firebase asli.
 */
export const isFirebaseConfigured = () => {
  return (
    ENABLE_FIREBASE === true &&
    FIREBASE_CONFIG &&
    typeof FIREBASE_CONFIG.apiKey === "string" &&
    !FIREBASE_CONFIG.apiKey.startsWith("ISI_") &&
    typeof FIREBASE_CONFIG.projectId === "string" &&
    FIREBASE_CONFIG.projectId.length > 0
  );
};

/**
 * Fungsi bantu pengecekan apakah konfigurasi Cloudinary siap dipakai.
 */
export const isCloudinaryConfigured = () => {
  return (
    ENABLE_CLOUDINARY === true &&
    CLOUDINARY_CONFIG &&
    typeof CLOUDINARY_CONFIG.cloudName === "string" &&
    CLOUDINARY_CONFIG.cloudName.trim().length > 0 &&
    !CLOUDINARY_CONFIG.cloudName.startsWith("ISI_") &&
    typeof CLOUDINARY_CONFIG.uploadPreset === "string" &&
    CLOUDINARY_CONFIG.uploadPreset.trim().length > 0 &&
    !CLOUDINARY_CONFIG.uploadPreset.startsWith("ISI_")
  );
};

/**
 * Utilitas internal: Mengubah Data URL base64 menjadi objek Blob
 * tanpa menggunakan fetch("data:...") agar tetap aman terhadap kebijakan CSP browser.
 */
const dataUrlToBlob = (dataUrl) => {
  const parts = String(dataUrl || "").split(",");
  if (parts.length < 2) {
    throw new Error("Format data gambar tidak valid untuk diunggah.");
  }
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  // Bersihkan spasi/baris baru sebelum decode base64 agar aman di semua browser
  const binary = atob(parts[1].replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
};

/**
 * Mengunggah gambar (Data URL base64 / File / Blob) ke Cloudinary menggunakan
 * Unsigned Upload Preset, lalu mengembalikan URL HTTPS teroptimasi (f_auto,q_auto).
 *
 * @param {string|File|Blob} imageInput - Gambar hasil kompresi atau objek File/Blob.
 * @param {string} [subFolder=""] - Nama subfolder tambahan (mis. "laporan", "lapak", "berita", "struktur").
 * @returns {Promise<string>} URL gambar publik Cloudinary yang siap disimpan ke Firestore.
 */
export const uploadImageToCloudinary = async (imageInput, subFolder = "") => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Konfigurasi Cloudinary belum diaktifkan di js/firebase-config.js.");
  }
  if (!imageInput) {
    throw new Error("Tidak ada gambar yang dipilih untuk diunggah.");
  }

  const cloudName = CLOUDINARY_CONFIG.cloudName.trim();
  const uploadPreset = CLOUDINARY_CONFIG.uploadPreset.trim();
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  const formData = new FormData();
  if (typeof imageInput === "string" && imageInput.startsWith("data:image/")) {
    const blob = dataUrlToBlob(imageInput);
    const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
    formData.append("file", blob, `siduru-${Date.now()}.${ext}`);
  } else {
    formData.append("file", imageInput);
  }

  formData.append("upload_preset", uploadPreset);

  // Rangkai path folder dengan bersih (contoh: "siduru_sukapura/laporan")
  const folderParts = [CLOUDINARY_CONFIG.folder, subFolder]
    .map((s) => String(s || "").trim().replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);
  if (folderParts.length > 0) {
    formData.append("folder", folderParts.join("/"));
  }

  // Batas waktu 30 detik agar tombol kirim tidak berputar selamanya di jaringan lambat
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 30000) : null;

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      body: formData,
      ...(controller ? { signal: controller.signal } : {})
    });
  } catch (networkErr) {
    if (networkErr?.name === "AbortError") {
      throw new Error("Upload foto ke Cloudinary melewati batas waktu. Coba lagi atau pilih foto lebih kecil.");
    }
    throw new Error("Gagal terhubung ke server Cloudinary. Periksa koneksi internet Anda.");
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let errMsg = `Upload Cloudinary gagal (HTTP ${response.status}).`;
    try {
      const errData = await response.json();
      if (errData?.error?.message) {
        errMsg = `Cloudinary: ${errData.error.message}`;
      }
    } catch {
      // Abaikan jika respons error bukan JSON
    }
    throw new Error(errMsg);
  }

  const data = await response.json();
  if (!data?.secure_url) {
    throw new Error("Cloudinary tidak mengembalikan URL gambar yang valid.");
  }

  // Aktifkan optimasi otomatis format (WebP/AVIF) dan kualitas agar hemat kuota warga
  const url = String(data.secure_url);
  if (url.includes("/image/upload/") && !url.includes("/image/upload/f_auto,q_auto/")) {
    return url.replace("/image/upload/", "/image/upload/f_auto,q_auto/");
  }
  return url;
};