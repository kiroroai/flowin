# Arsitektur Flowin

## Masalah

Pemilik memakai **19 akun Google Flow (semua Google AI Pro)** dan **10 akun
ElevenLabs**, hanya dari HP (tidak punya laptop/PC). Semua akun itu harus bisa
dipakai bergantian tanpa login ulang dan tanpa cookie tertukar, untuk produksi
video YouTube.

## Kenapa isolasi harus di level browser, bukan tab

Cookie disimpan per **profil browser** (cookie jar), bukan per tab/jendela/iframe.
Satu profil Chrome di HP = satu jar untuk `google.com`. Membuka 19 tab tetap
menghasilkan 1 sesi login. Iframe lebih buruk lagi: Google menolak dibingkai.

Isolasi yang valid hanya ada di tiga level:

1. **Partition** dalam satu proses Chromium (cara aplikasi desktop seperti Tauri).
2. **Profil terpisah** (`--user-data-dir` berbeda) per akun.
3. **Proses Chromium terpisah** per akun, masing-masing dengan profil persisten.

Karena perangkatnya HP, opsi 1–2 di perangkat lokal tidak tersedia. Flowin memakai
opsi 3 di server, dengan layar di-stream ke HP.

## Desain

```
HP (browser)
  └─ Flowin dashboard (statis, repo ini)
       └─ POST /session/<account-id>  → session server
            ├─ Chromium A ← profil persisten profiles/<id-a>/  (volume)
            ├─ Chromium B ← profil persisten profiles/<id-b>/  (volume, tidur)
            └─ ... maksimal 2 sesi hidup bersamaan (batas RAM)
       └─ stream (WebRTC/noVNC) tampil full-screen di HP
```

### Aturan main

- **Satu akun = satu folder profil = satu cookie jar.** Jangan pernah membagi
  folder profil antar akun atau menyalin folder saat browser hidup.
- **IP keluar konsisten per akun.** Akun selalu keluar dari IP yang sama;
  IP yang loncat-loncat memicu verifikasi Google berulang.
- **On-demand, bukan always-on.** 1 Chromium ≈ 300–500 MB RAM. Sesi dibangunkan
  saat akun dipilih (target < 60 detik), ditidurkan setelah ±15 menit idle.
  Target server awal: 4 vCPU / 8 GB RAM.
- **Dashboard tidak pernah melihat kredensial.** Login dilakukan pengguna di
  dalam sesi terstream, langsung ke layanan aslinya. Dashboard hanya menyimpan
  nama akun dan ID.
- **Akses dashboard & sesi wajib di belakang login** (mis. Cloudflare Access /
  auth bawaan reverse proxy). URL sesi tanpa auth = siapa pun bisa memakai
  akun-akun yang sudah login.

## Status implementasi (9 Des 2026)

Session server v1 sudah dibangun (`session-server/server.js`, tanpa Docker):
satu Chromium per akun, profil persisten per folder, stream screencast ke
HP, token auth, batas 2 sesi, idle sleep 15 menit, stop graceful via
`Browser.close`. Mekanisme isolasi dan persistensi **terbukti lokal 8/8**
(`session-server/test-isolation.js`, halaman tes `/whoami`, tanpa login
Google). Yang belum terbukti tinggal gerbang tes di bawah, dan itu butuh
keputusan hosting: IP tempat server berjalan adalah satu-satunya variabel
yang belum diuji ke Google.

## Gerbang tes sebelum scale (wajib berurutan)

1. **1 akun Flow** di server: login Google lolos? Masih login setelah container
   restart? Generate video di Flow berhasil dari IP server?
   **LULUS 9 Des 2026 di Simular Box** (IP Chicago, AS, Latitude.sh):
   login diterima, Flow meminta verifikasi usia sekali (dikerjakan pemilik),
   login tetap nempel setelah Chrome dimatikan total dan dinyalakan lagi
   dengan profil khusus yang sama, dan satu video tes Veo 3.1 Lite berhasil
   dibuat dari IP itu. Profil tes tersimpan di box (`flowin-profiles/flow-1`,
   box sudah di-save dan hibernate; total biaya tes 42 kredit Simular).
2. **3 akun**: profil benar-benar tidak tertukar; batas 2 sesi bersamaan aman.
3. Baru tambah akun sisanya + hubungkan tombol Open dashboard ke session server
   (Settings → Session server URL).

Kalau gerbang 1 gagal karena IP server diblokir Google, alternatifnya bukan
memaksa, tapi menjalankan session server di jaringan rumah (perangkat kecil
always-on) atau memakai penyedia cloud-browser dengan IP residensial. Keputusan
diambil dari hasil tes, bukan asumsi.

## Catatan keamanan operasional

- Folder `profiles/` berisi cookie sesi login, perlakukan seperti password:
  enkripsi disk, backup terenkripsi, jangan commit ke git (sudah di `.gitignore`).
- Jangan menjalankan sesi dari IP yang berganti-ganti per akun.
- Flow/ElevenLabs dipakai lewat UI resminya di dalam sesi; Flowin tidak
  menyimpan atau meneruskan password pengguna.
