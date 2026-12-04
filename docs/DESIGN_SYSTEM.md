# UI/UX design system · DATE GRAHA RAYA 3

Usulan v0.2 untuk review. Tema **Christmas at Our Home** mengikuti delapan mockup: fasad rumah dengan lampu amber, evergreen, pita merah dan kartu krem. Judul, tombol dan data dirender sebagai elemen UI. Aset dekorasi menggunakan layer terpisah dan panel opak di belakang teks. Nama aktivitas tetap dalam bahasa Inggris, sedangkan instruksi dan status memakai bahasa Indonesia.

## Token

| Token | Nilai | Penggunaan |
|---|---|---|
| background | #0B281E | Latar pine dan panel TV |
| surface | #1D4935 | Kartu navigasi dan panel sekunder |
| paper | #F6ECD8 | Kartu respons, form dan teks di panel gelap |
| accent | #DDB66C | Garis bingkai, judul pendek dan indikator fokus di latar gelap |
| action | #922F38 | Tombol utama dengan teks cream |
| ink | #0B281E | Isi kartu cream dan fokus pada latar terang |

Judul: DM Serif Text dengan fallback Georgia. Isi, label dan angka: DM Sans dengan fallback system-ui. Skala spasi 4, 8, 12, 16, 24, 32, 48, 64 px. Radius 12 px untuk kontrol dan 20 px untuk kartu. Gunakan ikon dengan label untuk tindakan penting, dan angka tabular untuk timer. Fokus 3 px dengan offset 3 px. Target WCAG 2.2 AA, rasio minimum teks normal 4,5:1 dan batas kontrol/fokus 3:1. Pasangan cream pada pine, forest dan merah serta gold pada forest sudah dihitung dan melewati 4,5:1 pada warna solid. Verifikasi hasil akhir pada latar aktual, termasuk overlay, ukuran huruf dan state interaktif.

| Permukaan | Grid dan ukuran | Prioritas |
|---|---|---|
| TV 16:9 | Target 1280×720 dan 1920×1080, inset 5%, tanpa scroll. Judul 40–72 px, prompt 30–48 px, isi 22–32 px | Prompt dan QR dalam area aman. Uji QR dan keterbacaan dari kursi terjauh |
| Peserta | Satu kolom 320–430 px, padding 16–24 px, lebar panel maks. 480 px, teks isi ≥16 px | Satu CTA utama per state, target sentuh ≥44 px dan ruang untuk keyboard |
| Admin | Sidebar + workspace + preview pada ≥1280 px. Di bawahnya, preview dalam tab dan panel bertumpuk | Aktivitas tayang, koneksi TV, aksi berikutnya dan antrean respons muncul lebih dulu |

## Enam layar dan dua antarmuka

| Layar | TV / desktop | HP peserta | Admin |
|---|---|---|---|
| Home | Fasad rumah, judul acara, lima kartu aktivitas pada web dan QR bergabung pada display | Nama panggilan opsional, masuk sekali lewat QR, status menunggu host | Preview layar dan tombol Tayangkan |
| Our Memories | Foto contain, caption opsional, perpindahan lembut, fallback saat kosong | Status aktivitas dan petunjuk melihat TV | Upload, urutkan dengan tombol naik/turun, jeda/lanjut, durasi dan pratinjau media |
| Christmas Sharing | Prompt besar, QR, rotasi kartu yang disetujui host | Prompt, textarea, nama opsional, Kirim cerita, status terkirim | Ubah prompt dan tinjau kiriman |
| Gratitude Tree | Ornamen tumbuh saat kiriman disetujui, satu kartu dibesarkan bergantian agar terbaca | Tulis ucapan syukur dan lihat status penayangan | Pilih prompt, setujui/sembunyikan ornamen |
| How Well Do You Know Our DATE? | Pertanyaan, pilihan, timer, lalu jawaban dan peringkat setelah reveal | Pilih satu jawaban, Kirim jawaban, tanda terkunci dan hasil | Buka, kunci, tampilkan hasil, lanjut ronde |
| Hope & Prayer for 2027 | Prompt dan rotasi kartu yang diizinkan peserta dan disetujui host | Teks, opsi tampil di TV yang default mati, nama/anonim saat memilih tampil | Antrean tayang dan daftar doa privat untuk host berwenang |

Layar peserta mengikuti aktivitas host setelah bergabung. Navigasi dekoratif dari mockup HP dapat menampilkan agenda, dengan aktivitas aktif ditandai dan tindakan peserta tetap mengikuti sesi berjalan. Gunakan URL join persisten di semua layar TV. Saat TV menampilkan aktivitas, QR memakai area tersendiri dan quiet zone.

## Komponen dan state

| Komponen | Kontrak |
|---|---|
| ActivityCard | Judul utuh, ikon dekoratif, fokus terlihat, label aktif. Di homepage gunakan tautan untuk navigasi atau aksi bergabung. Di admin gunakan tombol preview dan Tayangkan terpisah |
| PromptForm | Label eksplisit, batas karakter, pesan kesalahan dekat input. Saat mengirim, pertahankan isi dan cegah ketukan ulang. Hapus draf hanya setelah server mengonfirmasi. Draf tetap terikat ke prompt asal saat host pindah aktivitas |
| ResponseCard / Ornament | Teks sebagai plain text, bungkus kata panjang, tampilkan nama pilihan atau Anonim. TV menampilkan potongan yang muat, host dapat membaca isi lengkap di admin |
| QuizOptions / Timer | Radio group dengan pilihan bernomor atau berhuruf, tombol kirim eksplisit. Setelah diterima, tandai pilihan tersimpan. Saat waktu habis tampilkan status terkunci. Screen reader menerima pengumuman fase dan ambang penting tanpa pembaruan setiap detik |
| ConnectionStatus | “Terhubung”, “Menyambungkan ulang”, atau “Koneksi terputus”. TV menyimpan layar terakhir dengan badge kecil. HP menyimpan input dan menyediakan Coba lagi. Admin menghentikan kontrol live saat koneksi atau sesi tidak valid |
| MediaManager | Status mengunggah, memproses, siap, gagal. Tampilkan progress dan gunakan ulang file yang sudah diterima saat metadata gagal. Preview audio dan ganti lagu melalui kontrol terpisah |
| LiveControl / ConfirmDialog | Bedakan Preview dan Sedang tayang melalui teks dan indikator. Konfirmasi reset sesi, hapus media dan akhiri acara. Kembalikan fokus ke pemicu setelah dialog ditutup |

Fokus form tetap stabil saat update live. Pada pergantian aktivitas pindahkan fokus ke judul apabila pengguna sedang di luar input. Pesan status menggunakan region yang sesuai. Transisi UI 160–280 ms dan slideshow sekitar 400 ms sebagai baseline. Dengan reduced motion, hilangkan salju, animasi ornamen dan perpindahan besar. Audio TV dimulai dari gestur lokal, dengan kontrol mute/volume dan pesan saat browser meminta interaksi ulang.

## Handoff visual

Urutan referensi yang diperiksa: image-gen-1 Home, 2 Memories, 3 Sharing, 4 Tree, 5 Quiz, 6 Prayer, 7 HP, 8 Admin. Artboard awal 1920×1080, 1280×720, 390×844 dan 1440×900. Review keadaan kosong, aktif, terkirim, gagal, terputus dan ronde terkunci. Prioritaskan fasad dan suasana Natal di TV, formulir yang mudah dipindai di HP, serta kontrol live yang mudah dijangkau di admin.

Lihat [tech blueprint](ARCHITECTURE.md) dan [rencana pengujian](TEST_PLAN.md).
