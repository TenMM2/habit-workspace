import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { mensajeDeError, useAuth } from '../context/AuthContext';
import AuthShell, { AvisoGoogle, Divisor } from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import { backend, modoLocal } from '../backend';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../backend/local/seed';

export default function Login() {
  const { user, loading, login, loginWithGoogle, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destino = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [avisoGoogle, setAvisoGoogle] = useState(false); // sin Firebase, una línea explica por qué Google aún no está disponible

  if (!loading && user) return <Navigate to={destino} replace />;

  async function ejecutar(accion: () => Promise<void>, alTerminar?: () => void) {
    setError('');
    setInfo('');
    setAvisoGoogle(false);
    setBusy(true);
    try {
      await accion();
      alTerminar?.();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setBusy(false);
    }
  }

  function conGoogle() {
    if (!backend.supportsGoogle) {
      setError('');
      setInfo('');
      setAvisoGoogle(true);
      return;
    }
    void ejecutar(loginWithGoogle, () => navigate(destino, { replace: true }));
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    void ejecutar(() => login(email.trim(), password), () => navigate(destino, { replace: true }));
  }

  function olvido() {
    if (!email.trim()) {
      setError('Escribe tu correo y vuelve a pulsar «¿Olvidaste la contraseña?».');
      return;
    }
    void ejecutar(
      () => resetPassword(email.trim()),
      () => setInfo('Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña.')
    );
  }

  return (
    <AuthShell title="Bienvenido de nuevo" subtitle="Entra para seguir con tus hábitos.">
      <GoogleButton disabled={busy} onClick={conGoogle} />
      {avisoGoogle && <AvisoGoogle />}

      <Divisor />

      <form onSubmit={enviar} className="grid gap-3" noValidate>
        <div className="grid gap-1.5">
          <label htmlFor="login-correo" className="text-xs font-medium text-muted">
            Correo
          </label>
          <input id="login-correo" className="input !h-10" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-clave" className="text-xs font-medium text-muted">
              Contraseña
            </label>
            <button type="button" className="text-xs text-accent hover:underline" onClick={olvido} disabled={busy}>
              ¿Olvidaste la contraseña?
            </button>
          </div>
          <input id="login-clave" className="input !h-10" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        <div className="min-h-4 text-xs" role="alert" aria-live="polite">
          {error && <span className="text-red-500">{error}</span>}
          {info && <span className="text-muted">{info}</span>}
        </div>

        <button className="btn btn-primary !h-10 w-full" type="submit" disabled={busy || !email || !password}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <p className="mt-3 text-center text-sm text-muted">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className="font-medium text-accent hover:underline">
          Regístrate
        </Link>
      </p>

      {modoLocal && (
        <button
          type="button"
          className="mt-3 w-full rounded-md py-2 text-center text-sm text-muted transition-colors hover:bg-hover hover:text-fg disabled:opacity-50"
          disabled={busy}
          onClick={() => void ejecutar(() => login(DEMO_EMAIL, DEMO_PASSWORD), () => navigate(destino, { replace: true }))}
        >
          Probar demo interactiva sin cuenta
        </button>
      )}
    </AuthShell>
  );
}
