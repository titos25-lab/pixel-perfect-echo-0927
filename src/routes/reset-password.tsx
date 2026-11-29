import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova palavra-passe — Ágape" },
      { name: "description", content: "Define uma nova palavra-passe para a tua conta Ágape." },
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
    let recoveryDetected = false;

    const markRecovery = () => {
      recoveryDetected = true;
      sessionStorage.setItem("agape-recovery", "true");
      if (active) setValid(true);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") markRecovery();
      if (event === "SIGNED_OUT") {
        sessionStorage.removeItem("agape-recovery");
        if (active) setValid(false);
      }
      if (event === "SIGNED_IN" && session && sessionStorage.getItem("agape-recovery") === "true") {
        if (active) setValid(true);
      }
    });

    const verifyRecoveryLink = async () => {
      const query = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const linkError = query.get("error_description") || hash.get("error_description");

      if (linkError) {
        if (active) {
          setError(decodeURIComponent(linkError.replace(/\+/g, " ")));
          setChecking(false);
        }
        return;
      }

      // PKCE links carry a ?code= parameter. Exchange it before checking the session.
      const code = query.get("code");
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          if (active) {
            setError("Esta ligação de recuperação expirou ou já foi utilizada. Solicita uma nova ligação.");
            setChecking(false);
          }
          return;
        }
      }

      if (hash.get("type") === "recovery") markRecovery();

      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;

      const recoveryWasStarted =
        recoveryDetected || sessionStorage.getItem("agape-recovery") === "true";
      setValid(Boolean(data.session && recoveryWasStarted && !sessionError));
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
    setError("");

    if (password.length < 8) {
      setError("A palavra-passe deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (updateError) {
      setError(
        updateError.message.includes("session")
          ? "A ligação expirou. Solicita uma nova ligação de recuperação."
          : "Não foi possível alterar a palavra-passe. Tenta novamente.",
      );
      return;
    }

    sessionStorage.removeItem("agape-recovery");
    setDone(true);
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
              <Link to="/auth" search={{ mode: "login" }}>Solicitar outra ligação</Link>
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
