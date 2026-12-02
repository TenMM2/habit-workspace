import { useEffect, useRef, useState } from 'react';
import { dayNumber, weekdayShort } from '../lib/dates';
import type { PuntoTendencia } from '../lib/stats';

interface Props {
  puntos: PuntoTendencia[];
  hoy: string;
}

const ALTO = 168;
const MARGEN = { arriba: 14, abajo: 34, izq: 30, der: 6 };

/** Ancho real del contenedor: el SVG se dibuja a ese ancho, así el texto no se escala y nunca desborda. */
function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAncho(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(([e]) => setAncho(Math.floor(e.contentRect.width)));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, ancho] as const;
}

/** Gráfico de barras SVG del cumplimiento diario (sin librerías); los colores salen de las variables del tema. */
export default function TendenciaSemanal({ puntos, hoy }: Props) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const hayHabitos = puntos.some((p) => p.total > 0);
  const media = puntos.length ? Math.round(puntos.reduce((s, p) => s + p.pct, 0) / puntos.length) : 0;

  const w = Math.max(ancho, 0);
  const areaW = Math.max(w - MARGEN.izq - MARGEN.der, 0);
  const areaH = ALTO - MARGEN.arriba - MARGEN.abajo;
  const paso = puntos.length ? areaW / puntos.length : 0;
  const barra = Math.max(Math.min(paso * 0.62, 28), 3);
  const cadaCuantos = paso >= 30 ? 1 : 2; // en pantallas estrechas se rotula un día de cada dos
  const y = (pct: number) => MARGEN.arriba + areaH - (areaH * pct) / 100;

  return (
    <section className="mb-8 rounded-lg border border-line p-4" aria-label="Tendencia de los últimos 14 días" data-tour="tendencia">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Últimos {puntos.length} días</h2>
        {hayHabitos && (
          <span className="text-sm text-muted">
            Media diaria: <strong className="text-fg">{media}%</strong>
          </span>
        )}
      </div>

      <div ref={ref} className="w-full overflow-hidden">
        {!hayHabitos ? (
          <p className="py-8 text-center text-sm text-muted">Crea una página con hábitos para ver aquí tu tendencia.</p>
        ) : (
          w > 0 && (
            <svg
              width={w}
              height={ALTO}
              viewBox={`0 0 ${w} ${ALTO}`}
              role="img"
              aria-label={`Cumplimiento diario de los últimos ${puntos.length} días; media ${media}%`}
              className="block"
              data-testid="grafico-tendencia"
            >
              {[0, 50, 100].map((v) => (
                <g key={v}>
                  <line x1={MARGEN.izq} x2={w - MARGEN.der} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray={v === 0 ? undefined : '3 4'} />
                  <text x={MARGEN.izq - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">
                    {v}%
                  </text>
                </g>
              ))}

              {puntos.map((p, i) => {
                const x = MARGEN.izq + paso * i + (paso - barra) / 2;
                const alto = (areaH * p.pct) / 100;
                const esHoy = p.fecha === hoy;
                return (
                  <g key={p.fecha} data-fecha={p.fecha} data-pct={p.pct}>
                    <title>{`${p.fecha}: ${p.pct}% (${p.hechos} de ${p.total})`}</title>
                    {/* Pista tenue para que los días sin nada también se vean */}
                    <rect x={x} y={y(100)} width={barra} height={areaH} rx={3} fill="var(--bg-hover)" opacity={0.55} />
                    {p.pct > 0 && <rect x={x} y={MARGEN.arriba + areaH - alto} width={barra} height={alto} rx={3} fill="var(--accent)" opacity={esHoy ? 1 : 0.75} />}
                    {(i % cadaCuantos === (puntos.length - 1) % cadaCuantos) && (
                      <>
                        <text x={x + barra / 2} y={ALTO - 18} textAnchor="middle" fontSize="10" fill={esHoy ? 'var(--fg)' : 'var(--muted)'} fontWeight={esHoy ? 600 : 400}>
                          {weekdayShort(p.fecha).slice(0, 1).toUpperCase()}
                        </text>
                        <text x={x + barra / 2} y={ALTO - 5} textAnchor="middle" fontSize="10" fill={esHoy ? 'var(--fg)' : 'var(--muted)'} fontWeight={esHoy ? 600 : 400}>
                          {dayNumber(p.fecha)}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
            </svg>
          )
        )}
      </div>
    </section>
  );
}
