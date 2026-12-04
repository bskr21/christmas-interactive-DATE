'use strict';

const content = {
  home: {
    title: 'Merry Christmas!',
    community: 'DATE GRAHA RAYA 3',
    intro: 'Satu malam untuk mengenang, berbagi, dan bersyukur bersama.',
  },
  memories: {
    icon: '▣', title: 'Our Memories', card: 'Kenang momen kita',
    intro: 'Momen-momen yang kita lewati bersama.',
    empty: 'Foto dari keluarga DATE akan segera tampil di sini.',
    participant: 'Slideshow sedang berjalan di layar TV.',
    slides: [
      { image: 'assets/memories-demo.webp', alt: 'Ilustrasi sekelompok teman berfoto bersama saat Natal', caption: 'Malam Natal bersama DATE' },
      { image: 'assets/cabin.webp', alt: 'Rumah kayu dengan lampu Natal', caption: 'Hangatnya pulang dan berkumpul' },
      { image: 'assets/tree.webp', alt: 'Pohon Natal dengan cahaya keemasan', caption: 'Momen kecil yang kita ingat' },
    ],
  },
  sharing: {
    icon: '✎', title: 'Christmas Sharing', card: 'Bagikan cerita Natalmu',
    prompt: 'Apa momen Natal yang paling berkesan buatmu?',
    label: 'Ceritamu', placeholder: 'Aku paling ingat waktu…', submit: 'Kirim cerita',
    empty: 'Cerita akan muncul setelah ditampilkan oleh host.',
    sent: 'Ceritamu sudah diterima dan akan ditinjau host.',
    examples: [
      { text: 'Nyanyi lagu Natal bareng. Semua hafal reff-nya!', name: 'Peserta contoh' },
      { text: 'Bisa duduk satu meja dan dengar cerita teman-teman.', name: 'Peserta contoh' },
      { text: 'Senang rasanya bisa kumpul lagi setelah minggu-minggu yang sibuk.', name: 'Peserta contoh' },
    ],
  },
  gratitude: {
    icon: '✦', title: 'Gratitude Tree', card: 'Tambahkan satu ucapan syukur',
    prompt: 'Apa satu hal yang kamu syukuri tahun ini?',
    label: 'Ucapan syukurmu', placeholder: 'Tahun ini aku bersyukur karena…', submit: 'Kirim ucapan syukur',
    empty: 'Ucapan syukur yang ditampilkan host akan menjadi ornamen pohon.',
    sent: 'Ucapan syukurmu sudah diterima dan akan ditinjau host.',
    examples: [
      { text: 'Bisa kembali punya waktu makan bareng keluarga.', name: 'Peserta contoh' },
      { text: 'Teman-teman yang tetap hadir waktu aku butuh didengar.', name: 'Peserta contoh' },
      { text: 'Belajar menjalani satu hari demi satu hari.', name: 'Peserta contoh' },
    ],
  },
  quiz: {
    icon: '?', title: 'How Well Do You Know Our DATE?', card: 'Main kuis bareng',
    waiting: 'Tunggu host membuka pertanyaan pertama.',
    sent: 'Jawabanmu sudah terkirim. Tunggu hasilnya di TV.',
    prompt: 'Apa nama sesi tempat kita menulis ucapan syukur?',
    options: ['Our Memories', 'Christmas Sharing', 'Gratitude Tree', 'Hope & Prayer for 2027'],
    answer: 2,
  },
  prayer: {
    icon: '✧', title: 'Hope & Prayer for 2027', card: 'Tulis harapan dan doamu',
    prompt: 'Apa satu hal yang ingin kamu doakan untuk 2027?',
    label: 'Harapan atau doamu', placeholder: 'Di tahun 2027, aku berdoa…', submit: 'Kirim harapan atau doa',
    consent: 'Izinkan host menampilkan tulisan ini di TV.',
    privacy: 'Jika tidak dicentang, host tetap menerima tulisanmu dan tulisanmu tidak bisa ditampilkan di TV.',
    empty: 'Harapan dan doa yang diizinkan peserta dan ditampilkan host akan muncul di sini.',
    sent: 'Tulisanmu sudah diterima.',
    examples: [
      { text: 'Semoga keluarga kami makin punya waktu untuk saling mendengarkan.', name: 'Peserta contoh' },
      { text: 'Berdoa supaya kita tetap saling mendukung sepanjang 2027.', name: 'Peserta contoh' },
    ],
  },
  participant: {
    waiting: 'Sesi berikutnya akan muncul saat host memulainya.',
    name: 'Nama (opsional)',
    retry: 'Kiriman belum berhasil. Tulisanmu masih ada. Coba kirim lagi.',
    offline: 'Koneksi terputus. Kamu masih bisa melanjutkan tulisanmu.',
  },
  admin: {
    title: 'Christmas Control Room',
    apply: 'Terapkan ke HP dan TV',
    live: 'Sesi aktif',
    pending: 'Perlu ditinjau',
    show: 'Tampilkan di TV',
    hide: 'Sembunyikan dari TV',
    private: 'Pribadi',
    noPhoto: 'Belum ada foto di album.',
  },
};

const activities = ['memories', 'sharing', 'gratitude', 'quiz', 'prayer'];
