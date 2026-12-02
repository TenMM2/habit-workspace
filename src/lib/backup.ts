import type { Backend, Unsub } from '../backend/types';
import { FREE_PAGE_LIMIT, type DayEntry, type HabitPage, type Profile } from '../types';
import { construirCopia, CopiaError, type Copia } from './backupFormat';

export interface ResumenImportacion {
  paginasNuevas: number;
  paginasFusionadas: number;
  dias: number;
  marcas: number;
}

/** Primera emisión de una suscripción (y se da de baja). */
function primero<T>(suscribir: (cb: (v: T) => void, alFallar: (e: unknown) => void) => Unsub): Promise<T> {
  return new Promise((resolve, reject) => {
    let baja: Unsub = () => {};
    let hecho = false;
    baja = suscribir(
      (v) => {
        if (hecho) return;
        hecho = true;
        queueMicrotask(() => baja());
        resolve(v);
      },
      (e) => {
        if (hecho) return;
        hecho = true;
        reject(e);
      }
    );
  });
}

const TODOS_LOS_DIAS: [string, string] = ['0000-01-01', '9999-12-31'];

/** Clave para reconocer que una página de la copia ya existe: mismo título y mismos hábitos, en el mismo orden. */
const huella = (p: { title: string; habits: { name: string }[] }) =>
  p.title.trim().toLowerCase() + '\u0000' + p.habits.map((h) => h.name.trim().toLowerCase()).join('\u0001');

/**
 * Copia de seguridad sobre cualquier `Backend`. Todo se lee y escribe a través de `uid`, así que el backend
 * (reglas de Firestore o `exigirUsuario` en local) garantiza que solo se toca la información de ese usuario.
 */
export function crearCopias(b: Backend) {
  const perfilDe = (uid: string) => primero<Profile | null>((cb, err) => b.profile.subscribe(uid, cb, err));
  const paginasDe = (uid: string) => primero<HabitPage[]>((cb, err) => b.pages.subscribe(uid, cb, err));
  const diasDe = (uid: string, pageId: string) =>
    primero<Record<string, DayEntry>>((cb, err) => b.days.subscribe(uid, pageId, TODOS_LOS_DIAS[0], TODOS_LOS_DIAS[1], cb, err));

  async function exportar(uid: string, ahora: Date = new Date()): Promise<Copia> {
    const perfil = await perfilDe(uid);
    if (!perfil) throw new CopiaError('No se pudieron leer tus datos. Vuelve a iniciar sesión.');
    const paginas = await paginasDe(uid);
    const dias: Record<string, Record<string, DayEntry>> = {};
    for (const p of paginas) dias[p.id] = await diasDe(uid, p.id);
    return construirCopia(perfil, paginas, dias, ahora);
  }

  /**
   * Restaura o fusiona una copia YA VALIDADA (ver `validarCopia`). Fusión: una página de la copia que coincide con una
   * existente (mismo título y hábitos) solo aporta los días que faltan; el resto se crea como página nueva. Nunca borra
   * ni sobrescribe lo que ya hay, y no toca el plan ni la facturación.
   */
  async function importar(uid: string, copia: Copia, alAvanzar?: (hecho: number, total: number) => void): Promise<ResumenImportacion> {
    const perfil = await perfilDe(uid);
    if (!perfil) throw new CopiaError('No se pudieron leer tus datos. Vuelve a iniciar sesión.');
    const existentes = await paginasDe(uid);

    const porHuella = new Map(existentes.map((p) => [huella(p), p]));
    const nuevas = copia.pages.filter((p) => !porHuella.has(huella(p)));
    // El límite del plan Free también vale al importar: si no, una copia sería una forma de saltárselo
    if (perfil.plan === 'free' && existentes.length + nuevas.length > FREE_PAGE_LIMIT) {
      throw new CopiaError(
        `El plan Free admite ${FREE_PAGE_LIMIT} páginas y la copia añadiría ${nuevas.length} a las ${existentes.length} que ya tienes. No se ha importado nada; mejora a Pro o libera espacio.`
      );
    }

    const total = copia.pages.reduce((n, p) => n + Object.values(p.days).reduce((m, d) => m + Object.keys(d.checks).length + (d.note ? 1 : 0), 0), 0);
    let hecho = 0;
    const resumen: ResumenImportacion = { paginasNuevas: 0, paginasFusionadas: 0, dias: 0, marcas: 0 };

    for (const pc of copia.pages) {
      let pageId: string;
      let mapaHabitos: (id: string) => string;
      let diasExistentes: Record<string, DayEntry> = {};

      const igual = porHuella.get(huella(pc));
      if (igual) {
        pageId = igual.id;
        // Mismo orden y nombres: el hábito i de la copia es el hábito i de la página que ya existe
        const idx = new Map(pc.habits.map((h, i) => [h.id, igual.habits[i].id]));
        mapaHabitos = (id) => idx.get(id) ?? id;
        diasExistentes = await diasDe(uid, pageId);
        resumen.paginasFusionadas++;
      } else {
        pageId = await b.pages.createFrom(uid, {
          title: pc.title,
          icon: pc.icon,
          avatarURL: pc.avatarURL,
          bannerURL: pc.bannerURL,
          quote: pc.quote,
          rules: pc.rules,
          habits: pc.habits,
        });
        mapaHabitos = (id) => id;
        resumen.paginasNuevas++;
      }

      // Se recorre por fecha y de forma secuencial: cada marca reescribe su día entero y en paralelo se pisarían
      for (const fecha of Object.keys(pc.days).sort()) {
        const d = pc.days[fecha];
        const previo = diasExistentes[fecha];
        let tocado = false;
        for (const habito of Object.keys(d.checks)) {
          const destino = mapaHabitos(habito);
          if (previo?.checks?.[destino] === true) continue;
          await b.days.setCheck(uid, pageId, fecha, destino, true);
          resumen.marcas++;
          tocado = true;
          alAvanzar?.(++hecho, total);
        }
        if (d.note && !previo?.note) {
          await b.days.setNote(uid, pageId, fecha, d.note);
          tocado = true;
          alAvanzar?.(++hecho, total);
        }
        if (tocado) resumen.dias++;
      }
    }

    // Preferencias del perfil: solo lo que la copia trae y es válido; el plan, la facturación y el correo no se importan
    const cambios: Partial<Pick<Profile, 'displayName' | 'bannerURL' | 'photoURL'>> = { displayName: copia.profile.displayName };
    if (copia.profile.bannerURL) cambios.bannerURL = copia.profile.bannerURL;
    if (copia.profile.photoURL) cambios.photoURL = copia.profile.photoURL;
    await b.profile.update(uid, cambios);

    return resumen;
  }

  return { exportar, importar };
}
