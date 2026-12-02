import { MAX_HABITS_PER_PAGE, type HabitPage, type Profile } from '../types';

// Formato y validación de la copia de seguridad (.json). Todo lo que entra desde un archivo se trata como NO fiable:
// se comprueba cada campo, se rechazan claves desconocidas y se construyen objetos nuevos (nunca se usa el objeto leído).

export const FORMATO = 'habit-workspace-backup';
export const VERSION = 1;
export const MAX_BYTES = 5 * 1024 * 1024;

export const LIMITES = {
  paginas: 100,
  diasPorPagina: 3700,
  diasTotal: 20000,
  marcasTotal: 20000,
  reglas: 12,
  imagen: 500_000, // caracteres de una imagen en data URL (la app ya las comprime a ≤ 350 kB)
  url: 2000,
};

/** Error con mensaje en español pensado para mostrarse tal cual al usuario. */
export class CopiaError extends Error {}

export interface CopiaDia {
  note: string;
  checks: Record<string, true>;
}
export interface CopiaPagina extends Omit<HabitPage, 'id'> {
  id: string;
  days: Record<string, CopiaDia>;
}
export interface Copia {
  app: typeof FORMATO;
  version: typeof VERSION;
  exportedAt: string;
  profile: Pick<Profile, 'displayName' | 'bannerURL' | 'photoURL'>;
  pages: CopiaPagina[];
}

export type ResultadoValidacion = { ok: true; copia: Copia } | { ok: false; error: string };

// ── Construcción (exportar) ──────────────────────────────────────────────────────────────────────

/** Arma la copia a partir de los datos del usuario ya cargados. Solo incluye marcas de hábitos que siguen existiendo. */
export function construirCopia(
  perfil: Pick<Profile, 'displayName' | 'bannerURL' | 'photoURL'>,
  paginas: HabitPage[],
  dias: Record<string, Record<string, { note: string; checks: Record<string, boolean> }>>,
  ahora: Date = new Date()
): Copia {
  return {
    app: FORMATO,
    version: VERSION,
    exportedAt: ahora.toISOString(),
    profile: { displayName: perfil.displayName, bannerURL: perfil.bannerURL, photoURL: perfil.photoURL },
    pages: paginas.map((p) => {
      const ids = new Set(p.habits.map((h) => h.id));
      const days: Record<string, CopiaDia> = {};
      for (const [fecha, d] of Object.entries(dias[p.id] ?? {})) {
        const checks: Record<string, true> = {};
        for (const [h, v] of Object.entries(d.checks ?? {})) if (v === true && ids.has(h)) checks[h] = true;
        if (Object.keys(checks).length > 0 || d.note) days[fecha] = { note: d.note ?? '', checks };
      }
      return {
        id: p.id,
        title: p.title,
        icon: p.icon,
        avatarURL: p.avatarURL,
        bannerURL: p.bannerURL,
        quote: p.quote,
        rules: [...p.rules],
        habits: p.habits.map((h) => ({ id: h.id, name: h.name, emoji: h.emoji })),
        days,
      };
    }),
  };
}

export function nombreDeArchivo(ahora: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `habit-workspace-copia-${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}-${p(ahora.getHours())}${p(ahora.getMinutes())}.json`;
}

// ── Validación (importar) ────────────────────────────────────────────────────────────────────────

const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_DATA_IMAGEN = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const RE_PRESET = /^preset:[0-7]$/;
const RE_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

class Invalido extends Error {}
const falla = (msg: string): never => {
  throw new Invalido(msg);
};

function objeto(v: unknown, donde: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return falla(`${donde}: formato no válido.`);
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return falla(`${donde}: formato no válido.`);
  return v as Record<string, unknown>;
}

function soloClaves(o: Record<string, unknown>, permitidas: string[], donde: string): void {
  for (const k of Object.keys(o)) if (!permitidas.includes(k)) falla(`${donde}: contiene un campo desconocido («${k.slice(0, 30)}»).`);
}

function cadena(v: unknown, donde: string, min: number, max: number): string {
  if (typeof v !== 'string') return falla(`${donde}: debe ser texto.`);
  if (v.length > max) return falla(`${donde}: es demasiado largo (máx. ${max} caracteres).`);
  if (v.trim().length < min) return falla(`${donde}: no puede estar vacío.`);
  if (RE_CONTROL.test(v)) return falla(`${donde}: contiene caracteres no permitidos.`);
  return v;
}

function urlHttps(v: string): boolean {
  if (v.length > LIMITES.url) return false;
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
}

function imagen(v: unknown, donde: string, admitePreset: boolean): string | null {
  if (v === null) return null;
  if (typeof v !== 'string') return falla(`${donde}: formato de imagen no válido.`);
  if (admitePreset && RE_PRESET.test(v)) return v;
  if (urlHttps(v)) return v;
  if (v.length <= LIMITES.imagen && RE_DATA_IMAGEN.test(v)) return v;
  return falla(`${donde}: la imagen no es válida (solo https:// o imágenes incrustadas PNG, JPG, WebP o GIF de tamaño razonable).`);
}

function fechaValida(f: string): boolean {
  const m = RE_FECHA.exec(f);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function validarPagina(raw: unknown, n: number, ids: Set<string>, totales: { dias: number; marcas: number }): CopiaPagina {
  const donde = `Página ${n}`;
  const o = objeto(raw, donde);
  soloClaves(o, ['id', 'title', 'icon', 'avatarURL', 'bannerURL', 'quote', 'rules', 'habits', 'days'], donde);

  const id = cadena(o.id, `${donde}: identificador`, 1, 64);
  if (!RE_ID.test(id)) falla(`${donde}: el identificador no es válido.`);
  if (ids.has(id)) falla(`${donde}: el identificador está repetido.`);
  ids.add(id);

  const title = cadena(o.title, `${donde}: título`, 1, 80);
  const icon = cadena(o.icon, `${donde}: icono`, 1, 16);
  const quote = o.quote === '' ? '' : cadena(o.quote, `${donde}: cita`, 0, 400);

  if (!Array.isArray(o.rules) || o.rules.length > LIMITES.reglas) falla(`${donde}: las reglas no son válidas (máx. ${LIMITES.reglas}).`);
  const rules = (o.rules as unknown[]).map((r, i) => cadena(r, `${donde}: regla ${i + 1}`, 1, 200));

  if (!Array.isArray(o.habits) || o.habits.length > MAX_HABITS_PER_PAGE) falla(`${donde}: los hábitos no son válidos (máx. ${MAX_HABITS_PER_PAGE}).`);
  const idsHabito = new Set<string>();
  const habits = (o.habits as unknown[]).map((h, i) => {
    const dh = `${donde}: hábito ${i + 1}`;
    const ho = objeto(h, dh);
    soloClaves(ho, ['id', 'name', 'emoji'], dh);
    const hid = cadena(ho.id, `${dh}: identificador`, 1, 40);
    if (!RE_ID.test(hid) || idsHabito.has(hid)) falla(`${dh}: el identificador no es válido o está repetido.`);
    idsHabito.add(hid);
    return { id: hid, name: cadena(ho.name, `${dh}: nombre`, 1, 40), emoji: cadena(ho.emoji, `${dh}: emoji`, 1, 16) };
  });

  const diasRaw = objeto(o.days, `${donde}: días`);
  const fechas = Object.keys(diasRaw);
  if (fechas.length > LIMITES.diasPorPagina) falla(`${donde}: tiene demasiados días registrados.`);
  const days: Record<string, CopiaDia> = {};
  for (const f of fechas) {
    if (!fechaValida(f)) falla(`${donde}: la fecha «${f.slice(0, 20)}» no es válida.`);
    const dd = `${donde}, día ${f}`;
    const d = objeto(diasRaw[f], dd);
    soloClaves(d, ['note', 'checks'], dd);
    const note = d.note === '' ? '' : cadena(d.note, `${dd}: nota`, 0, 200);
    const cr = objeto(d.checks, `${dd}: marcas`);
    const checks: Record<string, true> = {};
    for (const [h, v] of Object.entries(cr)) {
      if (!idsHabito.has(h)) falla(`${dd}: marca de un hábito que no existe en la página.`);
      if (typeof v !== 'boolean') falla(`${dd}: las marcas deben ser verdadero o falso.`);
      if (v === true) checks[h] = true;
    }
    totales.dias++;
    totales.marcas += Object.keys(checks).length;
    if (totales.dias > LIMITES.diasTotal || totales.marcas > LIMITES.marcasTotal) falla('La copia tiene demasiados registros.');
    if (note !== '' || Object.keys(checks).length > 0) days[f] = { note, checks };
  }

  return {
    id,
    title,
    icon,
    avatarURL: imagen(o.avatarURL, `${donde}: avatar`, false),
    bannerURL: imagen(o.bannerURL, `${donde}: banner`, true) ?? 'preset:0',
    quote,
    rules,
    habits,
    days,
  };
}

/** Valida el texto de un archivo .json y devuelve una copia limpia, o un mensaje de error en español. */
export function validarCopia(texto: string): ResultadoValidacion {
  try {
    if (typeof texto !== 'string' || texto.length === 0) return { ok: false, error: 'El archivo está vacío.' };
    if (texto.length > MAX_BYTES) return { ok: false, error: `El archivo es demasiado grande (máx. ${MAX_BYTES / 1024 / 1024} MB).` };

    let bruto: unknown;
    try {
      bruto = JSON.parse(texto);
    } catch {
      return { ok: false, error: 'El archivo no es un JSON válido.' };
    }

    const raiz = objeto(bruto, 'El archivo');
    soloClaves(raiz, ['app', 'version', 'exportedAt', 'profile', 'pages'], 'El archivo');
    if (raiz.app !== FORMATO) falla('No es una copia de Habit Workspace.');
    if (raiz.version !== VERSION) falla('La versión de la copia no es compatible con esta aplicación.');
    const exportedAt = cadena(raiz.exportedAt, 'La fecha de la copia', 1, 40);
    if (Number.isNaN(Date.parse(exportedAt))) falla('La fecha de la copia no es válida.');

    const p = objeto(raiz.profile, 'El perfil');
    soloClaves(p, ['displayName', 'bannerURL', 'photoURL'], 'El perfil');
    const profile = {
      displayName: cadena(p.displayName, 'El nombre del perfil', 1, 80),
      bannerURL: imagen(p.bannerURL, 'El banner del perfil', true),
      photoURL: imagen(p.photoURL, 'La foto del perfil', false),
    };

    if (!Array.isArray(raiz.pages) || raiz.pages.length > LIMITES.paginas) falla(`Las páginas no son válidas (máx. ${LIMITES.paginas}).`);
    const ids = new Set<string>();
    const totales = { dias: 0, marcas: 0 };
    const pages = (raiz.pages as unknown[]).map((pg, i) => validarPagina(pg, i + 1, ids, totales));

    return { ok: true, copia: { app: FORMATO, version: VERSION, exportedAt, profile, pages } };
  } catch (e) {
    if (e instanceof Invalido) return { ok: false, error: e.message };
    return { ok: false, error: 'No se pudo leer la copia: el archivo está dañado.' };
  }
}
