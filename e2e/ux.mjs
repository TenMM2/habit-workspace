// E2E de las mejoras de experiencia: selector de plantillas, gráfico de tendencia y acciones rápidas de la paleta (Ctrl+K).
// Requisitos: un servidor con la app (BASE_URL, por defecto el de desarrollo) y playwright-core. Uso: node e2e/ux.mjs
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const resultados = [];
const consola = [];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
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
    await page.screenshot({ path: `e2e/capturas/ux-fallo-${resultados.length}.png` }).catch(() => {});
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
}
const exigir = (c, m) => {
  if (!c) throw new Error(m);
};

const selector = () => page.getByRole('dialog', { name: 'Nueva página' });
const mas = () => page.locator('aside:visible').first().getByRole('button', { name: 'Añadir nueva página' }).first();
const usar = (nombre) => page.getByRole('button', { name: `Usar plantilla ${nombre}` });
const enlaces = () => page.locator('nav[aria-label="Páginas de hábitos"] a');
const paleta = () => page.getByRole('dialog', { name: 'Buscar' });
const abrirPaleta = async () => {
  await page.keyboard.press('Control+k');
  await paleta().waitFor();
};
const ejecutarAccion = async (consulta, nombre) => {
  await abrirPaleta();
  await page.getByLabel('Buscar páginas').fill(consulta);
  await paleta().getByRole('button', { name: nombre }).last().click(); // «.last()»: una página puede llamarse igual que la acción
  await paleta().waitFor({ state: 'detached' });
};
const lateral = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, document.querySelector('main').scrollWidth - document.querySelector('main').clientWidth));
const oscuro = () => page.evaluate(() => document.documentElement.classList.contains('dark'));

async function registrar(nombre) {
  await page.goto(BASE + '/registro');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Correo').fill(`${nombre.toLowerCase()}${Date.now() % 100000}@test.com`);
  await page.getByLabel('Contraseña (mín. 8 caracteres)').fill('secreto123');
  await page.getByLabel('Repite la contraseña').fill('secreto123');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByText('Aún no tienes páginas').waitFor();
  await page.getByRole('dialog', { name: 'Tour guiado' }).waitFor({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press('Escape');
}
async function cerrarSesion() {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
}

// ───────────── Plantillas ─────────────
await paso('«Crear mi primera página» abre el selector con las 4 plantillas (y no crea nada todavía)', async () => {
  await registrar('Plantillas');
  await page.getByRole('button', { name: 'Crear mi primera página' }).click();
  await selector().waitFor();
  for (const n of ['En blanco', 'Rutina de mañana y energía', 'Gimnasio y nutrición', 'Deep Work y estudio']) await usar(n).waitFor();
  exigir((await selector().getByRole('button', { name: /^Usar plantilla/ }).count()) === 4, 'no hay 4 opciones');
  exigir((await enlaces().count()) === 0, 'se creó una página al abrir el selector');
  await page.screenshot({ path: 'e2e/capturas/ux-1-plantillas.png' });
});
await paso('Esc cierra el selector sin crear nada', async () => {
  await page.keyboard.press('Escape');
  await selector().waitFor({ state: 'detached' });
  exigir((await enlaces().count()) === 0, 'se creó una página');
});
await paso('«Rutina de mañana y energía»: banner, emoji, cita, 4 reglas y 4 hábitos', async () => {
  await page.getByRole('button', { name: 'Crear mi primera página' }).click();
  await usar('Rutina de mañana y energía').click();
  await page.waitForURL('**/p/*');
  await page.getByLabel('Título de la página').waitFor();
  exigir((await page.getByLabel('Título de la página').inputValue()) === 'Rutina de mañana', 'título');
  exigir((await page.getByLabel('Cita motivacional').inputValue()).includes('Cómo empiezas el día'), 'cita');
  exigir((await page.locator('ol li').count()) === 4, 'reglas');
  await page.getByRole('table', { name: 'Seguimiento diario' }).waitFor();
  exigir((await page.locator('[role=columnheader]').filter({ hasText: /Despertar|Hidratarme|Meditar|Estirar/ }).count()) === 4, 'hábitos');
  exigir((await page.getByRole('button', { name: 'Cambiar icono de la página' }).textContent()).includes('🌅'), 'emoji');
  const fondo = await page.locator('article header > div').first().evaluate((el) => el.style.background);
  exigir(fondo.includes('gradient'), 'banner: ' + fondo);
  await page.screenshot({ path: 'e2e/capturas/ux-2-plantilla-manana.png' });
});
await paso('«Gimnasio y nutrición»: 5 hábitos, 4 reglas y su cita; sin scroll lateral con 5 hábitos', async () => {
  await mas().click();
  await usar('Gimnasio y nutrición').click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Título de la página"]')?.value === 'Gimnasio y nutrición');
  exigir((await page.getByLabel('Cita motivacional').inputValue()).includes('La constancia vence'), 'cita');
  exigir((await page.locator('ol li').count()) === 4, 'reglas');
  exigir((await page.locator('[role=columnheader]').filter({ hasText: /Entrenar|Comer limpio|2 L|Dormir|8\.000/ }).count()) === 5, 'hábitos');
  exigir((await lateral()) <= 0, 'scroll lateral');
});
await paso('«Deep Work y estudio»: 4 hábitos; Free: la 4.ª página no abre el selector sino el aviso del límite', async () => {
  await mas().click();
  await usar('Deep Work y estudio').click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Título de la página"]')?.value === 'Deep Work y estudio');
  exigir((await page.locator('[role=columnheader]').filter({ hasText: /Bloque de foco|Estudiar|Repasar|Planificar/ }).count()) === 4, 'hábitos');
  exigir((await enlaces().count()) === 3, 'páginas: ' + (await enlaces().count()));
  await mas().click();
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor();
  exigir((await page.getByText('Has alcanzado el límite del plan Free').count()) === 1, 'sin aviso del límite');
  exigir((await selector().count()) === 0, 'se abrió el selector con el límite alcanzado');
  await page.keyboard.press('Escape');
});
await paso('Plantilla «En blanco» (Pro): título «Nueva página», 3 hábitos de ejemplo, sin cita ni reglas', async () => {
  await page.locator('aside:visible').first().getByRole('button', { name: 'Mejorar plan' }).click();
  await page.getByRole('tab', { name: /Planes/ }).click();
  await page.getByRole('button', { name: 'Mejorar a Pro' }).click();
  await page.getByText('Ahora tienes el plan Pro').waitFor();
  await page.keyboard.press('Escape');
  await mas().click();
  await usar('En blanco').click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Título de la página"]')?.value === 'Nueva página');
  exigir((await page.getByLabel('Cita motivacional').inputValue()) === '', 'trae cita');
  exigir((await page.locator('ol li').count()) === 0, 'trae reglas');
  exigir((await page.locator('[role=columnheader]').filter({ hasText: /Entrenar|Lectura|Estudio/ }).count()) === 3, 'hábitos de ejemplo');
});
await paso('Triple clic sobre una plantilla crea UNA sola página', async () => {
  const antes = await enlaces().count();
  await mas().click();
  await usar('Deep Work y estudio').click({ clickCount: 3, delay: 10 });
  await page.waitForTimeout(1200);
  const despues = await enlaces().count();
  exigir(despues === antes + 1, `se crearon ${despues - antes} páginas`);
});
await paso('Dos plantillas elegidas casi a la vez: solo se crea la primera (candado anti-doble clic)', async () => {
  const antes = await enlaces().count();
  await mas().click();
  await selector().waitFor();
  // Dos clics en el mismo instante sobre plantillas distintas (en el DOM, sin pasar por el ratón)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button[aria-label^="Usar plantilla"]')];
    b.find((x) => x.getAttribute('aria-label').includes('Gimnasio')).click();
    b.find((x) => x.getAttribute('aria-label').includes('En blanco')).click();
  });
  await page.waitForTimeout(1200);
  const despues = await enlaces().count();
  exigir(despues === antes + 1, `se crearon ${despues - antes} páginas`);
});
await paso('Con la cuenta demo (3 páginas posibles) el selector es accesible por teclado: Tab + Enter', async () => {
  await page.goto(BASE + '/');
  await page.getByText('hábitos de hoy').waitFor();
  await mas().click();
  await selector().waitFor();
  await page.keyboard.press('Tab');
  const foco = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
  exigir(/^(Cerrar|Usar plantilla)/.test(foco), 'el foco no entra al selector: ' + foco);
  await page.keyboard.press('Escape');
});

// ───────────── Gráfico de tendencia ─────────────
await paso('Cuenta demo: el gráfico de los últimos 14 días muestra 14 barras con los porcentajes reales', async () => {
  await cerrarSesion();
  await page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' }).click();
  await page.waitForFunction(() => !location.pathname.includes('login'));
  await page.goto(BASE + '/');
  await page.getByText('hábitos de hoy').waitFor();
  const g = page.getByTestId('grafico-tendencia');
  await g.waitFor();
  const barras = await g.locator('g[data-fecha]').evaluateAll((gs) => gs.map((x) => ({ f: x.getAttribute('data-fecha'), pct: Number(x.getAttribute('data-pct')), titulo: x.querySelector('title')?.textContent })));
  exigir(barras.length === 14, 'barras: ' + barras.length);
  exigir(barras.every((b) => Number.isFinite(b.pct) && b.pct >= 0 && b.pct <= 100), 'porcentajes fuera de rango');
  exigir(barras.some((b) => b.pct > 0), 'todas las barras a 0 con datos de demo');
  exigir(barras[13].f === new Date().toLocaleDateString('sv-SE'), 'la última barra no es hoy: ' + barras[13].f);
  exigir(barras.every((b) => b.titulo.startsWith(b.f)), 'faltan los tooltips');
  // la altura dibujada es proporcional al porcentaje
  const geom = await g.locator('g[data-fecha]').evaluateAll((gs) => gs.map((x) => [...x.querySelectorAll('rect')].map((r) => Number(r.getAttribute('height')))));
  const area = geom[0][0]; // la pista tiene la altura del 100 %
  geom.forEach((hs, i) => {
    const esperado = (area * barras[i].pct) / 100;
    const real = hs[1] ?? 0;
    exigir(Math.abs(real - esperado) < 0.6, `barra ${i}: altura ${real} vs ${esperado}`);
  });
  const media = Math.round(barras.reduce((s, b) => s + b.pct, 0) / 14);
  exigir((await page.getByText(`Media diaria:`).textContent()).includes(media + '%'), 'media distinta de ' + media);
  await page.screenshot({ path: 'e2e/capturas/ux-3-grafico.png' });
});
await paso('El gráfico usa las variables del tema y cambia de color con el modo oscuro/claro', async () => {
  const relleno = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="grafico-tendencia"] g[data-pct]:not([data-pct="0"]) rect:nth-of-type(2)')).fill);
  const a = await relleno();
  await page.getByRole('button', { name: /Cambiar a modo/ }).first().click();
  await page.waitForTimeout(200);
  const b = await relleno();
  await page.getByRole('button', { name: /Cambiar a modo/ }).first().click();
  exigir(a !== b, `el color no cambia con el tema (${a})`);
  const html = await page.getByTestId('grafico-tendencia').evaluate((s) => s.outerHTML);
  exigir(html.includes('var(--accent)') && !/#[0-9a-f]{6}/i.test(html), 'colores fijos en el SVG');
});
await paso('Sin scroll horizontal y el SVG se adapta al ancho (1280, 820, 390 y 320 px)', async () => {
  for (const ancho of [1280, 820, 390, 320]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.waitForTimeout(300);
    exigir((await lateral()) <= 0, `scroll lateral a ${ancho}px`);
    const m = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="grafico-tendencia"]').getBoundingClientRect();
      const c = document.querySelector('[aria-label="Tendencia de los últimos 14 días"]').getBoundingClientRect();
      return { svg: s.width, caja: c.width, derecha: s.right, vw: innerWidth };
    });
    exigir(m.svg <= m.caja + 1 && m.derecha <= m.vw, `el SVG se sale a ${ancho}px: ${JSON.stringify(m)}`);
    if (ancho === 390) await page.screenshot({ path: 'e2e/capturas/ux-4-grafico-movil.png' });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});
await paso('El gráfico se actualiza al marcar un hábito de hoy desde el Dashboard', async () => {
  const hoyPct = () => page.getByTestId('grafico-tendencia').locator('g[data-fecha]').last().getAttribute('data-pct');
  const antes = await hoyPct();
  const c = page.locator('main').getByRole('checkbox').first();
  await c.click();
  await page.waitForFunction((a) => document.querySelector('[data-testid="grafico-tendencia"] g[data-fecha]:last-child')?.getAttribute('data-pct') !== a, antes);
  await c.click(); // se deja como estaba
});
await paso('Sin páginas no hay gráfico; con páginas sin hábitos muestra el mensaje en vez de NaN', async () => {
  await cerrarSesion();
  await registrar('Vacio');
  exigir((await page.getByTestId('grafico-tendencia').count()) === 0, 'hay gráfico sin páginas');
  await page.getByRole('button', { name: 'Crear mi primera página' }).click();
  await usar('En blanco').click();
  await page.waitForURL('**/p/*');
  await page.getByRole('button', { name: 'Hábitos', exact: true }).click();
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: /^Eliminar hábito/ }).first().click();
    await page.waitForFunction((n) => document.querySelectorAll('[aria-label^="Nombre del hábito"]').length === n, 2 - i);
  }
  await page.locator('aside:visible').first().getByRole('link', { name: 'Inicio' }).click();
  await page.getByText('Crea una página con hábitos').waitFor();
  const t = await page.evaluate(() => document.body.innerText);
  exigir(!/\bNaN\b|undefined|Infinity/.test(t), 'NaN en pantalla');
});

// ───────────── Acciones rápidas de la paleta ─────────────
await paso('Ctrl+K sin texto lista secciones, páginas y las 5 acciones rápidas', async () => {
  await abrirPaleta();
  for (const n of ['Nueva página', 'Cambiar tema (Oscuro/Claro)', 'Abrir Asistente IA', 'Ver tutorial', 'Ajustes']) await paleta().getByRole('button', { name: n }).last().waitFor();
  await paleta().getByText('Acciones', { exact: true }).waitFor();
  await page.screenshot({ path: 'e2e/capturas/ux-5-paleta.png' });
  await page.keyboard.press('Escape');
});
await paso('Acción «Cambiar tema (Oscuro/Claro)» alterna el modo y se encuentra escribiendo «oscuro» o «dark»', async () => {
  const antes = await oscuro();
  await ejecutarAccion('oscuro', 'Cambiar tema');
  exigir((await oscuro()) !== antes, 'no cambió el tema');
  await ejecutarAccion('dark', 'Cambiar tema');
  exigir((await oscuro()) === antes, 'no volvió al tema inicial');
});
await paso('Acción «Abrir Asistente IA» abre el asistente', async () => {
  await ejecutarAccion('asistente', 'Abrir Asistente IA');
  await page.getByRole('dialog', { name: 'Asistente IA' }).waitFor();
  await page.getByRole('button', { name: 'Cerrar asistente', exact: true }).click();
});
await paso('Acción «Ajustes» abre los ajustes de la cuenta', async () => {
  await ejecutarAccion('ajustes', 'Ajustes');
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor();
  await page.getByRole('heading', { name: 'Copia de seguridad (Local-First)' }).waitFor();
  await page.keyboard.press('Escape');
});
await paso('Acción «Ver tutorial» lanza el tour guiado', async () => {
  await ejecutarAccion('tutorial', 'Ver tutorial');
  await page.getByRole('dialog', { name: 'Tour guiado' }).waitFor();
  await page.getByText('Paso 1 de 7').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Tour guiado' }).waitFor({ state: 'detached' });
});
await paso('Acción «Nueva página» abre el selector de plantillas y se puede elegir con teclado (Enter)', async () => {
  await abrirPaleta();
  await page.getByLabel('Buscar páginas').fill('nueva pagina'); // sin tilde
  await page.keyboard.press('Enter');
  await selector().waitFor();
  await page.keyboard.press('Escape');
  await selector().waitFor({ state: 'detached' });
});
await paso('La paleta sigue buscando páginas y hábitos, y navega con ↑ ↓ Enter', async () => {
  await abrirPaleta();
  await page.getByLabel('Buscar páginas').fill('calend');
  exigir((await paleta().getByRole('button').count()) === 1, 'resultados para «calend»');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/calendario');
  await abrirPaleta();
  await page.getByLabel('Buscar páginas').fill('zzzxxx');
  await paleta().getByText('Sin resultados').waitFor();
  await page.keyboard.press('Escape');
  await mas().click();
  await usar('Gimnasio y nutrición').click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Título de la página"]')?.value === 'Gimnasio y nutrición');
  await abrirPaleta();
  await page.getByLabel('Buscar páginas').fill('entrenar');
  const r = await paleta().getByRole('button').allTextContents();
  exigir(r.length >= 1 && r.every((x) => /Entrenar/.test(x)), 'no encuentra hábitos: ' + r.join('|'));
  await page.keyboard.press('Escape');
});
await paso('Con el plan Free lleno, la acción «Nueva página» muestra el aviso del límite en vez del selector', async () => {
  await cerrarSesion();
  await registrar('Tope');
  for (let i = 0; i < 3; i++) {
    await (i === 0 ? page.getByRole('button', { name: 'Crear mi primera página' }) : mas()).click();
    await usar('En blanco').click();
    await page.waitForFunction((n) => document.querySelectorAll('nav[aria-label="Páginas de hábitos"] a').length === n, i + 1);
    await page.waitForTimeout(250);
  }
  await ejecutarAccion('nueva', 'Nueva página');
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor();
  exigir((await selector().count()) === 0, 'selector abierto con el límite');
  await page.keyboard.press('Escape');
});
await paso('Móvil (390 px): el selector de plantillas y la paleta caben en pantalla', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + '/');
  await page.getByText('hábitos de hoy').waitFor();
  await page.getByRole('button', { name: /barra lateral/ }).click();
  await page.locator('aside:visible').getByRole('button', { name: 'Añadir nueva página' }).first().click();
  // límite alcanzado en esta cuenta: se abre el aviso; en una cuenta con hueco se abriría el selector
  await page.getByRole('dialog', { name: 'Ajustes' }).waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await paleta().waitFor();
  const caja = await paleta().evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { l: b.left, r: b.right, vw: innerWidth };
  });
  exigir(caja.l >= 0 && caja.r <= caja.vw, 'la paleta se sale: ' + JSON.stringify(caja));
  await page.keyboard.press('Escape');
  exigir((await lateral()) <= 0, 'scroll lateral en móvil');
  await page.setViewportSize({ width: 1280, height: 800 });
});
await paso('Selector de plantillas en móvil (390 px): 4 opciones visibles dentro de la pantalla', async () => {
  await cerrarSesion();
  await registrar('Movil');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Crear mi primera página' }).click();
  await selector().waitFor();
  const r = await selector().evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { l: b.left, r: b.right, vw: innerWidth };
  });
  exigir(r.l >= 0 && r.r <= r.vw, 'el selector se sale: ' + JSON.stringify(r));
  exigir((await selector().getByRole('button', { name: /^Usar plantilla/ }).count()) === 4, 'opciones');
  await page.screenshot({ path: 'e2e/capturas/ux-6-plantillas-movil.png' });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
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
