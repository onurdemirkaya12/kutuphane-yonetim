import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Büyük kütüphaneler ayrı dosyalara bölünür: uygulama güncellendiğinde
    // değişmeyen parçalar tarayıcı önbelleğinden gelir, yeniden inmez.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          charts: ['recharts'],
          motion: ['motion/react'],
        },
      },
    },
  },
});
