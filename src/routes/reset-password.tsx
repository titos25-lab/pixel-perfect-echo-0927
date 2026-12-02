import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { authErrorMessage, newPasswordError, recoverySessionKey } from '@/features/account/auth-flow';
import { validateRecovery } from '@/features/account/recovery-flow';

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Nova palavra-passe — Ágape" },
      { name: "description", content: "Define uma nova palavra-passe para a tua conta Ágape." },
      { property: 'og:title', content: 'Nova palavra-passe — Ágape' },
      { property: 'og:description', content: 'Recupera o acesso à tua conta Ágape com segurança.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [valid, setValid] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        sessionStorage.setItem(recoverySessionKey, session.user.id);
      }
      if (event === "SIGNED_OUT") {
        sessionStorage.removeItem(recoverySessionKey);
        if (active) setValid(false);
      }
    });

    const verifyRecoveryLink = async () => {
      const query = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const isValid = await validateRecovery(supabase.auth, query, hash, () => sessionStorage.getItem(recoverySessionKey));
      if (!active) return;
      setValid(isValid);
      if (isValid) {
        // Remove single-use link credentials only after the session is validated.
        window.history.replaceState(window.history.state, '', '/reset-password');
      } else {
        sessionStorage.removeItem(recoverySessionKey);
        setError('Esta ligação de recuperação expirou ou já foi utilizada. Solicita uma nova ligação.');
      }
      setChecking(false);
    };

    void verifyRecoveryLink().catch(() => {
      if (active) {
        setError("Não foi possível validar a ligação. Solicita uma nova ligação de recuperação.");
        setChecking(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !valid) return;
    setError("");
    const issue = newPasswordError(password, confirm);
    if (issue) {
      setError(issue);
      return;
    }

    setBusy(true);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user || sessionStorage.getItem(recoverySessionKey) !== data.user.id) {
        setValid(false);
        throw new Error('A ligação expirou. Solicita uma nova ligação de recuperação.');
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      sessionStorage.removeItem(recoverySessionKey);
      setDone(true);
      await supabase.auth.signOut({ scope: 'local' });
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <h1>Nova palavra-passe</h1>
        <p>Cria uma nova palavra-passe para voltares à tua conta Ágape.</p>

        {checking ? (
          <p role="status">A validar a ligação de recuperação…</p>
        ) : done ? (
          <>
            <div className="form-success" role="status">
              Palavra-passe alterada com sucesso. Já podes entrar na tua conta.
            </div>
            <Button asChild className="mt-5">
              <Link to="/auth" search={{ mode: "login" }}>Voltar para entrar</Link>
            </Button>
          </>
        ) : !valid ? (
          <>
            <div className="form-error" role="alert">
              {error || "Esta ligação não é válida ou expirou. Solicita uma nova ligação."}
            </div>
            <Button asChild variant="link" className="mt-4">
              <Link to="/auth" search={{ mode: "recovery" }}>Solicitar outra ligação</Link>
            </Button>
          </>
        ) : (
          <form onSubmit={submit} className="form-stack">
            <label className="field">
              Nova palavra-passe
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="field">
              Confirmar palavra-passe
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <Button type="submit" variant="positive" disabled={busy}>
              {busy ? "A guardar…" : "Guardar palavra-passe"}
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
