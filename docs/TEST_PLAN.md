# Test plan — draft
No tests executed yet.
## Functional
Verify five activities and homepage navigation; upload/reorder/delete photos; slideshow duration and empty state; music switching/pause/volume and continuity; admin question changes; QR joins; sharing and gratitude submission; prayer consent and anonymity; quiz open/lock/reveal/score; admin authorization.
## Cross-device
Use one TV display, one admin laptop and multiple iOS/Android phones. Verify active activity and prompt converge without reload, submissions appear exactly once, late joins see current state, refresh/reconnect restores state. Simulate lost network and retry, stale quiz answer, duplicate submit, expired session and malformed input.
## UI/UX
Test 1920x1080 and 1280x720 TV, laptop, mobile 320–430px widths; no overflow; readable from viewing distance; touch/keyboard, contrast, reduced motion, loading/empty/error states.
## Reliability and security
Verify unauthorized admin requests fail, private prayers and quiz answer keys are absent from public API/realtime, upload validation, rate limits and safe rendering. Test expected concurrent attendance plus margin once count known. Measure load and update latency; propose <=2s live updates on healthy event network, confirm in rehearsal.
## Release gate
All critical scenarios pass, no blocking bugs, full event rehearsal, media loaded, backup static slideshow and manual activity plan, documented recovery steps. Record actual results and evidence.

## Skenario tambahan untuk blueprint v0.2

| Skenario | Lulus jika |
|---|---|
| QR dan peran | QR peserta terbaca dari titik duduk terjauh, sesi peserta tidak dapat mengakses admin, pemasangan TV sekali pakai |
| Putus jaringan | Tutup kanal saat host mengganti aktivitas. TV dan HP menuju revision aktual setelah reconnect/polling, tanpa mundur karena respons snapshot lama |
| Kirim ganda | Putus jaringan sesudah server menyimpan kiriman dan ulangi dengan key yang sama. Receipt konsisten dan satu kiriman tampil |
| Moderasi | Doa privat tidak muncul di snapshot, Broadcast, kartu TV, atau API role peserta lain. Doa yang diizinkan dan disetujui muncul sesuai pilihan anonim |
| Quiz | Uji dua tap, dua request paralel, timer HP meleset, jawaban setelah deadline dan reveal lebih awal tanpa hak. Setiap peserta mendapat maksimal satu jawaban per ronde dan kunci muncul sesudah reveal |
| Media | File rusak gagal validasi. Ganti lagu setelah interaksi audio lokal dan pindah kegiatan, lalu verifikasi pemulihan audio serta slideshow cadangan |
| Admin paralel | Dua host mengirim aksi dengan revision sama. Satu aksi diterapkan, host kedua menerima konflik dan dapat memuat state terbaru |
| Aksesibilitas | Fokus terlihat, status dapat diumumkan, tidak ada formulir tertutup keyboard, reduced motion berlaku dan kontras terukur |
