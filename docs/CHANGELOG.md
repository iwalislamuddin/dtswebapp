# Catatan Rilis — EDFS Civil Tools

Catatan rilis **internal**: tidak lagi ditampilkan di dalam aplikasi (dialog Tentang hanya memuat versi & tanggal
build). Teks di sini disiapkan untuk halaman produk di homepage Edifisia. Terbaru di atas.

Saat rilis: naikkan `version` di `package.json` (tampil di dialog Tentang; tanggal build otomatis dari
`vite.config.ts`) lalu tambahkan bagian baru di sini. Salinan untuk situs Edifisia (format
`web/src/content/changelog/civil-tools/<versi>.<id|en>.md` di edifisia-platform, juga sumber newsletter bulanan) ada
di [`docs/release-notes/civil-tools/`](release-notes/civil-tools/).

---

## v1.2.1 — 2026-12-29

Tabel Gunung Garuda di Tabel Profil Baja dilengkapi dari katalog pabrik, termasuk siku canai dingin.

**Tabel Profil Baja**
- Tabel Profil Baja, standar Gunung Garuda dilengkapi dari katalog PT Gunung Garuda (sebelumnya 24 WF/H-Beam): WF/H-Beam
  28 ukuran (tambah 400x400, 588x300, 700x300, 800x300), T-Beam 26 (belahan WF, dihitung), Equal Angle 44, U-Channel 16,
  Lipped Channel 11, C-Channel canai dingin 37, Square Hollow 39, Rectangular Hollow 38; total 239 ukuran. Radius
  U-Channel dari JIS G 3192; radius sudut hollow dicocokkan dari luas tabel. Salah cetak katalog yang dikenali diganti
  nilai geometri (†): Z siku 75x75x9 dan 130x130x15, iv siku 175x175x15, A RHS 300x200x8, Ix/Zx/Zy CNP 100x50x20x2.8;
  baris siku 40x40x4 (mengulang 40x40x3) seluruhnya dari geometri. Tidak dimasukkan: King/Queen
  Cross, Honey Comb, Cell-Form (bentuknya belum didukung).
- Siku canai dingin Gunung Garuda (bertanda CF): Equal Angle 55 ukuran dan Unequal Angle 27 ukuran. Bentuk siku kini
  punya dimensi opsional radius sudut luar r_o (juga di profil custom); radius dalam = t dicocokkan dari luas tabel.
  Kolom Iu siku sama kaki rusak di pindaian katalog, diturunkan dari Ix + Iy − Iv (*). Kelompok yang tercetak
  "120 x 80" dimasukkan sebagai 200x80 (luas dan inersianya cocok dengan 200x80). Salah cetak dikoreksi (†):
  35x35x2.5 Z, 50x50x2.5 C/Iv/iv, 100x100x6 A, 100x60x3 A, 100x80x3 iy.

---

## v1.2.0 — 2026-12-29

Tool baru: Tabel Profil Baja dari tujuh standar, dengan profil custom.

**Tool baru**
- Tabel Profil Baja (kategori Baja, `/steel-table`): tabel rujukan profil dari tujuh sumber — JIS (G 3192, G 3350,
  G 3466, G 3444), katalog Gunung Garuda (WF & H-Beam, radius fillet JIS edisi lama), AISC (Shapes Database v15, nilai
  metrik), GB Tiongkok (GB/T 706, 11263, 6728), AS/NZS Australia (3679.1, 1163), EN Eropa (IPE, HE, HD, HL, HP, IPN,
  UPN/UPE/UAP, siku, tabung EN 10210) dan BS Inggris (UB, UC, UBP, Joist, PFC, siku, tabung); ±5.000 ukuran: WF/H-Beam, I-Beam,
  UNP, siku, CT, CNP, kanal ringan, Z, hollow SHS/RHS, pipa. Cari ukuran, urutkan kolom, pilih baris (panah ↑/↓) untuk
  melihat gambar penampang sebenarnya (dengan radius) dan lembar properti: A, W, I, r, S (elastis), Z (plastis), J,
  titik berat, sumbu utama siku. Satuan cm atau mm; tombol Salin untuk menempel ke Excel; tab Detail/PDF = lembar
  data profil.
- Nilai tabel = angka cetak standar/katalog (data sama dengan EDFS Matrix). Kolom yang tidak dicetak sumber dihitung
  dari geometri dan ditandai *; salah cetak tabel sumber yang sudah dikenali diganti nilai geometri dan ditandai †
  dengan nilai cetaknya.
- Profil custom: pilih template bentuk (11 bentuk), isi dimensi, properti dihitung dari kontur penampang; profil tabel
  mana pun bisa dijadikan titik berangkat ("Ubah sebagai custom"); profil custom disimpan di browser.

---

## v1.1.1 — 2026-12-23

Laporan perhitungan tampil dengan huruf teknik DIN dan rumus yang lebih mudah dibaca.

**Laporan**
- Laporan (PDF dan tab Detail) memakai font DINish, turunan DIN 1451. Huruf Yunani dan simbol matematika yang tidak
  tersedia di DINish memakai DejaVu Sans (PDF) atau font sistem (tab Detail).
- Tab Detail: subskrip dan pangkat pada baris rumus dan judul bagian kini tampil di posisi yang benar.

---

## v1.1.0 — 2026-12-16

Pelat Dua Arah kini menghitung lendutan jangka panjang sesuai SNI dan menjelaskan dasar metode jalur silangnya.

**Pembaruan tool**
- Pelat Dua Arah: lendutan jangka panjang SNI 2847:2019 Ps. 24.2.4 — λΔ = ξ/(1 + 50ρ′) dengan ρ′ = 0 di lapangan
  (kasus terburuk yang masih memenuhi desain, sehingga λΔ = ξ). Lendutan seketika dihitung pada taraf D, D + beban
  hidup tetap, dan D + L, masing-masing dengan I_e Branson. Cek Tabel 24.2.2: lendutan beban hidup ≤ Lx/360 dan
  lendutan sesudah pemasangan elemen non-struktural ≤ Lx/480 atau Lx/240. Input baru: durasi beban tetap (ξ), porsi
  beban hidup tetap (%), dan batas lendutan.
- Pelat Dua Arah: tab Detail dan laporan menjelaskan dasar metode jalur silang Grashof–Marcus — syarat lendutan sama
  di titik silang, gambar idealisasi jalur, dan asal koefisien k_x/k_y (5/384, 1/192, 1/384) untuk tiap kondisi
  tumpuan.
- Istilah "D/C" diganti "Rasio" di aplikasi dan laporan (Indonesia & Inggris).

Pekerjaan Pelat Dua Arah yang tersimpan sebelumnya dibuka dengan nilai bawaan input lendutan baru (ξ = 2,0, beban hidup
tetap 25%, batas L/480). Ringkasan kini mengecek lendutan jangka panjang terhadap L/480, bukan lendutan seketika
terhadap L/240.

---

## v1.0.0 — 2026-11-20

Rilis stabil pertama EDFS Civil Tools: 37 kalkulator rekayasa sipil sesuai SNI dalam 7 kategori — Beton, Baja,
Struktur Bawah, Geoteknik, Pembebanan, Hidraulika, dan Analisis Struktur.

**Tampilan & pengalaman**
- Tampilan baru bergaya aplikasi desktop: menu File & Help, navigasi kiri per kategori, tab Input dan Detail.
- Tema Light & Dark dengan warna olive EDFS, logo & ikon baru Civil Tools.
- Input yang nyaman di ponsel: tombol −/+ dan pilihan nilai umum (chip) pada isian angka.
- Bisa dipasang sebagai aplikasi (PWA) dan dibuka langsung lewat alamat per tool.
- Tautan contoh perhitungan (tombol "Lihat detail" di halaman Coba edifisia.com) membuka tool dengan input terisi.

**Akun & Premium**
- Masuk dengan akun Edifisia (email atau Google) — satu akun untuk semua aplikasi Edifisia.
- Simpan & Buka Pekerjaan (Premium): input tool disimpan ke akun Edifisia (cloud, maks. 50 pekerjaan, bisa dibuka
  dari perangkat lain) atau sebagai file `.edft`. Pekerjaan di cloud tetap bisa dibuka & dihapus walau Premium
  berakhir.
- Tab Detail dengan langkah perhitungan berumus dan laporan PDF bergambar (Premium), kini tersedia juga dalam
  Bahasa Inggris.

**Tool baru & pembaruan**
- Beban Gempa (SNI 1726:2019): parameter dari peta gempa Indonesia, spektrum desain, KDS, geser dasar gedung &
  nongedung.
- Cek Desain Balok Beton: lentur lapangan & tumpuan, geser, dan torsi opsional.
- Base Plate: tumpuan sendi & jepit, dengan beban aktual atau desain kapasitas.
- Diagram P–M Kolom menerima banyak kombinasi beban sekaligus; D/C terbesar menentukan.
- Daya Dukung Tiang (SPT): metode O'Neill & Reese (FHWA, tiang bor) menggantikan SPT Meyerhof; pilihan metode Statik
  (α/β) atau O'Neill & Reese. Lempung: fs = α·cu (α = 0,55 → 0,45), ujung Nc*·cu ≤ 3.830 kPa (faktor tiang pendek
  L < 3D). Pasir: fs = β·σ′v ≤ 200 kPa (β = 1,5 − 0,245√z, × N/15 bila N < 15), ujung 57,5N ≤ 4.300 kPa (× 1,27/D
  bila D > 1,27 m). Opsi abaikan selimut lempung 1,5 m teratas & 1D terbawah; cu lempung dipakai. Pekerjaan lama
  bermetode SPT dibuka sebagai O'Neill & Reese (hasil bisa berbeda).
- Daya Dukung Tiang (SPT): data tanah berupa tabel Z–N-SPT (γ/cu dari korelasi bila kosong), pile cut-off,
  diameter dalam mm, gesekan negatif, kapasitas tarik, dan penulangan tiang beton.
- Daya Dukung Tanah (CPT) dipindah ke kelompok Daya Dukung Tanah.
- Pile Cap: input koordinat tiang, poer poligon, dan sketsa penulangan (denah + potongan).
- Beban Angin: tipe gudang pelana, atap bebas, dan rangka terbuka.
- Balok Menerus dan Pelat Satu Arah kini tool terpisah, dengan gambar penulangan, retak, dan lendutan.
- Mesin hitung ditulis ulang dan dikunci dengan uji terhadap versi sebelumnya.

---

## Riwayat sebelumnya

| Versi | Tanggal | Isi |
|---|---|---|
| 0.7.3 | 2026-08-21 | Tool baru Geser & Torsi Balok (35 tool). |
| 0.7.2 | 2026-08-18 | Tool baru Slab Komposit + Metal Deck. |
| 0.7.1 | 2026-08-06 | Tool baru Desain Tangga Beton; slider skala deformasi. |
| 0.7.0 | 2026-08-04 | Kategori Analisis Struktur: Analisis Portal & Portal Gable. |
| 0.6.0 | 2026-07-28 | Analisis Balok Baja, Desain Pondasi Tapak, Pelat Dua Arah. |
| 0.5.0 | 2026-07-22 | Dinding Penahan Tanah batu kali & beton; laporan PDF bergambar. |
| 0.4.0 | 2026-07-21 | Base Plate & Anchor Rod. |
| 0.3.0 | 2026-07-21 | Tulangan Minimum, Balok Menerus, Pile Cap, Broms, Analisis P-Y. |
| 0.2.0 | 2026-07-14 | 19 tool dalam 6 kategori, library profil baja, URL per tool. |
| 0.1.0 | 2026-07-10 | Rilis awal: Panjang Penyaluran Tulangan Tarik. |

Versi 0.8.0 tidak dirilis terpisah (berjalan sebagai `0.8.0-dev`); isinya masuk ke v1.0.0.
