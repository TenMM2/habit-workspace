import type { ReactNode } from 'react';
import { CheckSquare } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
}

/** Contenedor común de /login y /registro: una tarjeta compacta y centrada, sin textos técnicos. */
export default function AuthShell({ title, subtitle, children }: Props) {
  return (
    <div
      className="relative grid min-h-screen place-items-center px-4 py-6"
      // Un halo suave del color de acento por detrás de la tarjeta; usa las variables del tema, así vale en claro y oscuro
      style={{ backgroundImage: 'radial-gradient(60rem 28rem at 50% -8%, color-mix(in srgb, var(--accent) 12%, transparent), transparent)' }}
    >
      <ThemeToggle className="absolute right-4 top-4" />
      <main className="w-full max-w-[380px] rounded-2xl border border-line bg-side p-5 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)] sm:p-6">
        <header className="mb-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white" aria-hidden="true">
              <CheckSquare size={18} />
            </span>
            <span className="text-sm font-semibold tracking-tight">Habit Workspace</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
        </header>
        {children}
      </main>
    </div>
  );
}

/** Línea con una «o» en el centro que separa el acceso con Google del formulario. */
export function Divisor() {
  return (
    <div className="my-3 flex items-center gap-3 text-xs text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />o<span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Aviso de una línea para «Continuar con Google» cuando Firebase no está conectado. */
export function AvisoGoogle() {
  return (
    <p role="status" data-testid="aviso-google" className="mt-2 rounded-md bg-hover px-3 py-1.5 text-center text-xs text-muted">
      Acceso con Google disponible al conectar Firebase
    </p>
  );
}
