import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.BUILD_SINGLEFILE === '1';

export default defineConfig({
  base: './',
  plugins: [react(), ...(isSingleFile ? [viteSingleFile()] : [])],
  build: {
    target: 'es2020',
    outDir: isSingleFile ? 'dist-single' : 'dist',
  },
});
