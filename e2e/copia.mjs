// E2E de la copia de seguridad (.json) y de la carga diferida (code-splitting).
// IMPORTANTE: las comprobaciones de tamaño de paquete y de trozos solo tienen sentido con la versión compilada:
// npm run build && npm run preview  y  BASE_URL=http://localhost:4173 node e2e/copia.mjs
// Requisitos: un servidor con la app (BASE_URL; por defecto el de desarrollo) y playwright-core. Uso: node e2e/copia.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const resultados = [];
const consola = [];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES', acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
let actual = '';
page.on('pageerror', (e) => consola.push(`${actual} → pageerror: ${e.message}`));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && consola.push(`${actual} → ${m.type()}: ${m.text().slice(0, 200)}`));
page.on('dialog', (d) => d.accept());

async function paso(nombre, fn) {
  actual = nombre;
  try {
    await fn();
    resultados.push(['OK   ', nombre]);
  } catch (e) {
    resultados.push(['FALLO', `${nombre} → ${String(e.message).split('\n').slice(0, 2).join(' ⏎ ').slice(0, 280)} | URL=${page.url().replace(BASE, '')}`]);
    await page.screenshot({ path: `e2e/capturas/copia-fallo-${resultados.length}.png` }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
}
const exigir = (c, m) => {
  if (!c) throw new Error(m);
};

const abrirCopia = async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor();
};
const cerrarAjustes = async () => {
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor({ state: 'detached' });
};
const entrarDemo = async () => {
  await page.goto(BASE + '/login');
  await page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' }).click();
  await page.waitForFunction(() => !location.pathname.includes('login'));
  await page.goto(BASE + '/');
  await page.getByText('hábitos de hoy').waitFor();
};
const registrar = async (nombre) => {
  await page.goto(BASE + '/registro');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Correo').fill(`${nombre.toLowerCase()}${Date.now() % 100000}@test.com`);
  await page.getByLabel('Contraseña (mín. 8 caracteres)').fill('secreto123');
  await page.getByLabel('Repite la contraseña').fill('secreto123');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByText('Aún no tienes páginas').waitFor();
  await page.getByRole('dialog', { name: 'Tour guiado' }).waitFor({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press('Escape'); // tour guiado de las cuentas nuevas
};
const cerrarSesion = async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
};
const mensaje = () => page.getByRole('dialog', { name: 'Ajustes' }).locator('section', { hasText: 'Copia de seguridad' }).locator('[role=status]').last();
const importar = (nombre, contenido) =>
  page.locator('input[aria-label="Archivo de copia de seguridad"]').setInputFiles({ name: nombre, mimeType: 'application/json', buffer: Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido) });
const paginasEnBarra = () => page.locator('nav[aria-label="Páginas de hábitos"] a').count();

let archivoExportado = '';
let copiaExportada = null;

// ───────────── Carga diferida ─────────────
await paso('Carga inicial (/login): solo el paquete principal (< 500 kB), sin Firebase ni chunks de pantallas', async () => {
  const js = [];
  page.on('response', async (r) => {
    const u = r.url();
    if (/\/assets\/.*\.js/.test(u)) js.push({ u, n: (await r.body().catch(() => Buffer.alloc(0))).length });
  });
  await page.goto(BASE + '/login');
  await page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' }).waitFor();
  await page.waitForTimeout(800);
  const nombres = js.map((x) => x.u.split('/').pop());
  exigir(!nombres.some((n) => /firebase/i.test(n)), 'se descargó Firebase en modo local: ' + nombres.join(', '));
  exigir(!nombres.some((n) => /^(CalendarView|HabitPageView|SettingsModal|AssistantWidget|OnboardingTour)/.test(n)), 'se descargaron pantallas diferidas en /login: ' + nombres.join(', '));
  const principal = js.find((x) => /\/assets\/index-.*\.js/.test(x.u));
  exigir(principal && principal.n < 500 * 1024, `paquete principal: ${principal ? Math.round(principal.n / 1024) : '?'} kB`);
  resultados.push(['INFO ', `Paquete principal descargado: ${Math.round(principal.n / 1024)} kB sin comprimir`]);
  page.removeAllListeners('response');
});
await paso('Tras entrar, los trozos diferidos se cargan (precarga en reposo) y las pantallas funcionan', async () => {
  const pedidos = new Set();
  page.on('request', (r) => /\/assets\/.*\.js/.test(r.url()) && pedidos.add(r.url().split('/').pop().replace(/-[\w-]+\.js$/, '')));
  await entrarDemo();
  await page.waitForTimeout(2500);
  for (const esperado of ['CalendarView', 'HabitPageView', 'SettingsModal', 'AssistantWidget']) exigir([...pedidos].some((p) => p.startsWith(esperado)), `no se precargó ${esperado}: ${[...pedidos].join(',')}`);
  page.removeAllListeners('request');
  await page.locator('aside:visible').first().getByRole('link', { name: 'Calendario' }).click();
  await page.locator('h1').waitFor();
  await page.getByRole('button', { name: 'Abrir asistente IA' }).click();
  await page.getByRole('dialog', { name: 'Asistente IA' }).waitFor();
  await page.getByRole('button', { name: 'Cerrar asistente', exact: true }).click();
});
await paso('Sin parpadeo: el estado de carga no aparece si el trozo ya está en caché (navegación entre pantallas)', async () => {
  let visto = false;
  await page.exposeFunction('avisoCargando', () => (visto = true));
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.body.innerText.includes('Cargando…')) window.avisoCargando();
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (let i = 0; i < 3; i++) {
    await page.locator('aside:visible').first().getByRole('link', { name: 'Inicio' }).click();
    await page.getByText('hábitos de hoy').waitFor();
    await page.locator('aside:visible').first().getByRole('link', { name: 'Calendario' }).click();
    await page.locator('h1').waitFor();
  }
  exigir(!visto, 'apareció «Cargando…» con los trozos ya descargados');
});

// ───────────── Exportar ─────────────
await paso('Ajustes → Mi cuenta y perfil muestra «Copia de seguridad (Local-First)» con los dos botones', async () => {
  await page.locator('aside:visible').first().getByRole('link', { name: 'Inicio' }).click();
  await abrirCopia();
  const d = page.getByRole('dialog', { name: 'Ajustes' });
  await d.getByRole('heading', { name: 'Copia de seguridad (Local-First)' }).waitFor();
  await d.getByRole('button', { name: 'Exportar datos (.json)' }).waitFor();
  await d.getByRole('button', { name: 'Importar copia (.json)' }).waitFor();
});
await paso('Exportar datos: descarga un .json con fecha y hora, con la estructura correcta y solo los datos del usuario', async () => {
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar datos (.json)' }).click()]);
  archivoExportado = await descarga.path();
  exigir(/^habit-workspace-copia-\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(descarga.suggestedFilename()), 'nombre: ' + descarga.suggestedFilename());
  copiaExportada = JSON.parse(readFileSync(archivoExportado, 'utf8'));
  exigir(copiaExportada.app === 'habit-workspace-backup' && copiaExportada.version === 1, 'cabecera incorrecta');
  exigir(Array.isArray(copiaExportada.pages) && copiaExportada.pages.length === 1, 'páginas: ' + copiaExportada.pages?.length);
  exigir(copiaExportada.pages[0].title === 'Mi rutina diaria', 'título: ' + copiaExportada.pages[0].title);
  exigir(Object.keys(copiaExportada.pages[0].days).length >= 15, 'faltan días');
  const texto = JSON.stringify(copiaExportada);
  for (const p of ['demo@habit.local', 'passwordHash', 'billing', '123456']) exigir(!texto.includes(p), 'la copia contiene ' + p);
  await mensaje().getByText(/Copia exportada: 1 página y \d+ días con registros\./).waitFor();
});
await cerrarAjustes();
await cerrarSesion();

// ───────────── Importar en otra cuenta ─────────────
await paso('Importar copia en una cuenta nueva: restaura la página, los hábitos y las marcas con mensaje en español', async () => {
  await registrar('Restaura');
  await abrirCopia();
  await importar('copia.json', readFileSync(archivoExportado));
  await mensaje().getByText(/Copia importada: 1 página nueva, \d+ marcas en \d+ días\./).waitFor({ timeout: 60000 });
  await cerrarAjustes();
  exigir((await paginasEnBarra()) === 1, 'páginas: ' + (await paginasEnBarra()));
  await page.locator('nav[aria-label="Páginas de hábitos"] a', { hasText: 'Mi rutina diaria' }).click();
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor();
  // las marcas del historial (mes actual y anterior) están en el tracker o en el mes anterior
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  const marcadas = await page.locator('[role=checkbox][aria-checked=true]').count();
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  const marcadasHoyMes = await page.locator('[role=checkbox][aria-checked=true]').count();
  exigir(marcadas + marcadasHoyMes > 0, 'no se restauró ninguna marca');
  exigir((await page.getByLabel('Cita motivacional').inputValue()).includes('La disciplina'), 'cita no restaurada');
  exigir((await page.getByLabel('Regla 1', { exact: true }).inputValue()).length > 3, 'reglas no restauradas');
});
await paso('Importar la misma copia otra vez la fusiona: sin páginas duplicadas ni marcas nuevas', async () => {
  await abrirCopia();
  await importar('copia.json', readFileSync(archivoExportado));
  await mensaje().getByText(/Copia importada: 1 página fusionada, 0 marcas en 0 días\./).waitFor({ timeout: 60000 });
  await cerrarAjustes();
  exigir((await paginasEnBarra()) === 1, 'páginas duplicadas: ' + (await paginasEnBarra()));
});

// ───────────── Rechazos ─────────────
const rechazos = [
  ['no es JSON', 'esto no es json', /JSON válido/],
  ['vacío', '', /vacío|JSON válido/],
  ['otra aplicación', JSON.stringify({ ...copiaExportadaBase(), app: 'otra' }), /No es una copia de Habit Workspace/],
  ['campo desconocido (plan Pro)', JSON.stringify({ ...copiaExportadaBase(), profile: { displayName: 'A', bannerURL: null, photoURL: null, plan: 'pro' } }), /campo desconocido/],
  ['__proto__', '{"__proto__":{"admin":true},"app":"habit-workspace-backup","version":1}', /desconocido|inválid|no válido/i],
  ['banner javascript:', JSON.stringify(conBanner('javascript:alert(1)')), /imagen no es válida/],
  ['fecha imposible', JSON.stringify(conDia('2026-02-30')), /fecha/],
  ['marca de hábito inexistente', JSON.stringify(conDia('2026-11-30', { zzz: true })), /no existe/],
  ['demasiados hábitos', JSON.stringify(conHabitos(9)), /hábitos/],
  ['título enorme', JSON.stringify(conTitulo('x'.repeat(500))), /demasiado largo/],
];
function copiaExportadaBase() {
  return {
    app: 'habit-workspace-backup',
    version: 1,
    exportedAt: '2026-12-02T10:00:00.000Z',
    profile: { displayName: 'Ana', bannerURL: null, photoURL: null },
    pages: [{ id: 'p1', title: 'Rutina', icon: '🔥', avatarURL: null, bannerURL: 'preset:2', quote: '', rules: [], habits: [{ id: 'h1', name: 'Leer', emoji: '📚' }], days: {} }],
  };
}
function conBanner(b) {
  const c = copiaExportadaBase();
  c.pages[0].bannerURL = b;
  return c;
}
function conDia(f, checks = { h1: true }) {
  const c = copiaExportadaBase();
  c.pages[0].days = { [f]: { note: '', checks } };
  return c;
}
function conHabitos(n) {
  const c = copiaExportadaBase();
  c.pages[0].habits = Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'H' + i, emoji: '✅' }));
  return c;
}
function conTitulo(t) {
  const c = copiaExportadaBase();
  c.pages[0].title = t;
  return c;
}

await paso('Archivos corruptos o maliciosos se rechazan con mensaje claro y sin tocar los datos', async () => {
  await abrirCopia();
  const antes = await paginasEnBarra();
  for (const [nombre, contenido, esperado] of rechazos) {
    await importar('x.json', contenido);
    await mensaje().getByText(esperado).waitFor({ timeout: 8000 }).catch(() => {
      throw new Error(`«${nombre}»: no se mostró el rechazo esperado`);
    });
    const texto = (await mensaje().textContent()) ?? '';
    exigir(!/Copia importada/.test(texto), `«${nombre}»: se importó`);
  }
  await cerrarAjustes();
  exigir((await paginasEnBarra()) === antes, 'cambió el número de páginas tras los rechazos');
});
await paso('Un archivo de más de 5 MB se rechaza sin leerlo', async () => {
  await abrirCopia();
  await importar('enorme.json', Buffer.alloc(5 * 1024 * 1024 + 10, 120));
  await mensaje().getByText(/demasiado grande \(máx\. 5 MB\)/).waitFor();
  await cerrarAjustes();
});
await paso('Límite del plan Free al importar: con 3 páginas, la copia no se importa y no cambia nada', async () => {
  await cerrarSesion();
  await registrar('Limite');
  for (let i = 0; i < 3; i++) {
    await page.locator('aside:visible').first().getByRole('button', { name: 'Añadir nueva página' }).first().click();
    await page.getByRole('button', { name: 'Usar plantilla En blanco' }).click();
    await page.waitForFunction((n) => document.querySelectorAll('nav[aria-label="Páginas de hábitos"] a').length === n, i + 1);
    await page.waitForTimeout(250);
  }
  await abrirCopia();
  await importar('copia.json', readFileSync(archivoExportado));
  await mensaje().getByText(/El plan Free admite 3 páginas/).waitFor();
  await cerrarAjustes();
  exigir((await paginasEnBarra()) === 3, 'cambió el número de páginas');
});

const ruido = /favicon|Failed to load resource|ERR_|\/api\/gemini/i;
await paso('Consola: sin errores, avisos ni excepciones durante todo el recorrido', async () => {
  const rel = consola.filter((c) => !ruido.test(c));
  exigir(rel.length === 0, `${rel.length} → ${rel.slice(0, 3).join(' || ')}`);
});

await browser.close();
console.log(resultados.map((r) => r.join(' ')).join('\n'));
const fallos = resultados.filter((r) => r[0].startsWith('FALLO')).length;
console.log(`\n${resultados.filter((r) => r[0].startsWith('OK')).length} OK, ${fallos} fallos`);
process.exit(fallos ? 1 : 0);
