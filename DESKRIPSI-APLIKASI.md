# Deskripsi Singkat Aplikasi Chatapp

## Apa ini

**Chatapp** adalah aplikasi komunikasi berbasis web yang menggabungkan tiga jalur komunikasi dalam satu aplikasi: **chat**, **telepon suara**, dan **video call** — baik **pribadi (1-on-1)** maupun **grup**.

Dibangun mengikuti tutorial *"Tutorial Membuat Aplikasi Komunikasi Chat, Telepon & Video Call (Pribadi & Grup)"*, dan dapat dijalankan di satu laptop **tanpa Docker**.

## Fitur utama

| Fitur | Keterangan |
|---|---|
| **Chat pribadi** | Percakapan 1-on-1, realtime tanpa refresh |
| **Chat grup** | Grup banyak anggota, pembuat menjadi admin |
| **Telepon suara** | Panggilan audio peer-to-peer (WebRTC) |
| **Video call** | Panggilan video dua arah |
| **Panggilan grup** | Banyak peserta dalam satu panggilan |
| **Kirim gambar & dokumen** | Upload maksimal 25 MB |
| **Status pesan** | Mengirim → terkirim → dibaca (✓✓ biru) |
| **Indikator mengetik** | "sedang mengetik…" realtime |
| **Status online** | Titik hijau untuk pengguna aktif |
| **Riwayat panggilan** | Masuk, keluar, tak terjawab, beserta durasi |
| **Pencarian pengguna** | Cari username untuk memulai chat |

## Cara kerja (singkat)

Aplikasi memisahkan jalur data sesuai sifatnya:

```
Chat & sinyal panggilan  →  WebSocket (Socket.IO)
Suara/gambar pribadi     →  WebRTC peer-to-peer (langsung antar-perangkat)
Suara/gambar grup        →  SFU LiveKit (atau mesh P2P sebagai cadangan)
Data pengguna & pesan    →  REST API + database
```

Prinsip pentingnya: **server tidak meneruskan suara atau gambar.** Pada panggilan pribadi, server hanya mengantar tiga jenis sinyal — `offer`, `answer`, dan `ICE candidate` — lalu media mengalir langsung antar-perangkat. Ini menghemat bandwidth server dan menurunkan latensi.

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | React + Vite + TypeScript, Zustand |
| Backend | Node.js + Express + TypeScript |
| Realtime | Socket.IO (WebSocket) |
| Database | Prisma ORM + SQLite (siap ditukar ke PostgreSQL) |
| Media pribadi | WebRTC (STUN) |
| Media grup | LiveKit SFU / mesh P2P |
| Autentikasi | JWT + bcrypt |

## Keamanan yang diterapkan

- Password di-hash dengan **bcrypt** — tidak pernah tersimpan sebagai teks biasa
- Autentikasi **JWT** dengan masa berlaku
- **Otorisasi per-percakapan** — bukan anggota tidak bisa membaca atau mengirim pesan
- **Validasi input** di server dengan Zod
- **Anti-XSS** (React auto-escape) dan **anti-SQL injection** (query berparameter Prisma)

Belum diterapkan: enkripsi end-to-end, rate limiting, dan token di cookie `httpOnly`.

## Batasan

- Demo di satu jaringan atau lewat tunnel HTTPS
- Kamera/mikrofon hanya aktif di `localhost` atau HTTPS
- Belum ada push notification
- Belum mendukung video (mp4) di dalam chat
- Aplikasi ini dibuat untuk **tugas kuliah**, bukan produksi

---

### Versi satu paragraf (untuk abstrak laporan)

> Chatapp adalah aplikasi komunikasi berbasis web yang menyediakan chat, telepon suara, dan video call untuk percakapan pribadi maupun grup. Aplikasi dibangun dengan arsitektur monorepo menggunakan React + Vite di sisi klien dan Node.js + Express + TypeScript di sisi server, dengan Socket.IO sebagai jalur realtime untuk pesan dan sinyal panggilan. Panggilan pribadi memakai WebRTC peer-to-peer sehingga media mengalir langsung antar-perangkat tanpa membebani server, sedangkan panggilan grup memakai SFU LiveKit atau mesh peer-to-peer sebagai cadangan. Data pengguna dan pesan disimpan melalui Prisma ORM, dengan autentikasi berbasis JWT dan hashing password bcrypt, serta otorisasi per-percakapan untuk mencegah akses tidak sah. Aplikasi dapat dijalankan di satu komputer tanpa Docker.
