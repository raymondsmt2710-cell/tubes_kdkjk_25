# Panduan Demo — chatapp

Panduan ini untuk demo di **satu laptop sebagai server** dan **laptop lain sebagai peserta**, tersambung ke **WiFi yang sama**.

---

## 0. Sebelum hari demo (sekali saja)

### Di laptop server (laptopmu)

```powershell
cd D:\tubes_kdkjk_25
npm install
npm run setup
```

`npm run setup` akan membuat `.env`, menyiapkan database, dan mengisi akun contoh.

### Tentukan IP laptop server

```powershell
ipconfig
```

Cari bagian **Wi-Fi** → **IPv4 Address**. Contoh: `192.168.100.60`.

> IP bisa berubah setiap kali tersambung ulang ke WiFi. **Cek ulang IP pada hari demo.**

### Di laptop temanmu

```powershell
git clone https://github.com/raymondsmt2710-cell/tubes_kdkjk_25.git
cd tubes_kdkjk_25
```

---

## 1. Menyalakan aplikasi (saat demo)

### Laptop server

```powershell
cd D:\tubes_kdkjk_25
npm run dev
```

Tunggu sampai muncul:

```
[server] Server berjalan di http://localhost:4000
[client]   ➜  Local:   http://localhost:5173/
[client]   ➜  Network: http://192.168.100.60:5173/
```

**Biarkan jendela ini terbuka** selama demo. Kalau ditutup, semua peserta terputus.

### Izinkan lewat Windows Firewall (sekali saja, kalau diminta)

Saat pertama kali `npm run dev` dijalankan, Windows biasanya bertanya. **Klik "Allow access"** untuk **Private networks**.

Kalau tidak muncul dan temanmu tidak bisa terhubung, jalankan di PowerShell **sebagai Administrator**:

```powershell
New-NetFirewallRule -DisplayName "chatapp demo" -Direction Inbound -Protocol TCP -LocalPort 4000,5173 -Action Allow
```

---

## 2. Akun untuk demo

| Email | Password | Peran |
|---|---|---|
| `ani@example.com` | `rahasia123` | admin grup "Tim Tubes" |
| `budi@example.com` | `rahasia123` | anggota |
| `citra@example.com` | `rahasia123` | anggota |

Temanmu bisa juga mendaftar sendiri lewat tab **Daftar**.

---

## 3. Pembagian peran

**PENTING:** laptop temanmu **tidak perlu** menjalankan `npm run dev`. Hanya perlu **membuka browser**. Kalau dia juga menjalankan `npm run dev` di laptopnya, kalian memakai dua database berbeda dan tidak akan saling melihat pesan.

| Laptop | Yang dijalankan |
|---|---|
| **Laptop server (kamu)** | `npm run dev` + buka `http://localhost:5173` |
| **Laptop teman** | Hanya buka browser ke `http://192.168.100.60:5173` |

Ganti `192.168.100.60` dengan IP laptopmu.

---

## 4. Urutan demonstrasi

Siapkan **dua jendela** di laptopmu (satu normal, satu **incognito**) sebagai `ani` dan `budi`. Temanmu masuk dari laptopnya sebagai `citra`.

### A. Login & daftar percakapan
1. Buka alamat, login ketiga akun.
2. Tunjukkan daftar percakapan: avatar, nama, pesan terakhir, waktu, badge belum dibaca, titik hijau online.

### B. Chat pribadi realtime
1. Dari akun `ani`, klik `budi`, kirim pesan.
2. Pesan muncul **tanpa refresh** di jendela `budi`.
3. Saat `ani` mengetik, `budi` melihat **"sedang mengetik…"**.
4. Buka percakapan di `budi` → centang di `ani` berubah **✓✓ biru**.

### C. Kirim gambar
1. Klik tombol 📎, pilih gambar.
2. Gambar tampil di kedua sisi.

### D. Grup
1. Buka grup **Tim Tubes** (3 anggota), kirim pesan.
2. Semua peserta menerimanya. Nama pengirim tampil di atas gelembung.

### E. Riwayat pesan
1. Scroll ke atas atau klik **"Muat pesan lama"** → riwayat bertambah bertahap (pagination).

### F. Tambah anggota grup
1. Sebagai `ani` (admin), klik ℹ️ di header grup → cari `citra` → **Tambah**.
2. `citra` langsung bisa mengirim ke grup tanpa logout.

### G. Telepon & video call pribadi
1. Dari `ani`, klik 📞 di chat dengan `budi`.
2. Jendela `budi` menampilkan **layar panggilan masuk** + dering.
3. Klik terima → suara tersambung. Uji tombol **mute**.
4. Ulangi dengan 🎥 (video) → kamera kedua sisi tampil.
5. Klik ✕ → panggilan tertutup di kedua sisi.

### H. Panggilan grup
1. Buka grup Tim Tubes → klik 🎥 → **peserta lain otomatis bergabung**.
2. Tampil grid peserta, nama di bawah tiap tile.
3. Tutup tab salah satu peserta → tile-nya hilang dari peserta lain.

### I. Riwayat panggilan
1. Tab **Panggilan** → tampil masuk/keluar/tak terjawab + durasi.
2. Ada tombol **panggil ulang**.

---

## 5. Batasan yang harus kamu sampaikan (jujur)

Sebutkan ini sebelum dosen menemukannya sendiri:

1. **Panggilan video/telepon hanya berfungsi di laptop server.**
   Browser memblokir kamera/mikrofon pada alamat `http://192.168.x.x` (bukan HTTPS, bukan `localhost`). Jadi kalau temanmu menekan tombol panggil dari laptopnya, kamera **tidak akan menyala**. Chat, grup, dan upload tetap normal.
   → Untuk membuat panggilan jalan dari laptop teman, perlu HTTPS (mkcert). Bilang saja kalau mau saya siapkan.

2. **Belum ada push notification.** Pesan hanya masuk kalau aplikasi sedang terbuka.

3. **Centang "dibaca" hanya di chat pribadi.** Di grup tidak ditampilkan, karena server belum melacak siapa saja yang sudah membaca.

4. **Pesan yang dikirim saat koneksi terputus** tidak menandai dirinya "gagal"; perlu kirim ulang manual.

5. **Panggilan grup via LiveKit (SFU) belum diuji** dengan kredensial asli. Yang terbukti jalan adalah mode mesh (2–3 peserta).

---

## 6. Kalau ada masalah saat demo

| Gejala | Penyebab & solusi |
|---|---|
| `ERR_CONNECTION_REFUSED` | Server mati. Jalankan `npm run dev` lagi, tunggu tulisan "Server berjalan". |
| Teman tidak bisa membuka halaman | Cek IP (`ipconfig`) berubah; pastikan satu WiFi; izinkan firewall (bagian 1). |
| Halaman terbuka tapi chat tidak jalan | Berarti port 4000 terblokir. Jalankan perintah firewall di bagian 1. |
| Kamera tidak menyala | Normal di alamat IP. Panggilan hanya jalan di `localhost` (laptop server). |
| Pesan tidak muncul di laptop teman | Pastikan kalian login ke **server yang sama** (lihat IP di address bar). |

---

## 7. Setelah demo

Matikan dengan `Ctrl+C` di jendela server.
