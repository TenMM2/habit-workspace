// Simula un hosting estático (Vercel / Cloudflare Pages) con la carpeta dist/ compilada: sirve los archivos, aplica las
// cabeceras y la reescritura SPA de vercel.json, no tiene PHP ni Firebase, y comprueba que la app arranca limpia.
// Requisitos: `npm run build` hecho y playwright-core. Uso: node e2e/despliegue.mjs
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(RAIZ, 'dist');
const PUERTO = 4190;
const ORIGEN = `http://app.test:${PUERTO}`; // un dominio «de verdad»: así la app no cree que está en localhost
const config = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8'));

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('Falta dist/: ejecuta antes `npm run build`.');
  process.exit(2);
}

// ── Servidor que imita el hosting ────────────────────────────────────────────────────────────────
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const aRegex = (source) => new RegExp('^' + source.replace(/\(\.\*\)/g, '@@').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/@@/g, '.*') + '$');
const reglas = config.headers.map((h) => ({ re: aRegex(h.source), headers: h.headers }));
const peticiones = [];

const servidor = createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, ORIGEN).pathname);
  peticiones.push({ metodo: req.method, ruta });
  let archivo = normalize(join(DIST, ruta));
  const existe = archivo.startsWith(DIST) && existsSync(archivo) && statSync(archivo).isFile();
  let estado = 200;
  if (!existe) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // Igual que un hosting estático: no hay nada que atienda un POST
      res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method Not Allowed');
      return;
    }
    archivo = join(DIST, 'index.html'); // reescritura SPA: /(.*) → /index.html
  }
  const cabeceras = { 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream' };
  for (const r of reglas) if (r.re.test(ruta)) for (const { key, value } of r.headers) cabeceras[key] = value;
  res.writeHead(estado, cabeceras).end(req.method === 'HEAD' ? undefined : readFileSync(archivo));
});
await new Promise((r) => servidor.listen(PUERTO, '127.0.0.1', r));

// ── Navegador ────────────────────────────────────────────────────────────────────────────────────
const resultados = [];
const consola = [];
const fallosDeRed = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: [`--host-resolver-rules=MAP app.test 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${ORIGEN}`], // contexto «seguro» para el service worker
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
await ctx.addInitScript(() => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
});
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
let actual = '';
page.on('pageerror', (e) => consola.push(`${actual} → pageerror: ${e.message}`));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && consola.push(`${actual} → ${m.type()}: ${m.text().slice(0, 200)}`));
page.on('requestfailed', (r) => fallosDeRed.push(`${actual} → ${r.method()} ${r.url()} ${r.failure()?.errorText}`));
page.on('dialog', (d) => d.accept());

async function paso(nombre, fn) {
  actual = nombre;
  try {
    await fn();
    resultados.push(['OK   ', nombre]);
  } catch (e) {
    resultados.push(['FALLO', `${nombre} → ${String(e.message).split('\n').slice(0, 2).join(' ⏎ ').slice(0, 280)} | URL=${page.url().replace(ORIGEN, '')}`]);
    await page.screenshot({ path: `e2e/capturas/despliegue-fallo-${resultados.length}.png` }).catch(() => {});
  }
}
const exigir = (c, m) => {
  if (!c) throw new Error(m);
};
const cabecerasDe = async (ruta, metodo = 'GET') => {
  const r = await ctx.request.fetch(`http://127.0.0.1:${PUERTO}${ruta}`, { method: metodo }); // la API de Node no conoce app.test
  return { estado: r.status(), h: r.headers() };
};

await paso('El build incluye lo necesario para el hosting (_redirects, _headers, sw.js y la lista de precaché)', async () => {
  for (const f of ['_redirects', '_headers', 'sw.js', 'precache-manifest.json', 'manifest.webmanifest', 'index.html']) exigir(existsSync(join(DIST, f)), 'falta dist/' + f);
});
await paso('Arranque limpio sin PHP ni Firebase: login en modo local, sin errores ni avisos en la consola', async () => {
  await page.goto(ORIGEN + '/login');
  await page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' }).waitFor();
  await page.getByRole('heading', { name: 'Bienvenido de nuevo' }).waitFor();
  await page.waitForTimeout(1500);
  exigir(consola.length === 0, 'consola: ' + consola.join(' || '));
  exigir(fallosDeRed.length === 0, 'peticiones fallidas: ' + fallosDeRed.join(' || '));
});
await paso('Las cabeceras de seguridad llegan en la página, los assets, el service worker y las rutas profundas', async () => {
  for (const ruta of ['/', '/login', '/p/abc123', '/sw.js', '/manifest.webmanifest']) {
    const { h } = await cabecerasDe(ruta);
    exigir(h['x-content-type-options'] === 'nosniff', `${ruta}: nosniff`);
    exigir(h['x-frame-options'] === 'DENY', `${ruta}: X-Frame-Options`);
    exigir(h['referrer-policy'] === 'strict-origin-when-cross-origin', `${ruta}: Referrer-Policy`);
    exigir(/camera=\(\)/.test(h['permissions-policy'] ?? ''), `${ruta}: Permissions-Policy`);
    exigir(/frame-ancestors 'none'/.test(h['content-security-policy'] ?? ''), `${ruta}: CSP`);
  }
});
await paso('Caché: /assets/* inmutable un año, /sw.js sin caché y el manifiesto con su tipo', async () => {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  const js = html.match(/\/assets\/index-[^"]+\.js/)?.[0];
  exigir(js, 'no se encontró el paquete principal en index.html');
  exigir((await cabecerasDe(js)).h['cache-control'] === 'public, max-age=31536000, immutable', 'assets');
  exigir((await cabecerasDe('/sw.js')).h['cache-control'] === 'no-cache', 'sw.js');
  exigir((await cabecerasDe('/precache-manifest.json')).h['cache-control'] === 'no-cache', 'precache-manifest');
  exigir((await cabecerasDe('/manifest.webmanifest')).h['content-type'] === 'application/manifest+json', 'manifest');
  exigir(!(await cabecerasDe('/')).h['cache-control'], 'index.html no debería fijar Cache-Control (el hosting revalida)');
});
await paso('SPA: una ruta profunda sin sesión devuelve la aplicación (no un 404) y redirige a /login', async () => {
  const r = await cabecerasDe('/calendario');
  exigir(r.estado === 200 && /text\/html/.test(r.h['content-type']), `estado ${r.estado}`);
  await page.goto(ORIGEN + '/calendario');
  await page.waitForURL('**/login');
});
await paso('Cuenta demo: entra, el panel carga y recargar una página de hábitos (/p/…) no da 404', async () => {
  await page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' }).click();
  await page.waitForFunction(() => !location.pathname.includes('login'));
  await page.goto(ORIGEN + '/');
  await page.getByText('hábitos de hoy').waitFor();
  await page.getByTestId('grafico-tendencia').waitFor();
  await page.locator('main').getByRole('link', { name: 'Mi rutina diaria' }).click();
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor();
  const url = page.url();
  await page.reload();
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor();
  exigir(page.url() === url, 'la recarga cambió de ruta');
  await page.goto(ORIGEN + '/calendario');
  await page.locator('h1').waitFor();
});
await paso('Asistente IA sin proxy: responde con su motor local, sin errores en la interfaz y sin ninguna petición a /api', async () => {
  await page.goto(ORIGEN + '/');
  await page.getByText('hábitos de hoy').waitFor();
  const antes = peticiones.length;
  await page.getByRole('button', { name: 'Abrir asistente IA' }).click();
  const dlg = page.getByRole('dialog', { name: 'Asistente IA' });
  for (const q of ['Resumen semanal', '¿Qué hábitos estoy fallando?', 'Consejos de constancia']) {
    await dlg.getByLabel('Mensaje para el asistente').fill(q);
    await dlg.getByLabel('Mensaje para el asistente').press('Enter');
    await dlg.getByText(q, { exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('[role=dialog][aria-label="Asistente IA"] [role=status]'));
  }
  await dlg.getByText('Modo respaldo (sin Gemini)').waitFor();
  const burbujas = await dlg.locator('div.whitespace-pre-wrap').allTextContents();
  exigir(burbujas.filter((_, i) => i % 2 === 1).every((t) => t.length > 20 && !/error|fall[oó]|no se pudo|undefined/i.test(t)), 'respuesta con error: ' + burbujas.join(' | ').slice(0, 200));
  const api = peticiones.slice(antes).filter((p) => p.ruta.startsWith('/api'));
  exigir(api.length === 0, 'peticiones a /api: ' + JSON.stringify(api));
  // «Crea una página de gimnasio» → propuesta del motor local → botón para crearla
  await dlg.getByLabel('Mensaje para el asistente').fill('Crea una página de gimnasio');
  await dlg.getByLabel('Mensaje para el asistente').press('Enter');
  await dlg.getByRole('button', { name: 'Crear esta página' }).waitFor();
  await page.getByRole('button', { name: 'Cerrar asistente', exact: true }).click();
});
await paso('Solo se descarga lo necesario: sin Firebase, y el service worker precachea los trozos diferidos', async () => {
  const rutas = peticiones.map((p) => p.ruta);
  exigir(!rutas.some((r) => /firebase/i.test(r)), 'se pidió Firebase: ' + rutas.filter((r) => /firebase/.test(r)).join(','));
  exigir(rutas.includes('/precache-manifest.json'), 'el service worker no pidió la lista de precaché');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cacheadas = await page.evaluate(async () => {
    const o = [];
    for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) o.push(new URL(r.url).pathname);
    return o;
  });
  for (const trozo of ['CalendarView', 'HabitPageView', 'SettingsModal', 'AssistantWidget', 'OnboardingTour', 'PlantillasModal']) {
    exigir(cacheadas.some((c) => c.startsWith('/assets/' + trozo)), 'no se precacheó ' + trozo);
  }
});
await paso('PWA en el dominio: el service worker controla la página y funciona sin conexión en una ruta profunda', async () => {
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 8000 });
  await page.locator('main').getByRole('link', { name: 'Mi rutina diaria' }).click();
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor();
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: 'Abrir asistente IA' }).click();
  await page.getByLabel('Mensaje para el asistente').fill('Resumen semanal');
  await page.getByLabel('Mensaje para el asistente').press('Enter');
  await page.getByText('Modo respaldo (sin Gemini)').waitFor({ timeout: 10000 });
  await ctx.setOffline(false);
});
await paso('La política de contenido está activa: se bloquean scripts en línea y eval, y no hubo violaciones en el uso normal', async () => {
  await page.goto(ORIGEN + '/');
  await page.getByText('hábitos de hoy').waitFor();
  const normales = await page.evaluate(() => window.__csp.slice());
  exigir(normales.length === 0, 'violaciones durante el uso normal: ' + normales.join(' | '));
  const r = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__inyectado = 1';
    document.head.appendChild(s);
    // setTimeout con una cadena equivale a eval: también debe bloquearse (eval() directo no sirve aquí porque Playwright lo ejecuta como código de confianza)
    setTimeout('window.__evaluado = 1', 0);
    return window.__inyectado === 1;
  });
  await page.waitForTimeout(400);
  const post = await page.evaluate(() => ({ evaluado: window.__evaluado === 1, violaciones: window.__csp.slice() }));
  exigir(!r && !post.evaluado, 'la CSP no bloquea: ' + JSON.stringify({ r, ...post }));
  exigir(post.violaciones.some((v) => v.startsWith('script-src')), 'no se registró la violación: ' + post.violaciones.join('|'));
});
await paso('Plantillas, ajustes y copia de seguridad funcionan bajo la CSP del hosting (sin violaciones)', async () => {
  await page.evaluate(() => (window.__csp = []));
  await page.locator('aside:visible').first().getByRole('button', { name: 'Añadir nueva página' }).first().click();
  await page.getByRole('button', { name: 'Usar plantilla Deep Work y estudio' }).click();
  await page.waitForURL('**/p/*');
  // banner con una imagen https y subida de imagen (data URL) bajo img-src
  await page.getByRole('button', { name: 'Cambiar banner' }).click();
  await page.getByLabel('URL de la imagen').fill('https://picsum.photos/seed/habit/1200/300');
  await page.getByRole('button', { name: 'Usar URL' }).click();
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Exportar datos (.json)' }).click();
  await page.getByText(/Copia exportada:/).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const v = await page.evaluate(() => window.__csp.slice());
  exigir(v.length === 0, 'violaciones de la CSP: ' + v.join(' | '));
});
await paso('La app no puede incrustarse en otra web (X-Frame-Options y frame-ancestors)', async () => {
  const otra = await ctx.newPage();
  await otra.goto('about:blank');
  await otra.setContent(`<iframe id="f" src="${ORIGEN}/login" width="400" height="300"></iframe>`);
  await otra.waitForTimeout(1500);
  const cuerpo = await otra.frames()[1]?.evaluate(() => document.body?.innerText ?? '').catch(() => '');
  exigir(!/Bienvenido de nuevo/.test(cuerpo ?? ''), 'la aplicación se cargó dentro de un iframe');
  await otra.close();
});
await paso('Consola: cero errores, avisos y excepciones en todo el recorrido (la prueba de CSP provocada aparte)', async () => {
  const ruido = /picsum|Refused to display|X-Frame-Options/i; // imagen externa de la prueba e iframe bloqueado a propósito
  const rel = consola.filter((c) => !ruido.test(c) && !c.startsWith('La política de contenido está activa')); // esos mensajes los provoca la prueba a propósito
  exigir(rel.length === 0, `${rel.length} → ${rel.slice(0, 3).join(' || ')}`);
});

await browser.close();
servidor.close();
console.log(resultados.map((r) => r.join(' ')).join('\n'));
const fallos = resultados.filter((r) => r[0].startsWith('FALLO')).length;
console.log(`\n${resultados.filter((r) => r[0].startsWith('OK')).length} OK, ${fallos} fallos`);
process.exit(fallos ? 1 : 0);
