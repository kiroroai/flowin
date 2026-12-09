# Flowin Session Server

Status: **v1 berfungsi, mekanisme terisolasi terbukti lokal** (9 Des 2026).
Belum production: gerbang tes berikutnya adalah login Google beneran dari
IP server (lihat `../docs/ARSITEKTUR.md`).

## Cara kerja

`server.js` (Node, satu-satunya dependensi `ws`) menjalankan **satu proses
Chromium per akun**, masing-masing dengan folder profil persisten
`profiles/<account-id>/` (cookie jar sendiri-sendiri). Layar Chromium
di-stream ke browser HP lewat WebSocket (screencast CDP), sentuhan dan
ketikan HP dikirim balik lewat socket yang sama. Dashboard tidak pernah
melihat password: login dilakukan pemilik di dalam sesi, langsung ke
layanan aslinya.

Aturan dari dokumen arsitektur sudah diterapkan:

- Maksimal 2 sesi hidup bersamaan, sesi tidur setelah 15 menit idle.
- Stop sesi selalu graceful (`Browser.close`) supaya cookie dan
  localStorage benar-benar ter-flush ke folder profil. SIGTERM paksa bisa
  menghilangkan sesi login, itu sebabnya tidak dipakai kecuali darurat.
- Semua endpoint butuh token (`FLOWIN_TOKEN`), kecuali `/health`.

## Menjalankan

```bash
cd session-server
npm install
FLOWIN_TOKEN=<token-rahasia> CHROME_BIN=<path-ke-chrome> node server.js
# PORT default 8787
```

Lalu di Flowin: Settings, Session server URL =
`http://<host>:8787?token=<token-rahasia>`. Tombol Buka di kartu akun akan
mendarat di `GET /session/<id>?service=flow|elevenlabs`, sesi dibangunkan,
dan browser HP diarahkan ke halaman viewer-nya.

Di server beneran, taruh di belakang HTTPS (reverse proxy) dan jangan
pernah mengekspos port ini polos ke internet: siapa pun yang memegang URL
viewer bisa memakai akun yang sedang login.

`docker-compose.yml` lama dipertahankan sebagai alternatif untuk yang
lebih suka container per akun (linuxserver/chromium + KasmVNC); jalur
utama sekarang adalah `server.js` karena tidak butuh Docker.

## Bukti tes lokal

`node test-isolation.js` (server harus jalan dulu) memeriksa, tanpa login
Google sama sekali:

1. Dua sesi start bersamaan, proses dan port debug berbeda.
2. Identitas (cookie + localStorage) sesi 1 dan 2 berbeda dan tidak bocor.
3. Stream screencast benar-benar mengirim frame ke viewer.
4. Identitas sesi 1 tetap ada setelah sesi dimatikan total dan dinyalakan
   lagi (profil persisten).

Hasil 9 Des 2026: **8/8 PASS**. Halaman `/whoami` adalah halaman tes
internal untuk pemeriksaan ini.

## Yang belum terbukti

Login Google dari IP server diterima, generate Flow berhasil dari IP itu,
dan perilaku 19+10 akun penuh. Itu gerbang tes 1 dan 2 di dokumen
arsitektur, dan butuh keputusan tempat hosting dulu.
