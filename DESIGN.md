# Flowin design direction

Versi 0.3, menggantikan arah gelap v0.2 atas keputusan pemilik 9 Des 2026:
"gamau desain gelap, inginnya seperti iPhone/Mac, clean, minimalist."

Reading this as: a mobile production workspace for one YouTube creator,
in the clean light language of iPhone and Mac system apps.
Dial: ENERGY 1 / RHYTHM 1 / MOTION 1. Tenang, seragam, tanpa dekorasi.

## Identity

- Motif yang dipertahankan dari v0.2: nomor take (01, 02, 03) di kartu akun
  dan logo tiga batang (frame film dan waveform). Itu milik Flowin, bukan
  milik tema gelapnya, jadi tetap dipakai di tema terang.
- Sisanya mengikuti bahasa sistem iOS/macOS karena pemilik memintanya
  secara eksplisit: permukaan putih di atas abu sangat muda, teks hampir
  hitam, satu biru sistem untuk aksi, kontrol segmented ala iOS, dan tab
  bar bawah yang tembus pandang di HP.

## Palette (peran sama seperti v0.2, nilai baru)

Nama token tidak berubah, perannya tidak berubah, hanya nilainya:

- `--ink` (latar halaman): `#f5f5f7`
- `--surface` (kartu, panel, sidebar): `#ffffff`
- `--surface-2` (jalur segmented, tombol sekunder): `#e9e9ec`
- `--line` (garis hairline, nomor take): `#e3e3e8`
- `--bone` (teks utama): `#1d1d1f`
- `--bone-dim` (teks sekunder): `#6e6e73`
- `--accent` (aksi utama, penanda aktif): `#0071e3`, biru sistem. Alasan:
  pemilik meminta rasa iPhone/Mac, dan biru ini yang dikenali jarinya
  sebagai "tombol utama" di HP. Dipakai hanya di tombol Buka, menu aktif,
  dan bintang favorit.
- `--accent-ink` (teks di atas accent): `#ffffff`
- `--danger`: `#d70015`, merah sistem, hanya untuk aksi hapus.

Tidak ada gradasi. Bayangan hanya satu macam, sangat tipis, di kartu dan
di segmen aktif: penanda elevasi, bukan dekorasi.

## Typography

- Satu keluarga: font sistem perangkat (`-apple-system` dan kawan-kawan).
  Alasan: di iPhone ia adalah SF, font yang pemilik baca setiap hari, dan
  di Android ia Roboto. Tidak ada webfont, halaman langsung terbaca.
- Judul 700 dengan tracking rapat, body 400/600. Tidak ada font display.

## Components

- Kartu: putih, radius 20px, hairline, bayangan tipis. Nomor take abu muda.
- Tombol utama: biru sistem, radius 12px, tinggi 48px. Tombol sekunder:
  abu muda, teks gelap. Tidak ada panah di tombol.
- Segmented: jalur abu, segmen aktif putih dengan bayangan tipis, persis
  pola kontrol iOS untuk dua pilihan.
- Tab bar HP: putih tembus pandang dengan blur. Ini satu-satunya elemen
  kaca, alasannya standar tab bar iOS dan ia melayang di atas konten.
- Radius: 12px kontrol, 20px kartu, 24px panel.
- Gerakan: MOTION 1, hanya state hover/aktif dan fade 120ms antar view,
  mati di `prefers-reduced-motion`.
