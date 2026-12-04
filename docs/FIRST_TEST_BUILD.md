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
3. Di Mac, buka **System Settings → Wi-Fi → Details** pada jaringan yang aktif, lalu pilih **TCP/IP** dan lihat **IP Address**. Gunakan alamat IPv4 yang tertera di Mac.
4. Buka `http://IP-MAC:3000/` di jendela browser terpisah. Ganti `IP-MAC` dengan alamat yang kamu temukan. Geser jendela itu ke TV lalu klik **Layar penuh**.
5. Sambungkan HP peserta ke Wi-Fi yang sama dan pindai QR di TV. Kamu juga bisa membuka `http://IP-MAC:3000/join` secara langsung dari HP. Wi-Fi perlu mengizinkan HP mengakses Mac.

Untuk menguji halaman peserta dari Mac yang menjalankan server, buka `http://localhost:3000/join`. Jika halaman ini terbuka tetapi HP gagal mengakses alamat IP Mac, periksa apakah firewall Mac mengizinkan koneksi masuk untuk Node.js dan apakah Wi-Fi mengizinkan perangkat saling terhubung.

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
