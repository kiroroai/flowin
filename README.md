# Flowin

**Flowin** adalah versi web (mobile-first) dari konsep Flowpilot: manajer banyak akun
**Google Flow** dan **ElevenLabs** dalam satu dashboard yang bisa dibuka dari HP.

Project ini ditulis dari nol (clean-room) — bukan salinan kode Flowpilot.

## Kenapa bukan sekadar halaman web biasa?

Cookie login `google.com` / `elevenlabs.io` dibagi ke seluruh tab dalam satu profil
browser, jadi 29 akun tidak bisa login bersamaan di satu browser HP.
Flowin memisahkannya di level yang benar:

- **Dashboard (repo ini)** — daftar akun, favorit, Prompt Library, Storyboard, TTS.
  Berjalan 100% di browser HP, data tersimpan di `localStorage` perangkat sendiri.
  Tidak ada password/cookie yang disimpan dashboard.
- **Session server** (`session-server/`) — satu Chromium per akun di server, tiap
  akun dengan folder profil persisten sendiri (`profiles/<account-id>/`), layarnya
  di-stream ke HP. Login sekali per akun, cookie awet di profil akun itu.
  Sesi dibuka saat akun dipilih dan ditidurkan saat idle — di HP hanya 1–2 sesi
  aktif dalam satu waktu.

Detail: [`docs/ARSITEKTUR.md`](docs/ARSITEKTUR.md)

## Scope v0.1

| Layanan | Akun awal | Status |
| --- | --- | --- |
| Google Flow | 19 | Dashboard ✅ · Cloud session: scaffold |
| ElevenLabs | 10 | Dashboard ✅ · Cloud session: scaffold |

Layanan lain (Claude, ChatGPT, Gemini, Suno, Dola) sengaja **tidak** dibuat —
pemilik project hanya memakai Flow + ElevenLabs untuk produksi YouTube.

## Menjalankan dashboard

File statis biasa, tanpa build step:

```bash
# lokal
python3 -m http.server 8080
# lalu buka http://localhost:8080
```

atau deploy folder ini ke GitHub Pages / Vercel / Netlify apa adanya.

## Roadmap

1. ✅ Dashboard mobile-first: akun Flow + ElevenLabs, search, favorite, rename, remove, add
2. ✅ Prompt Library + Storyboard (penugasan adegan round-robin ke akun Flow)
3. ✅ Flowin TTS: draft naskah + preview suara HP + buka sesi ElevenLabs
4. ⏳ Session server: tes 1 akun (login persisten + generate Flow dari IP server)
5. ⏳ Session server: scale ke 3 akun → semua akun
6. ⏳ Antrian generate: storyboard mengirim prompt ke sesi akun yang idle

## Lisensi

MIT — lihat `LICENSE`.
