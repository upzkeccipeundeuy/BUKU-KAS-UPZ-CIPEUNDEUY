# Catatan Pengembangan — Professional Edition

## Yang ditambahkan
1. Statistik tahunan berdasarkan ringkasan transaksi Supabase yang tersedia.
2. Grafik batang pemasukan dan pengeluaran per bulan.
3. Ringkasan total pemasukan, pengeluaran, dan saldo bersih per tahun.
4. Pencarian transaksi admin berdasarkan nomor kwitansi, penerima/sumber dana, tanggal, kriteria, dan uraian.
5. Filter kategori transaksi.
6. Nomor telepon lembaga ditampilkan di kop laporan jika tersedia di profil.
7. Metadata dan struktur HTML utama dirapikan.

## Yang dipertahankan
- Konfigurasi koneksi Supabase yang sudah ada.
- Login dan pembatasan admin.
- Alur tambah, edit, dan hapus transaksi.
- Halaman profil dan susunan pengurus.
- Kwitansi PDF dan laporan cetak/simpan PDF.

## Pengujian yang dilakukan
- Pemeriksaan sintaks JavaScript dengan `node --check` untuk `app.js`, `profile.js`, `receipt.js`, dan `report.js`.
- Pemeriksaan struktur file paket dan HTML.

## Hal yang perlu diuji setelah upload
- Dashboard publik dan admin dengan data Supabase asli.
- Pergantian tahun pada statistik.
- Pencarian dan filter kategori pada halaman transaksi.
- Simpan transaksi dan penghapusan.
- Cetak laporan PDF, termasuk logo dan nomor telepon jika diisi.
- Hak akses publik/admin melalui kebijakan RLS Supabase.

Catatan: data transaksi tidak dimigrasikan atau diubah. Grafik memakai ringkasan transaksi yang disediakan backend. Paket sumber tidak menyertakan skrip SQL, sehingga skema Supabase tidak diubah.

## Pembaruan tampilan (November 2026)
- Font Inter dimuat dari Google Fonts; token desain (warna, radius, bayangan, ukuran huruf) ada di bagian "TAHAP 2" paling bawah `style.css`.
- Dashboard: kartu ringkasan dengan tren bulanan, grafik pemasukan/pengeluaran per bulan, daftar desa diurutkan (3 teratas + "Lihat semua").
- Tabel transaksi (admin): lencana kategori, nominal berwarna, header tetap, tampilan kartu di HP.
- Komponen baru: toast, dialog konfirmasi hapus, skeleton pemuatan, keadaan kosong, halaman login dua kolom.
- Perbaikan bug: kutipan di hero tidak lagi terkena gaya sidebar.
- `style (1).css` dihapus (tidak dipakai).

## Menu UPZ DESA (baru)
- Menu **UPZ DESA** (tampil untuk publik; pengelolaan hanya admin) dengan sub menu **Data UPZ Desa** (identitas: desa/kelurahan, kecamatan, kabupaten, ketua UPZ, no. Hp, kepala desa/lurah) dan **Perhimpunan** (data per UPZ DKM/RT/RW + pratinjau dan cetak **Form A1 Desa dan Kelurahan**).
- Berkas baru: `upzdesa.js`, `setup-upz-desa-supabase.sql` (jalankan sekali di Supabase SQL Editor). Perubahan kecil di `index.html`, `app.js`, `style.css`.

## Sub menu Surat (baru)
- Menu **Surat** kini punya sub menu: **Daftar Surat** (kartu ringkasan per jenis + tabel surat terbaru dengan pencarian dan filter), **Surat Undangan**, **Surat Permohonan**, **Surat Pemberitahuan**, **Surat Keterangan**, **Surat Tugas**, dan **Berita Acara**.
- Tiap sub menu jenis hanya menampilkan surat sejenis; formulir admin otomatis memakai jenis tersebut.
- Perubahan di `app.js`, `surat.js`, `style.css`. Tidak ada perubahan tabel Supabase.
- Formulir isian dipisah per sub menu: tiap jenis surat punya isian sendiri (Undangan: acara/hari/waktu/tempat + penutup; Permohonan dan Pemberitahuan: penutup; Keterangan: identitas yang diterangkan; Tugas dan Berita Acara seperti sebelumnya). Jenis **Surat Keterangan** kini punya tata letak cetak sendiri. Data tetap disimpan di tabel `surat` (kolom `detail`), tanpa perubahan SQL.

## Pembaruan tampilan v2 (Desember 2026)
**1. Keadaan kosong, Profil, toolbar**
- Dashboard: bila data tahun terpilih kosong, tampil kartu "Data tahun … belum dipublikasikan" (bukan deretan Rp 0). Baris profil yang belum diisi disembunyikan untuk publik; admin melihat tautan "Lengkapi profil lembaga".
- Profil: logo BAZNAS sebagai bawaan, kartu pengurus beravatar inisial, meter "Kelengkapan profil" (admin), keadaan kosong yang jelas. Kolom "—" kosong tidak lagi ditampilkan.
- Perhimpunan/Pendistribusian: toolbar dirapikan; Nama Camat dan Tanggal laporan dipindah ke menu "Cetak Form A2/B2".

**2. Grafik interaktif** (`charts.js`, tanpa pustaka luar)
- Batang berpasangan per jenis dana + donat proporsi (ganti Pengumpulan/Pendistribusian), tooltip hover/fokus/sentuh, legenda yang bisa diklik, animasi.
- Panel baru "Arus Kas Bulanan" (pemasukan vs pengeluaran per bulan dari ringkasan BKU).
- Angka KPI beranimasi; perbandingan dengan tahun sebelumnya tetap ada.

**3. Interaksi tabel transaksi (BKU)**
- Filter periode berupa chip (Semua, Bulan ini, 3 bulan terakhir, Tahun ini) + pilih bulan.
- Ringkasan hasil (jumlah, total, terbesar), urut kolom (klik judul kolom), ekspor Excel/CSV, tombol Cetak.
- Tombol Edit/Kwitansi/Hapus dipindah ke menu ⋯; klik baris membuka panel detail di samping.
- Tombol Simpan menampilkan spinner; baris yang baru disimpan disorot.

**Navigasi**: breadcrumb seragam, kartu pengguna + tombol ciutkan di sidebar, pencarian cepat **Ctrl+K** (halaman, transaksi, surat), transisi halaman halus.

**4. Kerapian kode**
- `ui-polish.css`, `ui-pro.css`, `admin-desa.css` + gaya baru digabung menjadi `theme.css`; `ui-polish.js`, `ui-pro.js` + logika baru menjadi `ui.js`. `index.html` kini memuat: `style.css`, `theme.css`, `charts.js`, … `app.js`, `ui.js`.
- Berkas yang tidak dipakai (`apps.js`, `upz.js`, `style (1).css`, `tampilan-baru.css`, `login-baru.*`, `config.js`, dan dua gambar tak terpakai) dipindah ke folder `_arsip/`; folder itu aman dihapus setelah Anda yakin.
- Catatan: `style.css` masih memakai banyak `!important`; merapikannya sebaiknya bertahap sambil menguji tiap halaman.
- Tidak ada perubahan pada Supabase, login, atau skema data.
