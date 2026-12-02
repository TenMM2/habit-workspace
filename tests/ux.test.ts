import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { crearLocalBackend } from '../src/backend/localBackend';
import { BANNER_PRESETS } from '../src/lib/banners';
import { ACCIONES, buscarEnPaleta, normalizar } from '../src/lib/paleta';
import { PLANTILLAS, paginaDesdePlantilla } from '../src/lib/plantillas';
import { tendencia } from '../src/lib/stats';
import { MAX_HABITS_PER_PAGE, type DayEntry, type HabitPage } from '../src/types';

beforeEach(() => {
  (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
});

const pagina = (id: string, title: string, habits: string[], extra: Partial<HabitPage> = {}): HabitPage => ({
  id,
  title,
  icon: '📓',
  avatarURL: null,
  bannerURL: 'preset:0',
  quote: '',
  rules: [],
  habits: habits.map((n, i) => ({ id: `${id}-h${i}`, name: n, emoji: '✅' })),
  ...extra,
});

describe('plantillas de página', () => {
  it('hay 4 y cada una trae lo prometido (banner, emoji, cita, reglas y hábitos)', () => {
    expect(PLANTILLAS.map((p) => p.nombre)).toEqual(['En blanco', 'Rutina de mañana y energía', 'Gimnasio y nutrición', 'Deep Work y estudio']);
    const por = Object.fromEntries(PLANTILLAS.map((p) => [p.id, p]));
    expect(por.manana.habits).toHaveLength(4);
    expect(por.gimnasio.habits).toHaveLength(5);
    expect(por.deepwork.habits).toHaveLength(4);
    for (const p of [por.manana, por.gimnasio, por.deepwork]) {
      expect(p.banner).not.toBeNull();
      expect(BANNER_PRESETS[p.banner!]).toBeDefined();
      expect(p.icon.length).toBeGreaterThan(0);
      expect(p.quote.length).toBeGreaterThan(10);
      expect(p.rules.length).toBeGreaterThanOrEqual(3);
    }
    // «En blanco»: sin cita ni reglas y con el banner por defecto del usuario
    expect(por.blanco.quote).toBe('');
    expect(por.blanco.rules).toEqual([]);
    expect(por.blanco.banner).toBeNull();
  });

  it('respetan los límites de la aplicación y los ids de hábito son únicos en cada creación', () => {
    for (const p of PLANTILLAS) {
      expect(p.titulo.length).toBeLessThanOrEqual(80);
      expect(p.quote.length).toBeLessThanOrEqual(400);
      expect(p.rules.length).toBeLessThanOrEqual(12);
      expect(p.rules.every((r) => r.length > 0 && r.length <= 200)).toBe(true);
      expect(p.habits.length).toBeLessThanOrEqual(MAX_HABITS_PER_PAGE);
      expect(p.habits.every((h) => h.name.length > 0 && h.name.length <= 40 && h.emoji.length > 0)).toBe(true);
      const a = paginaDesdePlantilla(p, 'preset:7');
      const b = paginaDesdePlantilla(p, 'preset:7');
      expect(new Set(a.habits.map((h) => h.id)).size).toBe(a.habits.length);
      expect(a.habits.map((h) => h.id)).not.toEqual(b.habits.map((h) => h.id));
    }
  });

  it('el banner: el de la plantilla, o el del usuario en «En blanco»', () => {
    const manana = PLANTILLAS.find((p) => p.id === 'manana')!;
    expect(paginaDesdePlantilla(manana, 'preset:7').bannerURL).toBe(`preset:${manana.banner}`);
    expect(paginaDesdePlantilla(PLANTILLAS[0], 'preset:7').bannerURL).toBe('preset:7');
  });

  it('todas se pueden guardar en la base de datos local y no comparten datos entre creaciones', async () => {
    const b = crearLocalBackend({ almacenSesion: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
    await b.ready;
    await b.auth.register('Ana', 'ana@test.com', 'secreto123');
    const uid = await new Promise<string>((res) => {
      const off = b.auth.subscribe((u) => {
        if (u) {
          queueMicrotask(() => off());
          res(u.uid);
        }
      });
    });
    for (const p of PLANTILLAS) await b.pages.createFrom(uid, paginaDesdePlantilla(p, 'preset:0'));
    const lista = await new Promise<HabitPage[]>((res) => {
      const off = b.pages.subscribe(uid, (l) => {
        queueMicrotask(() => off());
        res(l);
      }, () => {});
    });
    expect(lista).toHaveLength(4);
    expect(lista.map((p) => p.habits.length).sort()).toEqual([3, 4, 4, 5]);
    expect(lista.find((p) => p.title === 'Gimnasio y nutrición')!.rules).toHaveLength(4);
  });
});

describe('tendencia de los últimos 14 días', () => {
  const hoy = '2026-12-02';
  const p = pagina('a', 'A', ['x', 'y']);
  const q = pagina('b', 'B', ['z']);
  const dia = (checks: string[]): DayEntry => ({ date: '', note: '', checks: Object.fromEntries(checks.map((c) => [c, true])) });

  it('devuelve 14 puntos de más antiguo a hoy, con las fechas correctas', () => {
    const t = tendencia([p], {}, hoy, 14);
    expect(t).toHaveLength(14);
    expect(t[13].fecha).toBe(hoy);
    expect(t[0].fecha).toBe('2026-11-19');
    expect(new Set(t.map((x) => x.fecha)).size).toBe(14);
  });

  it('calcula el porcentaje sumando todas las páginas (hechos / hábitos totales)', () => {
    const data = {
      a: { '2026-12-02': dia(['a-h0', 'a-h1']), '2026-12-01': dia(['a-h0']) },
      b: { '2026-12-02': dia(['b-h0']), '2026-12-01': dia(['no-existe']) }, // un hábito que ya no existe no cuenta
    };
    const t = tendencia([p, q], data, hoy, 14);
    expect(t[13]).toMatchObject({ hechos: 3, total: 3, pct: 100 });
    expect(t[12]).toMatchObject({ hechos: 1, total: 3, pct: 33 });
    expect(t[11]).toMatchObject({ hechos: 0, total: 3, pct: 0 });
  });

  it('sin páginas o sin hábitos no hay división por cero ni NaN', () => {
    for (const t of [tendencia([], {}, hoy, 14), tendencia([pagina('c', 'C', [])], {}, hoy, 14)]) {
      expect(t.every((x) => x.pct === 0 && x.total === 0 && Number.isFinite(x.pct))).toBe(true);
    }
  });

  it('los porcentajes siempre están entre 0 y 100', () => {
    const data = { a: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`2026-11-${String(19 + i).padStart(2, '0')}`, dia(['a-h0', 'a-h1', 'a-h9'])])) };
    for (const x of tendencia([p], data as never, hoy, 14)) expect(x.pct >= 0 && x.pct <= 100).toBe(true);
  });
});

describe('paleta de comandos', () => {
  const paginas = [pagina('p1', 'Mi rutina diaria', ['Lectura', 'Gimnasio']), pagina('p2', 'Estudio', ['Inglés', 'Repaso'])];

  it('sin texto lista las secciones, las páginas y las 5 acciones rápidas', () => {
    const r = buscarEnPaleta('', paginas);
    expect(r.filter((x) => x.grupo === 'Ir a').map((x) => x.etiqueta)).toEqual(['Inicio', 'Calendario', 'Mi rutina diaria', 'Estudio']);
    expect(r.filter((x) => x.grupo === 'Acciones').map((x) => x.etiqueta)).toEqual(['Nueva página', 'Cambiar tema (Oscuro/Claro)', 'Abrir Asistente IA', 'Ver tutorial', 'Ajustes']);
    expect(ACCIONES.map((a) => a.id)).toEqual(['nueva-pagina', 'tema', 'asistente', 'tutorial', 'ajustes']);
  });

  it('encuentra páginas y hábitos por nombre, sin importar mayúsculas ni tildes', () => {
    expect(buscarEnPaleta('RUTINA', paginas).map((x) => x.etiqueta)).toEqual(['Mi rutina diaria']);
    const h = buscarEnPaleta('ingles', paginas); // «Inglés» con tilde
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ grupo: 'Hábitos', tipo: 'habito', ruta: '/p/p2', etiqueta: 'Inglés — Estudio' });
    expect(buscarEnPaleta('zzzxxx', paginas)).toEqual([]);
  });

  it('encuentra las acciones por su nombre y por palabras relacionadas', () => {
    const accion = (t: string) => buscarEnPaleta(t, paginas).filter((x) => x.tipo === 'accion').map((x) => x.accion);
    expect(accion('nueva pagina')).toEqual(['nueva-pagina']); // sin tilde
    expect(accion('oscuro')).toEqual(['tema']);
    expect(accion('dark')).toEqual(['tema']);
    expect(accion('tour')).toEqual(['tutorial']);
    expect(accion('tutorial')).toEqual(['tutorial']);
    expect(accion('gemini')).toEqual(['asistente']);
    expect(accion('copia')).toEqual(['ajustes']);
    expect(accion('ajustes')).toEqual(['ajustes']);
  });

  it('ordena por relevancia: igual > empieza por > contiene; en un empate exacto gana la acción', () => {
    const con = [...paginas, pagina('p9', 'Nueva página', ['Entrenar'])];
    const r = buscarEnPaleta('nueva pagina', con);
    expect(r[0]).toMatchObject({ grupo: 'Acciones', accion: 'nueva-pagina' }); // pulsar Enter ejecuta la acción
    expect(r[1]).toMatchObject({ grupo: 'Ir a', etiqueta: 'Nueva página' });
    // coincidencia por el principio antes que por contener
    const s = buscarEnPaleta('est', [pagina('a', 'Mi estudio', []), pagina('b', 'Estudio diario', [])]);
    expect(s.map((x) => x.etiqueta)).toEqual(['Estudio diario', 'Mi estudio']);
  });

  it('sin empate de calidad el orden es páginas, hábitos y acciones', () => {
    const r = buscarEnPaleta('a', paginas);
    const rank = { 'Ir a': 0, Hábitos: 1, Acciones: 2 } as const;
    const calidad = (x: (typeof r)[number]) => (normalizar(x.etiqueta).startsWith('a') ? 1 : 2);
    for (let i = 1; i < r.length; i++) {
      expect(calidad(r[i]) >= calidad(r[i - 1])).toBe(true);
      if (calidad(r[i]) === calidad(r[i - 1])) expect(rank[r[i].grupo] >= rank[r[i - 1].grupo]).toBe(true);
    }
  });

  it('normalizar quita tildes y pasa a minúsculas', () => {
    expect(normalizar('  Página ÁÉÍÓÚ ñ ')).toBe('pagina aeiou n');
  });
});
