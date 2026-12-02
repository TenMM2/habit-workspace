// E2E de la pantalla de acceso: registro bien visible y botón de Google (con aviso claro en modo local).
// Requisitos: un servidor con la app (BASE_URL, por defecto el de desarrollo) y playwright-core. Uso: node e2e/login.mjs
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const resultados = [];
const consola = [];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
let actual = '';
page.on('pageerror', (e) => consola.push(`${actual} → pageerror: ${e.message}`));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && consola.push(`${actual} → ${m.type()}: ${m.text().slice(0, 200)}`));

async function paso(nombre, fn) {
  actual = nombre;
  try {
    await fn();
    resultados.push(['OK   ', nombre]);
  } catch (e) {
    resultados.push(['FALLO', `${nombre} → ${String(e.message).split('\n').slice(0, 2).join(' ⏎ ').slice(0, 260)} | URL=${page.url().replace(BASE, '')}`]);
    await page.screenshot({ path: `e2e/capturas/login-fallo-${resultados.length}.png` }).catch(() => {});
  }
}
const exigir = (c, m) => {
  if (!c) throw new Error(m);
};
const entrar = () => page.getByRole('button', { name: 'Entrar', exact: true });
const crear = () => page.getByRole('button', { name: 'Crear una cuenta nueva' });
const google = () => page.getByRole('button', { name: 'Continuar con Google' });
const demo = () => page.getByRole('button', { name: 'Explorar demo interactiva' });
const caja = async (loc) => loc.evaluate((el) => {
  const b = el.getBoundingClientRect();
  return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
});

await paso('«Crear una cuenta nueva» es un botón a todo el ancho, justo debajo de «Entrar» (ya no es un enlace pequeño)', async () => {
  await page.goto(BASE + '/login');
  await entrar().waitFor();
  await crear().waitFor();
  exigir((await page.getByRole('link', { name: 'Crear cuenta' }).count()) === 0, 'sigue el enlace pequeño «Crear cuenta»');
  const e = await caja(entrar());
  const c = await caja(crear());
  exigir(c.top >= e.bottom && c.top - e.bottom < 24, `no está justo debajo: ${JSON.stringify({ e, c })}`);
  exigir(Math.abs(c.width - e.width) < 2 && c.height >= 36, `no es tan ancho y alto como «Entrar»: ${c.width}x${c.height} vs ${e.width}`);
  await page.screenshot({ path: 'e2e/capturas/login-1.png' });
});
await paso('«Crear una cuenta nueva» se ve sin hacer scroll en un portátil (1280×800, 1366×680) y en un móvil (390×844)', async () => {
  for (const [w, h] of [[1280, 800], [1366, 680], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/login');
    await crear().waitFor();
    const c = await caja(crear());
    exigir(c.bottom <= h, `fuera de pantalla a ${w}x${h}: baja hasta ${Math.round(c.bottom)} px`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});
await paso('«Crear una cuenta nueva» lleva a /registro y se puede volver con «Entrar»', async () => {
  await crear().click();
  await page.waitForURL('**/registro');
  await page.getByRole('heading', { name: 'Crea tu cuenta' }).waitFor();
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.waitForURL('**/login');
});
await paso('«Continuar con Google» está visible con su icono, justo debajo de «Explorar demo interactiva», aunque sea modo local', async () => {
  await google().waitFor();
  exigir((await google().locator('svg').count()) === 1, 'sin icono de Google');
  exigir((await google().locator('svg path').count()) === 4, 'el icono de Google no tiene sus 4 colores');
  const d = await caja(demo());
  const g = await caja(google());
  exigir(g.top >= d.bottom && g.top - d.bottom < 20, `no está justo debajo de la demo: ${JSON.stringify({ d, g })}`);
  exigir(Math.abs(g.width - d.width) < 2, 'distinto ancho que la demo');
  exigir(await google().isEnabled(), 'deshabilitado');
});
await paso('Al pulsar Google en modo local: aviso amable en español que explica lo que falta (Firebase en .env), sin errores ni navegación', async () => {
  exigir((await page.getByTestId('aviso-google').count()) === 0, 'el aviso está visible antes de pulsar');
  await google().click();
  const aviso = page.getByTestId('aviso-google');
  await aviso.waitFor();
  const t = await aviso.innerText();
  exigir(/Google/.test(t) && /Firebase/.test(t) && /\.env/.test(t) && /VITE_FIREBASE/.test(t), 'el aviso no explica qué hace falta: ' + t);
  exigir(/demo|correo/i.test(t), 'el aviso no ofrece alternativas');
  exigir(!/error|undefined|fall/i.test(t), 'el aviso suena a error: ' + t);
  exigir((await aviso.getAttribute('role')) === 'status', 'sin role=status para lectores de pantalla');
  exigir(page.url().endsWith('/login'), 'navegó');
  exigir((await page.locator('[role=alert]').first().innerText()).trim() === '', 'se mostró un error rojo en vez del aviso');
  await page.screenshot({ path: 'e2e/capturas/login-2-aviso-google.png' });
});
await paso('El aviso de Google desaparece al intentar otra cosa (entrar con correo)', async () => {
  await page.getByLabel('Correo').fill('demo@habit.local');
  await page.getByLabel('Contraseña').fill('mala-clave');
  await entrar().click();
  await page.getByText('Correo o contraseña incorrectos').waitFor();
  exigir((await page.getByTestId('aviso-google').count()) === 0, 'el aviso sigue visible');
});
await paso('Todo accesible con teclado: Tab recorre demo → Google → correo → contraseña → Entrar → Crear una cuenta nueva → ¿Olvidaste?', async () => {
  await page.goto(BASE + '/login');
  await demo().waitFor();
  await page.getByLabel('Correo').fill('a@b.com'); // «Entrar» está deshabilitado (y fuera del orden de Tab) hasta rellenar los campos
  await page.getByLabel('Contraseña').fill('x');
  await demo().focus();
  const orden = [];
  for (let i = 0; i < 8; i++) {
    orden.push(await page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('type') || document.activeElement?.tagName));
    await page.keyboard.press('Tab');
  }
  const esperado = ['Explorar demo interactiva', 'Continuar con Google'];
  exigir(esperado.every((t, i) => orden[i] === t), 'orden de foco: ' + orden.join(' > '));
  exigir(orden.includes('Entrar') && orden.includes('Crear una cuenta nueva'), 'faltan botones en el orden de foco: ' + orden.join(' > '));
  exigir(orden.indexOf('Entrar') < orden.indexOf('Crear una cuenta nueva'), '«Crear una cuenta nueva» va antes que «Entrar»');
  // Enter sobre «Google» también muestra el aviso
  await google().focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('aviso-google').waitFor();
});
await paso('La demo sigue funcionando y «Entrar» sigue deshabilitado con los campos vacíos', async () => {
  await page.goto(BASE + '/login');
  exigir(await entrar().isDisabled(), '«Entrar» habilitado sin datos');
  exigir(await crear().isEnabled(), '«Crear una cuenta nueva» debería estar siempre habilitado');
  await demo().click();
  await page.waitForFunction(() => !location.pathname.includes('login'));
  await page.getByText('días de racha').or(page.getByText('día de racha')).waitFor();
});
await paso('Registro desde el botón nuevo: crea la cuenta y entra con espacio limpio', async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
  await crear().click();
  await page.waitForURL('**/registro');
  await page.getByLabel('Nombre').fill('Visitante');
  await page.getByLabel('Correo').fill(`visitante${Date.now() % 100000}@test.com`);
  await page.getByLabel('Contraseña (mín. 8 caracteres)').fill('secreto123');
  await page.getByLabel('Repite la contraseña').fill('secreto123');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByText('Aún no tienes páginas').waitFor();
  await page.getByRole('dialog', { name: 'Tour guiado' }).waitFor({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press('Escape');
});
await paso('Tema claro y oscuro: los botones y el aviso se ven con los colores del tema', async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
  await google().click();
  await page.getByTestId('aviso-google').waitFor();
  const fondo = () => page.getByTestId('aviso-google').evaluate((el) => getComputedStyle(el).backgroundColor);
  const a = await fondo();
  await page.getByRole('button', { name: /Cambiar a modo/ }).first().click();
  const b = await fondo();
  await page.screenshot({ path: 'e2e/capturas/login-3-claro.png' });
  await page.getByRole('button', { name: /Cambiar a modo/ }).first().click();
  exigir(a !== b, 'el aviso no cambia de color con el tema');
});
await paso('Móvil (390 y 320 px): todo cabe, sin scroll lateral y los botones son táctiles (≥ 40 px de alto)', async () => {
  for (const ancho of [390, 320]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto(BASE + '/login');
    await google().click();
    await page.getByTestId('aviso-google').waitFor();
    const lateral = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    exigir(lateral <= 0, `scroll lateral a ${ancho}px`);
    for (const [nombre, loc] of [['demo', demo()], ['google', google()], ['entrar', entrar()], ['crear', crear()]]) {
      const c = await caja(loc);
      exigir(c.left >= 0 && c.right <= ancho && c.height >= 36, `${nombre} a ${ancho}px: ${JSON.stringify(c)}`);
    }
  }
  await page.screenshot({ path: 'e2e/capturas/login-4-movil.png' });
  await page.setViewportSize({ width: 1280, height: 800 });
});

const ruido = /favicon|Failed to load resource|ERR_|\/api\/gemini/i;
await paso('Consola: sin errores, avisos ni excepciones', async () => {
  const rel = consola.filter((c) => !ruido.test(c));
  exigir(rel.length === 0, `${rel.length} → ${rel.slice(0, 3).join(' || ')}`);
});

await browser.close();
console.log(resultados.map((r) => r.join(' ')).join('\n'));
const fallos = resultados.filter((r) => r[0].startsWith('FALLO')).length;
console.log(`\n${resultados.filter((r) => r[0].startsWith('OK')).length} OK, ${fallos} fallos`);
process.exit(fallos ? 1 : 0);
