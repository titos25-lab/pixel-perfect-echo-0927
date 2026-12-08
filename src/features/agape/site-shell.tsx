import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Heart, Menu, X, MessageCircle, Compass, Newspaper, UserRound, LogIn, HandHeart, Camera, Bell, Video, Search, Plus, House } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/account/auth-context";
import { supabase } from "@/integrations/supabase/client";

function useUnreadNotifications(userId?: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) { setCount(0); return; }
    let alive = true;
    const refresh = async () => {
      const { count, error } = await (supabase.from("notifications" as any) as any).select("id", { count: "exact", head: true }).eq("recipient_id", userId).eq("is_read", false).neq("kind", "message");
      if (alive && !error) setCount(count ?? 0);
    };
    void refresh();
    const channel = supabase.channel("agape-unread-" + userId + "-" + crypto.randomUUID()).on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: "recipient_id=eq." + userId }, () => { void refresh(); }).subscribe();
    return () => { alive = false; void supabase.removeChannel(channel); };
  }, [userId]);
  return count;
}

function useUnreadMessages(userId?: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) { setCount(0); return; }
    let alive = true;
    const refresh = async () => {
      const { data: conversations, error: conversationsError } = await supabase
        .from("connection_requests").select("id")
        .eq("status", "accepted").or("sender_id.eq." + userId + ",receiver_id.eq." + userId);
      if (conversationsError || !alive) return;
      const ids = (conversations ?? []).map(item => item.id);
      if (!ids.length) { setCount(0); return; }
      const { count: unreadCount, error } = await supabase.from("messages")
        .select("id", { count: "exact", head: true })
        .in("request_id", ids).neq("sender_id", userId).is("read_at", null);
      if (alive && !error) setCount(unreadCount ?? 0);
    };
    void refresh();
    const channel = supabase.channel("agape-unread-messages-" + userId + "-" + crypto.randomUUID())
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => { void refresh(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "connection_requests" }, () => { void refresh(); })
      .subscribe();
    return () => { alive = false; void supabase.removeChannel(channel); };
  }, [userId]);
  return count;
}

export function Logo() {
  return <Link to="/" className="agape-brand" aria-label="Ágape — início"><span className="agape-brand-mark"><Heart size={19} fill="currentColor" /></span><span>ágape</span></Link>;
}

export function Header() {
  const { user } = useAuth();
  const unread = useUnreadNotifications(user?.id);
  const unreadMessages = useUnreadMessages(user?.id);
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: state => state.location.pathname });
  const links = [
    { to: "/feed" as const, label: "Início", icon: House },
    { to: "/descobrir" as const, label: "Descobrir", icon: Compass },
    { to: "/reels" as const, label: "Reels", icon: Video },
    { to: "/oracao" as const, label: "Oração", icon: HandHeart },
  ];
  if (pathname === "/mensagens") return null;
  return <header className="agape-header">
    <div className="agape-header-inner">
      <Logo />
      {user && <nav className="agape-desktop-nav" aria-label="Navegação principal">
        {links.map(item => <Link key={item.to} to={item.to} className="agape-nav-link" activeProps={{ className: "agape-nav-link is-active" }}>{item.label}</Link>)}
      </nav>}
      <div className="agape-header-actions">
        {user ? <>
          <Link to="/descobrir" className="agape-icon-action" aria-label="Pesquisar"><Search size={19} /></Link>
          <Link to="/notificacoes" className="agape-icon-action agape-notification-action" aria-label="Notificações"><Bell size={19} />{unread > 0 && <span>{unread > 9 ? "9+" : unread}</span>}</Link>
          <Link to="/mensagens" className="agape-icon-action agape-notification-action" aria-label={unreadMessages ? "Mensagens, " + unreadMessages + " por ler" : "Mensagens"}><MessageCircle size={19} />{unreadMessages > 0 && <span>{unreadMessages > 9 ? "9+" : unreadMessages}</span>}</Link>
          <Button variant="ghost" size="icon" className="agape-menu-toggle" onClick={() => setOpen(!open)} aria-label="Abrir menu">{open ? <X size={21} /> : <Menu size={21} />}</Button>
        </> : <Button size="sm" asChild><Link to="/auth">Entrar <LogIn size={16} /></Link></Button>}
      </div>
    </div>
    {open && user && <nav className="agape-mobile-menu">
      {[...links, { to: "/mensagens" as const, label: "Mensagens", icon: MessageCircle }, { to: "/notificacoes" as const, label: "Notificações", icon: Bell }, { to: "/conexoes" as const, label: "Conexões", icon: Heart }, { to: "/conta" as const, label: "Perfil", icon: UserRound }].map(item => <Link key={item.to} to={item.to} onClick={() => setOpen(false)}><item.icon size={18} />{item.label}</Link>)}
    </nav>}
  </header>;
}

export function Footer() {
  return <footer className="mt-16 border-t bg-muted/30"><div className="container mx-auto flex flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between"><div><Logo /><p className="mt-2 text-sm text-muted-foreground">Conhecer. Conectar. Construir.</p></div><div className="flex flex-wrap gap-4 text-sm text-muted-foreground"><Link to="/como-funciona">Como funciona</Link><Link to="/jornada">Nossa Jornada</Link><Link to="/principios">Princípios</Link><Link to="/privacidade">Privacidade</Link><Link to="/auth">Criar conta</Link></div><p className="text-xs text-muted-foreground">© 2026 Ágape.</p></div></footer>;
}

export function BottomNavigation() {
  const { user } = useAuth();
  const unreadMessages = useUnreadMessages(user?.id);
  const pathname = useRouterState({ select: state => state.location.pathname });
  if (!user || pathname === "/mensagens") return null;
  const items = [
    { to: "/feed" as const, label: "Início", icon: House },
    { to: "/descobrir" as const, label: "Pessoas", icon: Compass },
    { to: "/reels" as const, label: "Reels", icon: Video },
    { to: "/feed" as const, label: "Publicar", icon: Plus, primary: true },
    { to: "/mensagens" as const, label: "Chat", icon: MessageCircle },
    { to: "/conta" as const, label: "Perfil", icon: UserRound },
  ];
  return <nav aria-label="Navegação principal" className="agape-bottom-nav">
    {items.map(item => {
      const active = pathname === item.to || pathname.startsWith(item.to + "/");
      const Icon = item.icon;
      return <Link key={item.label} to={item.to} {...(item.primary ? {hash: "composer"} : {})} aria-label={item.label} aria-current={active && !item.primary ? "page" : undefined} className={"agape-bottom-item " + (item.primary ? "is-publish" : active ? "is-active" : "")}>
        <span className="agape-bottom-icon relative"><Icon size={item.primary ? 23 : 21} strokeWidth={active ? 2.5 : 1.8} />{item.label === "Chat" && unreadMessages > 0 && <span className="absolute -right-2 -top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[9px] font-bold leading-none text-white">{unreadMessages > 9 ? "9+" : unreadMessages}</span>}</span><span>{item.label}</span>
      </Link>;
    })}
  </nav>;
}
