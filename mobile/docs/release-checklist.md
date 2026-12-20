# Release test plan: Aplikasi_Release.apk

Functional tests for the APK from `eas build -p android --profile release`, run on an Android phone in Bandung with mobile data. The IDs match the report (Bab 6.2).

## Before building

- `https://aglio.stei.site/api/v1/health` answers 200 (not Cloudflare 1033).
- `REPORT_DEMO_MODE=off` on the STB transit-service.
- EAS environment `production` has `EXPO_PUBLIC_API_KEY`, `EXPO_PUBLIC_JEJAKBANDUNG_API_KEY`, `EXPO_PUBLIC_LOKACERITA_API_KEY` (`npx eas-cli@latest env:list --environment production`).
- `npm test` and `npx tsc --noEmit` pass.

## Functional tests on the phone

| ID | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| TC-01 | Instal dan buka pertama kali | Instal APK, buka app | Ikon dan splash TransitKu, Beranda tampil tanpa crash |
| TC-02 | Izin lokasi diberikan | Izinkan lokasi saat diminta | Halte terdekat dan bus yang menuju halte tampil dengan ETA dan status kepadatan |
| TC-03 | Izin lokasi ditolak | Tolak izin lokasi | Beranda menjelaskan kenapa lokasi dibutuhkan dan memberi tombol untuk mengizinkan lagi; Peta dan Laporan tetap bisa dibuka |
| TC-04 | Peta live | Buka tab Peta, tunggu 15 detik | Jalur koridor dan posisi bus tampil dan bergerak |
| TC-05 | Detail koridor dan bus penuh | Buka satu koridor, pilih arah | Urutan halte dan bus tampil; jika bus terdekat merah, bus berikutnya dan selisih waktunya tampil |
| TC-06 | Login gagal | Masuk dengan kata sandi salah | Pesan galat yang jelas, form tetap terisi |
| TC-07 | Login akun demo | Tekan "Isi akun demo", masuk | Masuk berhasil, nama akun tampil |
| TC-08 | Favorit tersinkron | Tandai koridor favorit, keluar, masuk lagi | Favorit masih ada |
| TC-09 | Validasi form laporan | Isi catatan lebih dari 280 karakter, atau kirim tanpa pilihan wajib | Tombol kirim nonaktif atau pesan validasi tampil |
| TC-10 | Laporan dari dekat halte | Di halte (kurang dari 150 m), kirim laporan antrean dengan foto | Laporan terkirim dan muncul di tab Laporan dengan skor kepercayaan |
| TC-11 | Laporan dari jauh ditolak | Lebih dari 150 m dari halte, kirim laporan antrean | Laporan ditolak dengan pesan jarak; tidak ada catatan mode demo |
| TC-12 | Wisata dan cerita mitra | Buka halte dekat Gedung Sate atau aktifkan layer "Wisata & Cerita" | Tempat JejakBandung dan titik LokaCerita tampil; tempat yang sama jadi satu kartu |
| TC-13 | Offline | Matikan data seluler, buka ulang layar | Status offline jujur, data terakhir tetap tampil, tombol coba lagi |
| TC-14 | Bahasa dan tema | Ganti ke English dan tema gelap | Semua teks berganti, tidak ada teks terpotong |
| TC-15 | Latar belakang | Pindah ke app lain 1 menit, kembali | Data dimuat ulang, tidak crash |

## After testing

- Rename the file to `Aplikasi_Release.apk` and attach it to the GitHub Release (the APK is not committed).
