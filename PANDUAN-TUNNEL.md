# Demo Beda Jaringan (Tunnel HTTPS)

Panduan ini dipakai kalau kamu dan temanmu **tidak berada di WiFi yang sama**.

Tunnel membuat laptopmu punya alamat publik `https://....trycloudflare.com` yang bisa dibuka dari mana saja, dan **karena HTTPS, kamera/mikrofon juga aktif** — jadi panggilan video bisa dicoba dari laptop temanmu.

---

## Status: sudah terpasang & teruji

| Item | Hasil |
|---|---|
| `cloudflared` | ✅ terpasang (v2026.11.2) di `C:\Program Files (x86)\cloudflared\cloudflared.exe` |
| Login lewat tunnel | ✅ |
| Chat realtime (WSS) lewat tunnel | ✅ |
| Upload & buka file | ✅ |
| Mode lokal & LAN tetap jalan | ✅ |
| Test server | ✅ 58/58 |

---

## Cara menjalankan (2 jendela PowerShell)

### Jendela 1 — aplikasi

```powershell
cd D:\tubes_kdkjk_25
npm run dev
```

Tunggu sampai muncul `Server berjalan di http://localhost:4000`.

### Jendela 2 — tunnel

```powershell
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:5173 --no-autoupdate
```

Tunggu ±15 detik. Akan muncul baris seperti:

```
|  https://workshop-allan-removing-aging.trycloudflare.com  |
```

**Itu alamat yang kamu bagikan ke temanmu.** Biarkan kedua jendela terbuka selama demo.

---

## Yang perlu disampaikan ke temanmu

Cukup kirim satu baris:

```
Buka: https://<nama-acak>.trycloudflare.com
Login: ani@example.com / rahasia123
```

Dia **tidak perlu** clone repo atau menjalankan `npm run dev`.

---

## Hal penting yang harus kamu tahu

1. **Alamat tunnel berubah setiap kali dijalankan ulang.** Jangan bagikan sebelum `cloudflared` selesai mencetak URL. Kalau jendela tunnel ditutup, alamat lama langsung mati.

2. **Laptopmu harus tetap menyala** dan kedua jendela terbuka. Kalau laptop sleep, koneksi putus.

3. **Bergantung pada internet.** Kalau jaringan kampus memblokir Cloudflare, tunnel gagal. Tes cadangan: buka URL-nya sendiri di browser sebelum demo.

4. **Kode ini bukan produksi.** `allowRequest` dibuka lebar dan CORS menerima semua origin — wajar untuk demo, tapi jangan dipakai untuk aplikasi sungguhan.

5. **Latensi lebih tinggi** daripada LAN karena data berputar lewat Cloudflare. Untuk demo chat dan panggilan 2 orang ini masih nyaman.

---

## Kalau panggilan video tetap tidak muncul

Tunnel sudah HTTPS, jadi kamera **seharusnya** diizinkan. Kalau tetap gagal:

1. Pastikan browser tidak memblokir izin kamera untuk situs itu (ikon 🔒 di address bar → Camera → Allow).
2. Pastikan tidak ada aplikasi lain yang sedang memakai kamera (Zoom, Teams, OBS).
3. Coba di Chrome/Edge terbaru; Firefox punya kebijakan izin lebih ketat.

---

## Perintah untuk mematikan

`Ctrl+C` di kedua jendela, atau:

```powershell
Get-Process cloudflared, node | Stop-Process -Force
```

---

## Ringkasan tiga mode demo

| Mode | Alamat | Panggilan video | Cocok untuk |
|---|---|---|---|
| Lokal | `http://localhost:5173` | ✅ | Demo di satu laptop (dua jendela) |
| WiFi sama | `http://<IP-laptop>:5173` | ❌ diblokir browser | Teman datang ke jaringan yang sama |
| **Tunnel** | `https://xxx.trycloudflare.com` | ✅ | **Beda tempat / beda jaringan** |
