import { describe, expect, it } from 'vitest';
// @ts-expect-error el script es JavaScript sin tipos
import { aEnv, extraerConfig, paraHosting, yaConfigurado } from '../scripts/firebase-env.mjs';

const FRAGMENTO = `
// Import the functions you need from the SDKs you need
const firebaseConfig = {
  apiKey: "AIzaSyEjemplo_123-abc",
  authDomain: "habit-demo.firebaseapp.com",
  projectId: "habit-demo",
  storageBucket: "habit-demo.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};`;

describe('script firebase-env', () => {
  it('lee el fragmento de la consola de Firebase', () => {
    const { config, faltan } = extraerConfig(FRAGMENTO);
    expect(faltan).toEqual([]);
    expect(config).toEqual({
      apiKey: 'AIzaSyEjemplo_123-abc',
      authDomain: 'habit-demo.firebaseapp.com',
      projectId: 'habit-demo',
      storageBucket: 'habit-demo.firebasestorage.app',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef123456',
    });
  });

  it('lee también un JSON y la salida de `firebase apps:sdkconfig`', () => {
    const json = JSON.stringify({ projectId: 'p', appId: '1:2:web:3', apiKey: 'k', authDomain: 'p.firebaseapp.com', messagingSenderId: '2', storageBucket: 'p.appspot.com' });
    expect(extraerConfig(json).faltan).toEqual([]);
    const cli = `firebase.initializeApp({\n  "projectId": "p",\n  "appId": "1:2:web:3",\n  "apiKey": "k",\n  "authDomain": "p.firebaseapp.com",\n  "messagingSenderId": "2"\n});`;
    const r = extraerConfig(cli);
    expect(r.faltan).toEqual([]); // sin storageBucket también vale: la app no usa Storage
    expect(r.config.projectId).toBe('p');
  });

  it('avisa de las claves que faltan y no inventa valores', () => {
    const r = extraerConfig('const firebaseConfig = { apiKey: "x", projectId: "p" };');
    expect(r.faltan.sort()).toEqual(['appId', 'authDomain', 'messagingSenderId']);
    expect(extraerConfig('nada que ver').faltan).toHaveLength(5);
  });

  it('escribe las variables VITE_FIREBASE_* y conserva el resto del .env', () => {
    const actual = '# comentario\nVITE_ASSISTANT_URL=https://x.test/gemini.php\n\nVITE_FIREBASE_API_KEY=\nVITE_FIREBASE_PROJECT_ID=\n';
    const env = aEnv(extraerConfig(FRAGMENTO).config, actual);
    expect(env).toContain('# comentario');
    expect(env).toContain('VITE_ASSISTANT_URL=https://x.test/gemini.php');
    expect(env).toContain('VITE_FIREBASE_API_KEY=AIzaSyEjemplo_123-abc');
    expect(env).toContain('VITE_FIREBASE_PROJECT_ID=habit-demo');
    expect(env).toContain('VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456'); // las que faltaban se añaden
    expect((env.match(/VITE_FIREBASE_API_KEY/g) ?? []).length).toBe(1); // sin duplicados
    expect(env.endsWith('\n')).toBe(true);
  });

  it('con un .env vacío crea las seis variables', () => {
    const env = aEnv(extraerConfig(FRAGMENTO).config, '');
    expect(env.trim().split('\n')).toHaveLength(6);
    expect(env.split('\n').every((l: string) => l === '' || /^VITE_FIREBASE_[A-Z_]+=\S+$/.test(l))).toBe(true);
  });

  it('detecta un .env ya configurado para no pisarlo, y genera la lista para el hosting', () => {
    expect(yaConfigurado('VITE_FIREBASE_API_KEY=\n')).toBe(false);
    expect(yaConfigurado('VITE_FIREBASE_API_KEY=abc\n')).toBe(true);
    expect(yaConfigurado('')).toBe(false);
    const h = paraHosting(extraerConfig(FRAGMENTO).config).split('\n');
    expect(h).toHaveLength(6);
    expect(h[0]).toBe('VITE_FIREBASE_API_KEY=AIzaSyEjemplo_123-abc');
  });
});
