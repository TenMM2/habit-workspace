import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/**
 * Escribe dist/precache-manifest.json con todos los JS y CSS generados. El service worker lo usa para guardar también
 * los trozos que se cargan bajo demanda (calendario, ajustes, asistente…) y que la app funcione sin conexión.
 */
function listaDeActivos(): Plugin {
  return {
    name: 'lista-de-activos',
    apply: 'build',
    generateBundle(_, bundle) {
      const activos = Object.keys(bundle)
        // Los trozos de Firebase no se precachean (en modo local nunca se usan); si se necesitan, el SW los guarda al pedirlos
        .filter((f) => /\.(js|css)$/.test(f) && !f.startsWith('assets/firebase-'))
        .map((f) => '/' + f);
      this.emitFile({ type: 'asset', fileName: 'precache-manifest.json', source: JSON.stringify(activos) });
    },
  };
}

export default defineConfig({
  plugins: [react(), listaDeActivos()],
  build: {
    rollupOptions: {
      output: {
        // El SDK de Firebase solo se descarga si Firebase está configurado; se parte por servicios para que ningún trozo sea enorme
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/.test(id)) return 'firebase-firestore';
          if (/[\\/](@firebase[\\/]auth|firebase[\\/]auth)[\\/]/.test(id)) return 'firebase-auth';
          if (/[\\/](@firebase|firebase)[\\/]/.test(id)) return 'firebase-core';
          return undefined;
        },
      },
    },
  },
  server: {
    proxy: {
      // En desarrollo, /api/* se reenvía al servidor PHP (npm run api) que guarda la clave de Gemini
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
