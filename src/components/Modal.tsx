import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

const FOCALIZABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({ title, onClose, children, wide = false }: Props) {
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [onClose]);

  // Teclado: al abrir, el foco entra en el modal (en su primer control útil, no en «Cerrar») y al cerrar vuelve a donde estaba
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const visibles = () => Array.from(caja.current?.querySelectorAll<HTMLElement>(FOCALIZABLE) ?? []).filter((el) => el.offsetParent !== null);
    const lista = visibles();
    (lista.find((el) => el.getAttribute('aria-label') !== 'Cerrar') ?? lista[0] ?? caja.current)?.focus();
    return () => previo?.focus?.();
  }, []);

  // El Tab no se escapa del modal: del último control pasa al primero y viceversa
  function atraparTab(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return;
    const lista = Array.from(caja.current?.querySelectorAll<HTMLElement>(FOCALIZABLE) ?? []).filter((el) => el.offsetParent !== null);
    if (lista.length === 0) return;
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={onClose}>
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={atraparTab}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line bg-app p-5 shadow-2xl outline-none ${wide ? 'max-w-2xl' : 'max-w-md'}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="rounded-md p-1 text-muted hover:bg-hover" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
