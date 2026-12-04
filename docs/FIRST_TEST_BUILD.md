# Build uji pertama · Christmas DATE

Build ini menjalankan Christmas Sharing, Gratitude Tree (kiriman ucapan syukur dengan moderasi dan sorotan bergilir), dan Hope & Prayer for 2027. Our Memories, kuis, unggah media, musik, dan visual pohon interaktif masuk fase berikutnya. Pertanyaan awal adalah konten contoh yang bisa diganti host.

## Menjalankan di jaringan lokal

Di laptop host dengan Node.js 22 atau lebih baru:

```sh
npm ci
npm test
npm start
```

Buka `http://localhost:3000/admin` dan masukkan kode admin yang muncul di terminal laptop host. Untuk TV dan HP pada Wi-Fi yang sama, buka `http://IP-LAPTOP:3000/display` di TV agar QR mengarah ke alamat jaringan laptop. Contoh `http://192.168.1.10:3000/display`. Pada jaringan yang mengisolasi perangkat, gunakan browser laptop yang disambungkan ke TV untuk display dan gunakan jaringan yang mengizinkan HP mengakses laptop.

Satu proses Node.js menyimpan status acara dan kiriman di `.event-data/event.json`. Kode admin sementara dibuat ulang setiap kali server dimulai, atau bisa ditetapkan melalui variabel `ADMIN_KEY`. Browser menyegarkan status setiap detik. Build ini menggunakan penyimpanan lokal dan kode host untuk uji di jaringan tepercaya. Gunakan kiriman contoh selama rehearsal.

## Skenario rehearsal pertama

1. Di Admin, pilih Christmas Sharing, ubah pertanyaan, lalu klik **Terapkan ke HP dan TV**.
2. Pindai QR di layar TV dengan HP. Pastikan pertanyaan yang sama tampil tanpa refresh manual.
3. Kirim cerita dari HP. Pastikan konfirmasi muncul dan cerita hanya tampil di Admin.
4. Klik **Tampilkan di TV**. Pastikan cerita muncul di layar TV, lalu klik **Sembunyikan dari TV**.
5. Putuskan Wi-Fi HP, tulis draf, lalu sambungkan kembali. Pastikan draf tetap ada selama tab terbuka dan kiriman bisa dicoba ulang.
6. Buka Hope & Prayer for 2027. Kirim satu doa tanpa izin dan satu doa dengan izin. Pastikan hanya doa dengan izin yang bisa dipublikasikan host.

## Bukti pengujian

`npm test` menjalankan satu skenario integrasi HTTP dengan state bersama. Skenario mencakup akses halaman dan QR, proteksi API admin, perubahan sesi dan pertanyaan, retry bersamaan, moderasi, kiriman usang, privasi dan persetujuan doa, serta pemulihan data setelah server dimulai ulang. Rehearsal HP dan TV fisik tetap tercatat sebagai pengujian yang perlu dijalankan.

Pemeriksaan Chrome menampilkan halaman utama, ruang tunggu peserta, layar TV dengan QR, dan gerbang masuk admin. Screenshot halaman utama diperiksa di preview.


## Pembaruan UI mengikuti PRD (BLSS-89)

- **Our Memories:** TV mengikuti kontrol host (mulai/jeda/maju/mundur, durasi 2–60 detik dengan awal 5 detik, ulang atau berhenti di foto terakhir). Foto yang gagal dimuat dilewati dan ditandai gagal di Admin. Album dan unggahan di Admin masih **mock**: urut ulang dan hapus bekerja pada album contoh di server, sedangkan unggah multi-foto hanya simulasi tampilan sampai Supabase terhubung (BLSS-90). Musik latar memakai nada contoh; tombol **Aktifkan suara** muncul di TV jika browser memblokir audio.
- **Christmas Sharing:** batas 600 karakter, nama kosong tampil **Anonim**, pesan **Cerita diterima host**, sesi bisa ditutup (draf tetap ada di HP), TV menampilkan satu cerita pilihan host dan host dapat berpindah halaman untuk cerita panjang.
- **Gratitude Tree:** batas 180 karakter, 24 ornamen per pohon dengan halaman pohon yang diatur host, hitungan semua ucapan tayang, ornamen hilang saat disembunyikan, host bisa menampilkan ulang kartu.
- **Lintas perangkat:** tombol **Coba lagi** mempertahankan isian dan memakai id kiriman yang sama, TV menampilkan status koneksi dan mempertahankan tampilan terakhir saat putus.
