/**
 * =========================================================================
 * BERKAS: js/firebase-config.js
 * FUNGSI: Menghubungkan website GitHub Pages ke database ONLINE Firebase
 *         Firestore agar unggahan warga (Laporan, Lapak UMKM, Berita, &
 *         Pos Darurat) langsung terlihat oleh seluruh warga lainnya.
 * =========================================================================
 *
 * CARA MENGAKTIFKAN MODE ONLINE GRATIS (100% Spark Plan, tanpa kartu kredit):
 * 1. Buka https://console.firebase.google.com/ -> Buat Project baru (mis. "siduru-sukapura").
 * 2. Tambahkan Web App (ikon </>), lalu salin nilai apiKey, authDomain, dll.
 * 3. Di menu Build -> Authentication -> Get started -> Aktifkan "Anonymous".
 * 4. Di menu Build -> Firestore Database -> Create database -> Start in test mode
 *    (lalu pasang Security Rules sesuai panduan di README.md agar aman).
 * 5. Tempelkan konfigurasi Firebase Anda di objek FIREBASE_CONFIG di bawah,
 *    lalu ubah `ENABLE_FIREBASE = true`.
 *
 * CATATAN: Selama ENABLE_FIREBASE masih false (atau apiKey belum diisi),
 * website otomatis berjalan aman dalam "Mode Demo Lokal" (data tersimpan di
 * browser perangkat sendiri sehingga tetap bisa dicoba di GitHub Pages).
 */

export const ENABLE_FIREBASE = false; // <-- Ubah menjadi true setelah mengisi konfigurasi di bawah!

export const FIREBASE_CONFIG = {
  // GANTI seluruh nilai di bawah dengan konfigurasi dari Firebase Console Anda:
  apiKey: "ISI_API_KEY_FIREBASE_ANDA",
  authDomain: "siduru-sukapura.firebaseapp.com",
  projectId: "siduru-sukapura",
  storageBucket: "siduru-sukapura.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000000000"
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
  pengaturan: "siduru_pengaturan" // Data Keuangan (APBDes) & Statistik Desa live dari admin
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
 * Fungsi bantu pengecekan apakah admin sudah mengisi konfigurasi asli.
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