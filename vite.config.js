import { defineConfig } from 'vite';
import path from 'node:path';
import fs from 'node:fs';

// STUB=1 swaps models/audio for temporary stubs (engine testing only).
const stub = !!process.env.STUB;
const stubModels = process.env.STUB === '1';
const stubPlugin = {
  name: 'stubs',
  enforce: 'pre',
  async resolveId(source, importer) {
    if (!stub || !importer) return null;
    const abs = path.resolve(path.dirname(importer), source);
    if (stubModels && abs.endsWith(path.join('src', 'world', 'models.js')) && !source.includes('stubs')) return path.resolve('scripts/stubs/models.js');
    if (abs.endsWith(path.join('src', 'audio', 'AudioEngine.js'))) return path.resolve('scripts/stubs/AudioEngine.js');
    return null;
  },
};

export default defineConfig({
  base: './',
  plugins: [stubPlugin],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  server: { port: 5173 },
});
