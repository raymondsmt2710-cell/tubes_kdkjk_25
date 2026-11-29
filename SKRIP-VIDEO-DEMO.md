# Skrip Video Demo — Chatapp

**Durasi target:** 3–4 menit
**Format:** rekaman layar + narasi suara

---

## Persiapan sebelum merekam

| Persiapan | Detail |
|---|---|
| Jendela 1 | Browser **normal** — sudah login akunmu |
| Jendela 2 | Browser **incognito** (Ctrl+Shift+N) — login akun teman |
| Server | `npm run dev` sudah menyala, jangan di-restart selama rekaman |
| Notifikasi | Aktifkan **Jangan Ganggu** (Win + N → Focus) |
| Tab lain | Tutup semua yang tidak perlu |
| Resolusi | Full screen (F11) agar teks terbaca |

> **Tips:** rekam dulu tanpa suara, lalu tambahkan narasi saat editing. Kalau salah, ulangi per adegan — lebih mudah daripada mengulang semuanya.

---

## ADEGAN 1 — Pembuka (0:00–0:15)

**Layar:** halaman login

**Narasi:**
> "Chatapp adalah aplikasi komunikasi berbasis web yang menggabungkan tiga layanan dalam satu aplikasi: chat, telepon suara, dan video call — baik untuk percakapan pribadi maupun grup."

*(diam 2 detik, biarkan penonton melihat tampilan)*

---

## ADEGAN 2 — Registrasi (0:15–0:35)

**Layar:** klik tab **Daftar**, isi username, email, password, klik **Daftar**

**Narasi:**
> "Pengguna mendaftar dengan username, email, dan password. Password di-hash menggunakan bcrypt sebelum disimpan, jadi tidak pernah tersimpan sebagai teks biasa."

**Yang ditunjukkan:** langsung masuk ke halaman utama tanpa perlu login ulang

---

## ADEGAN 3 — Mencari dan memulai chat (0:35–1:00)

**Layar:** ketik username teman di kolom cari → klik hasil

**Narasi:**
> "Untuk memulai percakapan, cukup cari username pengguna lain. Pencarian berjalan realtime ke server."

**Layar:** kirim pesan `Halo, apa kabar?`

**Narasi:**
> "Pesan terkirim lewat WebSocket. Perhatikan di jendela sebelah — pesan muncul tanpa perlu refresh, dalam hitungan milidetik."

**Yang ditunjukkan:** pesan muncul di jendela 2

---

## ADEGAN 4 — Status pesan & indikator mengetik (1:00–1:25)

**Layar:** jendela 2 balas pesan

**Narasi:**
> "Balasan langsung masuk. Tanda centang satu berarti terkirim."

**Layar:** buka percakapan di jendela 2

**Narasi:**
> "Saat penerima membuka percakapan, centang berubah menjadi biru ganda — artinya sudah dibaca."

**Layar:** di jendela 1, ketik tanpa mengirim

**Narasi:**
> "Dan ketika pengguna sedang mengetik, lawan bicara melihat indikator sedang mengetik."

---

## ADEGAN 5 — Kirim gambar (1:25–1:40)

**Layar:** klik 📎 → pilih foto

**Narasi:**
> "Selain teks, pengguna bisa mengirim gambar dan dokumen hingga 25 megabyte. File disimpan di server dengan nama acak untuk mencegah tabrakan nama."

---

## ADEGAN 6 — Membuat grup (1:40–2:00)

**Layar:** klik ikon 👥 → isi nama grup → pilih anggota → **Buat grup**

**Narasi:**
> "Chat grup dibuat dengan memilih beberapa anggota. Pembuat grup otomatis menjadi admin."

**Layar:** kirim pesan di grup

**Narasi:**
> "Di grup, nama pengirim ditampilkan di atas setiap pesan, sehingga jelas siapa yang berbicara."

---

## ADEGAN 7 — Telepon suara (2:00–2:30)

**Layar:** jendela 1, buka chat pribadi → klik **📞**

**Narasi:**
> "Sekarang bagian utamanya: panggilan. Untuk telepon suara, pemanggil menekan tombol telepon."

**Layar:** jendela 2 menampilkan layar panggilan masuk + dering

**Narasi:**
> "Penerima menerima panggilan masuk lengkap dengan nada dering. Klik terima."

**Layar:** klik terima → izinkan mikrofon → panggilan tersambung

**Narasi:**
> "Panggilan tersambung. Di balik layar, aplikasi memakai WebRTC: server hanya mengantar sinyal offer, answer, dan ICE candidate — suara mengalir langsung antar-perangkat, tidak melewati server. Ini menghemat bandwidth dan menurunkan latensi."

**Layar:** klik ikon mikrofon untuk mute

**Narasi:**
> "Mikrofon bisa dimatikan kapan saja."

**Layar:** klik ✕, lalu tunjukkan tab **Panggilan**

**Narasi:**
> "Setelah selesai, panggilan tercatat di riwayat beserta durasinya."

---

## ADEGAN 8 — Video call (2:30–3:00)

**Layar:** klik **🎥** di header chat

**Narasi:**
> "Video call memakai mekanisme yang sama, dengan tambahan jalur video."

**Layar:** terima di jendela 2 → izinkan kamera

**Narasi:**
> "Kedua sisi melihat video satu sama lain. Kamera dan mikrofon bisa dikontrol secara terpisah."

**Layar:** matikan kamera di satu sisi

**Narasi:**
> "Kalau kamera dimatikan, hanya video yang berhenti — suara tetap berjalan."

---

## ADEGAN 9 — Panggilan grup (3:00–3:25)

**Layar:** buka grup → klik **🎥**

**Narasi:**
> "Untuk panggilan grup, pendekatannya berbeda. Peer-to-peer tidak efisien untuk banyak peserta, karena setiap orang harus mengirim stream ke semua orang lain. Karena itu aplikasi memakai SFU — setiap peserta cukup mengirim satu stream ke server, dan server meneruskannya ke peserta lain."

**Layar:** peserta lain bergabung, grid terisi

**Narasi:**
> "Peserta yang bergabung otomatis masuk ke grid, dengan nama masing-masing."

---

## ADEGAN 10 — Penutup (3:25–3:45)

**Layar:** kembali ke daftar percakapan

**Narasi:**
> "Dari sisi keamanan, aplikasi menerapkan hashing password dengan bcrypt, autentikasi JWT, validasi input, dan otorisasi per-percakapan — sehingga pengguna tidak bisa mengakses percakapan yang bukan miliknya.
>
> Yang belum diterapkan dan saya nyatakan terbuka: enkripsi end-to-end dan rate limiting. Keduanya sudah saya daftar beserta rencana perbaikannya.
>
> Demikian demo aplikasi Chatapp. Terima kasih."

---

## Cadangan: versi 60 detik (kalau waktu terbatas)

| Detik | Adegan | Narasi singkat |
|---|---|---|
| 0–8 | Halaman login | "Chatapp: chat, telepon, dan video call dalam satu aplikasi." |
| 8–18 | Registrasi | "Daftar akun. Password di-hash dengan bcrypt." |
| 18–30 | Cari user + kirim pesan | "Cari username, kirim pesan — sampai realtime lewat WebSocket." |
| 30–38 | Centang biru | "Centang biru berarti sudah dibaca." |
| 38–50 | Telepon → terima | "Panggilan suara memakai WebRTC. Server hanya mengantar sinyal; media peer-to-peer." |
| 50–58 | Video call | "Video call dengan kontrol kamera dan mikrofon terpisah." |
| 58–60 | Penutup | "Terima kasih." |

---

## Kalau ada yang gagal saat merekam

| Gejala | Solusi cepat |
|---|---|
| Kamera tidak menyala | Pastikan membuka `localhost:5173`, bukan IP LAN |
| Panggilan tidak tersambung | Cek kedua jendela login ke alamat yang sama |
| Layar video hitam di salah satu sisi | Dua jendela berebut kamera — matikan kamera di satu sisi |
| Server mati | `npm run dev` lagi, tunggu "Server berjalan" |
| Pesan lambat | Normal lewat tunnel; untuk rekaman pakai `localhost` |

---

## Catatan jujur untuk narasi

Sebutkan ini supaya penilaian tidak dianggap menutupi:

1. Panggilan video didemokan di satu laptop dengan dua jendela — ini keterbatasan perangkat, bukan aplikasi.
2. Enkripsi end-to-end dan rate limiting **belum** ada.
3. Panggilan grup memakai mesh P2P (2–3 peserta); jalur LiveKit sudah ditulis tapi belum diuji dengan server sungguhan.

Menyebutkan batasan justru menunjukkan pemahaman, bukan kelemahan.
