# Flowin Session Server (scaffold)

Status: **scaffold untuk gerbang tes 1 akun** — belum production.

Isi folder ini adalah titik awal menjalankan satu Chromium terisolasi dengan
profil persisten (`profiles/<account-id>/`) yang layarnya dibuka dari HP.

Langkah tes (sesuai `docs/ARSITEKTUR.md`):

1. Di VPS (target awal 4 vCPU / 8 GB), salin folder ini.
2. Ganti `ACCOUNT_ID` di `docker-compose.yml` dengan ID akun dari dashboard
   (atau nama sederhana untuk tes, mis. `flow-1`), sesuaikan port.
3. `docker compose up -d`, buka UI-nya lewat reverse proxy + auth.
4. Login ke Google Flow di dalam sesi itu **sekali**, lalu
   `docker compose restart` — sesi harus masih login (bukti profil persisten).
5. Coba satu generate video di Flow. Catat hasilnya sebelum scale ke akun lain.

Folder `profiles/` berisi cookie login — jangan commit, jangan bagikan.
