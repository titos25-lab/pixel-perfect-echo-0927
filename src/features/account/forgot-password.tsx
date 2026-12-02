import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { authErrorMessage, recoveryRedirect } from './auth-flow';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: recoveryRedirect(window.location.origin),
      });
      if (sendError) throw sendError;
      setSent(true);
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-page"><div className="auth-panel">
    <Mail className="mb-4 text-positive" size={32} />
    <h1>Recuperar palavra-passe</h1>
    {sent ? <div className="form-success" role="status">Se existir uma conta com <strong className="break-words">{email}</strong>, receberás uma ligação para definir uma nova palavra-passe. Verifica também o spam.</div> : <>
      <p>Indica o email da tua conta Ágape.</p>
      <form className="form-stack" onSubmit={submit}>
        <label className="field">Email<Input required type="email" autoComplete="email" value={email} disabled={busy} onChange={event => setEmail(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? 'A enviar…' : 'Enviar ligação de recuperação'}</Button>
      </form>
    </>}
    <Button asChild variant="link" className="mt-5"><Link to="/auth" search={{ mode: 'login' }}>Voltar para entrar</Link></Button>
  </div></section>;
}