# Paket UI/UX Christmas DATE

Prototipe HTML untuk delapan layar DATE GRAHA RAYA 3, dengan konten bahasa Indonesia, aset WebP, dan token CSS. Konsep **Christmas at Our Home** memakai fasad rumah Natal, cahaya hangat, hijau pinus, krem, dan aksen emas. Rancangan mengikuti mockup awal dengan ruang lebih lega untuk teks yang dibaca dari TV.

![Ringkasan delapan layar prototipe](preview-overview.webp)

## Buka prototipe

Checkout atau unduh branch GitHub ini, lalu buka [index.html](index.html) di browser. Menu **Preview** berpindah antara delapan layar. Gunakan tab yang sama untuk mencoba perubahan sesi dan moderasi. Muat ulang halaman untuk mereset simulasi.

[Konten dan contoh isian](content.js) · [Token desain](tokens.css) · [Layout dan komponen](preview.css) · [Perilaku simulasi](preview.js)

## Delapan layar

| Layar | Rancangan dan interaksi | Referensi awal |
| --- | --- | --- |
| Home di TV | Sambutan, identitas DATE GRAHA RAYA 3, dan lima kartu sesi di depan rumah Natal. | [Home](references/home.webp) |
| Our Memories di TV | Foto utuh sebagai fokus, caption dan urutan, kontrol preview, keadaan album kosong. | [Our Memories](references/memories.webp) |
| Christmas Sharing di TV | Satu pertanyaan, area masuk dari HP, kartu cerita yang sudah ditampilkan host. | [Christmas Sharing](references/sharing.webp) |
| Gratitude Tree di TV | Pohon Natal, ornamen yang bisa dipilih, jumlah ucapan syukur, dan satu kiriman yang disorot. | [Gratitude Tree](references/gratitude.webp) |
| How Well Do You Know Our DATE? di TV | Lobi, soal, opsi jawaban, jawaban terkunci, dan pembahasan. | [Kuis](references/quiz.webp) |
| Hope & Prayer for 2027 di TV | Satu pertanyaan dan kartu harapan atau doa yang memenuhi izin tampil. | [Hope & Prayer](references/prayer.webp) |
| Peserta di HP | Teks sesi aktif, satu aksi utama, penghitung karakter, konfirmasi, jawaban kuis, dan pilihan izin tampil untuk doa. | [Peserta](references/participant.webp) |
| Admin di laptop | Sesi aktif, pengaturan pertanyaan, moderasi, contoh kondisi album, serta rancangan area musik dan kuis. | [Admin](references/admin.webp) |

[Konsep hub pertama](references/initial-concept.webp) memperlihatkan arah visual awal. Referensi berisi teks dan kontrol yang menyatu dengan gambar sehingga penggunaannya untuk acuan komposisi.

## Aset siap pakai

| File | Penggunaan |
| --- | --- |
| [cabin.webp](assets/cabin.webp) | Latar fasad untuk Home, kuis, doa, dan HP. |
| [hearth.webp](assets/hearth.webp) | Latar ruang keluarga untuk slideshow, sharing, pohon syukur, dan admin. |
| [tree.webp](assets/tree.webp) | Pohon untuk Gratitude Tree. Ornamen interaktif dibuat sebagai tombol HTML di atas gambar. |
| [memories-demo.webp](assets/memories-demo.webp) | Foto grup fiktif yang diambil dari mockup awal Our Memories untuk contoh slideshow. |
| [demo-qr.png](assets/demo-qr.png) | Contoh ukuran dan penempatan QR dengan URL placeholder. Gunakan QR dari aplikasi untuk acara. |

Latar dibuat khusus untuk paket ini. Foto slideshow menggunakan gambar ilustrasi sebagai contoh sampai foto komunitas diunggah lewat Admin. Teks, kartu, tombol, dan ornamen dirender oleh HTML.

## Handoff ke aplikasi

- **TV.** Terapkan rancangan ke halaman utama mengikuti sesi aktif. Pertahankan kontras panel dan margin aman saat diuji di 1280×720 dan 1920×1080. Batasi jumlah serta panjang kartu dan tampilkan kartu tambahan bergiliran.
- **Memories.** Gunakan media yang sudah diproses aplikasi, termasuk hasil konversi HEIC, dan jaga foto tetap utuh. Pertahankan interval enam detik dan transisi yang didokumentasikan di build uji. Sediakan versi tanpa transisi untuk preferensi gerakan berkurang.
- **Peserta.** Terapkan ke /join. Saat sesi berubah, pertahankan draf sesuai sesi dan minta pengguna memeriksa draf sebelum mengirim. Tampilkan status loading, gagal, dan offline di dekat tombol. Gunakan pengenal kiriman yang sama saat retry. Contoh teks status tersedia di [content.js](content.js).
- **Admin.** Terapkan ke /admin. Gunakan warna emas untuk aksi utama dan label teks untuk sesi aktif serta status moderasi. Tampilkan konfirmasi setelah sesi diterapkan. Ikat upload dan statusnya ke pengelolaan album yang sudah berjalan.
- **Doa.** Biarkan pilihan publik kosong secara default. Periksa izin dan moderasi di sumber data display. Prototipe mencontohkan aturan ini dengan menyembunyikan tombol publikasi untuk doa privat.
- **Kuis, musik, dan ornamen.** Kuis di prototipe menjalankan alur lokal dengan satu soal fiktif. Sinkronisasi babak, timer, skor, musik, serta rotasi ornamen memerlukan integrasi sesuai fitur aplikasi. Tentukan pertanyaan, timer, dan skor sebelum acara. Kunci jawaban contoh berada di kode demo. Saat integrasi, kirim jawaban benar ke browser setelah fase reveal sesuai arsitektur.
- **Aksesibilitas.** Gunakan heading dan label semantik, fokus keyboard yang terlihat, target sentuh minimum 44 px, dan pesan status yang bisa dibaca pembaca layar. Uji QR dengan kamera HP dari posisi penonton.

Prototipe menggunakan data ilustrasi di memori tab. Simulasi alur TV, peserta, dan admin dapat dicoba lewat menu Preview tanpa mengakses Supabase.
