import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // host: true membuat Vite mendengarkan di semua antarmuka, sehingga laptop
    // lain di WiFi yang sama bisa membuka http://<IP-laptop-server>:5173.
    host: true,
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
});
