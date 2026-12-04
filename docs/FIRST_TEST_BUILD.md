# Build uji pertama · Christmas DATE

Build ini menjalankan Our Memories (unggah foto, slideshow, musik latar), Christmas Sharing, dan Gratitude Tree, semuanya terhubung ke Supabase. Kuis serta Hope & Prayer di luar cakupan MVP.

## Menjalankan

Data acara ada di Supabase (proyek `utqwgsrnricmwutzaenc`, kontrak di `docs/API_CONTRACT.md`). Server Node hanya menyajikan halaman, gambar QR, dan `/api/config` yang berisi URL proyek serta publishable key. Key service role dan secret tidak pernah dibaca atau dikirim ke browser.

```sh
npm ci
npm test
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key> npm start
```

Di Vercel, variabel `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` harus aktif untuk Production dan Preview. Buka `/` di TV (beranda; navigasi dengan mouse ke Our Memories, Christmas Sharing, dan Gratitude Tree, ikon rumah kembali ke beranda), `/join` di HP, dan `/admin` untuk host (tanpa tautan dari beranda, hanya lewat URL). `/display` lama dialihkan ke `/`. Tidak ada lagi "sesi aktif" di admin: ketiga fitur selalu tersedia di TV dan admin hanya mengatur pertanyaan, buka/tutup pengiriman, album, musik, dan moderasi.

Catatan backend: fungsi `submit_entry` masih menolak kiriman bila `event_state.active_activity` tidak sama dengan fitur yang dikirim. Pemeriksaan itu perlu dihapus (tugas NATAL-BE) agar peserta bisa mengirim tanpa sesi aktif.

Login admin memakai tautan email (magic link) tanpa kata sandi. Email harus ada di `public.admin_emails` dan terverifikasi; Supabase Auth → URL Configuration harus mengizinkan alamat situs sebagai Redirect URL. Browser mengecek `event_state.revision` setiap 1,5 detik dan memuat ulang data hanya saat revisi berubah.

## Skenario rehearsal pertama

1. Di Admin, pilih Christmas Sharing, ubah pertanyaan, lalu klik **Terapkan ke HP dan TV**.
2. Pindai QR di layar TV dengan HP. Pastikan pertanyaan yang sama tampil tanpa refresh manual.
3. Kirim cerita dari HP. Pastikan konfirmasi muncul dan cerita hanya tampil di Admin.
4. Klik **Tampilkan di TV**. Pastikan cerita muncul di layar TV, lalu klik **Sembunyikan dari TV**.
5. Putuskan Wi-Fi HP, tulis draf, lalu sambungkan kembali. Pastikan draf tetap ada selama tab terbuka dan kiriman bisa dicoba ulang.
6. Buka Hope & Prayer for 2027. Kirim satu doa tanpa izin dan satu doa dengan izin. Pastikan hanya doa dengan izin yang bisa dipublikasikan host.

## Bukti pengujian

`npm test` menguji server (config publik, CSP, tidak ada API lama) dan adaptor Supabase di `public/backend.js` dengan Supabase tiruan: pembacaan anonim hanya konten tayang, polling berbasis revisi, kunci idempotensi yang dipakai ulang saat retry, pesan sesi tertutup, dan penolakan tulis admin tanpa sesi. Pembacaan anonim, penolakan `submissions_closed`, dan penandatanganan URL Storage sudah dicoba ke proyek Supabase asli. Rehearsal HP dan TV fisik, login admin lewat email, unggah foto, dan sinkron HP↔TV tetap perlu dijalankan di preview Vercel.
