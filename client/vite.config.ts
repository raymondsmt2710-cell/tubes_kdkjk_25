import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // host: true membuat Vite mendengarkan di semua antarmuka, sehingga laptop
    // lain di WiFi yang sama bisa membuka http://<IP-laptop-server>:5173.
    host: true,
    port: 5173,
    // `ws: true` wajib agar Socket.IO (websocket) ikut diteruskan lewat origin yang sama.
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true, changeOrigin: true },
    },
    // Tunnel HTTPS memakai hostname publik; Vite menolak host tak dikenal secara default.
    allowedHosts: true,
  },
});
