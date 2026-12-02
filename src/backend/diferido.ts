import type { Backend, Unsub } from './types';

/**
 * Backend «de carga diferida»: tiene la forma de `Backend` pero no descarga la implementación real hasta que se usa
 * por primera vez. Así el SDK de Firebase (la parte más pesada de la aplicación) queda fuera del paquete inicial y solo
 * se baja cuando Firebase está configurado. Las suscripciones devuelven su función de baja al instante, aunque la
 * implementación real aún se esté cargando (si se cancelan antes, simplemente no llegan a crearse).
 */
export function crearBackendDiferido(cargar: () => Promise<Backend>, base: Pick<Backend, 'mode' | 'supportsGoogle'>): Backend {
  let promesa: Promise<Backend> | null = null;
  const real = () => (promesa ??= cargar());

  /** Suscripción cuyo inicio espera a la carga; `alFallar` avisa si la carga no llega a buen puerto. */
  function suscribir(iniciar: (b: Backend) => Unsub, alFallar: (e: unknown) => void): Unsub {
    let cancelada = false;
    let baja: Unsub | undefined;
    real().then(
      (b) => {
        if (!cancelada) baja = iniciar(b);
      },
      (e) => !cancelada && alFallar(e)
    );
    return () => {
      cancelada = true;
      baja?.();
    };
  }

  return {
    mode: base.mode,
    supportsGoogle: base.supportsGoogle,

    auth: {
      subscribe: (cb) => suscribir((b) => b.auth.subscribe(cb), () => cb(null)),
      register: async (n, e, p) => (await real()).auth.register(n, e, p),
      login: async (e, p) => (await real()).auth.login(e, p),
      loginWithGoogle: async () => (await real()).auth.loginWithGoogle(),
      resetPassword: async (e) => (await real()).auth.resetPassword(e),
      logout: async () => (await real()).auth.logout(),
      changePassword: async (a, n) => (await real()).auth.changePassword(a, n),
      changeEmail: async (p, e) => (await real()).auth.changeEmail(p, e),
    },

    profile: {
      subscribe: (uid, cb, onError) => suscribir((b) => b.profile.subscribe(uid, cb, onError), onError),
      update: async (uid, c) => (await real()).profile.update(uid, c),
    },

    pages: {
      subscribe: (uid, cb, onError) => suscribir((b) => b.pages.subscribe(uid, cb, onError), onError),
      create: async (uid, t, banner) => (await real()).pages.create(uid, t, banner),
      update: async (uid, id, c) => (await real()).pages.update(uid, id, c),
      remove: async (uid, id) => (await real()).pages.remove(uid, id),
      createFrom: async (uid, p) => (await real()).pages.createFrom(uid, p),
    },

    days: {
      subscribe: (uid, pageId, from, to, cb, onError) => suscribir((b) => b.days.subscribe(uid, pageId, from, to, cb, onError), onError),
      setCheck: async (uid, pageId, date, habitId, done) => (await real()).days.setCheck(uid, pageId, date, habitId, done),
      setNote: async (uid, pageId, date, note) => (await real()).days.setNote(uid, pageId, date, note),
    },
  };
}
