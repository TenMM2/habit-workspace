import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { mensajeDeError, useAuth } from '../context/AuthContext';
import AuthShell, { AvisoGoogle, Divisor } from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import { backend } from '../backend';

export default function Register() {
  const { user, loading, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [avisoGoogle, setAvisoGoogle] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  async function ejecutar(accion: () => Promise<void>) {
    setError('');
    setAvisoGoogle(false);
    setBusy(true);
    try {
      await accion();
      navigate('/', { replace: true });
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setBusy(false);
    }
  }

  function conGoogle() {
    if (!backend.supportsGoogle) {
      setError('');
      setAvisoGoogle(true);
      return;
    }
    void ejecutar(loginWithGoogle);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAvisoGoogle(false);
    if (name.trim().length < 2) return setError('Escribe tu nombre.');
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    void ejecutar(() => register(name.trim(), email.trim(), password));
  }

  const campo = (id: string, etiqueta: string, valor: string, cambiar: (v: string) => void, tipo: string, auto: string, extra: { maxLength?: number } = {}) => (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {etiqueta}
      </label>
      <input id={id} className="input !h-10" type={tipo} autoComplete={auto} required value={valor} onChange={(e) => cambiar(e.target.value)} {...extra} />
    </div>
  );

  return (
    <AuthShell title="Crea tu cuenta" subtitle="Tu espacio de hábitos, privado y solo tuyo.">
      <GoogleButton disabled={busy} onClick={conGoogle} />
      {avisoGoogle && <AvisoGoogle />}

      <Divisor />

      <form onSubmit={enviar} className="grid gap-2" noValidate>
        {campo('reg-nombre', 'Nombre', name, setName, 'text', 'name', { maxLength: 80 })}
        {campo('reg-correo', 'Correo', email, setEmail, 'email', 'email')}
        {campo('reg-clave', 'Contraseña (mín. 8 caracteres)', password, setPassword, 'password', 'new-password')}
        {campo('reg-repite', 'Repite la contraseña', confirm, setConfirm, 'password', 'new-password')}

        <div className="min-h-4 text-xs text-red-500" role="alert" aria-live="polite">
          {error}
        </div>

        <button className="btn btn-primary !h-10 w-full" type="submit" disabled={busy || !email || !password}>
          {busy ? 'Creando…' : 'Crear cuenta'}
        </button>
      </form>

      <p className="mt-3 text-center text-sm text-muted">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-medium text-accent hover:underline">
          Inicia sesión
        </Link>
      </p>
    </AuthShell>
  );
}
