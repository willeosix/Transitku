TRANSITKU - LAYANAN INTEGRASI SET C (TUGAS 3)
Kelompok k02-Aglio
Christian Wilfredo Pakpahan (18224038) - Backend dan Bisnis
Nicholas Putra Halim (18224098) - Mobile Developer

1. RINGKASAN
TransitKu menggabungkan tiga layanan dalam satu aplikasi Android:
- TransitKu (milik sendiri, STB): posisi live bus Metro Jabar Trans, halte,
  ETA, kepadatan, laporan warga. https://aglio.stei.site/api/v1
- JejakBandung (mitra): tempat wisata dan kuliner, ulasan terverifikasi GPS.
  https://jejakbandung.stei.site/api
- LokaCerita (mitra): titik warisan budaya Bandung dengan cerita dan fakta
  sejarah dwibahasa. https://derren.stei.site/api/v1

Layanan gabungan: pengguna melihat bus yang menuju halte terdekat, lalu tempat
wisata dan cerita budaya dalam jarak jalan kaki dari halte tersebut, dalam satu
kartu per tempat.

2. LOKASI DEPLOY
Sesuai aturan Tugas 3 (STB hanya untuk microservice), layanan integrasi
digabungkan ke aplikasi mobile, tidak berjalan di STB.
- Kode: mobile/src/services/partnerService.ts (pemanggilan mitra)
        mobile/src/logic/partners.ts (pemetaan dan penggabungan data)
        mobile/src/context/PartnerDataContext.tsx (cache dan pemuatan ulang)
- Platform: Aplikasi_Release.apk (Android), hasil EAS Build profil release.

3. ARSITEKTUR
  Aplikasi Android (React Native, Expo)
    |-- X-API-Key TransitKu + Bearer JWT --> aglio.stei.site (gateway Nginx, STB)
    |-- X-API-Key TransitKu di JejakBandung --> jejakbandung.stei.site/api
    |-- X-API-Key TransitKu di LokaCerita  --> derren.stei.site/api/v1

Panggilan ke mitra memakai klien HTTP terpisah, sehingga kunci TransitKu dan
token login pengguna tidak pernah dikirim ke server mitra.

4. ENDPOINT YANG DIPAKAI
JejakBandung
  GET /places?perPage=100
      Daftar tempat: nama, kategori, lat/lng, kisaran biaya, rating,
      penanda hidden gem.
  GET /reviews?filter=(place="{id}" && terverifikasi=true)&sort=-created&perPage=2
      Dua ulasan terbaru yang terverifikasi GPS, saat lembar tempat dibuka.
LokaCerita
  GET /locations?city=bandung
      Titik budaya: nameId/nameEn, descriptionId/descriptionEn,
      funFactId/funFactEn, funFactSourceUrl, radiusM.

5. CARA PAKAI DI APLIKASI
- Beranda: bagian "Sekitar halte ini" menampilkan sampai 3 tempat terdekat
  dari halte terpilih (JejakBandung 500 m, LokaCerita 400 m).
- Peta: chip "Wisata & Cerita" menampilkan pin tempat; pencarian punya filter
  "Wisata & sejarah".
- Detail koridor: "Tujuan di sepanjang koridor" berisi tempat dalam 400 m dari
  halte koridor, rating tertinggi lebih dulu.
- Lembar tempat: biaya, rating, ulasan (JejakBandung), deskripsi dan fakta
  sejarah beserta tautan sumber (LokaCerita). Tempat yang sama dari kedua mitra
  (nama sama dan berada di dalam radius cerita) digabung menjadi satu kartu.

6. KETAHANAN GANGGUAN
- Timeout 4 detik per panggilan mitra.
- Kedua mitra dipanggil paralel (Promise.allSettled): satu mitra gagal tidak
  menghentikan mitra lain maupun data bus dan halte.
- Mitra yang gagal disembunyikan dari layar; ulasan yang gagal dimuat
  menampilkan pesan dan tombol "Coba lagi".
- Data mitra disimpan di memori dan dimuat ulang paling cepat tiap 15 menit
  saat aplikasi kembali ke depan.
- Untuk pengujian tanpa server mitra: cd mobile && npm run mock:partners
  (server tiruan lokal dengan mode lambat, galat, dan data kosong).

7. MENJALANKAN DARI KODE
  cd mobile
  npm install
  (isi mobile/.env.local berdasarkan mobile/.env.example)
  npx expo start -c

Build APK rilis:
  npx eas-cli@latest build -p android --profile release
Kunci API untuk build rilis disimpan sebagai variabel EAS environment
"production", tidak di repositori.

8. KONTAK
TransitKu: Christian Wilfredo Pakpahan (backend, kunci API)
           Nicholas Putra Halim (aplikasi mobile)
Mitra:     perwakilan kelompok JejakBandung dan LokaCerita sesuai entri
           API Registry K02.
