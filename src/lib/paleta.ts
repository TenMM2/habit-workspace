import type { HabitPage } from '../types';

export type AccionId = 'nueva-pagina' | 'tema' | 'asistente' | 'tutorial' | 'ajustes';

export interface DefAccion {
  id: AccionId;
  etiqueta: string;
  /** Palabras que también encuentran la acción (se comparan sin tildes ni mayúsculas). */
  claves: string[];
}

export const ACCIONES: DefAccion[] = [
  { id: 'nueva-pagina', etiqueta: 'Nueva página', claves: ['crear', 'añadir', 'plantilla', 'nuevo'] },
  { id: 'tema', etiqueta: 'Cambiar tema (Oscuro/Claro)', claves: ['oscuro', 'claro', 'dark', 'light', 'modo', 'luna', 'sol', 'apariencia'] },
  { id: 'asistente', etiqueta: 'Abrir Asistente IA', claves: ['ia', 'gemini', 'chat', 'ayuda', 'preguntar'] },
  { id: 'tutorial', etiqueta: 'Ver tutorial', claves: ['tour', 'guia', 'primeros pasos', 'onboarding', 'aprender'] },
  { id: 'ajustes', etiqueta: 'Ajustes', claves: ['perfil', 'cuenta', 'plan', 'copia', 'configuracion', 'preferencias', 'backup', 'foto'] },
];

export type TipoItem = 'inicio' | 'calendario' | 'pagina' | 'habito' | 'accion';

export interface ItemPaleta {
  clave: string;
  etiqueta: string;
  grupo: 'Ir a' | 'Hábitos' | 'Acciones';
  tipo: TipoItem;
  /** Emoji de la página o del hábito (si lo hay). */
  emoji?: string;
  ruta?: string;
  accion?: AccionId;
}

/** Minúsculas y sin tildes: «Página» y «pagina» son lo mismo al buscar. */
export const normalizar = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Elementos de la paleta de comandos (Ctrl+K) para un texto: secciones y páginas, los hábitos que coinciden por nombre
 * y las acciones rápidas. Sin texto se listan las secciones, las páginas y todas las acciones.
 */
export function buscarEnPaleta(texto: string, paginas: HabitPage[]): ItemPaleta[] {
  const t = normalizar(texto);

  const irA: ItemPaleta[] = [
    { clave: 'inicio', etiqueta: 'Inicio', grupo: 'Ir a', tipo: 'inicio', ruta: '/' },
    { clave: 'cal', etiqueta: 'Calendario', grupo: 'Ir a', tipo: 'calendario', ruta: '/calendario' },
    ...paginas.map<ItemPaleta>((p) => ({ clave: p.id, etiqueta: p.title, grupo: 'Ir a', tipo: 'pagina', emoji: p.icon, ruta: `/p/${p.id}` })),
  ];
  const acciones: ItemPaleta[] = ACCIONES.map((a) => ({ clave: `accion-${a.id}`, etiqueta: a.etiqueta, grupo: 'Acciones', tipo: 'accion', accion: a.id }));

  if (!t) return [...irA, ...acciones];

  const habitos: ItemPaleta[] = paginas.flatMap((p) =>
    p.habits
      .filter((h) => normalizar(h.name).includes(t))
      .map<ItemPaleta>((h) => ({ clave: `${p.id}/${h.id}`, etiqueta: `${h.name} — ${p.title}`, grupo: 'Hábitos', tipo: 'habito', emoji: h.emoji, ruta: `/p/${p.id}` }))
  );
  const coinciden = (a: DefAccion) => normalizar(a.etiqueta).includes(t) || a.claves.some((c) => normalizar(c).includes(t));
  const candidatos = [
    ...irA.filter((r) => normalizar(r.etiqueta).includes(t)),
    ...habitos,
    ...acciones.filter((r) => coinciden(ACCIONES.find((a) => a.id === r.accion)!)),
  ];

  // Orden por calidad de la coincidencia: igual > empieza por > contiene. En un empate exacto gana la acción (si hay una
  // página que se llama «Nueva página», escribirlo y pulsar Enter ejecuta la acción); si no, páginas, hábitos y acciones.
  const orden = { 'Ir a': 0, Hábitos: 1, Acciones: 2 } as const;
  const calidad = (r: ItemPaleta) => {
    const e = normalizar(r.etiqueta);
    return e === t ? 0 : e.startsWith(t) ? 1 : 2;
  };
  return candidatos
    .map((r, i) => ({ r, i, q: calidad(r) }))
    .sort((x, y) => x.q - y.q || (x.q === 0 ? (x.r.grupo === 'Acciones' ? -1 : 0) - (y.r.grupo === 'Acciones' ? -1 : 0) : 0) || orden[x.r.grupo] - orden[y.r.grupo] || x.i - y.i)
    .map((x) => x.r);
}
