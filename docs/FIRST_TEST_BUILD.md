# Build uji pertama · Christmas DATE

Build ini menjalankan Christmas Sharing, Gratitude Tree (kiriman ucapan syukur dengan moderasi dan sorotan bergilir), dan Hope & Prayer for 2027. Our Memories, kuis, unggah media, musik, dan visual pohon interaktif masuk fase berikutnya. Pertanyaan awal adalah konten contoh yang bisa diganti host.

## Menjalankan di jaringan lokal

Di laptop host dengan Node.js 22 atau lebih baru:

```sh
npm ci
npm test
npm start
```

## Menyiapkan TV lewat HDMI

1. Sambungkan laptop host ke TV lewat HDMI dan pilih **Extend Display**.
2. Buka `http://localhost:3000/admin` di jendela browser pada layar laptop. Masukkan kode admin yang muncul di terminal.
3. Buka halaman utama (`/`) di jendela browser terpisah lewat alamat IP Wi-Fi laptop, misalnya `http://192.168.1.10:3000/`. Geser jendela itu ke TV lalu klik **Layar penuh**.
4. Sambungkan HP peserta ke Wi-Fi yang sama dan pindai QR di TV. QR mengarah ke `/join` di alamat jaringan laptop. Wi-Fi perlu mengizinkan HP mengakses laptop.

Halaman utama menampilkan sambutan atau sesi yang sedang aktif. Host mengganti sesi dan memoderasi kiriman dari layar laptop. Tautan lama `/display` otomatis mengarah ke halaman utama.

Satu proses Node.js menyimpan status acara dan kiriman di `.event-data/event.json`. Kode admin sementara dibuat ulang setiap kali server dimulai, atau bisa ditetapkan melalui variabel `ADMIN_KEY`. Browser menyegarkan status setiap detik. Build ini menggunakan penyimpanan lokal dan kode host untuk uji di jaringan tepercaya. Gunakan kiriman contoh selama rehearsal.

## Skenario rehearsal pertama

1. Pastikan halaman utama tampil penuh di TV dan halaman Admin ada di layar laptop. Di Admin, pilih Christmas Sharing, ubah pertanyaan, lalu klik **Terapkan ke HP dan TV**.
2. Pindai QR di layar TV dengan HP. Pastikan pertanyaan yang sama tampil tanpa refresh manual.
3. Kirim cerita dari HP. Pastikan konfirmasi muncul dan cerita hanya tampil di Admin.
4. Klik **Tampilkan di TV**. Pastikan cerita muncul di layar TV, lalu klik **Sembunyikan dari TV**.
5. Putuskan Wi-Fi HP, tulis draf, lalu sambungkan kembali. Pastikan draf tetap ada selama tab terbuka dan kiriman bisa dicoba ulang.
6. Buka Hope & Prayer for 2027. Kirim satu doa tanpa izin dan satu doa dengan izin. Pastikan hanya doa dengan izin yang bisa dipublikasikan host.

## Bukti pengujian

`npm test` menjalankan satu skenario integrasi HTTP dengan state bersama. Skenario mencakup akses halaman dan QR, proteksi API admin, perubahan sesi dan pertanyaan, retry bersamaan, moderasi, kiriman usang, privasi dan persetujuan doa, serta pemulihan data setelah server dimulai ulang. Rehearsal HP dan TV fisik tetap tercatat sebagai pengujian yang perlu dijalankan.
