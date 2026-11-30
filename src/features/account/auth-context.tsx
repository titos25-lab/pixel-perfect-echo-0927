import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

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
      } = supabase.auth.onAuthStateChange((event) => {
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
          setUser(null);
          queryClient.clear();
        } else {
          // Supabase recommends deferring other Supabase calls outside this callback.
          setTimeout(() => {
            if (active) {
              void refresh();
              void queryClient.invalidateQueries();
            }
          }, 0);
        }
        void router.invalidate();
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
