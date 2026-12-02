import Modal from './Modal';
import { BANNER_PRESETS } from '../lib/banners';
import { PLANTILLAS, type Plantilla, type PlantillaId } from '../lib/plantillas';

interface Props {
  onElegir: (id: PlantillaId) => void;
  onClose: () => void;
  /** Mientras se crea una página no se puede elegir otra (evita duplicados con clics rápidos). */
  ocupado: boolean;
  bannerPorDefecto: string | null;
}

function Franja({ p, bannerPorDefecto }: { p: Plantilla; bannerPorDefecto: string | null }) {
  const m = bannerPorDefecto ? /^preset:(\d+)$/.exec(bannerPorDefecto) : null;
  const indice = p.banner ?? (m ? Number(m[1]) : 0);
  return <div className="h-12 w-full" style={{ background: BANNER_PRESETS[indice] ?? BANNER_PRESETS[0] }} aria-hidden="true" />;
}

/** Selector de plantillas al crear una página: una opción y un clic. */
export default function PlantillasModal({ onElegir, onClose, ocupado, bannerPorDefecto }: Props) {
  return (
    <Modal title="Nueva página" onClose={onClose} wide>
      <p className="-mt-2 mb-4 text-sm text-muted">Elige cómo empezar. Todo se puede editar después.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {PLANTILLAS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={ocupado}
            onClick={() => onElegir(p.id)}
            aria-label={`Usar plantilla ${p.nombre}`}
            className="group flex flex-col overflow-hidden rounded-xl border border-line text-left transition-colors hover:border-accent hover:bg-hover focus-visible:border-accent disabled:cursor-wait disabled:opacity-60"
          >
            <Franja p={p} bannerPorDefecto={bannerPorDefecto} />
            <div className="flex flex-1 flex-col gap-2 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xl" aria-hidden="true">
                  {p.icon}
                </span>
                <span className="font-semibold">{p.nombre}</span>
              </div>
              <p className="text-sm text-muted">{p.descripcion}</p>
              <p className="mt-auto flex flex-wrap gap-1 pt-1" aria-hidden="true">
                {p.habits.map((h) => (
                  <span key={h.name} className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                    {h.emoji} {h.name}
                  </span>
                ))}
              </p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
