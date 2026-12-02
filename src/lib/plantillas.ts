import { BANNER_PRESETS } from './banners';
import { nuevoId } from './ids';
import type { HabitPage } from '../types';

export type PlantillaId = 'blanco' | 'manana' | 'gimnasio' | 'deepwork';

export interface Plantilla {
  id: PlantillaId;
  nombre: string;
  descripcion: string;
  icon: string;
  /** Índice del banner predefinido (BANNER_PRESETS); null = el banner por defecto del usuario. */
  banner: number | null;
  /** Título que lleva la página al crearse. */
  titulo: string;
  quote: string;
  rules: string[];
  habits: { name: string; emoji: string }[];
}

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'blanco',
    nombre: 'En blanco',
    descripcion: 'Empieza de cero: sin cita ni reglas y con tres hábitos de ejemplo que puedes cambiar.',
    icon: '📓',
    banner: null,
    titulo: 'Nueva página',
    quote: '',
    rules: [],
    habits: [
      { name: 'Entrenar', emoji: '🏋️' },
      { name: 'Lectura', emoji: '📚' },
      { name: 'Estudio', emoji: '🧠' },
    ],
  },
  {
    id: 'manana',
    nombre: 'Rutina de mañana y energía',
    descripcion: 'Arranca el día con claridad: despertar, agua, calma y movimiento.',
    icon: '🌅',
    banner: 4,
    titulo: 'Rutina de mañana',
    quote: 'Cómo empiezas el día marca cómo lo vives.',
    rules: [
      'Sin móvil los primeros 30 minutos',
      'Un vaso de agua antes del café',
      'Acostarme y levantarme a la misma hora',
      'Dejar preparada la ropa y la agenda la noche anterior',
    ],
    habits: [
      { name: 'Despertar temprano', emoji: '⏰' },
      { name: 'Hidratarme', emoji: '💧' },
      { name: 'Meditar', emoji: '🧘' },
      { name: 'Estirar', emoji: '🤸' },
    ],
  },
  {
    id: 'gimnasio',
    nombre: 'Gimnasio y nutrición',
    descripcion: 'Entrena, come bien y recupera: cinco hábitos para un mes de progreso.',
    icon: '🏋️',
    banner: 3,
    titulo: 'Gimnasio y nutrición',
    quote: 'La constancia vence al talento cuando el talento no es constante.',
    rules: [
      'Entrenar mínimo 4 días a la semana',
      'Proteína en cada comida principal',
      'Dormir entre 7 y 8 horas',
      'Registrar el peso cada domingo',
    ],
    habits: [
      { name: 'Entrenar', emoji: '🏋️' },
      { name: 'Comer limpio', emoji: '🥗' },
      { name: 'Beber 2 L de agua', emoji: '💧' },
      { name: 'Dormir 7 h', emoji: '😴' },
      { name: 'Caminar 8.000 pasos', emoji: '🚶' },
    ],
  },
  {
    id: 'deepwork',
    nombre: 'Deep Work y estudio',
    descripcion: 'Protege tu atención: bloques de foco, estudio, repaso y planificación.',
    icon: '🧠',
    banner: 5,
    titulo: 'Deep Work y estudio',
    quote: 'Lo profundo no se improvisa: se protege.',
    rules: [
      'Bloques de 90 minutos sin notificaciones',
      'Una sola tarea prioritaria cada día',
      'Repasar lo estudiado antes de dormir',
      'Cerrar el día planificando el siguiente',
    ],
    habits: [
      { name: 'Bloque de foco', emoji: '🎯' },
      { name: 'Estudiar', emoji: '📖' },
      { name: 'Repasar', emoji: '🔁' },
      { name: 'Planificar el día', emoji: '📝' },
    ],
  },
];

/** Construye la página lista para guardar (ids de hábito nuevos). `bannerPorDefecto` es el del perfil del usuario. */
export function paginaDesdePlantilla(p: Plantilla, bannerPorDefecto: string): Omit<HabitPage, 'id'> {
  const preset = p.banner === null ? null : `preset:${p.banner}`;
  return {
    title: p.titulo,
    icon: p.icon,
    avatarURL: null,
    bannerURL: preset && p.banner !== null && BANNER_PRESETS[p.banner] ? preset : bannerPorDefecto,
    quote: p.quote,
    rules: [...p.rules],
    habits: p.habits.map((h) => ({ id: nuevoId(), name: h.name, emoji: h.emoji })),
  };
}
