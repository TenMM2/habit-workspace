import type { AnalisisPagina } from './aiContext';
import { construirContexto } from './aiContext';
import { responderLocal } from './assistantLocal';
import { extraerPropuesta, type PaginaPropuesta } from './paginaPropuesta';

export interface Mensaje {
  rol: 'user' | 'assistant';
  texto: string;
}

export interface RespuestaAsistente {
  texto: string;
  pagina?: PaginaPropuesta;
  /** 'gemini' si respondió el modelo; 'respaldo' si se usaron las respuestas locales. */
  origen: 'gemini' | 'respaldo';
  /** Nombre del modelo que respondió (lo informa el proxy). */
  modelo?: string;
}

// En el móvil (Capacitor) no existe /api: se define la URL completa del proxy al compilar
const ENDPOINT = import.meta.env.VITE_ASSISTANT_URL || '/api/gemini.php';

export interface EntornoProxy {
  /** VITE_ASSISTANT_URL: URL completa del proxy, si se definió al compilar. */
  url?: string;
  /** VITE_ASSISTANT: 'on' fuerza el uso del proxy en el mismo origen; 'off' lo desactiva. */
  modo?: string;
  protocol: string;
  hostname: string;
}

/**
 * ¿Hay un proxy PHP al que preguntar? En hosting estático (Vercel, Cloudflare Pages, GitHub Pages…) no existe, y
 * preguntar igualmente dejaría un error de red en la consola del navegador en cada mensaje; allí el asistente usa
 * directamente su motor local. Se usa el proxy cuando: se definió su URL, se activó con VITE_ASSISTANT=on, es la app
 * de escritorio (app://, que reenvía /api al PHP) o se está en un servidor local (desarrollo, vista previa, pruebas).
 */
export function hayProxy({ url, modo, protocol, hostname }: EntornoProxy): boolean {
  if (modo === 'off') return false;
  if (url || modo === 'on') return true;
  if (protocol === 'app:') return true;
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
}

const proxyDisponible = (): boolean =>
  hayProxy({ url: import.meta.env.VITE_ASSISTANT_URL, modo: import.meta.env.VITE_ASSISTANT, protocol: location.protocol, hostname: location.hostname });
const TIMEOUT_MS = 30_000;
const MAX_MENSAJES = 12;

/**
 * Pregunta al asistente. Intenta el proxy PHP (que guarda la API key de Gemini en el servidor);
 * si no está disponible, no hay clave o falla la red, responde con el modo de respaldo.
 */
export async function preguntarAsistente(
  historial: Mensaje[],
  analisis: AnalisisPagina[],
  hoy: string,
  ventana: number
): Promise<RespuestaAsistente> {
  const ultimaPregunta = [...historial].reverse().find((m) => m.rol === 'user')?.texto ?? '';
  const respaldo = (): RespuestaAsistente => ({ ...responderLocal(ultimaPregunta, analisis), origen: 'respaldo' });
  if (!proxyDisponible()) return respaldo(); // hosting estático: motor local, sin tocar la red

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: historial.slice(-MAX_MENSAJES).map((m) => ({ role: m.rol, text: m.texto })),
        context: construirContexto(analisis, hoy, ventana),
      }),
      signal: controlador.signal,
    });
    if (!res.ok) return respaldo(); // 503 sin API key, 429 límite de uso, 404 sin proxy…

    const datos = (await res.json()) as { reply?: unknown; model?: unknown };
    if (typeof datos.reply !== 'string' || datos.reply.trim() === '') return respaldo();
    const { texto, pagina } = extraerPropuesta(datos.reply);
    const modelo = typeof datos.model === 'string' ? datos.model.slice(0, 40) : undefined;
    return { texto: texto || 'Aquí tienes la propuesta.', pagina, origen: 'gemini', modelo };
  } catch {
    return respaldo();
  } finally {
    clearTimeout(temporizador);
  }
}
