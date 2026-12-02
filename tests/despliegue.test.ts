import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hayProxy } from '../src/lib/assistant';

const leer = (ruta: string) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');

interface Regla {
  source: string;
  headers: { key: string; value: string }[];
}
const vercel = JSON.parse(leer('vercel.json')) as { rewrites: { source: string; destination: string }[]; headers: Regla[]; outputDirectory: string; buildCommand: string };
const cabecerasDe = (source: string) => Object.fromEntries((vercel.headers.find((h) => h.source === source)?.headers ?? []).map((h) => [h.key, h.value]));

/** Lee un archivo `_headers` (formato Cloudflare Pages / Netlify): ruta sin sangría y cabeceras con sangría. */
function leerHeaders(texto: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  let ruta = '';
  for (const linea of texto.split('\n')) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) {
      ruta = linea.trim();
      out[ruta] = {};
    } else {
      const i = linea.indexOf(':');
      out[ruta][linea.slice(0, i).trim()] = linea.slice(i + 1).trim();
    }
  }
  return out;
}

describe('asistente en hosting estático', () => {
  const base = { protocol: 'https:', hostname: 'habit-workspace.vercel.app' };

  it('sin proxy en hosting estático (Vercel, Cloudflare Pages…) no se toca la red', () => {
    for (const hostname of ['habit-workspace.vercel.app', 'habit-workspace.pages.dev', 'tenmm2.github.io', 'mi-dominio.com']) {
      expect(hayProxy({ protocol: 'https:', hostname })).toBe(false);
    }
  });

  it('con proxy en local (desarrollo, vista previa, pruebas), en escritorio y si se configura', () => {
    expect(hayProxy({ protocol: 'http:', hostname: 'localhost' })).toBe(true);
    expect(hayProxy({ protocol: 'http:', hostname: '127.0.0.1' })).toBe(true);
    expect(hayProxy({ protocol: 'http:', hostname: '[::1]' })).toBe(true);
    expect(hayProxy({ protocol: 'http:', hostname: 'app.localhost' })).toBe(true);
    expect(hayProxy({ protocol: 'app:', hostname: 'hw' })).toBe(true); // Electron
    expect(hayProxy({ ...base, url: 'https://api.ejemplo.com/gemini.php' })).toBe(true); // Capacitor o proxy remoto
    expect(hayProxy({ ...base, modo: 'on' })).toBe(true); // servidor propio con PHP
  });

  it('VITE_ASSISTANT=off lo desactiva siempre, y un dominio que solo contiene «localhost» no cuenta', () => {
    expect(hayProxy({ protocol: 'http:', hostname: 'localhost', modo: 'off' })).toBe(false);
    expect(hayProxy({ protocol: 'http:', hostname: 'localhost', url: 'http://x', modo: 'off' })).toBe(false);
    expect(hayProxy({ protocol: 'https:', hostname: 'localhost.evil.com' })).toBe(false);
    expect(hayProxy({ protocol: 'https:', hostname: 'milocalhost.com' })).toBe(false);
  });
});

describe('vercel.json', () => {
  it('compila con Vite a dist y todas las rutas vuelven a index.html (SPA)', () => {
    expect(vercel.buildCommand).toBe('npm run build');
    expect(vercel.outputDirectory).toBe('dist');
    expect(vercel.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' });
  });

  it('lleva las cabeceras de seguridad en todas las rutas', () => {
    const h = cabecerasDe('/(.*)');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(h['Permissions-Policy']).toMatch(/camera=\(\)/);
    expect(h['Permissions-Policy']).toMatch(/microphone=\(\)/);
    expect(h['Permissions-Policy']).toMatch(/geolocation=\(\)/);
  });

  it('la política de contenido bloquea scripts en línea, eval, plugins y que la web se incruste en otra', () => {
    const csp = cabecerasDe('/(.*)')['Content-Security-Policy'];
    const dir = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    expect(dir['default-src']).toEqual(["'self'"]);
    expect(dir['script-src']).not.toContain("'unsafe-inline'");
    expect(dir['script-src']).not.toContain("'unsafe-eval'");
    expect(dir['object-src']).toEqual(["'none'"]);
    expect(dir['frame-ancestors']).toEqual(["'none'"]);
    expect(dir['base-uri']).toEqual(["'self'"]);
    expect(dir['connect-src']).toContain("'self'");
  });

  it('/assets es inmutable, /sw.js no se cachea y el manifiesto tiene su tipo', () => {
    expect(cabecerasDe('/assets/(.*)')['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(cabecerasDe('/sw.js')['Cache-Control']).toBe('no-cache');
    expect(cabecerasDe('/precache-manifest.json')['Cache-Control']).toBe('no-cache');
    expect(cabecerasDe('/manifest.webmanifest')['Content-Type']).toBe('application/manifest+json');
  });

  it('ninguna regla específica repite cabeceras de seguridad con otro valor (no hay conflictos)', () => {
    const global = cabecerasDe('/(.*)');
    for (const regla of vercel.headers.filter((r) => r.source !== '/(.*)')) {
      for (const { key, value } of regla.headers) if (key in global) expect(value).toBe(global[key]);
    }
  });
});

describe('Cloudflare Pages / Netlify (_redirects y _headers)', () => {
  it('_redirects devuelve index.html con 200 para cualquier ruta', () => {
    const lineas = leer('public/_redirects').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
    expect(lineas).toHaveLength(1);
    expect(lineas[0].trim().split(/\s+/)).toEqual(['/*', '/index.html', '200']);
  });

  it('_headers tiene las mismas cabeceras y cachés que vercel.json', () => {
    const h = leerHeaders(leer('public/_headers'));
    const global = cabecerasDe('/(.*)');
    for (const [k, v] of Object.entries(global)) expect(h['/*'][k], k).toBe(v);
    expect(h['/assets/*']['Cache-Control']).toBe(cabecerasDe('/assets/(.*)')['Cache-Control']);
    expect(h['/sw.js']['Cache-Control']).toBe('no-cache');
    expect(h['/precache-manifest.json']['Cache-Control']).toBe('no-cache');
    expect(h['/manifest.webmanifest']['Content-Type']).toBe('application/manifest+json');
    // en Cloudflare las cabeceras de reglas que coinciden se suman: el Cache-Control no debe estar en la regla global
    expect(h['/*']['Cache-Control']).toBeUndefined();
  });
});
