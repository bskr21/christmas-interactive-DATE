# Build uji · Christmas DATE

## Uji coba online

- [Layar TV](https://christmas-date-baskarawidhi-gmailcoms-projects.vercel.app/)
- [Halaman peserta](https://christmas-date-baskarawidhi-gmailcoms-projects.vercel.app/join)
- [Admin](https://christmas-date-baskarawidhi-gmailcoms-projects.vercel.app/admin)

Buka layar TV dari browser laptop dan pindahkan jendelanya ke TV lewat HDMI. Peserta dapat membuka tautan atau memindai QR dari jaringan internet mana pun. Admin masuk dengan kode khusus. Supabase menyimpan sesi, kiriman, dan foto online secara terpisah dari folder `.event-data` di laptop.

Deployment menggunakan Node.js 22 di Vercel dan Supabase wilayah Singapura. Variabel `ADMIN_KEY`, `SUPABASE_URL`, dan `EVENT_GATEWAY_TOKEN` berada di konfigurasi Vercel. Gateway Supabase menerima token dari server dan menyimpan hash token di konfigurasi fungsi yang dideploy. Template gateway di `supabase/christmas-store.ts` memakai placeholder untuk hash tersebut.

Build ini menjalankan Our Memories, Christmas Sharing, Gratitude Tree (kiriman ucapan syukur dengan moderasi dan sorotan bergilir), dan Hope & Prayer for 2027. Pertanyaan awal bisa diganti host. Kuis, musik latar, dan visual pohon interaktif masih menunggu pengembangan.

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

## Menjalankan Our Memories

1. Di Admin, cari **Album Our Memories**. Pilih beberapa foto JPG, PNG, WebP, atau HEIC, lalu klik **Unggah foto**. Album menampung maksimal 40 foto, masing-masing sampai 8 MB. Server menyimpan salinan HEIC sebagai JPEG untuk slideshow dan mempertahankan nama aslinya di daftar Admin.
2. Pilih **Our Memories** di menu **Sesi**, lalu klik **Terapkan ke HP dan TV**. TV menampilkan foto utuh dengan latar blur dari foto yang sama. Setiap 6 detik, foto berikutnya muncul di atas foto sebelumnya dengan transisi sekitar 0,8 detik. HP menampilkan info bahwa slideshow sedang berjalan di TV.
3. Ganti sesi dari Admin untuk mengakhiri slideshow. Foto dan kiriman tersimpan dalam folder `.event-data`. Saat mengganti versi build di folder proyek yang sama, pertahankan folder tersebut.

## Skenario rehearsal pertama

1. Pastikan halaman utama tampil penuh di TV dan halaman Admin ada di layar laptop. Di Admin, pilih Christmas Sharing, ubah pertanyaan, lalu klik **Terapkan ke HP dan TV**.
2. Pindai QR di layar TV dengan HP. Pastikan pertanyaan yang sama tampil tanpa refresh manual.
3. Kirim cerita dari HP. Pastikan konfirmasi muncul dan cerita hanya tampil di Admin.
4. Klik **Tampilkan di TV**. Pastikan cerita muncul di layar TV, lalu klik **Sembunyikan dari TV**.
5. Putuskan Wi-Fi HP, tulis draf, lalu sambungkan kembali. Pastikan draf tetap ada selama tab terbuka dan kiriman bisa dicoba ulang.
6. Buka Hope & Prayer for 2027. Kirim satu doa tanpa izin dan satu doa dengan izin. Pastikan hanya doa dengan izin yang bisa dipublikasikan host.

## Bukti pengujian

`npm test` menjalankan satu skenario integrasi HTTP dengan state bersama. Skenario mencakup akses halaman dan QR, proteksi API admin, perubahan sesi dan pertanyaan, retry bersamaan, moderasi, kiriman usang, privasi dan persetujuan doa, serta pemulihan data setelah server dimulai ulang. Tes juga memeriksa otorisasi unggah foto, penolakan format yang tidak didukung, unggahan duplikat, akses foto selama sesi aktif, penyimpanan setelah restart, dan penghapusan foto. Alur kiriman dari HP telah dicoba sampai muncul di TV fisik. Slideshow baru perlu dicoba di TV saat rehearsal.
