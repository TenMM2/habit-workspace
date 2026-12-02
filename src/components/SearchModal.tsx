import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, GraduationCap, Home, MoonStar, Plus, Search, Settings, Sparkles } from 'lucide-react';
import { useData } from '../context/DataContext';
import { buscarEnPaleta, type AccionId, type ItemPaleta } from '../lib/paleta';

interface Props {
  onClose: () => void;
  /** Lo que hace cada acción rápida; la paleta se cierra antes de ejecutarla. */
  acciones: Record<AccionId, () => void>;
}

const ICONO_ACCION: Record<AccionId, JSX.Element> = {
  'nueva-pagina': <Plus size={16} />,
  tema: <MoonStar size={16} />,
  asistente: <Sparkles size={16} />,
  tutorial: <GraduationCap size={16} />,
  ajustes: <Settings size={16} />,
};

const ETIQUETA_TIPO: Record<ItemPaleta['tipo'], string> = { inicio: 'Sección', calendario: 'Sección', pagina: 'Página', habito: 'Hábito', accion: 'Acción' };

function icono(r: ItemPaleta): JSX.Element {
  if (r.tipo === 'inicio') return <Home size={16} />;
  if (r.tipo === 'calendario') return <CalendarDays size={16} />;
  if (r.tipo === 'accion' && r.accion) return ICONO_ACCION[r.accion];
  return <span className="text-sm">{r.emoji}</span>;
}

/** Paleta de comandos (Ctrl+K): salta a una página o sección, encuentra hábitos y ejecuta acciones rápidas con el teclado. */
export default function SearchModal({ onClose, acciones }: Props) {
  const { pages } = useData();
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const resultados = useMemo(() => buscarEnPaleta(texto, pages), [pages, texto]);
  const buscando = texto.trim() !== ''; // al buscar, los resultados se mezclan por relevancia y cada uno indica de qué tipo es

  function ir(r: ItemPaleta | undefined) {
    if (!r) return;
    onClose();
    if (r.ruta) navigate(r.ruta);
    else if (r.accion) acciones[r.accion]();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-start bg-black/50 p-4 pt-[15vh]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-line bg-app shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={16} className="text-muted" />
          <input
            ref={inputRef}
            className="w-full bg-transparent py-3 text-sm outline-none"
            placeholder="Buscar páginas, hábitos o acciones…"
            aria-label="Buscar páginas"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setActivo(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActivo((a) => Math.min(a + 1, resultados.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActivo((a) => Math.max(a - 1, 0));
              }
              if (e.key === 'Enter') ir(resultados[activo]);
            }}
          />
        </div>
        <ul className="max-h-80 overflow-y-auto p-1">
          {resultados.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Sin resultados</li>}
          {resultados.map((r, i) => (
            <Fragment key={r.clave}>
              {!buscando && (i === 0 || resultados[i - 1].grupo !== r.grupo) && (
                <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted">
                  {r.grupo}
                </li>
              )}
              <li>
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm ${i === activo ? 'bg-hover' : ''}`}
                  onMouseEnter={() => setActivo(i)}
                  onClick={() => ir(r)}
                >
                  {icono(r)} <span className="truncate">{r.etiqueta}</span>
                  {buscando && <span className="ml-auto shrink-0 text-xs text-muted">{ETIQUETA_TIPO[r.tipo]}</span>}
                </button>
              </li>
            </Fragment>
          ))}
        </ul>
      </div>
    </div>
  );
}
