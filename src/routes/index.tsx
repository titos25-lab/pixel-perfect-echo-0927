import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight, Heart, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    // A temporary Supabase/network failure must not prevent the public landing
    // page from rendering. Authenticated users are redirected when the check works.
    let authenticatedUser = false;
    try {
      const { data, error } = await supabase.auth.getUser();
      authenticatedUser = !error && Boolean(data.user);
    } catch (error) {
      // A transient auth/network failure must not block the public landing page.
      console.error("[Ágape] Não foi possível verificar a sessão:", error);
    }
    if (authenticatedUser) throw redirect({ to: "/feed" });
  },
  head: () => ({
    meta: [
      { title: "Ágape — Relacionamentos cristãos com propósito" },
      { property: "og:title", content: "Ágape — Relacionamentos cristãos com propósito" },
      { property: "og:description", content: "Conhece cristãos solteiros e constrói conexões com fé, respeito e propósito." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: "https://images.unsplash.com/photo-1529636798458-92182e662485?auto=format&fit=crop&w=1000&q=85" },
      { name: "twitter:image", content: "https://images.unsplash.com/photo-1529636798458-92182e662485?auto=format&fit=crop&w=1000&q=85" },
      {
        name: "description",
        content: "Conhece cristãos solteiros e constrói conexões com fé, respeito e propósito.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <main className="min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-br from-amber-50 via-background to-emerald-50">
      <section className="container mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-2 md:py-16">
        <div className="mx-auto max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-2 text-xs font-medium text-emerald-900">
            <Heart size={14} fill="currentColor" /> Fé. Conexão. Propósito.
          </div>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">
            O amor começa com <span className="text-emerald-800">propósito.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground sm:text-lg">
            Conhece cristãos solteiros, partilha os teus valores e deixa novas histórias começarem com respeito e intenção.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button size="lg" asChild>
              <Link to="/auth" search={{ mode: "register" }}>
                Criar conta gratuita <ArrowRight size={18} />
              </Link>
            </Button>
            <Button size="lg" variant="ghost" asChild>
              <Link to="/auth">Entrar</Link>
            </Button>
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck size={15} className="text-emerald-800" /> Comunidade para adultos cristãos solteiros · Todas as denominações
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -inset-5 rounded-[2rem] bg-emerald-200/40 blur-2xl" />
          <img
            className="relative aspect-[4/5] max-h-[560px] w-full rounded-[2rem] object-cover shadow-xl"
            src="https://images.unsplash.com/photo-1529636798458-92182e662485?auto=format&fit=crop&w=1000&q=85"
            alt="Casal a caminhar junto ao pôr do sol"
          />
          <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/60 bg-white/90 p-4 shadow-lg backdrop-blur">
            <p className="text-sm font-semibold text-emerald-950">“Nós amamos porque ele nos amou primeiro.”</p>
            <p className="mt-1 text-xs text-emerald-800">1 João 4:19</p>
          </div>
        </div>
      </section>
    </main>
  );
}
