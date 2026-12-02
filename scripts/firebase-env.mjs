// Convierte la configuración web de Firebase en las variables VITE_FIREBASE_* del archivo .env.
// Acepta lo que devuelve `firebase apps:sdkconfig web <appId>`, el fragmento `const firebaseConfig = {...}` que enseña la
// consola de Firebase (Configuración del proyecto → Tus apps) o un JSON con esas claves.
//
// Uso:  firebase apps:sdkconfig web <appId> > config.txt && node scripts/firebase-env.mjs config.txt
//       (o desde la entrada estándar: ... | node scripts/firebase-env.mjs -)   Añade --force para sobrescribir un .env ya configurado.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CLAVES = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

/** Extrae los seis valores de un texto (JSON o JavaScript). Devuelve lo encontrado y qué claves faltan. */
export function extraerConfig(texto) {
  const config = {};
  for (const clave of Object.keys(CLAVES)) {
    const m = new RegExp(`["']?${clave}["']?\\s*[:=]\\s*["']([^"'\\r\\n]+)["']`).exec(texto);
    if (m && m[1].trim()) config[clave] = m[1].trim();
  }
  // storageBucket no existe si el proyecto no usa Storage: la app no lo necesita, así que no se exige
  const faltan = Object.keys(CLAVES).filter((c) => !(c in config) && c !== 'storageBucket');
  return { config, faltan };
}

/** Devuelve el contenido del .env con los valores puestos; conserva el resto de líneas (comentarios, VITE_ASSISTANT_URL…). */
export function aEnv(config, actual = '') {
  const lineas = actual === '' ? [] : actual.split(/\r?\n/);
  const hechas = new Set();
  const salida = lineas.map((l) => {
    const m = /^\s*(VITE_FIREBASE_[A-Z_]+)\s*=/.exec(l);
    const clave = m && Object.entries(CLAVES).find(([, v]) => v === m[1])?.[0];
    if (clave && clave in config) {
      hechas.add(clave);
      return `${CLAVES[clave]}=${config[clave]}`;
    }
    return l;
  });
  const faltantes = Object.keys(config).filter((c) => !hechas.has(c));
  if (faltantes.length) {
    if (salida.length && salida[salida.length - 1] !== '') salida.push('');
    for (const c of faltantes) salida.push(`${CLAVES[c]}=${config[c]}`);
  }
  return salida.join('\n').replace(/\n*$/, '\n');
}

/** ¿Hay ya un .env con Firebase rellenado? (para no pisarlo sin avisar) */
export function yaConfigurado(env) {
  return /^\s*VITE_FIREBASE_API_KEY\s*=\s*\S+/m.test(env);
}

/** Las variables tal como se pegan en Vercel / Cloudflare Pages (una por línea, NOMBRE=valor). */
export function paraHosting(config) {
  return Object.entries(CLAVES)
    .filter(([c]) => c in config)
    .map(([c, v]) => `${v}=${config[c]}`)
    .join('\n');
}

async function principal() {
  const args = process.argv.slice(2);
  const forzar = args.includes('--force');
  const origen = args.find((a) => !a.startsWith('--'));
  if (!origen) {
    console.error('Uso: node scripts/firebase-env.mjs <archivo|-> [--force]');
    process.exit(2);
  }
  const texto = origen === '-' ? await new Promise((r) => { let d = ''; process.stdin.on('data', (c) => (d += c)).on('end', () => r(d)); }) : readFileSync(origen, 'utf8');
  const { config, faltan } = extraerConfig(texto);
  if (faltan.length) {
    console.error('No se encontraron estas claves en la configuración: ' + faltan.join(', '));
    process.exit(1);
  }

  const raiz = fileURLToPath(new URL('..', import.meta.url));
  const ruta = raiz + '.env';
  const actual = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
  if (yaConfigurado(actual) && !forzar) {
    console.error('Ya hay un .env con Firebase configurado. Usa --force para sobrescribirlo.');
    process.exit(1);
  }
  const ignorado = existsSync(raiz + '.gitignore') && /^\.env$/m.test(readFileSync(raiz + '.gitignore', 'utf8'));
  if (!ignorado) {
    console.error('¡Cuidado! .env no está en .gitignore; no se escribe nada para evitar subir claves por error.');
    process.exit(1);
  }

  writeFileSync(ruta, aEnv(config, actual));
  console.log('✔ .env actualizado (está en .gitignore y no se sube a Git).\n');
  console.log('Variables para Vercel / Cloudflare Pages (Settings → Environment Variables):\n');
  console.log(paraHosting(config));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await principal();
