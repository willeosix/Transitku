# TransitKu Microservice Backend & Mobile App (Tugas Besar II3160 TST x II3140 PWAM)

**Kelompok Aglio**
- Christian Wilfredo Pakpahan (18224038)
- Nicholas Putra Halim (18224098)

---

## 1. Arsitektur Sistem

TransitKu menerapkan pola arsitektur **Microservice dengan Database-per-Service**, **API Gateway (Nginx)**, dan **Anti-Corruption Layer** yang di-deploy di atas Set-Top Box (STB) Armbian ARM64 menggunakan Docker Compose. Seluruh lalu lintas publik dialirkan melalui Cloudflare Tunnel berbasis HTTPS pada **`https://aglio.stei.site/api/`** tanpa membuka port lokal ke internet.

```text
[Aplikasi Mobile TransitKu / Mitra JejakBandung & LokaCerita]
                           |
                           | HTTPS (Cloudflare Tunnel)
                           | https://aglio.stei.site/api/v1/*
                           v
               +-----------------------+
               |  API Gateway (Nginx)  |  --> Rate Limit (10 req/s) + Validasi X-API-Key / Bearer JWT
               +-----------------------+
                    |             |
                    |             +-------------------------------+
                    v                                             v
          +-----------------------+                     +-----------------------+
          |   transit-service     |                     |   account-service     |
          |  (PocketBase :8093)   |                     |  (PocketBase :8094)   |
          | - corridors (8 MJT)   |                     | - users (JWT Auth +   |
          | - stops (393, 2 arah)|                     |   favorite_corridors) |
          | - vehicles (32 live)  |                     +-----------------------+
          | - crowd_reports       |                               |
          +-----------------------+                               v
                    ^                                   [Volume: account_data]
                    |
          +-----------------------+
          | Anti-Corruption Layer |  <-- Metro Jabar Trans Live API (15 dtk)
          |  backend/ (Python)    |  <-- Open-Meteo Cuaca Bandung
          |  telemetry_worker.py  |
          |  sync_mjt_bandung.py  |
          +-----------------------+
```

### Bounded Context yang Diimplementasikan
1. **Jaringan Rute (`corridors`, `stops`)**: Menyimpan 8 koridor aktif Metro Jabar Trans (`K1`–`K6`, `FD-1`, `FD-2`) lengkap dengan warna rute, *encoded polyline*, tarif, jam operasional, atribut `student_friendly`, serta shelter resmi untuk kedua arah tiap koridor (sekitar 390, field `toward` dan `sequence` per arah) berklasifikasi zona (`tourism`, `campus`, `general`).
2. **Pemantauan Armada & Estimasi Kedatangan (`vehicles`)**: Menyimpan koordinat GPS live 32 armada bus Metro Jabar Trans (disinkronkan tiap 15 detik), kapasitas maksimal, jumlah penumpang, `load_factor`, status kepadatan tiga warna (`<50%` `GREEN`, `50–80%` `YELLOW`, `>80%` `RED`), arah bus (`toward`), halte berikutnya pada arah itu (`next_stop`), `eta_next_stop_min` ke halte tersebut, dan `headway_min`. Kepadatan adalah perkiraan model (jam dan cuaca) karena operator tidak menyediakan hitungan penumpang. Logika halte berikutnya dan ETA ada di `backend/transit_logic.py` (uji: `python -m unittest discover -s backend/tests -t backend`).
3. **Laporan Warga (`crowd_reports`)**: Menampung laporan lapangan dari komuter (`FULL`, `QUEUE`, `TRAFFIC`), status kepadatan, koordinat GPS pelapor, dan `trust_score`. Mengirim laporan wajib login (token diperiksa gateway ke account-service) dan dibatasi 2 laporan per menit per klien. Hook PocketBase (`pocketbase/pb_hooks/`) memvalidasi laporan dan menghitung `trust_score` di server; `is_verified` selalu `false` karena belum ada yang memeriksa laporan (uji: `node --test pocketbase/tests/report_rules.test.js`).
4. **Identitas & Akses (`users` & Nginx Gateway)**: Autentikasi pengguna mobile via Bearer JWT, sinkronisasi `favorite_corridors`, serta otorisasi lintas kelompok via header `X-API-Key`.

---

## 2. Daftar Endpoint API Publik

Base URL Publik: **`https://aglio.stei.site/api/v1`** (Indeks Gateway: **`https://aglio.stei.site/api/`**)

Dokumentasi interaktif (Swagger UI): **`https://aglio.stei.site/api/docs/`**. Spesifikasi OpenAPI mentah: **`https://aglio.stei.site/api/openapi.yaml`** (sumbernya `docs/openapi.yaml`).

| Method | Endpoint | Autentikasi | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Publik | Status gateway dan transit-service, serta umur data bus live (`ok` / `stale` / `down`) |
| `POST` | `/auth/register` | Publik | Mendaftarkan akun pengguna mobile baru |
| `POST` | `/auth/login` | Publik | Login pengguna untuk memperoleh token JWT |
| `GET` / `PATCH` | `/users/:id` | `Bearer JWT` | Membaca & menyinkronkan `favorite_corridors` pemilik akun |
| `GET` | `/corridors` | `X-API-Key` / `Bearer JWT` | Daftar 8 koridor live ber-polyline (mendukung `?filter=(student_friendly=true)`) |
| `GET` | `/stops` | `X-API-Key` / `Bearer JWT` | Daftar sekitar 390 shelter resmi, dua arah (mendukung `?filter=(zone_tag='tourism')` / `'campus'`) |
| `GET` | `/stops/nearby?lat=&lng=&radius=&limit=` | `X-API-Key` / `Bearer JWT` | Halte terdekat dari sebuah koordinat, dengan jarak (meter) dan arah |
| `GET` | `/stops/:id/arrivals` | `X-API-Key` / `Bearer JWT` | Bus yang akan tiba di halte itu, dengan perkiraan menit (searah, belum melewati halte) |
| `GET` | `/vehicles` | `X-API-Key` / `Bearer JWT` | Posisi GPS live 32 armada bus, `load_factor`, status `GREEN`/`YELLOW`/`RED`, dan ETA |
| `GET` | `/crowd-reports` | `X-API-Key` / `Bearer JWT` | Daftar laporan warga (`?sort=-created&expand=vehicle,stop`) |
| `POST` | `/crowd-reports` | `Bearer JWT` (wajib login) | Mengirim laporan kepadatan baru dari lapangan (maks. 2 per menit) |

---

## 3. Akses Lintas Kelompok (Open Host Service)

Setiap permintaan ke endpoint data wajib menyertakan salah satu header autentikasi berikut:
1. **Header `X-API-Key`:** satu kunci per kelompok (aplikasi TransitKu, JejakBandung, LokaCerita), terdaftar di `gateway/nginx.conf`. Kelompok yang membutuhkan akses mendaftar di API Registry K02 lalu menerima kuncinya secara pribadi dari pengelola TransitKu. Kunci yang disalahgunakan dicabut dari `nginx.conf` lalu `nginx -s reload`, tanpa menghentikan layanan lain.
2. **Pengguna Aplikasi Mobile (`Authorization: Bearer <token>`):**
   - Login pada `POST https://aglio.stei.site/api/v1/auth/login` menggunakan akun demo (`demo@transitku.id` / `transitku123`).

---

## 4. Contoh Request

### Mengambil Posisi & Status Kepadatan Armada Live
```bash
curl -X GET "https://aglio.stei.site/api/v1/vehicles?expand=corridor" \
  -H "X-API-Key: <API_KEY>"
```

### Mencari Shelter di Area Wisata (Mitra JejakBandung)
```bash
curl -X GET "https://aglio.stei.site/api/v1/stops?filter=(zone_tag='tourism')" \
  -H "X-API-Key: <API_KEY>"
```

### Mencari Koridor Ramah Pelajar (Mitra LokaCerita)
```bash
curl -X GET "https://aglio.stei.site/api/v1/corridors?filter=(student_friendly=true)" \
  -H "X-API-Key: <API_KEY>"
```

---

## 4a. Kesepakatan Integrasi SET C

Kesepakatan tertulis antara TransitKu, JejakBandung, dan LokaCerita. Panduan lengkap ada di [`README.txt`](README.txt).

**TransitKu sebagai penyedia** (dipakai kedua mitra):

| Mitra | Endpoint TransitKu | Format | Batas pemanggilan |
|---|---|---|---|
| JejakBandung | `GET /stops`, `GET /stops/nearby`, `GET /stops/{id}/arrivals` | JSON `{ count, items[] }` | 10 permintaan/detik per IP (burst 20), balasan 429 bila terlampaui |
| LokaCerita | `GET /corridors`, `GET /stops`, `GET /vehicles` | JSON PocketBase (`items[]`) | 10 permintaan/detik per IP (burst 20), balasan 429 bila terlampaui |

**TransitKu sebagai pengguna** (dipanggil langsung dari aplikasi mobile, `mobile/src/services/partnerService.ts`):

| Mitra | Endpoint mitra | Format | Pola pemanggilan |
|---|---|---|---|
| JejakBandung (`https://jejakbandung.stei.site/api`) | `GET /places?perPage=100`, `GET /reviews` (2 ulasan terverifikasi per tempat) | JSON PocketBase (`items[]`) | Timeout 4 detik; `/places` sekali saat aplikasi dibuka dan dimuat ulang paling cepat tiap 15 menit; `/reviews` hanya saat lembar tempat dibuka |
| LokaCerita (`https://derren.stei.site/api/v1`) | `GET /locations?city=bandung` | JSON (`items[]`) | Timeout 4 detik; sekali saat aplikasi dibuka dan dimuat ulang paling cepat tiap 15 menit |

**Kontak:** TransitKu: Christian Wilfredo Pakpahan (backend, kunci API) dan Nicholas Putra Halim (aplikasi mobile). Mitra: perwakilan kelompok JejakBandung dan LokaCerita sesuai entri API Registry K02.

---

## Struktur Repo

```text
docker-compose.yml     Semua service (PocketBase, gateway, worker, tunnel)
docs/                  Spesifikasi API publik (openapi.yaml) dan halaman Swagger UI
.env.example           Contoh variabel lingkungan (.env tidak di-commit)
gateway/nginx.conf     API Gateway: rute /api/v1, API key, login, rate limit
pocketbase/            Image PocketBase, hook laporan (pb_hooks/), tesnya (tests/), skema (schema/)
backend/               Python: worker telemetri, script setup dan sync, logika ETA, tes (tests/)
mobile/                Aplikasi React Native (Expo)
```

Semua perintah di bawah dijalankan dari root repo.

---

## 5. Panduan Deployment Backend di STB

1. Salin `.env.example` menjadi `.env`, lalu isi:
   - `TUNNEL_TOKEN` Cloudflare (hanya untuk tunnel, langkah 6);
   - `PB_ADMIN_EMAIL` dan `PB_ADMIN_PASSWORD` untuk superuser PocketBase. Password minimal 10 karakter, tanpa `"` dan `\`.

   `.env` tidak ikut di-commit. Semua script Python di `backend/` membaca kredensial admin dari file ini.
2. Jalankan kontainer microservice:
   ```bash
   docker compose up -d --build
   ```
3. Buat superuser di kedua PocketBase dengan nilai dari `.env`:
   ```bash
   python3 backend/create_superusers.py
   ```
   Script ini membaca `.env` dengan cara yang sama seperti script lain, jadi akhir baris Windows (CRLF) atau tanda kutip di `.env` tidak membuat password tersimpan berbeda. Jangan memakai `. ./.env` di shell untuk langkah ini: dengan `.env` ber-CRLF, password ikut membawa karakter `\r` dan login script gagal.
4. Sinkronkan skema PocketBase dan data live Metro Jabar Trans. `import_schema.py` hanya perlu untuk PocketBase yang masih kosong (instalasi baru); aman dijalankan ulang karena tidak menghapus collection.
   ```bash
   python3 backend/import_schema.py
   python3 backend/update_schema_and_seed.py
   python3 backend/sync_mjt_bandung.py
   ```
   `update_schema_and_seed.py` juga membuat akun demo (`demo@transitku.id`, bagian 3) bila belum ada, sehingga instalasi baru langsung bisa login dan mengirim laporan. Script ini menulis ulang `pocketbase/schema/transit_collections.json` dari server, sehingga `git diff` bisa menunjukkan perubahan format saja. Periksa `git diff pocketbase/schema` sebelum commit. Jangan memakai `git checkout` untuk membuangnya bila ada perubahan skema yang belum di-commit, karena perubahan itu ikut hilang. Jalankan `sync_mjt_bandung.py` setelah skema diperbarui, karena data halte dua arah dan field `toward` diisi oleh sync ini.

   Untuk pengembangan di laptop, langkah yang sama berlaku tanpa langkah 6 (tunnel). API lokal ada di `http://localhost/api/v1`; app diarahkan ke sana lewat `mobile/.env.local` (lihat `mobile/.env.example`).
5. Worker telemetri (posisi bus, `next_stop`, ETA tiap 15 detik) berjalan sebagai service `telemetry-worker` di `docker-compose.yml` dan sudah ikut menyala di langkah 2. Setelah langkah 4, jalankan ulang agar worker memuat halte terbaru, lalu cek lognya:
   ```bash
   docker compose up -d --build telemetry-worker
   docker compose restart telemetry-worker
   docker compose logs -f telemetry-worker
   ```
   Log normal berisi `Synced ... live MJT vehicles` tiap sekitar 15 detik. Dengan `restart: unless-stopped`, Docker menyalakan ulang worker bila crash (misalnya PocketBase belum siap) dan setelah host reboot, selama service Docker sendiri menyala saat boot (`sudo systemctl enable docker` di STB). Kredensial diambil compose dari `.env` (`PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD`). Worker lama yang dijalankan dengan `nohup` harus dimatikan dulu (`pkill -f telemetry_worker.py`) agar tidak ada dua worker.
6. Nyalakan Cloudflare Tunnel permanen:
   ```bash
   docker compose --profile tunnel up -d
   ```

---

## 6. Aplikasi Mobile (`mobile/`)

Aplikasi mobile **TransitKu** (React Native + Expo TypeScript + Expo Router) berada pada direktori [`mobile/`](mobile/) dan seluruh permintaan API-nya terpusat melalui **`https://aglio.stei.site/api/v1`**.

Lihat dokumentasi lengkap layar, peta live OpenStreetMap, GPS Kota Bandung, dan struktur folder pada [`mobile/README.md`](mobile/README.md) serta laporan deliverables pada [`mobile/docs/TransitKu_Dokumentasi_Deliverables.pdf`](mobile/docs/TransitKu_Dokumentasi_Deliverables.pdf).

```bash
cd mobile
npm install
npx expo start -c
```
