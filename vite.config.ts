/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Publicado en GitHub Pages bajo /malla/
  base: process.env.GITHUB_PAGES ? '/malla/' : '/',
  plugins: [react()],
  test: { environment: 'node' },
});
