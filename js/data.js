/**
 * =========================================================================
 * BERKAS: js/data.js
 * =========================================================================
 * >>> PUSAT PENGEDITAN UTAMA ADMIN DESA SUKAPURA <<<
 *
 * Anda HANYA perlu mengedit file ini untuk:
 *   1. Mengganti Nama Desa, Alamat, Jam Layanan, Email, & Link Google Maps.
 *   2. Mengganti Logo (bisa pakai file lokal di folder assets/logo/).
 *   3. Mengganti NAMA, JABATAN, NOMOR WHATSAPP, & FOTO pegawai / kader posyandu.
 *   4. Mengganti NOMOR WHATSAPP Ambulance, Penanggung Jawab Pos, & Damkar.
 *   5. Menambah / mengedit Berita awal, Data APBDes, Alur Surat, & Contoh Lapak.
 *
 * -------------------------------------------------------------------------
 * CARA MENAMBAHKAN FOTO PEGAWAI / UMKM / BERITA:
 * -------------------------------------------------------------------------
 *   Langkah 1: Siapkan foto (.jpg / .png / .webp), disarankan ukuran kecil
 *              (< 300 KB, rasio kotak 1:1 untuk pegawai, 16:9 untuk UMKM).
 *   Langkah 2: Upload foto ke folder repository GitHub:  assets/foto/
 *              Contoh:  assets/foto/kades.jpg
 *                       assets/foto/sekdes.jpg
 *                       assets/foto/warung-teh-neng.jpg
 *   Langkah 3: Tulis jalurnya di kolom  foto: './assets/foto/kades.jpg'
 *              (Gunakan awalan './assets/...' agar jalan di GitHub Pages!)
 *   Tips:      Jika kolom foto dikosongkan ('') atau file foto belum diupload,
 *              website OTOMATIS menampilkan inisial nama / ikon rapi (tidak error).
 *
 * -------------------------------------------------------------------------
 * CARA MENGGANTI NOMOR WHATSAPP:
 * -------------------------------------------------------------------------
 *   Tulis nomor dengan format '0812xxxxxxxx' atau '62812xxxxxxxx' (tanpa spasi/strip).
 *   Sistem otomatis mengubahnya menjadi tautan https://wa.me/628...
 * =========================================================================
 */

// =========================================================================
// BAGIAN 1: IDENTITAS RESMI, LOGO, MAPS & STATISTIK HERO DESA
// =========================================================================
export const IDENTITAS_DESA = {
  namaPlatform: "SIDURU",
  akronimPanjang: "Sistem Informasi Desa Unggul Rempug Uninga",
  namaDesa: "Desa Sukapura",
  namaPemdes: "Pemerintah Desa Sukapura",
  kecamatan: "Kec. Rawamerta",
  kabupaten: "Kab. Karawang",
  provinsi: "Jawa Barat",
  kodePos: "41382",
  alamatLengkap: "Desa Sukapura, Kecamatan Rawamerta, Kabupaten Karawang, Jawa Barat 41382",
  alamatSingkat: "Desa Sukapura, Kec. Rawamerta, Kab. Karawang 41382",
  wilayahRingkas: "Rawamerta, Kabupaten Karawang 41382",
  jamLayananTopbar: "Senin–Jumat: 08.00–15.00 WIB",
  jamLayananDetail: "Senin – Jumat, 08.00 – 15.00 WIB (Pos Ambulance Siaga 24 Jam)",
  emailResmi: "pemdes.sukapura@rawamerta.karawangkab.go.id", // <-- Ganti jika punya email desa aktif
  googleMapsUrl: "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9",
  tahunCopyright: "2026",

  // -----------------------------------------------------------------------
  // GANTI LOGO DI SINI:
  // Anda bisa memakai URL Wikimedia di bawah, ATAU upload file PNG transparan
  // ke folder assets/logo/ lalu ubah menjadi:
  //   kemendes: './assets/logo/logo-kemendes.png',
  //   karawang: './assets/logo/logo-karawang.png',
  // -----------------------------------------------------------------------
  logo: {
    kemendes: "https://commons.wikimedia.org/wiki/Special:FilePath/Logo_Kementerian_Desa_dan_Pembangunan_Daerah_Tertinggal_Republik_Indonesia_(2024).svg?width=160",
    karawang: "https://commons.wikimedia.org/wiki/Special:FilePath/LAMBANG_KABUPATEN_KARAWANG.svg?width=160"
  },

  // Statistik ringkas yang tampil di kotak Hero Beranda
  statistik: {
    penduduk: "4.628",      // <-- Ganti sesuai jumlah penduduk terbaru
    kk: "±1.410 KK",        // <-- Ganti sesuai jumlah KK
    dusun: "3 Dusun",       // <-- Ganti jumlah dusun
    rwRt: "6 RW • 18 RT"    // <-- Ganti jumlah RW & RT
  }
};

// =========================================================================
// BAGIAN 2: STRUKTUR ORGANISASI DESA (NAMA, JABATAN, FOTO & NOMOR WA)
// =========================================================================
// PETUNJUK PENTING:
// - Ganti nilai  nama: '...'    untuk mengubah nama pegawai/kader.
// - Ganti nilai  wa: '...'      dengan nomor WhatsApp aktif pegawai.
// - Ganti nilai  foto: ''       menjadi './assets/foto/nama-file.jpg'
//   (pastikan file sudah diupload ke folder assets/foto/ di GitHub).
// - Nilai  baganSlot  ('kades', 'sekdes', 'staf1'..'staf4') menentukan siapa
//   yang muncul di Bagan Pimpinan Inti di atas daftar kartu pegawai.
// - Anda bebas menambah/menghapus baris pegawai sesuai kebutuhan desa.
// =========================================================================
export const DATA_STRUKTUR = [
  // --- PIMPINAN & PERANGKAT DESA ---
  {
    id: "s1",
    baganSlot: "kades", // Muncul di puncak bagan pimpinan
    nama: "Dadan Padriawan", // <-- GANTI NAMA KEPALA DESA
    jabatan: "Kepala Desa",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Pemerintah Desa Sukapura",
    tugas: "Pimpinan penyelenggaraan pemerintahan, pembangunan & pembinaan warga.",
    wa: "081200000101", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kades.jpg'
    color: ["#064e3b", "#047857"]
  },
  {
    id: "s2",
    baganSlot: "sekdes", // Muncul di tingkat Sekretaris Desa
    nama: "H. Asep Saepudin, S.IP", // <-- GANTI NAMA SEKDES
    jabatan: "Sekretaris Desa (Sekdes)",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Kantor Desa Sukapura",
    tugas: "Koordinator administrasi, surat-menyurat & pelaporan pemerintahan.",
    wa: "081200000102", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/sekdes.jpg'
    color: ["#047857", "#059669"]
  },
  {
    id: "s3",
    baganSlot: "staf1", // Kotak 1 di baris Kasi/Kaur bagan
    nama: "Ujang Kartono", // <-- GANTI NAMA
    jabatan: "Kasi Pemerintahan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Pelayanan Kependudukan",
    tugas: "KK, KTP-el, Surat Pindah, Pertanahan & Administrasi RT/RW.",
    wa: "081200000103", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kasi-pemerintahan.jpg'
    color: ["#0f766e", "#0d9488"]
  },
  {
    id: "s4",
    baganSlot: "staf2", // Kotak 2 di baris Kasi/Kaur bagan
    nama: "Siti Rahmawati", // <-- GANTI NAMA
    jabatan: "Kasi Kesra & Pelayanan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Sosial & Kesehatan",
    tugas: "BPJS PBI, Bansos, SKTM, Posyandu & keagamaan desa.",
    wa: "081200000104", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kasi-kesra.jpg'
    color: ["#047857", "#10b981"]
  },
  {
    id: "s5",
    baganSlot: "staf3", // Kotak 3 di baris Kasi/Kaur bagan
    nama: "Dedi Suryadi", // <-- GANTI NAMA
    jabatan: "Kaur Keuangan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Keuangan / APBDes",
    tugas: "Pengelolaan kas desa, SISKEUDES & transparansi APBDes.",
    wa: "081200000105", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kaur-keuangan.jpg'
    color: ["#b45309", "#d97706"]
  },
  {
    id: "s6",
    baganSlot: "staf4", // Kotak 4 di baris Kasi/Kaur bagan
    nama: "Nita Nurhasanah", // <-- GANTI NAMA
    jabatan: "Kaur Perencanaan & Umum",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Aset & Musdes",
    tugas: "Penyusunan RKPDes, dokumentasi & pengadaan aset kantor.",
    wa: "081200000106", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kaur-umum.jpg'
    color: ["#0369a1", "#0284c7"]
  },

  // --- BPD & LEMBAGA DESA ---
  {
    id: "s7",
    nama: "H. Eman Sulaeman", // <-- GANTI NAMA KETUA BPD
    jabatan: "Ketua BPD",
    kategori: "BPD & Lembaga",
    wilayah: "Badan Permusyawaratan Desa",
    tugas: "Menampung aspirasi warga & pengawasan kinerja pemerintah desa.",
    wa: "081200000201", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/ketua-bpd.jpg'
    color: ["#4338ca", "#6366f1"]
  },
  {
    id: "s8",
    nama: "Maman Firmansyah", // <-- GANTI NAMA KETUA KARANG TARUNA
    jabatan: "Ketua Karang Taruna",
    kategori: "BPD & Lembaga",
    wilayah: "Kepemudaan Desa",
    tugas: "Kegiatan sosial kepemudaan, olahraga, UMKM muda & tanggap bencana.",
    wa: "081200000202", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/karang-taruna.jpg'
    color: ["#0e7490", "#06b6d4"]
  },
  {
    id: "s9",
    nama: "Wahyu Hidayat", // <-- GANTI NAMA KOORDINATOR LINMAS
    jabatan: "Koordinator Linmas",
    kategori: "BPD & Lembaga",
    wilayah: "Keamanan & Pos Siaga",
    tugas: "Pengamanan ketertiban umum & siaga bencana wilayah Sukapura.",
    wa: "081200000203", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/linmas.jpg'
    color: ["#334155", "#475569"]
  },

  // --- KEPALA DUSUN & RT/RW ---
  {
    id: "s10",
    nama: "Endang Supriatna", // <-- GANTI NAMA KADUS I
    jabatan: "Kepala Dusun I",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura I (RW 01–02)",
    tugas: "Koordinasi pelayanan warga & ronda malam wilayah Dusun I.",
    wa: "081200000301", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kadus-1.jpg'
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s11",
    nama: "Tatang Kusnadi", // <-- GANTI NAMA KADUS II
    jabatan: "Kepala Dusun II",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura II (RW 03–04)",
    tugas: "Koordinasi saluran irigasi, PJU & layanan pengantar Dusun II.",
    wa: "081200000302", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kadus-2.jpg'
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s12",
    nama: "Agus Setiawan", // <-- GANTI NAMA KADUS III
    jabatan: "Kepala Dusun III",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura III (RW 05–06)",
    tugas: "Koordinasi pembangunan fisik & surat pengantar Dusun III.",
    wa: "081200000303", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kadus-3.jpg'
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s13",
    nama: "Sarmedi", // <-- GANTI NAMA KETUA RW/RT
    jabatan: "Ketua RW 01 / RT 01",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun I Blok Masjid",
    tugas: "Surat pengantar RT/RW, data warga pendatang & kerja bakti.",
    wa: "081200000304", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/rw-01.jpg'
    color: ["#374151", "#6b7280"]
  },
  {
    id: "s14",
    nama: "Iwan Kurniawan", // <-- GANTI NAMA KETUA RW/RT
    jabatan: "Ketua RW 03 / RT 07",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun II Pinggir Saluran",
    tugas: "Koordinator gotong royong irigasi & laporan penerangan jalan.",
    wa: "081200000305", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/rw-03.jpg'
    color: ["#374151", "#6b7280"]
  },

  // --- BIDAN DESA & KADER POSYANDU ---
  {
    id: "s15",
    nama: "Bd. Ratna Dewi, A.Md.Keb", // <-- GANTI NAMA BIDAN DESA
    jabatan: "Bidan Desa",
    kategori: "Kader Posyandu",
    wilayah: "Polindes Sukapura",
    tugas: "Layanan KIA, ibu hamil, imunisasi balita & konsultasi stunting.",
    wa: "081200000401", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/bidan-desa.jpg'
    color: ["#be185d", "#ec4899"]
  },
  {
    id: "s16",
    nama: "Hj. Euis Komalasari", // <-- GANTI NAMA KADER
    jabatan: "Ketua Kader Posyandu Mawar",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura I",
    tugas: "Penimbangan balita, PMT & pendataan kesehatan keluarga.",
    wa: "081200000402", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kader-mawar.jpg'
    color: ["#db2777", "#f472b6"]
  },
  {
    id: "s17",
    nama: "Yanti Suryanti", // <-- GANTI NAMA KADER
    jabatan: "Kader Posyandu Melati",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura II",
    tugas: "Pemeriksaan rutin balita, remaja putri & posbindu lansia.",
    wa: "081200000403", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kader-melati.jpg'
    color: ["#c026d3", "#e879f9"]
  },
  {
    id: "s18",
    nama: "Lilis Suryani", // <-- GANTI NAMA KADER
    jabatan: "Kader Posyandu Anggrek",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura III",
    tugas: "Pendampingan ibu hamil & distribusi vitamin A.",
    wa: "081200000404", // <-- GANTI NOMOR WHATSAPP
    foto: "", // <-- TAMBAH FOTO: './assets/foto/kader-anggrek.jpg'
    color: ["#9333ea", "#c084fc"]
  }
];

// =========================================================================
// BAGIAN 3: NOMOR KONTAK FORMULIR & KARTU POS DARURAT
// =========================================================================
// Nomor tujuan otomatis ketika warga mengisi Formulir Permintaan Ambulance
export const KONTAK_TUJUAN_FORM_DARURAT = {
  waAmbulance: "081200000911",       // <-- GANTI dengan WA Sopir / PJ Ambulance Desa
  waKoordinatorDamkar: "081200000101", // <-- GANTI dengan WA Kades / PJ Pos Desa
  telDamkarResmi: "0267402117"       // <-- Nomor Damkar Kabupaten Karawang
};

export const DATA_DARURAT = [
  {
    nama: "Ambulance Desa Sukapura",
    badge: "SIAGA 24 JAM",
    pj: "PJ: Pak Wahyu Hidayat & Sopir Siaga", // <-- GANTI NAMA PENANGGUNG JAWAB
    nomor: "081200000911",                    // <-- GANTI NOMOR WA/TELEPON AMBULANCE
    tampilNomor: "0812-0000-0911",            // <-- GANTI TEKS NOMOR YANG DITAMPILKAN
    deskripsi: "Penjemputan pasien darurat, rujukan Puskesmas Rawamerta / RSUD Karawang, persalinan & layanan kedukaan.",
    icon: "fa-truck-medical",
    warna: "border-red-500 bg-red-50/40",
    btnWarna: "bg-red-600 hover:bg-red-700",
    isWA: true
  },
  {
    nama: "Pemadam Kebakaran (Damkar) Karawang",
    badge: "RESMI / BEBAS PULSA",
    pj: "Dinas Damkar & Penyelamatan Karawang",
    nomor: "0267402117",
    tampilNomor: "0267-402117 / 113",
    deskripsi: "Penanganan kebakaran rumah/lahan, evakuasi hewan berbisa, sarang tawon & pohon tumbang.",
    icon: "fa-fire-extinguisher",
    warna: "border-orange-500 bg-orange-50/40",
    btnWarna: "bg-orange-600 hover:bg-orange-700",
    altTel: "113",
    isWA: false
  },
  {
    nama: "Polsek Rawamerta",
    badge: "KEAMANAN WILAYAH",
    pj: "Sentra Pelayanan Kepolisian Terpadu",
    nomor: "02677002110",
    tampilNomor: "0267-7002110",
    deskripsi: "Laporan tindak kriminal, kecelakaan lalu lintas wilayah Rawamerta & gangguan ketertiban.",
    icon: "fa-shield-halved",
    warna: "border-slate-600 bg-slate-50",
    btnWarna: "bg-slate-800 hover:bg-slate-900",
    isWA: false
  },
  {
    nama: "Call Center Darurat Terpadu",
    badge: "24 JAM GRATIS",
    pj: "Layanan Darurat Nasional",
    nomor: "112",
    tampilNomor: "112",
    deskripsi: "Panggilan bebas pulsa dari semua operator seluler untuk kondisi darurat jiwa & bencana.",
    icon: "fa-phone-volume",
    warna: "border-rose-600 bg-rose-50/40",
    btnWarna: "bg-rose-700 hover:bg-rose-800",
    isWA: false
  },
  {
    nama: "PMI Kabupaten Karawang",
    badge: "KEMANUSIAAN & DARAH",
    pj: "Unit Donor Darah & Evakuasi",
    nomor: "0267405190",
    tampilNomor: "0267-405190",
    deskripsi: "Informasi stok darah darurat, bantuan kebencanaan & layanan medis kemanusiaan.",
    icon: "fa-droplet",
    warna: "border-red-400 bg-white",
    btnWarna: "bg-red-700 hover:bg-red-800",
    isWA: false
  },
  {
    nama: "Penanggung Jawab Pos Desa / Kades",
    badge: "KOORDINASI DARURAT",
    pj: "PJ: Kades / Linmas Desa Sukapura", // <-- GANTI NAMA PJ POS DESA
    nomor: "081200000101",                  // <-- GANTI NOMOR WA PJ POS
    tampilNomor: "0812-0000-0101",          // <-- GANTI TEKS NOMOR
    deskripsi: "Koordinasi cepat bila membutuhkan mobil operasional desa atau evakuasi darurat malam hari.",
    icon: "fa-headset",
    warna: "border-emerald-600 bg-emerald-50/40",
    btnWarna: "bg-desa-700 hover:bg-desa-800",
    isWA: true
  }
];

// =========================================================================
// BAGIAN 4: BERITA & INFORMASI AWAL DESA (BISA TAMBAH FOTO BERITA)
// =========================================================================
export const SEED_BERITA = [
  {
    id: "seed-b1",
    judul: "Transisi Kepemimpinan Pasca Pilkades Sukapura 2026: Komitmen Pelayanan Digital Melalui SIDURU",
    kategori: "Pemerintahan",
    penulis: "Redaksi Pemdes Sukapura",
    tanggal: new Date("2026-12-18T09:00:00").getTime(),
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/berita-pilkades.jpg'
    isi: "Menindaklanjuti selesainya rangkaian Pemilihan Kepala Desa Sukapura Kecamatan Rawamerta tahun 2026, Pemerintah Desa menegaskan komitmen merangkul seluruh elemen masyarakat tanpa sekat. Platform SIDURU (Sistem Informasi Desa Unggul Rempug Uninga) diluncurkan sebagai sarana keterbukaan APBDes, pelaporan fasilitas umum secara online, layanan pos darurat 24 jam, serta katalog promosi UMKM warga desa.",
    isSeed: true
  },
  {
    id: "seed-b2",
    judul: "Jadwal Posyandu Balita, Ibu Hamil & Lansia Bulan Januari 2027 di 3 Dusun",
    kategori: "Kesehatan",
    penulis: "Bidan Desa & Kader Posyandu",
    tanggal: new Date("2026-12-20T08:30:00").getTime(),
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/berita-posyandu.jpg'
    isi: "Dihimbau kepada seluruh orang tua balita, ibu hamil, dan lansia Desa Sukapura untuk hadir membawa buku KIA/KTP pada jadwal berikut:\n\n• Posyandu Mawar (Dusun I): Selasa, 5 Januari 2027 (08.00–11.30 WIB)\n• Posyandu Melati (Dusun II): Rabu, 6 Januari 2027 (08.00–11.30 WIB)\n• Posyandu Anggrek (Dusun III): Kamis, 7 Januari 2027 (08.00–11.30 WIB)\n\nTersedia pemberian Vitamin A, pengukuran tinggi/berat badan pencegahan stunting, serta cek tensi dan gula darah gratis.",
    isSeed: true
  },
  {
    id: "seed-b3",
    judul: "Normalisasi & Pengerukan Saluran Irigasi Sekunder Jelang Puncak Musim Hujan",
    kategori: "Pembangunan",
    penulis: "Kaur Perencanaan Desa",
    tanggal: new Date("2026-12-12T10:15:00").getTime(),
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/berita-irigasi.jpg'
    isi: "Pemerintah Desa Sukapura bersama Kelompok Tani dan Linmas melaksanakan pengerukan endapan lumpur sepanjang 850 meter di jalur irigasi Dusun II dan Dusun III. Langkah ini guna memperlancar pasokan air pertanian sekaligus mengurangi risiko genangan di pemukiman warga saat curah hujan tinggi.",
    isSeed: true
  },
  {
    id: "seed-b4",
    judul: "Pendaftaran Gratis Lapak Warga & Pendampingan Sertifikasi Halal/NIB Pelaku UMKM",
    kategori: "Ekonomi & UMKM",
    penulis: "Kasi Kesra & Pelayanan",
    tanggal: new Date("2026-12-10T14:00:00").getTime(),
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/berita-umkm.jpg'
    isi: "Bagi warga Desa Sukapura yang memiliki usaha kuliner, toko kelontong, bengkel, hasil pertanian, atau jasa lainnya, silakan daftarkan usaha Anda pada menu Lapak Warga di SIDURU agar langsung terhubung WhatsApp pembeli. Tim pendamping desa juga siap membantu penerbitan Surat Keterangan Usaha (SKU) dan NIB gratis.",
    isSeed: true
  }
];

// =========================================================================
// BAGIAN 5: DATA KEUANGAN DESA / APBDES (TAMBAH TAHUN BARU DI SINI)
// =========================================================================
// Tips: Jika menambahkan kunci '2027', dropdown & persentase Hero otomatis ikut update!
export const DATA_KEUANGAN = {
  "2026": [
    { kode: "4.1.1", tipe: "Pendapatan", bidang: "Pendapatan Asli Desa", uraian: "PADes (Sewa Tanah Kas Desa & Pasar Desa)", pagu: 68500000, realisasi: 64200000 },
    { kode: "4.2.1", tipe: "Pendapatan", bidang: "Dana Desa (DD)", uraian: "Dana Desa Transfer APBN TA 2026", pagu: 942000000, realisasi: 847800000 },
    { kode: "4.2.2", tipe: "Pendapatan", bidang: "Bagi Hasil Pajak", uraian: "Bagian Hasil Pajak & Retribusi Daerah Karawang", pagu: 94500000, realisasi: 81900000 },
    { kode: "4.2.3", tipe: "Pendapatan", bidang: "Alokasi Dana Desa (ADD)", uraian: "Alokasi Dana Desa Kab. Karawang", pagu: 468000000, realisasi: 421200000 },
    { kode: "4.2.4", tipe: "Pendapatan", bidang: "Bantuan Keuangan Provinsi", uraian: "Banprov Jawa Barat (Peningkatan Infrastruktur)", pagu: 130000000, realisasi: 130000000 },
    { kode: "5.1.1", tipe: "Belanja", bidang: "Penyelenggaraan Pemerintahan", uraian: "Siltap & Tunjangan Kades, Perangkat Desa & BPD", pagu: 432000000, realisasi: 392500000 },
    { kode: "5.1.2", tipe: "Belanja", bidang: "Penyelenggaraan Pemerintahan", uraian: "Operasional Kantor Desa & Digitalisasi SIDURU", pagu: 68000000, realisasi: 61400000 },
    { kode: "5.2.1", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Rabat Beton Jalan Lingkungan Dusun I & II (420 m)", pagu: 315000000, realisasi: 289000000 },
    { kode: "5.2.2", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Normalisasi Drainase & Pengerukan Irigasi Pertanian", pagu: 164000000, realisasi: 152500000 },
    { kode: "5.2.3", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Pengadaan & Perbaikan 28 Titik Lampu PJU Tenaga Surya", pagu: 92000000, realisasi: 78200000 },
    { kode: "5.2.4", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Penyelenggaraan Posyandu, PMT Balita & Cegah Stunting", pagu: 88000000, realisasi: 79400000 },
    { kode: "5.3.1", tipe: "Belanja", bidang: "Pembinaan Kemasyarakatan", uraian: "Insentif RT/RW, Linmas, Karang Taruna & PKK", pagu: 146000000, realisasi: 134000000 },
    { kode: "5.4.1", tipe: "Belanja", bidang: "Pemberdayaan Masyarakat", uraian: "Ketahanan Pangan Pertanian & Pelatihan UMKM Warga", pagu: 198000000, realisasi: 145600000 },
    { kode: "5.5.1", tipe: "Belanja", bidang: "Penanggulangan Bencana/Darurat", uraian: "BLT Dana Desa & Siaga Operasional Ambulance Desa", pagu: 165000000, realisasi: 140800000 }
  ],
  "2025": [
    { kode: "4.1.1", tipe: "Pendapatan", bidang: "Pendapatan Asli Desa", uraian: "PADes (Tanah Kas Desa & Retribusi)", pagu: 61000000, realisasi: 61000000 },
    { kode: "4.2.1", tipe: "Pendapatan", bidang: "Dana Desa (DD)", uraian: "Dana Desa Transfer APBN TA 2025", pagu: 912000000, realisasi: 912000000 },
    { kode: "4.2.3", tipe: "Pendapatan", bidang: "Alokasi Dana Desa (ADD)", uraian: "Alokasi Dana Desa Kab. Karawang", pagu: 452000000, realisasi: 452000000 },
    { kode: "4.2.4", tipe: "Pendapatan", bidang: "Bantuan Keuangan Provinsi", uraian: "Banprov Jawa Barat TA 2025", pagu: 130000000, realisasi: 130000000 },
    { kode: "5.1.1", tipe: "Belanja", bidang: "Penyelenggaraan Pemerintahan", uraian: "Siltap, Operasional Kantor & Insentif BPD", pagu: 478000000, realisasi: 471200000 },
    { kode: "5.2.1", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Pengaspalan Jalan Poros Dusun III & TPT Irigasi", pagu: 582000000, realisasi: 575400000 },
    { kode: "5.3.1", tipe: "Belanja", bidang: "Pembinaan Kemasyarakatan", uraian: "Pembinaan RT/RW, Keagamaan & Kepemudaan", pagu: 142000000, realisasi: 139000000 },
    { kode: "5.4.1", tipe: "Belanja", bidang: "Pemberdayaan Masyarakat", uraian: "Program Ketahanan Pangan & Alat Pertanian", pagu: 185000000, realisasi: 181000000 },
    { kode: "5.5.1", tipe: "Belanja", bidang: "Penanggulangan Bencana/Darurat", uraian: "BLT DD & Dana Darurat Desa", pagu: 145000000, realisasi: 142500000 }
  ],
  "2024": [
    { kode: "4.1.1", tipe: "Pendapatan", bidang: "Pendapatan Asli Desa", uraian: "PADes Tahun 2024", pagu: 55000000, realisasi: 54500000 },
    { kode: "4.2.1", tipe: "Pendapatan", bidang: "Dana Desa (DD)", uraian: "Dana Desa APBN TA 2024", pagu: 885000000, realisasi: 885000000 },
    { kode: "4.2.3", tipe: "Pendapatan", bidang: "Alokasi Dana Desa (ADD)", uraian: "Alokasi Dana Desa Kab. Karawang", pagu: 438000000, realisasi: 438000000 },
    { kode: "5.1.1", tipe: "Belanja", bidang: "Penyelenggaraan Pemerintahan", uraian: "Penghasilan Tetap & Administrasi Desa", pagu: 460000000, realisasi: 454000000 },
    { kode: "5.2.1", tipe: "Belanja", bidang: "Pembangunan Desa", uraian: "Paving Blok Gang & Renovasi Posyandu Melati", pagu: 510000000, realisasi: 505000000 },
    { kode: "5.3.1", tipe: "Belanja", bidang: "Pembinaan Kemasyarakatan", uraian: "Lembaga Kemasyarakatan & Keamanan", pagu: 132000000, realisasi: 129500000 },
    { kode: "5.4.1", tipe: "Belanja", bidang: "Pemberdayaan Masyarakat", uraian: "Modal BUMDes & Pemberdayaan Petani", pagu: 148000000, realisasi: 144000000 },
    { kode: "5.5.1", tipe: "Belanja", bidang: "Penanggulangan Bencana/Darurat", uraian: "BLT DD & Tanggap Darurat", pagu: 128000000, realisasi: 128000000 }
  ]
};

// =========================================================================
// BAGIAN 6: ALUR KEPERLUAN & PERSYARATAN SURAT (GANTI NAMA PETUGAS & WA)
// =========================================================================
export const DATA_LAYANAN = [
  {
    id: "kk",
    icon: "fa-people-roof",
    judul: "Pembuatan Kartu Keluarga (KK) Baru",
    sub: "Menikah baru, pisah KK, penambahan anggota keluarga",
    estimasi: "1 Hari (Pengantar) • 3 Hari Kerja (Disdukcapil)",
    biaya: "GRATIS (Rp 0)",
    petugas: "Ujang Kartono (Kasi Pemerintahan)", // <-- GANTI NAMA PETUGAS
    wa: "081200000103",                          // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar dari RT dan RW setempat",
      "Fotokopi Buku Nikah / Kutipan Akta Perkawinan (bila pasangan baru)",
      "Kartu Keluarga (KK) asli lama milik orang tua / asal",
      "Fotokopi KTP-el suami dan istri",
      "Surat Keterangan Kelahiran dari Bidan/RS (bila tambah anak baru)",
      "Surat Pindah SKPWNI (khusus warga pindahan dari luar desa/kabupaten)"
    ],
    alur: [
      "Minta Surat Pengantar bertanda tangan Ketua RT & RW.",
      "Bawa berkas lengkap ke Loket Kasi Pemerintahan Kantor Desa Sukapura.",
      "Petugas memverifikasi data dan mengisi Formulir F-1.01 / F-1.02.",
      "Penandatanganan & validasi Kepala Desa / Sekretaris Desa.",
      "Pengajuan cetak/TTE KK Digital ke Kecamatan Rawamerta / Disdukcapil Karawang."
    ]
  },
  {
    id: "bpjs",
    icon: "fa-heart-pulse",
    judul: "Pendaftaran / Rekomendasi BPJS Kesehatan",
    sub: "BPJS PBI (Bantuan Pemerintah) maupun Rekomendasi Non-Aktif",
    estimasi: "1–2 Hari Kerja di Desa",
    biaya: "GRATIS (Rp 0)",
    petugas: "Siti Rahmawati (Kasi Kesra)", // <-- GANTI NAMA PETUGAS
    wa: "081200000104",                     // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar dari RT dan RW",
      "Fotokopi Kartu Keluarga (KK) terbaru yang sudah online",
      "Fotokopi KTP-el seluruh anggota keluarga yang diajukan",
      "Surat Keterangan Tidak Mampu (SKTM) dari Desa (khusus pengajuan PBI)",
      "Foto kondisi rumah tampak depan, ruang tamu & dapur (jika survei DTKS)",
      "Kartu BPJS lama / surat keterangan rawat RS (jika reaktivasi darurat)"
    ],
    alur: [
      "Datang ke RT/RW untuk pengantar & cek status ekonomi keluarga.",
      "Ajukan berkas ke Kasi Kesra Kantor Desa untuk verifikasi DTKS/DTSEN.",
      "Penerbitan Surat Rekomendasi Desa & SKTM bila memenuhi syarat.",
      "Berkas diusulkan ke Dinas Sosial Karawang / Puskesos Rawamerta.",
      "Aktivasi kepesertaan BPJS Kesehatan melalui aplikasi/kantor BPJS."
    ]
  },
  {
    id: "ktp",
    icon: "fa-id-card",
    judul: "KTP-el Baru / Hilang / Rusak",
    sub: "Perekaman pemula usia 17 tahun atau cetak ulang",
    estimasi: "1 Hari Pengantar • Proses di Kecamatan",
    biaya: "GRATIS (Rp 0)",
    petugas: "Ujang Kartono (Kasi Pemerintahan)", // <-- GANTI NAMA PETUGAS
    wa: "081200000103",                          // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar RT dan RW setempat",
      "Fotokopi Kartu Keluarga (KK) terbaru",
      "Usia genap 17 tahun (untuk perekaman pemula)",
      "Surat Keterangan Kehilangan dari Polsek Rawamerta (jika KTP hilang)",
      "Fisik KTP-el lama yang rusak (jika pengajuan ganti fisik)"
    ],
    alur: [
      "Ambil pengantar RT/RW dan verifikasi kesesuaian nama di KK.",
      "Registrasi surat pengantar perekaman di Kantor Desa Sukapura.",
      "Hadir ke Kantor Kecamatan Rawamerta untuk foto, sidik jari & scan iris.",
      "Pengambilan KTP-el fisik atau aktivasi IKD (Identitas Kependudukan Digital)."
    ]
  },
  {
    id: "sku",
    icon: "fa-briefcase",
    judul: "Surat Keterangan Usaha (SKU) & NIB",
    sub: "Untuk modal bank (KUR), legalitas UMKM & bantuan usaha",
    estimasi: "Selesai di Hari yang Sama (30 Menit)",
    biaya: "GRATIS (Rp 0)",
    petugas: "Nita Nurhasanah (Kaur Umum)", // <-- GANTI NAMA PETUGAS
    wa: "081200000106",                     // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar RT dan RW yang menyatakan keberadaan usaha",
      "Fotokopi KTP-el dan KK pemilik usaha",
      "Foto tempat usaha atau produk (dapat ditunjukkan lewat HP)",
      "Informasi nama usaha, bidang usaha & lama berjalan"
    ],
    alur: [
      "Siapkan pengantar RT/RW & foto lokasi usaha.",
      "Serahkan berkas ke loket pelayanan umum Kantor Desa.",
      "Petugas mengetik surat SKU & pengesahan tanda tangan Kepala Desa.",
      "Opsional: Pendampingan pendaftaran NIB (OSS) & promosi di Lapak Warga."
    ]
  },
  {
    id: "sktm",
    icon: "fa-hand-holding-heart",
    judul: "Surat Keterangan Tidak Mampu (SKTM)",
    sub: "Keperluan keringanan biaya sekolah/kuliah, RS & bantuan sosial",
    estimasi: "1 Hari Kerja",
    biaya: "GRATIS (Rp 0)",
    petugas: "Siti Rahmawati (Kasi Kesra)", // <-- GANTI NAMA PETUGAS
    wa: "081200000104",                     // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar dari RT dan RW setempat",
      "Fotokopi KTP-el pemohon & Kartu Keluarga (KK)",
      "Rincian tujuan penggunaan surat (contoh: Beasiswa / RSUD Karawang)",
      "Bukti pendukung tagihan RS / surat dari sekolah jika ada"
    ],
    alur: [
      "Minta pengantar RT/RW dengan mencantumkan tujuan pengajuan.",
      "Verifikasi kondisi ekonomi oleh Kasi Kesra / Kepala Dusun.",
      "Penerbitan SKTM bertanda tangan Kepala Desa Sukapura.",
      "Legalisasi lanjutan di Kantor Kecamatan Rawamerta jika dipersyaratkan RS/Kampus."
    ]
  },
  {
    id: "nikah",
    icon: "fa-ring",
    judul: "Surat Pengantar Nikah (Model N1–N4)",
    sub: "Persyaratan administrasi pernikahan menuju KUA Rawamerta",
    estimasi: "1–2 Hari Kerja",
    biaya: "GRATIS (Rp 0)",
    petugas: "Ujang Kartono (Kasi Pemerintahan)", // <-- GANTI NAMA PETUGAS
    wa: "081200000103",                          // <-- GANTI NOMOR WHATSAPP PETUGAS
    syarat: [
      "Surat Pengantar dari RT dan RW calon pengantin",
      "Fotokopi KTP-el & KK kedua calon pengantin dan orang tua/wali",
      "Fotokopi Akta Kelahiran & Ijazah terakhir calon pengantin",
      "Pas foto latar biru ukuran 2x3 (4 lembar) & 4x6 (2 lembar)",
      "Akta Cerai asli / Surat Kematian pasangan (bila status janda/duda)"
    ],
    alur: [
      "Kumpulkan pengantar RT/RW serta seluruh berkas pribadi calon pengantin.",
      "Pengisian blangko N1, N2, N4 & surat pernyataan belum pernah menikah di Desa.",
      "Tanda tangan Kepala Desa & pengecekan oleh petugas PPN/Kaur Kesra.",
      "Bawa berkas lengkap ke KUA Kecamatan Rawamerta untuk pendaftaran."
    ]
  }
];

// =========================================================================
// BAGIAN 7: CONTOH AWAL LAPORAN WARGA (BISA DIKOSONGKAN: [])
// =========================================================================
export const SEED_LAPORAN = [
  {
    id: "seed-l1",
    pelapor: "Pak Karman (RT 03)",
    kategori: "Penerangan Jalan (PJU)",
    alamat: "Dusun Sukapura I, Jalan Poros Timur depan Masjid",
    keterangan: "Dua titik lampu PJU mati sejak minggu lalu sehingga jalan cukup gelap saat warga pulang tarawih/aktivitas malam. Mohon pengecekan kabel dan bohlam.",
    status: "Sedang Diproses",
    dukungan: 14,
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/laporan-pju.jpg'
    createdAt: new Date("2026-12-21T19:30:00").getTime(),
    isSeed: true
  },
  {
    id: "seed-l2",
    pelapor: "Kelompok Tani Harapan",
    kategori: "Pengerukan / Irigasi",
    alamat: "Saluran Irigasi Tersier Blok Tengah, Dusun II",
    keterangan: "Sedimen lumpur dan eceng gondok mulai menyumbat pintu air menuju area pesawahan ±12 Ha. Diusulkan pengerukan gotong royong atau sewa alat.",
    status: "Menunggu Verifikasi",
    dukungan: 23,
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/laporan-irigasi.jpg'
    createdAt: new Date("2026-12-19T07:45:00").getTime(),
    isSeed: true
  },
  {
    id: "seed-l3",
    pelapor: "Ibu Kokom (Warga RW 05)",
    kategori: "Perbaikan Jalan",
    alamat: "Gang Melati Dusun Sukapura III RT 14",
    keterangan: "Ujung rabat beton sepanjang sekitar 4 meter retak dan tergenang air saat hujan lebat. Alhamdulillah sebagian sudah mulai ditinjau perangkat desa.",
    status: "Selesai Ditangani",
    dukungan: 31,
    foto: "", // <-- OPSIONAL TAMBAH FOTO: './assets/foto/laporan-jalan.jpg'
    createdAt: new Date("2026-12-14T15:10:00").getTime(),
    isSeed: true
  }
];

// =========================================================================
// BAGIAN 8: CONTOH AWAL LAPAK WARGA (UMKM & JASA) — GANTI NAMA, WA & FOTO
// =========================================================================
export const SEED_LAPAK = [
  {
    id: "seed-u1",
    jenis: "Kuliner & Makanan",
    namaUsaha: "Warung Liwet & Ayam Goreng Teh Neng", // <-- GANTI NAMA USAHA
    pemilik: "Teh Neng Suryati",                     // <-- GANTI NAMA PEMILIK
    alamat: "Dusun Sukapura I, RT 02/01",
    harga: "Mulai Rp 15.000",
    whatsapp: "081200001111",                        // <-- GANTI NOMOR WHATSAPP PEMILIK
    deskripsi: "Menerima pesanan nasi liwet box untuk pengajian, syukuran, dan makan siang petani. Buka setiap hari pukul 08.00–17.00 WIB.",
    foto: "", // <-- TAMBAH FOTO: './assets/foto/warung-teh-neng.jpg'
    createdAt: new Date("2026-12-18T10:00:00").getTime(),
    isSeed: true
  },
  {
    id: "seed-u2",
    jenis: "Jasa & Bengkel",
    namaUsaha: "Bengkel Motor & Tambal Ban Kang Rudi", // <-- GANTI NAMA USAHA
    pemilik: "Kang Rudi Hartono",                       // <-- GANTI NAMA PEMILIK
    alamat: "Pertigaan Utama Dusun II",
    harga: "Mulai Rp 12.000",
    whatsapp: "081200002222",                           // <-- GANTI NOMOR WHATSAPP PEMILIK
    deskripsi: "Servis ringan, ganti oli, tambal ban tubeless, las ringan, serta melayani panggilan darurat mogok wilayah Sukapura & sekitarnya.",
    foto: "", // <-- TAMBAH FOTO: './assets/foto/bengkel-rudi.jpg'
    createdAt: new Date("2026-12-17T11:30:00").getTime(),
    isSeed: true
  },
  {
    id: "seed-u3",
    jenis: "Pertanian & Hasil Bumi",
    namaUsaha: "Beras Pandan Wangi & IR64 Asli Rawamerta", // <-- GANTI NAMA USAHA
    pemilik: "H. Darsa / Penggilingan Beras Jaya",         // <-- GANTI NAMA PEMILIK
    alamat: "Dusun Sukapura III, RT 15/05",
    harga: "Rp 13.500 / Liter",
    whatsapp: "081200003333",                              // <-- GANTI NOMOR WHATSAPP PEMILIK
    deskripsi: "Beras giling segar pulen tanpa pemutih langsung dari sawah petani Desa Sukapura. Bisa eceran maupun karungan 25kg/50kg.",
    foto: "", // <-- TAMBAH FOTO: './assets/foto/beras-jaya.jpg'
    createdAt: new Date("2026-12-15T08:15:00").getTime(),
    isSeed: true
  },
  {
    id: "seed-u4",
    jenis: "Jasa & Bengkel",
    namaUsaha: "Jasa Servis AC, Kulkas & Mesin Cuci", // <-- GANTI NAMA USAHA
    pemilik: "Mas Fajar Teknik",                     // <-- GANTI NAMA PEMILIK
    alamat: "Dusun Sukapura II, RT 08/03",
    harga: "Mulai Rp 65.000",
    whatsapp: "081200004444",                        // <-- GANTI NOMOR WHATSAPP PEMILIK
    deskripsi: "Perbaikan elektronik rumah tangga, cuci AC bergaransi, isi freon & instalasi listrik rumah. Siap datang ke lokasi.",
    foto: "", // <-- TAMBAH FOTO: './assets/foto/servis-ac-fajar.jpg'
    createdAt: new Date("2026-12-12T13:20:00").getTime(),
    isSeed: true
  }
];