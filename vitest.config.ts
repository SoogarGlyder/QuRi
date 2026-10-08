import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Tambahkan baris di bawah ini untuk mengelabui 'server-only' saat tes berjalan
      'server-only': path.resolve(__dirname, './src/core/config/auth.const.ts'), 
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
