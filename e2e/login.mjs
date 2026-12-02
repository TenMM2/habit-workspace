// E2E de las pantallas de acceso (/login y /registro): tarjeta compacta y minimalista, Google arriba, sin textos técnicos.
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
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});
  }
}
const exigir = (c, m) => {
  if (!c) throw new Error(m);
};
const entrar = () => page.getByRole('button', { name: 'Entrar', exact: true });
const google = () => page.getByRole('button', { name: 'Continuar con Google' });
const demo = () => page.getByRole('button', { name: 'Probar demo interactiva sin cuenta' });
const registro = () => page.getByRole('link', { name: 'Regístrate' });
const caja = async (loc) =>
  loc.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
  });
const sinScroll = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);

// ───────────── Diseño y limpieza ─────────────
await paso('Login: tarjeta centrada de ≤ 380 px con borde, sin el banner «Modo local» ni instrucciones de .env', async () => {
  await page.goto(BASE + '/login');
  await page.getByRole('heading', { name: 'Bienvenido de nuevo' }).waitFor();
  const t = await page.evaluate(() => document.body.innerText);
  exigir(!/Modo local|IndexedDB|\.env|VITE_|Firebase/.test(t), 'texto técnico visible: ' + t.match(/Modo local|IndexedDB|\.env|VITE_|Firebase/)?.[0]);
  const c = await caja(page.locator('main'));
  exigir(c.width <= 380.5, 'la tarjeta mide ' + c.width);
  exigir(Math.abs((c.left + c.right) / 2 - 640) < 2, 'no está centrada horizontalmente');
  exigir(Math.abs((c.top + c.bottom) / 2 - 400) < 40, 'no está centrada verticalmente');
  const estilo = await page.locator('main').evaluate((el) => {
    const s = getComputedStyle(el);
    return { borde: s.borderTopWidth, radio: parseFloat(s.borderTopLeftRadius), sombra: s.boxShadow };
  });
  exigir(estilo.borde === '1px' && estilo.radio >= 12 && estilo.sombra !== 'none', 'sin borde, radio o elevación: ' + JSON.stringify(estilo));
  await page.screenshot({ path: 'e2e/capturas/auth-login-dark.png' });
});
await paso('Login: orden de arriba abajo — marca y título, Google, separador «o», correo, contraseña, Entrar, ¿No tienes cuenta? y demo', async () => {
  const y = async (loc) => (await caja(loc)).top;
  const orden = [
    await y(page.getByRole('heading', { name: 'Bienvenido de nuevo' })),
    await y(google()),
    await y(page.getByRole('separator')),
    await y(page.getByLabel('Correo')),
    await y(page.getByLabel('Contraseña')),
    await y(entrar()),
    await y(registro()),
    await y(demo()),
  ];
  exigir(orden.every((v, i) => i === 0 || v > orden[i - 1]), 'orden vertical incorrecto: ' + orden.map(Math.round).join(' < '));
  exigir((await page.getByRole('separator').innerText()).trim() === 'o', 'el separador no dice «o»');
});
await paso('Login: «Continuar con Google» a todo el ancho con su icono de 4 colores; campos y botón de 40 px (h-10)', async () => {
  exigir((await google().locator('svg path').count()) === 4, 'el icono de Google no tiene sus 4 colores');
  const form = await caja(page.locator('form'));
  const g = await caja(google());
  exigir(Math.abs(g.width - form.width) < 2, 'Google no ocupa todo el ancho');
  for (const [n, loc] of [['google', google()], ['correo', page.getByLabel('Correo')], ['contraseña', page.getByLabel('Contraseña')], ['entrar', entrar()]]) {
    const c = await caja(loc);
    exigir(Math.abs(c.height - 40) < 1.5, `${n} mide ${c.height} px y debería medir 40`);
  }
});
await paso('«¿Olvidaste la contraseña?» está en la misma fila que la etiqueta «Contraseña», alineado a la derecha', async () => {
  const etiqueta = await caja(page.locator('label', { hasText: 'Contraseña' }));
  const enlace = await caja(page.getByRole('button', { name: '¿Olvidaste la contraseña?' }));
  const campo = await caja(page.getByLabel('Contraseña'));
  exigir(Math.abs(etiqueta.top - enlace.top) < 6, 'no están en la misma fila');
  exigir(Math.abs(enlace.right - campo.right) < 2, 'no está alineado a la derecha del campo');
  exigir(enlace.bottom <= campo.top, 'está debajo del campo en vez de sobre él');
});
await paso('Sin scroll vertical ni horizontal en /login y /registro en 1280×800, 1366×680 y 390×844', async () => {
  for (const ruta of ['/login', '/registro']) {
    for (const [w, h] of [[1280, 800], [1366, 680], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(BASE + ruta);
      await page.locator('main').waitFor();
      exigir(await sinScroll(), `${ruta} hace scroll a ${w}x${h}`);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});
await paso('Registro: misma tarjeta y estética, sin textos técnicos, con Google arriba y «¿Ya tienes cuenta? Inicia sesión»', async () => {
  await page.goto(BASE + '/registro');
  await page.getByRole('heading', { name: 'Crea tu cuenta' }).waitFor();
  const t = await page.evaluate(() => document.body.innerText);
  exigir(!/Modo local|IndexedDB|\.env|VITE_/.test(t), 'texto técnico visible');
  const c = await caja(page.locator('main'));
  exigir(c.width <= 380.5, 'la tarjeta mide ' + c.width);
  exigir(Math.abs((c.left + c.right) / 2 - 640) < 2, 'no está centrada');
  exigir((await google().locator('svg path').count()) === 4, 'sin icono de Google');
  exigir((await page.getByRole('separator').innerText()).trim() === 'o', 'sin separador «o»');
  for (const e of ['Nombre', 'Correo', 'Contraseña (mín. 8 caracteres)', 'Repite la contraseña']) {
    exigir(Math.abs((await caja(page.getByLabel(e))).height - 40) < 1.5, `${e} no mide 40 px`);
  }
  exigir(Math.abs((await caja(page.getByRole('button', { name: 'Crear cuenta' }))).height - 40) < 1.5, '«Crear cuenta» no mide 40 px');
  await page.screenshot({ path: 'e2e/capturas/auth-registro-dark.png' });
});
await paso('Navegación entre pantallas: «Regístrate» → /registro e «Inicia sesión» → /login', async () => {
  await page.goto(BASE + '/login');
  await registro().click();
  await page.waitForURL('**/registro');
  await page.getByRole('link', { name: 'Inicia sesión' }).click();
  await page.waitForURL('**/login');
});

// ───────────── Google sin Firebase ─────────────
await paso('Google sin Firebase: aviso de UNA línea («Acceso con Google disponible al conectar Firebase»), sin error ni navegación', async () => {
  await page.goto(BASE + '/login');
  exigir((await page.getByTestId('aviso-google').count()) === 0, 'el aviso está visible antes de pulsar');
  await google().click();
  const aviso = page.getByTestId('aviso-google');
  await aviso.waitFor();
  exigir((await aviso.innerText()).trim() === 'Acceso con Google disponible al conectar Firebase', 'texto: ' + (await aviso.innerText()));
  exigir((await caja(aviso)).height < 36, 'el aviso ocupa más de una línea');
  exigir((await aviso.getAttribute('role')) === 'status', 'sin role=status');
  exigir(page.url().endsWith('/login'), 'navegó');
  exigir((await page.locator('[role=alert]').first().innerText()).trim() === '', 'se mostró un error rojo');
  exigir(await sinScroll(), 'el aviso provoca scroll');
});
await paso('El aviso de Google también aparece en /registro y desaparece al intentar otra cosa', async () => {
  await page.goto(BASE + '/registro');
  await google().click();
  await page.getByTestId('aviso-google').waitFor();
  await page.getByLabel('Nombre').fill('A');
  await page.getByLabel('Correo').fill('a@b.com');
  await page.getByLabel('Contraseña (mín. 8 caracteres)').fill('12345678');
  await page.getByLabel('Repite la contraseña').fill('12345678');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByText('Escribe tu nombre').waitFor();
  exigir((await page.getByTestId('aviso-google').count()) === 0, 'el aviso sigue visible');
});

// ───────────── Funcionalidad ─────────────
await paso('Login con error: mensaje en rojo de una línea y los campos no se mueven', async () => {
  await page.goto(BASE + '/login');
  exigir(await entrar().isDisabled(), '«Entrar» habilitado con los campos vacíos');
  await page.getByLabel('Correo').fill('demo@habit.local');
  await page.getByLabel('Contraseña').fill('mala-clave');
  const antes = await caja(entrar());
  await entrar().click();
  await page.getByText('Correo o contraseña incorrectos').waitFor();
  exigir(Math.abs((await caja(entrar())).top - antes.top) < 1, 'el botón se desplazó al aparecer el error');
});
await paso('«¿Olvidaste la contraseña?»: sin correo pide escribirlo; con correo da feedback en español', async () => {
  await page.goto(BASE + '/login');
  await page.getByRole('button', { name: '¿Olvidaste la contraseña?' }).click();
  await page.getByText('Escribe tu correo').waitFor();
  await page.getByLabel('Correo').fill('demo@habit.local');
  await page.getByRole('button', { name: '¿Olvidaste la contraseña?' }).click();
  await page.getByText(/modo local|correos|enlace/i).first().waitFor();
});
await paso('Teclado: Tab recorre Google → correo → ¿Olvidaste? → contraseña → Entrar → Regístrate → demo', async () => {
  await page.goto(BASE + '/login');
  await page.getByLabel('Correo').fill('a@b.com');
  await page.getByLabel('Contraseña').fill('x');
  await google().focus();
  const orden = [];
  for (let i = 0; i < 7; i++) {
    orden.push(await page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('type') || document.activeElement?.tagName));
    await page.keyboard.press('Tab');
  }
  exigir(orden.join(' > ') === 'Continuar con Google > email > ¿Olvidaste la contraseña? > password > Entrar > Regístrate > Probar demo interactiva sin cuenta', 'orden de foco: ' + orden.join(' > '));
});
await paso('«Probar demo interactiva sin cuenta» entra con datos de ejemplo', async () => {
  await page.goto(BASE + '/login');
  await demo().click();
  await page.waitForFunction(() => !location.pathname.includes('login'));
  await page.getByText('días de racha').or(page.getByText('día de racha')).waitFor();
});
await paso('Registro desde el enlace «Regístrate»: crea la cuenta y entra con espacio limpio', async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
  await registro().click();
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

// ───────────── Temas y móvil ─────────────
await paso('Tema claro y oscuro: la tarjeta, el borde y el fondo cambian con el tema en /login y /registro', async () => {
  await page.locator('aside:visible').first().getByRole('button').filter({ has: page.locator('svg.lucide-chevron-up') }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/login');
  for (const ruta of ['/login', '/registro']) {
    await page.goto(BASE + ruta);
    await page.locator('main').waitFor();
    const colores = () =>
      page.evaluate(() => ({
        tarjeta: getComputedStyle(document.querySelector('main')).backgroundColor,
        borde: getComputedStyle(document.querySelector('main')).borderTopColor,
        fondo: getComputedStyle(document.body).backgroundColor,
      }));
    const a = await colores();
    await page.getByRole('button', { name: /Cambiar a modo/ }).first().click();
    await page.waitForTimeout(350); // la transición del fondo dura 0,2 s
    const b = await colores();
    exigir(a.tarjeta !== b.tarjeta && a.borde !== b.borde && a.fondo !== b.fondo, `${ruta}: el tema no cambia tarjeta/borde/fondo`);
    await page.screenshot({ path: `e2e/capturas/auth-${ruta.slice(1)}-light.png` });
    await page.getByRole('button', { name: /Cambiar a modo/ }).first().click(); // se deja como estaba
  }
});
await paso('Móvil (390 y 320 px): la tarjeta cabe, sin scroll horizontal y con los controles táctiles (≥ 40 px)', async () => {
  for (const ancho of [390, 320]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    for (const ruta of ['/login', '/registro']) {
      await page.goto(BASE + ruta);
      await page.locator('main').waitFor();
      const lateral = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      exigir(lateral <= 0, `scroll lateral en ${ruta} a ${ancho}px`);
      const c = await caja(page.locator('main'));
      exigir(c.left >= 0 && c.right <= ancho, `la tarjeta se sale a ${ancho}px`);
      for (const loc of [google(), page.locator('input').first(), page.locator('form button[type=submit]')]) exigir((await caja(loc)).height >= 39, 'control de menos de 40 px');
    }
  }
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
