import { useEffect, useState } from 'react';

/**
 * Estado de carga de las partes que se descargan bajo demanda. Espera un instante antes de mostrarse: si el
 * trozo ya está en caché (lo normal) no llega a verse y no hay parpadeo; si tarda, aparece con los colores del tema.
 */
export default function Cargando({ retardo = 180 }: { retardo?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setVisible(true), retardo);
    return () => window.clearTimeout(id);
  }, [retardo]);
  if (!visible) return null;
  return (
    <p className="p-8 text-muted" role="status">
      Cargando…
    </p>
  );
}
