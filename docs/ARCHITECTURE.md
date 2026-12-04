# Tech blueprint · DATE GRAHA RAYA 3

Usulan v0.2 untuk review. Satu aplikasi Next.js App Router + TypeScript, Tailwind dan komponen aksesibel, di Vercel. Supabase menangani PostgreSQL, Auth, Storage dan Realtime. GitHub memuat aplikasi, migrasi dan dokumentasi. Playwright dipakai untuk pengujian multi-perangkat. Versi, batas paket dan biaya dikonfirmasi saat persiapan implementasi.

## Permukaan dan akses

| Route | Akses | Tugas |
|---|---|---|
| / | Publik | Homepage Natal dan pintu masuk acara |
| /display | Perangkat TV yang dipasangkan host | Layar aktif, slideshow/audio, QR peserta dan respons yang boleh tayang |
| /join | QR dengan token undangan, lalu sesi tanpa akun peserta | Identitas ringan, melihat prompt aktif dan mengirim respons/kuis |
| /admin | Supabase Auth dan keanggotaan host untuk event | Preview, kelola konten, moderasi, kontrol sesi dan ronde |

Join menukar token undangan dengan sesi terbatas pada event dan menghapus token dari URL via redirect. Untuk kanal privat, TV dan peserta mendapat sesi Supabase Auth anonim yang ditautkan ke keanggotaan event setelah pertukaran token yang divalidasi server. Token pasangan TV dibuat host dengan masa berlaku pendek dan sekali pakai. Server membatasi laju join dan kiriman, memvalidasi origin untuk mutasi berbasis cookie dan memeriksa izin setiap request. Gunakan allowlist field, render teks sebagai plain text, dan pisahkan kredensial lingkungan preview/produksi. Data privat memakai RLS deny-by-default dan aturan cakupan event. Service-role hanya di server, dengan otorisasi eksplisit sebelum operasi yang memakai kredensial tersebut.

## Sumber data

| Entitas | Isi dan aturan |
|---|---|
| events, event_memberships | Scope event; user Auth, role display/participant/host, sesi aktif dan expiry. Profil peserta menyimpan nama panggilan opsional |
| event_state | Satu row per event dengan revision, aktivitas aktif, prompt aktif, status menerima kiriman, ronde aktif, anchor slideshow dan track aktif |
| prompts | Tipe aktivitas, isi, urutan. Edit prompt aktif membuat versi baru lalu mengganti referensi dalam transaksi. Riwayat kiriman tetap terkait prompt lama |
| responses | Prompt, peserta, isi, consent tayang, alias, moderasi dan idempotency key. Hanya kiriman dengan izin tayang dan status approved masuk proyeksi TV |
| media | Object key acak, tipe, urutan, status dan metadata. Bucket privat, URL bertanda tangan dan scope event |
| quiz_questions, quiz_options, quiz_keys | Opsi publik dari ronde aktif, kunci di tabel privat. Saat ronde dibuka, bekukan pertanyaan, opsi dan kunci sebagai versi ronde |
| quiz_rounds, quiz_answers | Fase, deadline server dan hasil; unique (round_id, participant_id). Skor dihitung dari jawaban yang tersimpan |
| display_snapshot | Proyeksi allowlist untuk HP/TV: state, prompt yang dibuka, media yang aktif, kartu yang diizinkan dan hasil yang sudah di-reveal; tanpa isi antrean privat |

Semua foreign key lintas entitas menjaga kesesuaian event. Data privat, termasuk nama asli bila peserta memilih anonim, hanya dikirim ke host yang berwenang atau pemilik sesuai kebutuhan. Status anonim pada layar bersifat tampilan.

## Kontrak API

| Operasi | Input | Output / jaminan |
|---|---|---|
| POST /api/session | Token join/pasangan dan nama opsional | Sesi cookie terbatas, route sesuai peran |
| GET /api/events/:id/snapshot | Sesi role yang valid | State sesuai role, revision, serverNow, no-store |
| POST /api/events/:id/responses | promptId, text, consent, alias, idempotencyKey | responseId dan status. Cek replay terlebih dahulu setelah identitas diverifikasi. Kunci sama dan payload berbeda menghasilkan konflik |
| POST /api/events/:id/quiz/answers | roundId, optionId, idempotencyKey | Konfirmasi pilihan yang tersimpan. Ronde berubah/kedaluwarsa menghasilkan konflik. Kiriman ulang dari request sukses tetap menerima konfirmasi |
| POST /api/admin/events/:id/commands | command, payload, expectedRevision, commandId | Revision baru. Replay mengembalikan hasil pertama. Revision lama menghasilkan konflik dan minta refresh |
| POST /api/admin/events/:id/uploads | Tipe dan ukuran, diikuti konfirmasi upload | Upload intent dan signed target. Item siap tayang setelah validasi selesai |

Gunakan kode respons konsisten: 401 sesi perlu diperbarui, 403 akses ditolak, 409 stale/replay conflict, 422 data tidak valid, 429 pembatasan laju, 503 gangguan sementara. Respons gagal menyertakan kode yang dibaca UI, pesan yang dapat ditampilkan dan request ID tanpa konten privat.

## Sinkronisasi saat acara

1. Klien mulai mengambil snapshot, berlangganan kanal Broadcast privat per event, lalu mengambil snapshot lagi saat subscription aktif untuk menutup celah di antara keduanya.
2. Mutasi host atau persetujuan kiriman memperbarui state/proyeksi dan revision dalam satu transaksi. Broadcast mengirim revision saja. Pembaruan antrean privat memakai refresh terproteksi di admin. ID dan isi doa privat tidak ikut Broadcast.
3. Klien me-refresh snapshot saat melihat revision yang lebih baru dan menolak respons yang lebih lama dari state lokal. Setelah reconnect/refocus, ambil snapshot ulang. Saat kanal gagal, gunakan polling snapshot 5 detik dengan jitter saat layar aktif dan backoff saat gagal berulang, lalu pulihkan subscription.
4. Deadline quiz memakai jam database. Handler mengunci row ronde untuk menserialisasi jawaban dengan perubahan fase dan mengecek waktu database setelah lock. Timer HP memakai serverNow untuk estimasi. Deadline menutup kiriman di database, lalu host menjalankan reveal. Skor usulan: 100 per jawaban benar, peringkat sama saat seri, urutan tampilan stabil.
5. TV menjalankan slideshow dari urutan dan anchor waktu yang tersimpan. Kontrol audio berjalan di layout TV yang persisten. Saat reconnect terapkan track dan status terkini, tangani autoplay yang ditolak melalui tombol aktifkan audio.

## Media, privasi dan operasional

- Usulan awal: JPEG/PNG/WebP hingga 10 MB per foto, MP3 hingga 20 MB per track, 500 karakter per kiriman. Validasi konten aktual dan hasil decode sebelum status ready. Buat turunan gambar terkompresi, hapus metadata EXIF pada hasil tayang, prefetch foto berikutnya. Saat upload gagal sebagian, retry dengan intent yang sama atau bersihkan objek pending kedaluwarsa.
- Sharing dan Tree masuk antrean moderasi sebelum tayang. Doa privat secara default, dan hanya respons dengan izin tayang eksplisit yang dapat disetujui untuk TV. Perubahan status menjadi hidden menghapusnya dari proyeksi pada revision berikutnya.
- Ukur latensi pembaruan, error API, reconnect dan hasil upload tanpa mencatat isi kiriman atau token. Target awal p95 pembaruan TV ≤2 detik pada jaringan acara sehat. Konfirmasi jumlah perangkat, profil beban dan batas paket saat rehearsal.
- Saat TV kehilangan koneksi, tampilkan snapshot terakhir dan indikator. Saat layanan tidak pulih, operator beralih ke slideshow lokal dan aktivitas manual. Draf teks tetap tersedia pada HP saat retry dalam sesi browser. Jawaban kuis diterima sesuai deadline server, sehingga UI tidak mengantre jawaban untuk dikirim setelah ronde selesai.
- Masa retensi foto dan kiriman masih terbuka. Implementasi menyediakan penghentian sesi, pencabutan akses undangan, serta pembersihan data dan aset sesuai masa retensi yang disepakati.

## Urutan build setelah review

1. Shell responsif dan token, homepage, TV/HP/admin dengan state dummy berlabel.
2. Auth/keanggotaan, QR dan pairing, state aktif, snapshot dan sinkronisasi lintas tiga layar.
3. Slideshow/audio dan upload, form berbagi/syukur/doa, persetujuan dan kontrol tayang.
4. Quiz dari open sampai leaderboard, pengujian konkurensi dan fase, lalu simulasi gangguan jaringan dan gladi resik.

Terbuka untuk persetujuan: jumlah perangkat, aturan skor, alur moderasi, retensi, kapasitas dan biaya. Lihat [design system](DESIGN_SYSTEM.md), [PRD](PRD.md) dan [test plan](TEST_PLAN.md).

Referensi: [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Supabase Realtime Broadcast](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes).
