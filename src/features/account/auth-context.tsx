import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { recoverySessionKey } from './auth-flow';

const AuthContext = createContext<{ user: User | null; loading: boolean }>({
  user: null,
  loading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!active) return;
        if (error) {
          console.error("[Ágape] Falha ao validar sessão:", error.message);
          setUser(null);
        } else {
          setUser(data.user);
        }
      } catch (error) {
        // Do not leave the whole app stuck on the auth loading screen when offline.
        if (active) {
          console.error("[Ágape] Serviço de autenticação indisponível:", error);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    let unsubscribe: (() => void) | undefined;

    try {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (
          ![
            "INITIAL_SESSION",
            "SIGNED_IN",
            "SIGNED_OUT",
            "USER_UPDATED",
            "PASSWORD_RECOVERY",
            "TOKEN_REFRESHED",
          ].includes(event)
        ) {
          return;
        }

        if (event === "SIGNED_OUT") {
          sessionStorage.removeItem(recoverySessionKey);
          setUser(null);
          queryClient.clear();
        } else {
          // Capture recovery before the SDK removes the URL tokens and the page mounts.
          if (event === 'PASSWORD_RECOVERY' && session) {
            sessionStorage.setItem(recoverySessionKey, session.user.id);
          }
          // Supabase recommends deferring other Supabase calls outside this callback.
          setTimeout(() => {
            if (active) {
              void refresh().then(() => {
                if (!active) return;
                if (event === 'PASSWORD_RECOVERY') {
                  if (window.location.pathname !== '/reset-password') {
                    void router.navigate({ to: '/reset-password', replace: true });
                  }
                } else if (event !== 'INITIAL_SESSION' && event !== 'TOKEN_REFRESHED') {
                  void router.invalidate();
                }
              });
              void queryClient.invalidateQueries();
            }
          }, 0);
        }
        if (event === 'SIGNED_OUT') void router.invalidate();
      });
      unsubscribe = () => subscription.unsubscribe();
    } catch (error) {
      // A missing or invalid Supabase configuration must not crash the public app shell.
      console.error("[Ágape] Autenticação não configurada:", error);
      setUser(null);
      setLoading(false);
    }

    void refresh();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [router, queryClient]);

  return <AuthContext.Provider value={{ user, loading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
