/**
 * =========================================================================
 * BERKAS: js/data.js
 * =========================================================================
 * >>> PUSAT PENGEDITAN UTAMA ADMIN DESA SUKAPURA <<<
 *
 * Berkas ini menjadi sumber data awal (default/seed) untuk Portal Publik
 * (index.html) dan Panel Admin (admin.html) SIDURU Desa Sukapura.
 *
 * Daftar Data yang Dikelola:
 *   1. IDENTITAS_DESA              -> Identitas resmi, logo, telepon/WA, Maps, statistik hero.
 *   2. DEFAULT_PENGATURAN          -> Nilai awal tab Pengaturan & WA Admin di Panel Admin.
 *   3. DATA_STRUKTUR               -> Struktur organisasi desa, BPD, Kadus, RT/RW, Kader Posyandu.
 *   4. KONTAK_TUJUAN_FORM_DARURAT  -> Nomor tujuan otomatis formulir permintaan darurat.
 *   5. DATA_DARURAT                -> Kartu kontak siaga Pos Darurat (Ambulance, Damkar, dll).
 *   6. SEED_BERITA                 -> Data awal berita & pengumuman (kosong untuk produksi).
 *   7. SEED_BILLBOARD              -> Spanduk / sambutan unggulan di halaman Beranda (Fitur F).
 *   8. DATA_KEUANGAN               -> Rincian APBDes per tahun anggaran (2024–2026).
 *   9. DATA_LAYANAN                -> Alur keperluan & ceklis persyaratan surat warga.
 *  10. DATA_FORMULIR               -> Pusat unduh formulir kependudukan resmi (Fitur B).
 *  11. DATA_LAYANAN_ONLINE         -> Tautan pelayanan online Kabupaten Karawang (Fitur A).
 *  12. SEED_LAPORAN                -> Data awal laporan warga (kosong untuk produksi).
 *  13. SEED_LAPAK                  -> Data awal lapak UMKM & jasa (kosong untuk produksi).
 *
 * -------------------------------------------------------------------------
 * CARA MENAMBAHKAN FOTO PEGAWAI / UMKM / BERITA / BILLBOARD:
 * -------------------------------------------------------------------------
 *   Langkah 1: Siapkan foto (.jpg / .png / .webp), ukuran kecil (< 300 KB).
 *   Langkah 2: Unggah ke folder repositori: assets/foto/
 *   Langkah 3: Tulis jalurnya: './assets/foto/nama-file.jpg'
 *              Jika dikosongkan (''), antarmuka menampilkan inisial/ikon rapi.
 *
 * -------------------------------------------------------------------------
 * CARA MENGGANTI NOMOR WHATSAPP:
 * -------------------------------------------------------------------------
 *   Gunakan format '08xxxxxxxxxx' atau '628xxxxxxxxxx' tanpa spasi/strip.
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
  teleponKantor: "085885380809",
  waAdmin: "085885380809", // Nomor tujuan notifikasi WhatsApp Admin (Laporan Warga, dll)
  emailResmi: "pemdes.sukapura@rawamerta.karawangkab.go.id",
  googleMapsUrl: "https://maps.app.goo.gl/N9zggCvzTcp4SLCd9",
  tahunCopyright: "2026",

  // Logo resmi (bisa diganti ke './assets/logo/logo-kemendes.png' & './assets/logo/logo-karawang.png')
  logo: {
    kemendes: "https://commons.wikimedia.org/wiki/Special:FilePath/Logo_Kementerian_Desa_dan_Pembangunan_Daerah_Tertinggal_Republik_Indonesia_(2024).svg?width=160",
    karawang: "https://commons.wikimedia.org/wiki/Special:FilePath/LAMBANG_KABUPATEN_KARAWANG.svg?width=160"
  },

  // Statistik ringkas yang tampil pada kartu Hero Beranda
  statistik: {
    penduduk: "4.628",
    kk: "±1.410 KK",
    dusun: "3 Dusun",
    rwRt: "6 RW • 18 RT"
  }
};

// =========================================================================
// BAGIAN 1B: NILAI AWAL PENGATURAN & WA ADMIN (PANEL ADMIN)
// =========================================================================
export const DEFAULT_PENGATURAN = {
  namaDesa: IDENTITAS_DESA.namaDesa,
  namaPemdes: IDENTITAS_DESA.namaPemdes,
  akronimPanjang: IDENTITAS_DESA.akronimPanjang,
  alamatSingkat: IDENTITAS_DESA.alamatSingkat,
  alamatLengkap: IDENTITAS_DESA.alamatLengkap,
  wilayahRingkas: IDENTITAS_DESA.wilayahRingkas,
  jamLayananTopbar: IDENTITAS_DESA.jamLayananTopbar,
  jamLayananDetail: IDENTITAS_DESA.jamLayananDetail,
  teleponKantor: IDENTITAS_DESA.teleponKantor,
  waAdmin: IDENTITAS_DESA.waAdmin,
  emailResmi: IDENTITAS_DESA.emailResmi,
  googleMapsUrl: IDENTITAS_DESA.googleMapsUrl,
  tahunCopyright: IDENTITAS_DESA.tahunCopyright,
  penduduk: IDENTITAS_DESA.statistik.penduduk,
  kk: IDENTITAS_DESA.statistik.kk,
  dusun: IDENTITAS_DESA.statistik.dusun,
  rwRt: IDENTITAS_DESA.statistik.rwRt
};

// =========================================================================
// BAGIAN 2: STRUKTUR ORGANISASI DESA (NAMA, JABATAN, FOTO & NOMOR WA)
// =========================================================================
export const DATA_STRUKTUR = [
  // --- PIMPINAN & PERANGKAT DESA ---
  {
    id: "s1",
    baganSlot: "kades",
    nama: "Dadan Padriawan",
    jabatan: "Kepala Desa",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Pemerintah Desa Sukapura",
    tugas: "Pimpinan penyelenggaraan pemerintahan, pembangunan & pembinaan warga.",
    wa: "081200000101",
    foto: "",
    color: ["#064e3b", "#047857"]
  },
  {
    id: "s2",
    baganSlot: "sekdes",
    nama: "H. Asep Saepudin, S.IP",
    jabatan: "Sekretaris Desa (Sekdes)",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Kantor Desa Sukapura",
    tugas: "Koordinator administrasi, surat-menyurat & pelaporan pemerintahan.",
    wa: "081200000102",
    foto: "",
    color: ["#047857", "#059669"]
  },
  {
    id: "s3",
    baganSlot: "staf1",
    nama: "Ujang Kartono",
    jabatan: "Kasi Pemerintahan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Pelayanan Kependudukan",
    tugas: "KK, KTP-el, Surat Pindah, Pertanahan & Administrasi RT/RW.",
    wa: "081200000103",
    foto: "",
    color: ["#0f766e", "#0d9488"]
  },
  {
    id: "s4",
    baganSlot: "staf2",
    nama: "Siti Rahmawati",
    jabatan: "Kasi Kesra & Pelayanan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Sosial & Kesehatan",
    tugas: "BPJS PBI, Bansos, SKTM, Posyandu & keagamaan desa.",
    wa: "081200000104",
    foto: "",
    color: ["#047857", "#10b981"]
  },
  {
    id: "s5",
    baganSlot: "staf3",
    nama: "Dedi Suryadi",
    jabatan: "Kaur Keuangan",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Keuangan / APBDes",
    tugas: "Pengelolaan kas desa, SISKEUDES & transparansi APBDes.",
    wa: "081200000105",
    foto: "",
    color: ["#b45309", "#d97706"]
  },
  {
    id: "s6",
    baganSlot: "staf4",
    nama: "Nita Nurhasanah",
    jabatan: "Kaur Perencanaan & Umum",
    kategori: "Pimpinan & Perangkat",
    wilayah: "Aset & Musdes",
    tugas: "Penyusunan RKPDes, dokumentasi & pengadaan aset kantor.",
    wa: "081200000106",
    foto: "",
    color: ["#0369a1", "#0284c7"]
  },

  // --- BPD & LEMBAGA DESA ---
  {
    id: "s7",
    nama: "H. Eman Sulaeman",
    jabatan: "Ketua BPD",
    kategori: "BPD & Lembaga",
    wilayah: "Badan Permusyawaratan Desa",
    tugas: "Menampung aspirasi warga & pengawasan kinerja pemerintah desa.",
    wa: "081200000201",
    foto: "",
    color: ["#4338ca", "#6366f1"]
  },
  {
    id: "s8",
    nama: "Maman Firmansyah",
    jabatan: "Ketua Karang Taruna",
    kategori: "BPD & Lembaga",
    wilayah: "Kepemudaan Desa",
    tugas: "Kegiatan sosial kepemudaan, olahraga, UMKM muda & tanggap bencana.",
    wa: "081200000202",
    foto: "",
    color: ["#0e7490", "#06b6d4"]
  },
  {
    id: "s9",
    nama: "Wahyu Hidayat",
    jabatan: "Koordinator Linmas",
    kategori: "BPD & Lembaga",
    wilayah: "Keamanan & Pos Siaga",
    tugas: "Pengamanan ketertiban umum & siaga bencana wilayah Sukapura.",
    wa: "081200000203",
    foto: "",
    color: ["#334155", "#475569"]
  },

  // --- KEPALA DUSUN & RT/RW ---
  {
    id: "s10",
    nama: "Endang Supriatna",
    jabatan: "Kepala Dusun I",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura I (RW 01–02)",
    tugas: "Koordinasi pelayanan warga & ronda malam wilayah Dusun I.",
    wa: "081200000301",
    foto: "",
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s11",
    nama: "Tatang Kusnadi",
    jabatan: "Kepala Dusun II",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura II (RW 03–04)",
    tugas: "Koordinasi saluran irigasi, PJU & layanan pengantar Dusun II.",
    wa: "081200000302",
    foto: "",
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s12",
    nama: "Agus Setiawan",
    jabatan: "Kepala Dusun III",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun Sukapura III (RW 05–06)",
    tugas: "Koordinasi pembangunan fisik & surat pengantar Dusun III.",
    wa: "081200000303",
    foto: "",
    color: ["#047857", "#0f766e"]
  },
  {
    id: "s13",
    nama: "Sarmedi",
    jabatan: "Ketua RW 01 / RT 01",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun I Blok Masjid",
    tugas: "Surat pengantar RT/RW, data warga pendatang & kerja bakti.",
    wa: "081200000304",
    foto: "",
    color: ["#374151", "#6b7280"]
  },
  {
    id: "s14",
    nama: "Iwan Kurniawan",
    jabatan: "Ketua RW 03 / RT 07",
    kategori: "Kadus & RT/RW",
    wilayah: "Dusun II Pinggir Saluran",
    tugas: "Koordinator gotong royong irigasi & laporan penerangan jalan.",
    wa: "081200000305",
    foto: "",
    color: ["#374151", "#6b7280"]
  },

  // --- BIDAN DESA & KADER POSYANDU ---
  {
    id: "s15",
    nama: "Bd. Ratna Dewi, A.Md.Keb",
    jabatan: "Bidan Desa",
    kategori: "Kader Posyandu",
    wilayah: "Polindes Sukapura",
    tugas: "Layanan KIA, ibu hamil, imunisasi balita & konsultasi stunting.",
    wa: "081200000401",
    foto: "",
    color: ["#be185d", "#ec4899"]
  },
  {
    id: "s16",
    nama: "Hj. Euis Komalasari",
    jabatan: "Ketua Kader Posyandu Mawar",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura I",
    tugas: "Penimbangan balita, PMT & pendataan kesehatan keluarga.",
    wa: "081200000402",
    foto: "",
    color: ["#db2777", "#f472b6"]
  },
  {
    id: "s17",
    nama: "Yanti Suryanti",
    jabatan: "Kader Posyandu Melati",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura II",
    tugas: "Pemeriksaan rutin balita, remaja putri & posbindu lansia.",
    wa: "081200000403",
    foto: "",
    color: ["#c026d3", "#e879f9"]
  },
  {
    id: "s18",
    nama: "Lilis Suryani",
    jabatan: "Kader Posyandu Anggrek",
    kategori: "Kader Posyandu",
    wilayah: "Pos Dusun Sukapura III",
    tugas: "Pendampingan ibu hamil & distribusi vitamin A.",
    wa: "081200000404",
    foto: "",
    color: ["#9333ea", "#c084fc"]
  }
];

// =========================================================================
// BAGIAN 3: NOMOR KONTAK FORMULIR & KARTU POS DARURAT
// =========================================================================
export const KONTAK_TUJUAN_FORM_DARURAT = {
  waAmbulance: "081200000911",
  waKoordinatorDamkar: "081200000101",
  waAdminDesa: "085885380809",
  telDamkarResmi: "0267402117"
};

export const DATA_DARURAT = [
  {
    id: "d1",
    nama: "Ambulance Desa Sukapura",
    badge: "SIAGA 24 JAM",
    pj: "PJ: Pak Wahyu Hidayat & Sopir Siaga",
    nomor: "081200000911",
    tampilNomor: "0812-0000-0911",
    deskripsi: "Penjemputan pasien darurat, rujukan Puskesmas Rawamerta / RSUD Karawang, persalinan & layanan kedukaan.",
    icon: "fa-truck-medical",
    warna: "border-red-500 bg-red-50/40",
    btnWarna: "bg-red-600 hover:bg-red-700",
    isWA: true
  },
  {
    id: "d2",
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
    id: "d3",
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
    id: "d4",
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
    id: "d5",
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
    id: "d6",
    nama: "Penanggung Jawab Pos Desa / Kades",
    badge: "KOORDINASI DARURAT",
    pj: "PJ: Kades / Linmas Desa Sukapura",
    nomor: "081200000101",
    tampilNomor: "0812-0000-0101",
    deskripsi: "Koordinasi cepat bila membutuhkan mobil operasional desa atau evakuasi darurat malam hari.",
    icon: "fa-headset",
    warna: "border-emerald-600 bg-emerald-50/40",
    btnWarna: "bg-desa-700 hover:bg-desa-800",
    isWA: true
  }
];

// =========================================================================
// BAGIAN 4: BERITA & INFORMASI AWAL DESA (DIKELOLA MELALUI PANEL ADMIN)
// =========================================================================
export const SEED_BERITA = [];

// =========================================================================
// BAGIAN 4B: BILLBOARD / SPANDUK BERANDA (FITUR F — DIKELOLA PANEL ADMIN)
// =========================================================================
// Kosongkan foto ('') bila belum diunggah agar tampilan tetap bersih.
// Ubah aktif: false untuk menyembunyikan billboard dari halaman Beranda.
export const SEED_BILLBOARD = [];

// =========================================================================
// BAGIAN 5: DATA KEUANGAN DESA / APBDES (TAMBAH TAHUN BARU DI SINI)
// =========================================================================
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
// BAGIAN 6: ALUR KEPERLUAN & PERSYARATAN SURAT WARGA
// =========================================================================
export const DATA_LAYANAN = [
  {
    id: "kk",
    icon: "fa-people-roof",
    judul: "Pembuatan Kartu Keluarga (KK) Baru",
    sub: "Menikah baru, pisah KK, penambahan anggota keluarga",
    estimasi: "1 Hari (Pengantar) • 3 Hari Kerja (Disdukcapil)",
    biaya: "GRATIS (Rp 0)",
    petugas: "Ujang Kartono (Kasi Pemerintahan)",
    wa: "081200000103",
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
    petugas: "Siti Rahmawati (Kasi Kesra)",
    wa: "081200000104",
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
    petugas: "Ujang Kartono (Kasi Pemerintahan)",
    wa: "081200000103",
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
    petugas: "Nita Nurhasanah (Kaur Umum)",
    wa: "081200000106",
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
    petugas: "Siti Rahmawati (Kasi Kesra)",
    wa: "081200000104",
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
    petugas: "Ujang Kartono (Kasi Pemerintahan)",
    wa: "081200000103",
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
// BAGIAN 6B: UNDUH FORMULIR KEPENDUDUKAN (FITUR B — DISDUKCAPIL KARAWANG)
// =========================================================================
// Kode formulir mengacu Permendagri No. 109 Tahun 2019 (diperbarui No. 6 Tahun 2026).
// Admin Desa dapat menambah/mengganti tautan PDF langsung melalui Panel Admin
// atau mengunggah file ke folder repositori: assets/formulir/
const URL_SUMBER_INSAN_KARAWANG = "https://infosadaradmindukkarawang.id/insankarawang/page/jenis-formulir";

export const DATA_FORMULIR = [
  {
    id: "f-101",
    kode: "F-1.01",
    nama: "Formulir Biodata Keluarga",
    kategori: "Kartu Keluarga",
    deskripsi: "Digunakan untuk pendaftaran data kepala keluarga dan seluruh anggota keluarga baru (pindah/KK baru).",
    format: "PDF",
    sumber: "Disdukcapil Karawang (INSAN)",
    url: URL_SUMBER_INSAN_KARAWANG,
    aktif: true
  },
  {
    id: "f-102",
    kode: "F-1.02",
    nama: "Formulir Pendaftaran Peristiwa Kependudukan",
    kategori: "KK / KTP-el / KIA",
    deskripsi: "Formulir utama untuk pengajuan KK, KTP-el, KIA baru, hilang, rusak, maupun perubahan data.",
    format: "PDF",
    sumber: "Disdukcapil Karawang (INSAN)",
    url: URL_SUMBER_INSAN_KARAWANG,
    aktif: true
  },
  {
    id: "f-103",
    kode: "F-1.03",
    nama: "Formulir Pendaftaran Perpindahan Penduduk",
    kategori: "Surat Pindah",
    deskripsi: "Pengajuan pindah datang atau pindah keluar wilayah antar desa, kecamatan, maupun kabupaten/kota.",
    format: "PDF",
    sumber: "Disdukcapil Karawang (INSAN)",
    url: URL_SUMBER_INSAN_KARAWANG,
    aktif: true
  },
  {
    id: "f-106",
    kode: "F-1.06",
    nama: "Surat Pernyataan Perubahan Elemen Data",
    kategori: "Perubahan Data",
    deskripsi: "Pernyataan resmi perubahan data kependudukan (nama, pendidikan, pekerjaan, golongan darah, dll).",
    format: "PDF",
    sumber: "e-Dukcapil Karawang",
    url: "https://edukcapil.karawangkab.go.id/w/d_s/a0049ceffd5b5a6af876c2bcdb1ba73d.pdf",
    aktif: true
  },
  {
    id: "f-201",
    kode: "F-2.01",
    nama: "Formulir Pelaporan Pencatatan Sipil",
    kategori: "Akta Kelahiran / Kematian",
    deskripsi: "Digunakan untuk pelaporan kelahiran, kematian, perkawinan, perceraian, serta pembetulan akta sipil.",
    format: "PDF",
    sumber: "Disdukcapil Karawang (INSAN)",
    url: URL_SUMBER_INSAN_KARAWANG,
    aktif: true
  },
  {
    id: "f-203",
    kode: "F-2.03",
    nama: "SPTJM Kebenaran Data Kelahiran",
    kategori: "SPTJM",
    deskripsi: "Surat Pernyataan Tanggung Jawab Mutlak bila pemohon tidak memiliki surat keterangan lahir dari bidan/RS.",
    format: "PDF",
    sumber: "Disdukcapil Karawang (INSAN)",
    url: URL_SUMBER_INSAN_KARAWANG,
    aktif: true
  }
];

// =========================================================================
// BAGIAN 6C: PELAYANAN ONLINE KABUPATEN KARAWANG (FITUR A)
// =========================================================================
// 5 tautan resmi utama untuk strip cepat di Beranda (grid 5 kolom) & halaman Online.
export const DATA_LAYANAN_ONLINE = [
  {
    id: "on-infoloker",
    nama: "Info Loker Karawang",
    singkat: "Info Loker",
    badge: "Disnakertrans",
    kategori: "Ketenagakerjaan",
    deskripsi: "Portal resmi informasi lowongan kerja Kabupaten Karawang yang terintegrasi dengan Disnakertrans.",
    url: "https://infoloker.karawangkab.go.id/",
    icon: "fa-briefcase",
    warnaBg: "bg-sky-50 text-sky-700 border-sky-200",
    warnaIkon: "bg-sky-600 text-white",
    tampilBeranda: true,
    aktif: true
  },
  {
    id: "on-edukcapil",
    nama: "e-Dukcapil Karawang",
    singkat: "e-Dukcapil",
    badge: "Disdukcapil",
    kategori: "Adminduk",
    deskripsi: "Pengajuan online KTP-el, Kartu Keluarga, Akta Kelahiran, Akta Kematian, KIA, dan konsolidasi NIK.",
    url: "https://edukcapil.karawangkab.go.id/",
    icon: "fa-id-card",
    warnaBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warnaIkon: "bg-emerald-600 text-white",
    tampilBeranda: true,
    aktif: true
  },
  {
    id: "on-cekpbb",
    nama: "Cek Pajak (e-PBB)",
    singkat: "Cek Pajak",
    badge: "Bapenda",
    kategori: "Perpajakan",
    deskripsi: "Cek tagihan PBB-P2, daftar e-SPPT, dan informasi pembayaran pajak daerah Kabupaten Karawang.",
    url: "https://cekpbb.karawangkab.go.id/",
    icon: "fa-file-invoice-dollar",
    warnaBg: "bg-amber-50 text-amber-700 border-amber-200",
    warnaIkon: "bg-amber-500 text-white",
    tampilBeranda: true,
    aktif: true
  },
  {
    id: "on-mpp",
    nama: "MPP Karawang",
    singkat: "MPP Karawang",
    badge: "Layanan Terpadu",
    kategori: "Perizinan & Publik",
    deskripsi: "Mal Pelayanan Publik Kabupaten Karawang untuk antrian online serta layanan lintas instansi terpadu.",
    url: "https://mpp.karawangkab.go.id/",
    icon: "fa-building-columns",
    warnaBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    warnaIkon: "bg-indigo-600 text-white",
    tampilBeranda: true,
    aktif: true
  },
  {
    id: "on-hargapasar",
    nama: "Harga Pasar Harian",
    singkat: "Harga Pasar",
    badge: "SiLinda Jabar",
    kategori: "Ekonomi & Pangan",
    deskripsi: "Pantauan rata-rata harian harga bahan pokok & komoditas pasar di wilayah Kabupaten Karawang.",
    url: "https://svc-silinda.jabarprov.go.id/publik/datapercity/19",
    icon: "fa-basket-shopping",
    warnaBg: "bg-teal-50 text-teal-700 border-teal-200",
    warnaIkon: "bg-teal-600 text-white",
    tampilBeranda: true,
    aktif: true
  }
];

// =========================================================================
// BAGIAN 7: CONTOH AWAL LAPORAN WARGA (DIKOSONGKAN UNTUK PUBLIKASI)
// =========================================================================
export const SEED_LAPORAN = [];

// =========================================================================
// BAGIAN 8: CONTOH AWAL LAPAK WARGA / UMKM (DIKOSONGKAN UNTUK PUBLIKASI)
// =========================================================================
export const SEED_LAPAK = [];