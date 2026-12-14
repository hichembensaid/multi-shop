import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
  return {
    plugins: [react()],
    build: {
      minify: 'esbuild' as const,
      cssMinify: true,
      sourcemap: false,
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:1337',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://localhost:1337',
          changeOrigin: true,
        },
      },
    },
  };
});
