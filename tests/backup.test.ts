import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { crearLocalBackend } from '../src/backend/localBackend';
import { crearBackendDiferido } from '../src/backend/diferido';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../src/backend/local/seed';
import { crearCopias } from '../src/lib/backup';
import { FORMATO, LIMITES, MAX_BYTES, nombreDeArchivo, validarCopia, VERSION, type Copia } from '../src/lib/backupFormat';
import type { AppUser, DayEntry, HabitPage } from '../src/types';

function almacen() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}
type B = ReturnType<typeof crearLocalBackend>;
function primero<T>(sub: (cb: (v: T) => void) => () => void): Promise<T> {
  return new Promise((resolve) => {
    let off = () => {};
    let hecho = false;
    off = sub((v) => {
      if (hecho) return;
      hecho = true;
      queueMicrotask(() => off());
      resolve(v);
    });
  });
}
const usuario = (b: B) => primero<AppUser | null>((cb) => b.auth.subscribe(cb));
const paginas = (b: B, uid: string) => primero<HabitPage[]>((cb) => b.pages.subscribe(uid, cb, () => {}));
const dias = (b: B, uid: string, id: string) =>
  primero<Record<string, DayEntry>>((cb) => b.days.subscribe(uid, id, '2000-01-01', '2999-12-31', cb, () => {}));

async function nuevoBackend() {
  const b = crearLocalBackend({ almacenSesion: almacen() });
  await b.ready;
  return b;
}
async function conDemo() {
  const b = await nuevoBackend();
  await b.auth.login(DEMO_EMAIL, DEMO_PASSWORD);
  return { b, uid: (await usuario(b))!.uid };
}
async function conCuentaNueva(b: B, email = 'ana@test.com') {
  await b.auth.register('Ana', email, 'secreto123');
  return (await usuario(b))!.uid;
}

beforeEach(() => {
  (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
});

/** Una copia válida mínima, que cada prueba de rechazo corrompe de una forma distinta. */
function base(): Copia {
  return {
    app: FORMATO,
    version: VERSION,
    exportedAt: '2026-12-02T10:00:00.000Z',
    profile: { displayName: 'Ana', bannerURL: 'preset:1', photoURL: null },
    pages: [
      {
        id: 'p1',
        title: 'Rutina',
        icon: '🔥',
        avatarURL: null,
        bannerURL: 'preset:2',
        quote: 'Constancia',
        rules: ['Regla uno'],
        habits: [
          { id: 'h1', name: 'Leer', emoji: '📚' },
          { id: 'h2', name: 'Correr', emoji: '🏃' },
        ],
        days: { '2026-11-30': { note: 'Bien', checks: { h1: true } } },
      },
    ],
  };
}
const texto = (c: unknown) => JSON.stringify(c);
const mensajeDeRechazo = (c: unknown): string => {
  const r = validarCopia(typeof c === 'string' ? c : texto(c));
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.error;
};

describe('exportar', () => {
  it('genera la estructura esperada con el perfil, las páginas y los días', async () => {
    const { b, uid } = await conDemo();
    const copias = crearCopias(b);
    const c = await copias.exportar(uid, new Date('2026-12-02T10:30:00Z'));

    expect(c.app).toBe(FORMATO);
    expect(c.version).toBe(VERSION);
    expect(c.exportedAt).toBe('2026-12-02T10:30:00.000Z');
    expect(Object.keys(c).sort()).toEqual(['app', 'exportedAt', 'pages', 'profile', 'version']);
    expect(Object.keys(c.profile).sort()).toEqual(['bannerURL', 'displayName', 'photoURL']);
    expect(c.pages).toHaveLength(1);
    expect(c.pages[0].title).toBe('Mi rutina diaria');
    expect(c.pages[0].habits.length).toBeGreaterThanOrEqual(4);
    expect(Object.keys(c.pages[0].days).length).toBeGreaterThanOrEqual(15);
    for (const d of Object.values(c.pages[0].days)) expect(Object.values(d.checks).every((v) => v === true)).toBe(true);

    // La propia exportación pasa la validación estricta
    expect(validarCopia(JSON.stringify(c)).ok).toBe(true);
  });

  it('no incluye correo, contraseña, plan, facturación ni sesión', async () => {
    const { b, uid } = await conDemo();
    await b.profile.update(uid, { plan: 'pro', billing: [{ id: 'f1', date: '2026-01-01', concept: 'Pro', amount: 4.99 }] });
    const json = JSON.stringify(await crearCopias(b).exportar(uid));
    for (const prohibido of ['demo@habit.local', 'passwordHash', 'billing', 'Suscripción', '"plan"', 'token', '123456']) expect(json).not.toContain(prohibido);
  });

  it('solo contiene los datos del usuario indicado', async () => {
    const b = await nuevoBackend();
    const ana = await conCuentaNueva(b);
    await b.pages.createFrom(ana, { title: 'Solo de Ana', icon: '🌱', avatarURL: null, bannerURL: 'preset:0', quote: '', rules: [], habits: [{ id: 'ha', name: 'Agua', emoji: '💧' }] });
    await b.auth.logout();
    await b.auth.login(DEMO_EMAIL, DEMO_PASSWORD);
    const demo = (await usuario(b))!.uid;

    const copiaDemo = JSON.stringify(await crearCopias(b).exportar(demo));
    expect(copiaDemo).not.toContain('Solo de Ana');
    // y no puede exportar los datos de otro
    await expect(crearCopias(b).exportar(ana)).rejects.toBeDefined();
  });

  it('descarta las marcas de hábitos que ya no existen, para que la copia siempre se pueda importar', async () => {
    const { b, uid } = await conDemo();
    const [pagina] = await paginas(b, uid);
    const huerfano = pagina.habits[0].id;
    await b.pages.update(uid, pagina.id, { habits: pagina.habits.slice(1) });
    const c = await crearCopias(b).exportar(uid);
    expect(JSON.stringify(c)).not.toContain(huerfano);
    expect(validarCopia(JSON.stringify(c)).ok).toBe(true);
  });

  it('el nombre del archivo lleva la fecha y la hora', () => {
    expect(nombreDeArchivo(new Date(2026, 11, 2, 9, 5))).toBe('habit-workspace-copia-2026-12-02-0905.json');
  });
});

describe('importar (restauración y fusión)', () => {
  it('restaura páginas, hábitos, reglas, notas y marcas en una cuenta vacía', async () => {
    const { b: origen, uid: uidOrigen } = await conDemo();
    const copia = await crearCopias(origen).exportar(uidOrigen);
    const original = (await paginas(origen, uidOrigen))[0];
    const diasOriginal = await dias(origen, uidOrigen, original.id);

    // Otra instalación (base de datos nueva) con una cuenta vacía
    (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
    const destino = await nuevoBackend();
    const uid = await conCuentaNueva(destino);
    const validada = validarCopia(JSON.stringify(copia));
    if (!validada.ok) throw new Error(validada.error);
    const resumen = await crearCopias(destino).importar(uid, validada.copia);

    expect(resumen.paginasNuevas).toBe(1);
    expect(resumen.paginasFusionadas).toBe(0);
    const lista = await paginas(destino, uid);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ title: original.title, quote: original.quote, rules: original.rules, icon: original.icon });
    expect(lista[0].habits).toEqual(original.habits);
    const diasRestaurados = await dias(destino, uid, lista[0].id);
    expect(Object.keys(diasRestaurados).sort()).toEqual(Object.keys(diasOriginal).filter((f) => Object.values(diasOriginal[f].checks).some(Boolean) || diasOriginal[f].note).sort());
    for (const [f, d] of Object.entries(diasRestaurados)) {
      expect(d.note).toBe(diasOriginal[f].note);
      for (const [h, v] of Object.entries(diasOriginal[f].checks)) expect(d.checks[h] ?? false).toBe(v);
    }
    expect(resumen.marcas).toBe(Object.values(diasOriginal).reduce((n, d) => n + Object.values(d.checks).filter(Boolean).length, 0));
  });

  it('importar dos veces la misma copia no duplica nada (se fusiona)', async () => {
    const { b, uid } = await conDemo();
    const crear = crearCopias(b);
    const copia = await crear.exportar(uid);
    const antes = await dias(b, uid, (await paginas(b, uid))[0].id);

    const r = await crear.importar(uid, copia);
    expect(r.paginasNuevas).toBe(0);
    expect(r.paginasFusionadas).toBe(1);
    expect(r.marcas).toBe(0);
    expect(await paginas(b, uid)).toHaveLength(1);
    expect(await dias(b, uid, (await paginas(b, uid))[0].id)).toEqual(antes);
  });

  it('al fusionar solo añade lo que falta y respeta las notas y marcas existentes', async () => {
    const { b, uid } = await conDemo();
    const [pagina] = await paginas(b, uid);
    const [h1, h2] = pagina.habits;
    await b.days.setCheck(uid, pagina.id, '2030-01-05', h1.id, true);
    await b.days.setNote(uid, pagina.id, '2030-01-05', 'Mi nota');

    const copia: Copia = {
      ...base(),
      pages: [
        {
          ...base().pages[0],
          id: 'otra',
          title: pagina.title,
          habits: pagina.habits.map((h, i) => ({ id: `x${i}`, name: h.name, emoji: h.emoji })),
          days: { '2030-01-05': { note: 'Nota de la copia', checks: { x0: true, x1: true } }, '2030-01-06': { note: '', checks: { x1: true } } },
        },
      ],
    };
    const r = await crearCopias(b).importar(uid, copia);
    expect(r.paginasFusionadas).toBe(1);

    const d = await dias(b, uid, pagina.id);
    expect(d['2030-01-05'].note).toBe('Mi nota'); // no se sobrescribe
    expect(d['2030-01-05'].checks[h1.id]).toBe(true);
    expect(d['2030-01-05'].checks[h2.id]).toBe(true); // marca que faltaba, con el id del hábito EXISTENTE
    expect(d['2030-01-06'].checks[h2.id]).toBe(true);
  });

  it('no toca el plan ni la facturación, aunque la copia lo intente', async () => {
    const b = await nuevoBackend();
    const uid = await conCuentaNueva(b);
    const manipulada = { ...base(), profile: { ...base().profile, plan: 'pro' } };
    expect(mensajeDeRechazo(manipulada)).toMatch(/campo desconocido/);

    const valida = validarCopia(texto(base()));
    if (!valida.ok) throw new Error(valida.error);
    await crearCopias(b).importar(uid, valida.copia);
    const perfil = await primero<import('../src/types').Profile | null>((cb) => b.profile.subscribe(uid, cb, () => {}));
    expect(perfil!.plan).toBe('free');
    expect(perfil!.billing).toEqual([]);
    expect(perfil!.email).toBe('ana@test.com');
    expect(perfil!.displayName).toBe('Ana');
    expect(perfil!.bannerURL).toBe('preset:1');
  });

  it('el límite de 3 páginas del plan Free también rige al importar y no deja nada a medias', async () => {
    const b = await nuevoBackend();
    const uid = await conCuentaNueva(b);
    for (const t of ['A', 'B']) await b.pages.createFrom(uid, { ...base().pages[0], title: t, id: undefined as never, days: undefined as never });
    const grande: Copia = { ...base(), pages: ['X', 'Y'].map((t, i) => ({ ...base().pages[0], id: `p${i}`, title: t })) };

    await expect(crearCopias(b).importar(uid, grande)).rejects.toThrow(/plan Free admite 3/);
    expect(await paginas(b, uid)).toHaveLength(2);

    await b.profile.update(uid, { plan: 'pro' });
    const r = await crearCopias(b).importar(uid, grande);
    expect(r.paginasNuevas).toBe(2);
    expect(await paginas(b, uid)).toHaveLength(4);
  });

  it('no mezcla datos de otro usuario: se importa solo en la cuenta indicada', async () => {
    const b = await nuevoBackend();
    const ana = await conCuentaNueva(b);
    await b.auth.logout();
    const luis = await conCuentaNueva(b, 'luis@test.com');
    const valida = validarCopia(texto(base()));
    if (!valida.ok) throw new Error(valida.error);
    await expect(crearCopias(b).importar(ana, valida.copia)).rejects.toBeDefined(); // sesión de Luis, uid de Ana
    expect(await paginas(b, luis)).toHaveLength(0);
  });
});

describe('validación: archivos corruptos o maliciosos', () => {
  it('acepta la copia base', () => {
    expect(validarCopia(texto(base())).ok).toBe(true);
  });

  it('rechaza vacío, texto que no es JSON y JSON que no es un objeto', () => {
    expect(mensajeDeRechazo('')).toMatch(/vacío/);
    expect(mensajeDeRechazo('esto no es json')).toMatch(/JSON válido/);
    expect(mensajeDeRechazo('{"app": ')).toMatch(/JSON válido/);
    expect(mensajeDeRechazo('[]')).toMatch(/formato no válido/);
    expect(mensajeDeRechazo('null')).toMatch(/formato no válido/);
    expect(mensajeDeRechazo('"hola"')).toMatch(/formato no válido/);
    expect(mensajeDeRechazo('42')).toMatch(/formato no válido/);
  });

  it('rechaza archivos demasiado grandes sin intentar leerlos', () => {
    expect(mensajeDeRechazo('{"a":"' + 'x'.repeat(MAX_BYTES) + '"}')).toMatch(/demasiado grande/);
  });

  it('rechaza copias de otra aplicación o de otra versión', () => {
    expect(mensajeDeRechazo({ ...base(), app: 'otra-app' })).toMatch(/No es una copia/);
    expect(mensajeDeRechazo({ ...base(), version: 2 })).toMatch(/versión/);
    expect(mensajeDeRechazo({ ...base(), exportedAt: 'ayer' })).toMatch(/fecha/);
  });

  it('rechaza campos desconocidos en cualquier nivel', () => {
    expect(mensajeDeRechazo({ ...base(), extra: 1 })).toMatch(/desconocido/);
    expect(mensajeDeRechazo({ ...base(), profile: { ...base().profile, email: 'a@b.c' } })).toMatch(/desconocido/);
    const p = base();
    (p.pages[0] as unknown as Record<string, unknown>).script = 'x';
    expect(mensajeDeRechazo(p)).toMatch(/desconocido/);
    const h = base();
    (h.pages[0].habits[0] as unknown as Record<string, unknown>).x = 1;
    expect(mensajeDeRechazo(h)).toMatch(/desconocido/);
  });

  it('no permite contaminar prototipos con __proto__, constructor o prototype', () => {
    const payloads = [
      '{"__proto__":{"polluted":true},"app":"habit-workspace-backup","version":1,"exportedAt":"2026-12-02T10:00:00Z","profile":{"displayName":"A","bannerURL":null,"photoURL":null},"pages":[]}',
      JSON.stringify(base()).replace('"checks":{"h1":true}', '"checks":{"__proto__":true}'),
      JSON.stringify(base()).replace('"2026-11-30":', '"__proto__":'),
      JSON.stringify(base()).replace('"pages":', '"constructor":{"prototype":{"polluted":true}},"pages":'),
    ];
    for (const p of payloads) expect(validarCopia(p).ok).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false);
  });

  it('rechaza tipos incorrectos', () => {
    const casos: ((c: Copia) => unknown)[] = [
      (c) => ({ ...c, pages: 'no' }),
      (c) => ({ ...c, pages: {} }),
      (c) => ({ ...c, profile: null }),
      (c) => ({ ...c, profile: { ...c.profile, displayName: 5 } }),
      (c) => ({ ...c, profile: { ...c.profile, displayName: '' } }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], title: 123 }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], title: '   ' }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], rules: 'una' }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], rules: [1] }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], habits: null }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], days: [] }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], days: { '2026-11-30': { note: 5, checks: {} } } }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], days: { '2026-11-30': { note: '', checks: { h1: 'sí' } } } }] }),
      (c) => ({ ...c, pages: [{ ...c.pages[0], days: { '2026-11-30': { note: '', checks: [] } } }] }),
      (c) => ({ ...c, pages: [null] }),
      (c) => ({ ...c, pages: [[]] }),
    ];
    for (const f of casos) expect(validarCopia(texto(f(base()))).ok).toBe(false);
  });

  it('rechaza límites superados: texto largo, demasiados hábitos, reglas y páginas', () => {
    const p = (cambios: Partial<Copia['pages'][0]>): Copia => ({ ...base(), pages: [{ ...base().pages[0], ...cambios }] });
    expect(mensajeDeRechazo(p({ title: 'x'.repeat(81) }))).toMatch(/demasiado largo/);
    expect(mensajeDeRechazo(p({ quote: 'x'.repeat(401) }))).toMatch(/demasiado largo/);
    expect(mensajeDeRechazo(p({ rules: Array.from({ length: 13 }, (_, i) => 'r' + i) }))).toMatch(/reglas/);
    expect(mensajeDeRechazo(p({ rules: ['x'.repeat(201)] }))).toMatch(/demasiado largo/);
    expect(mensajeDeRechazo(p({ habits: Array.from({ length: 9 }, (_, i) => ({ id: 'h' + i, name: 'H' + i, emoji: '✅' })) }))).toMatch(/hábitos/);
    expect(mensajeDeRechazo(p({ habits: [{ id: 'h1', name: 'x'.repeat(41), emoji: '✅' }] }))).toMatch(/demasiado largo/);
    expect(mensajeDeRechazo({ ...base(), pages: Array.from({ length: LIMITES.paginas + 1 }, (_, i) => ({ ...base().pages[0], id: 'p' + i })) })).toMatch(/páginas/);
  });

  it('rechaza demasiados días registrados', () => {
    const days: Record<string, { note: string; checks: Record<string, true> }> = {};
    const inicio = Date.UTC(2000, 0, 1);
    for (let i = 0; i <= LIMITES.diasPorPagina; i++) days[new Date(inicio + i * 86400000).toISOString().slice(0, 10)] = { note: '', checks: { h1: true } };
    expect(mensajeDeRechazo({ ...base(), pages: [{ ...base().pages[0], days }] })).toMatch(/demasiados días/);
  });

  it('rechaza identificadores repetidos o con caracteres raros', () => {
    expect(mensajeDeRechazo({ ...base(), pages: [base().pages[0], base().pages[0]] })).toMatch(/repetido/);
    expect(mensajeDeRechazo({ ...base(), pages: [{ ...base().pages[0], id: '../../etc/passwd' }] })).toMatch(/identificador/);
    expect(mensajeDeRechazo({ ...base(), pages: [{ ...base().pages[0], habits: [{ id: 'h1', name: 'A', emoji: '✅' }, { id: 'h1', name: 'B', emoji: '✅' }], days: {} }] })).toMatch(/repetido/);
    expect(mensajeDeRechazo({ ...base(), pages: [{ ...base().pages[0], habits: [{ id: '<img src=x>', name: 'A', emoji: '✅' }], days: {} }] })).toMatch(/identificador/);
  });

  it('rechaza fechas imposibles y marcas de hábitos inexistentes', () => {
    const dia = (f: string, checks: Record<string, true> = { h1: true }): Copia => ({ ...base(), pages: [{ ...base().pages[0], days: { [f]: { note: '', checks } } }] });
    for (const f of ['2026-13-01', '2026-02-30', '26-11-30', '2026/11/30', '1999-01-01', '2101-01-01', 'hoy', '2026-11-30T00:00:00Z']) expect(mensajeDeRechazo(dia(f))).toMatch(/fecha/);
    expect(mensajeDeRechazo(dia('2026-11-30', { hZZ: true }))).toMatch(/no existe/);
  });

  it('rechaza imágenes peligrosas o enormes, pero acepta https, presets y data URL de imagen', () => {
    const banner = (b: string | null): Copia => ({ ...base(), pages: [{ ...base().pages[0], bannerURL: b as string }] });
    for (const mal of ['javascript:alert(1)', 'http://inseguro.com/a.png', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'file:///etc/passwd', 'preset:99', 'https://', '//evil.com/a.png', 'data:image/png;base64,' + 'A'.repeat(LIMITES.imagen + 10)]) {
      expect(validarCopia(texto(banner(mal))).ok, mal.slice(0, 40)).toBe(false);
    }
    expect(validarCopia(texto(banner('https://ejemplo.com/a.png'))).ok).toBe(true);
    expect(validarCopia(texto(banner('preset:7'))).ok).toBe(true);
    expect(validarCopia(texto(banner('data:image/png;base64,iVBORw0KGgo='))).ok).toBe(true);
    expect(validarCopia(texto({ ...base(), profile: { ...base().profile, photoURL: 'javascript:alert(1)' } })).ok).toBe(false);
  });

  it('rechaza caracteres de control; el HTML se acepta solo como texto inerte', () => {
    expect(mensajeDeRechazo({ ...base(), pages: [{ ...base().pages[0], title: 'Hola\u0000mundo' }] })).toMatch(/no permitidos/);
    const r = validarCopia(texto({ ...base(), pages: [{ ...base().pages[0], title: '<script>alert(1)</script>' }] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.copia.pages[0].title).toBe('<script>alert(1)</script>'); // texto plano: React lo escapa al pintarlo
  });

  it('una copia aceptada es un objeto nuevo: no conserva nada que no esté en el formato', () => {
    const r = validarCopia(texto(base()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.copia).sort()).toEqual(['app', 'exportedAt', 'pages', 'profile', 'version']);
    expect(Object.keys(r.copia.pages[0]).sort()).toEqual(['avatarURL', 'bannerURL', 'days', 'habits', 'icon', 'id', 'quote', 'rules', 'title']);
  });
});

describe('backend de carga diferida (Firebase bajo demanda)', () => {
  it('las suscripciones devuelven su baja al instante y funcionan cuando la carga termina', async () => {
    const real = await nuevoBackend();
    await real.auth.login(DEMO_EMAIL, DEMO_PASSWORD);
    let carga!: () => void;
    const puerta = new Promise<void>((r) => (carga = r));
    const d = crearBackendDiferido(async () => (await puerta, real), { mode: 'local', supportsGoogle: false });

    const vistos: (AppUser | null)[] = [];
    const baja = d.auth.subscribe((u) => vistos.push(u));
    expect(typeof baja).toBe('function'); // síncrono, aunque aún no haya cargado nada
    expect(vistos).toEqual([]);
    carga();
    await new Promise((r) => setTimeout(r, 20));
    expect(vistos.at(-1)?.email).toBe(DEMO_EMAIL);
    baja();
  });

  it('una suscripción cancelada antes de que cargue no llega a crearse', async () => {
    const real = await nuevoBackend();
    let carga!: () => void;
    const puerta = new Promise<void>((r) => (carga = r));
    const d = crearBackendDiferido(async () => (await puerta, real), { mode: 'local', supportsGoogle: false });
    let llamadas = 0;
    d.auth.subscribe(() => llamadas++)();
    carga();
    await new Promise((r) => setTimeout(r, 20));
    expect(llamadas).toBe(0);
  });

  it('las operaciones asíncronas se reenvían tal cual al backend real', async () => {
    const real = await nuevoBackend();
    const d = crearBackendDiferido(async () => real, { mode: 'local', supportsGoogle: false });
    await d.auth.register('Eva', 'eva@test.com', 'secreto123');
    const eva = (await primero<AppUser | null>((cb) => d.auth.subscribe(cb)))!;
    const id = await d.pages.create(eva.uid, 'Desde diferido', 'preset:0');
    expect((await primero<HabitPage[]>((cb) => d.pages.subscribe(eva.uid, cb, () => {}))).map((p) => p.id)).toContain(id);
    expect(d.mode).toBe('local');
  });

  it('si la carga falla, avisa por onError y deja la sesión en «sin usuario»', async () => {
    const d = crearBackendDiferido(() => Promise.reject(new Error('sin red')), { mode: 'firebase', supportsGoogle: true });
    const errores: unknown[] = [];
    d.pages.subscribe('u', () => {}, (e) => errores.push(e));
    let sesion: AppUser | null | undefined;
    d.auth.subscribe((u) => (sesion = u));
    await new Promise((r) => setTimeout(r, 20));
    expect(errores).toHaveLength(1);
    expect(sesion).toBeNull();
    await expect(d.auth.login('a@b.c', 'x')).rejects.toThrow('sin red');
  });
});
