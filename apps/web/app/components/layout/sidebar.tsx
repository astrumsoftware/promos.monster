import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Activity,
  ChevronLeft,
  Crosshair,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Plug,
  Radio,
  Send,
  Share2,
  Store,
  Sun,
  Tag,
  Ticket,
  TrendingUp,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { AvatarLogo } from "~/components/ui/avatar-logo";
import { applyTheme, useTheme } from "./theme";

export interface HealthStatus {
  telegram: boolean;
  social: boolean;
  sources: boolean;
  vitrine: boolean;
}

interface SidebarProps {
  pendingOffers: number;
  health: HealthStatus;
  testMode: boolean;
  hasRealTag?: boolean;
  operationName?: string;
  monitorsHit?: number;
  brandHandle?: string;
  logoUrl?: string;
  adminEmail?: string;
  onSignOut?: () => void;
}

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("promos-monster:sidebar");
      const isCollapsed = saved === "collapsed";
      document.documentElement.dataset.sidebar = isCollapsed ? "collapsed" : "expanded";
      setCollapsed(isCollapsed);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      document.documentElement.dataset.sidebar = next ? "collapsed" : "expanded";
      try {
        localStorage.setItem("promos-monster:sidebar", next ? "collapsed" : "expanded");
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  }, []);

  return [collapsed, toggle] as const;
}

function ThemeToggleButton() {
  const theme = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={() => applyTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
      title={isDark ? "Tema claro" : "Tema escuro"}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink-2 transition hover:bg-subtle hover:text-ink"
    >
      {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconFg: string;
  count?: number;
  external?: boolean;
}

function SidebarNavItem({
  item,
  mini,
  active,
}: {
  item: NavItem;
  mini: boolean;
  active: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      to={item.href}
      target={item.external ? "_blank" : undefined}
      rel={item.external ? "noreferrer" : undefined}
      title={mini ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-h-[40px] flex-1 items-center gap-2.5 rounded-[12px] px-2 py-1.5 text-[13.5px] transition ${
        mini ? "justify-center px-0" : ""
      } ${
        active
          ? "bg-surface font-bold text-ink shadow-[var(--shadow-sm)]"
          : "font-medium text-ink-2 hover:bg-subtle/70 hover:text-ink"
      }`}
    >
      {active && !mini && (
        <span aria-hidden className="absolute left-0 top-1/2 h-5 w-[3.5px] -translate-y-1/2 rounded-r-full bg-brand" />
      )}
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] transition group-hover:scale-105"
        style={{ backgroundColor: item.iconBg, color: item.iconFg }}
      >
        <Icon className="h-[15px] w-[15px]" />
      </span>

      {!mini && <span className="flex-1 truncate">{item.label}</span>}

      {!mini && item.count !== undefined && item.count > 0 && (
        <span className="num grid min-w-[20px] place-items-center rounded-full bg-subtle px-1.5 py-0.5 text-[11px] font-bold leading-none text-ink-2">
          {item.count}
        </span>
      )}
    </Link>
  );
}

export function Sidebar({
  pendingOffers,
  health,
  testMode,
  hasRealTag = true,
  operationName = "Promos Monster",
  monitorsHit = 0,
  brandHandle = "@promosmonster",
  logoUrl = "",
  adminEmail,
  onSignOut,
}: SidebarProps) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useCollapsed();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const navGroups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: "Operação",
      items: [
        {
          href: "/admin",
          label: "Visão geral",
          icon: LayoutDashboard,
          iconBg: "var(--sec-home-bg)",
          iconFg: "var(--sec-home-fg)",
        },
        {
          href: "/admin/sources",
          label: "Fontes & Espelho",
          icon: Radio,
          iconBg: "var(--sec-sources-bg)",
          iconFg: "var(--sec-sources-fg)",
        },
        {
          href: "/admin/offers",
          label: "Ofertas",
          icon: Tag,
          iconBg: "var(--sec-offers-bg)",
          iconFg: "var(--sec-offers-fg)",
          count: pendingOffers,
        },
        {
          href: "/admin/queue",
          label: "Esteira & Fila",
          icon: Activity,
          iconBg: "var(--sec-queue-bg)",
          iconFg: "var(--sec-queue-fg)",
        },
      ],
    },
    {
      title: "Grupos & Radar",
      items: [
        {
          href: "/admin/social",
          label: "Outras Redes",
          icon: Share2,
          iconBg: "var(--sec-social-bg)",
          iconFg: "var(--sec-social-fg)",
        },
        {
          href: "/admin/tracking",
          label: "Rastreamento",
          icon: TrendingUp,
          iconBg: "var(--sec-tracking-bg)",
          iconFg: "var(--sec-tracking-fg)",
        },
        {
          href: "/admin/landing-pages",
          label: "Páginas Telegram",
          icon: LayoutTemplate,
          iconBg: "var(--sec-groups-bg)",
          iconFg: "var(--sec-groups-fg)",
        },
        {
          href: "/admin/coupons",
          label: "Radar de Cupons",
          icon: Ticket,
          iconBg: "var(--sec-coupons-bg)",
          iconFg: "var(--sec-coupons-fg)",
        },
        {
          href: "/admin/crm",
          label: "Pedidos VIP",
          icon: Users,
          iconBg: "var(--sec-vip-bg)",
          iconFg: "var(--sec-vip-fg)",
        },
        {
          href: "/admin/monitor",
          label: "Monitor de Preço",
          icon: Crosshair,
          iconBg: "var(--sec-monitor-bg)",
          iconFg: "var(--sec-monitor-fg)",
          count: monitorsHit,
        },
      ],
    },
    {
      title: "Ajustes",
      items: [
        {
          href: "/admin/connections",
          label: "Conexões",
          icon: Plug,
          iconBg: "var(--sec-settings-bg)",
          iconFg: "var(--sec-settings-fg)",
        },
        {
          href: "/admin/brands",
          label: "Contas de Afiliado",
          icon: Layers,
          iconBg: "var(--sec-settings-bg)",
          iconFg: "var(--sec-settings-fg)",
        },
        {
          href: "/",
          label: "Vitrine Pública",
          icon: Store,
          iconBg: "var(--sec-settings-bg)",
          iconFg: "var(--sec-settings-fg)",
          external: true,
        },
        {
          href: "/admin/account",
          label: "Conta",
          icon: UserCog,
          iconBg: "var(--sec-settings-bg)",
          iconFg: "var(--sec-settings-fg)",
        },
      ],
    },
  ];

  const isRouteActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  const hasConnectedChannel = health.telegram || health.social;
  const pendingAlerts = (hasRealTag ? 0 : 1) + (hasConnectedChannel ? 0 : 1);
  const pendingHref = !hasRealTag ? "/admin/brands" : "/admin/connections";

  const miniChannels = [
    { id: "tg", title: "Telegram", ok: health.telegram, icon: Send, bg: "#dbeafe", fg: "#1d4ed8" },
    { id: "rd", title: "Redes (Buffer)", ok: health.social, icon: Share2, bg: "#ffe4e6", fg: "#be123c" },
    { id: "ft", title: "Fontes", ok: health.sources, icon: Radio, bg: "#ffedd5", fg: "#c2410c" },
    { id: "vt", title: "Vitrine", ok: health.vitrine, icon: Store, bg: "#f3e8ff", fg: "#7e22ce" },
  ];

  const renderContent = (mini: boolean) => (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-surface/92 backdrop-blur-md"
      />

      <div
        className={`flex h-[70px] shrink-0 items-center ${
          mini ? "justify-center px-0" : "justify-between px-4"
        }`}
      >
        <Link to="/admin" className="flex min-w-0 items-center gap-2.5">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt="Logo"
              className="h-9 w-9 shrink-0 rounded-[11px] object-cover"
            />
          ) : (
            <AvatarLogo size={36} className="shrink-0" />
          )}
          {!mini && (
            <span className="min-w-0">
              <span className="display block truncate text-[18px] font-extrabold leading-none tracking-[-0.03em] text-ink">
                promos.monster
              </span>
              <span className="mt-1 block truncate text-[11px] font-medium text-ink-3">
                ofertas no automático
              </span>
            </span>
          )}
        </Link>
      </div>

      {!mini && (
        <div className="mx-3 mb-4 rounded-[15px] bg-canvas/85 p-3 shadow-[0_1px_2px_rgba(24,22,20,0.04)]">
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-bold leading-tight text-ink">
              {operationName || "Promos Monster"}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] text-ink-3">
              {brandHandle || "Sua operação"}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
            <div className="flex items-center gap-1">
              {miniChannels.map((c) => {
                const Icon = c.icon;
                return (
                  <span
                    key={c.id}
                    title={`${c.title}: ${c.ok ? "ativo" : "inativo"}`}
                    className="grid h-6 w-6 place-items-center rounded-[7px]"
                    style={
                      c.ok
                        ? { backgroundColor: c.bg, color: c.fg }
                        : { backgroundColor: "var(--bg-subtle)", color: "var(--ink-3)", opacity: 0.55 }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                );
              })}
            </div>

            {pendingAlerts > 0 ? (
              <Link
                to={pendingHref}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand hover:underline"
              >
                <span className="h-2 w-2 rounded-full bg-brand" />
                <span>{pendingAlerts === 1 ? "1 pendência" : `${pendingAlerts} pendências`}</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-2">
                <span className={`h-2 w-2 rounded-full ${testMode ? "bg-warn" : "bg-ok"}`} />
                <span>{testMode ? "Simulação" : "Produção"}</span>
              </span>
            )}
          </div>
        </div>
      )}

      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-1" aria-label="Menu principal">
        {navGroups.map((group) => (
          <div key={group.title}>
            {!mini && (
              <p className="mb-1.5 px-2 text-[10.5px] font-bold uppercase tracking-[0.09em] text-ink-3">
                {group.title}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <SidebarNavItem
                  key={item.href}
                  item={item}
                  mini={mini}
                  active={!item.external && isRouteActive(item.href)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={`border-t border-line px-3 py-3 ${
          mini ? "flex justify-center px-2" : "flex items-center justify-between gap-2"
        }`}
      >
        {mini ? (
          onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Sair"
              aria-label="Sair"
              className="grid h-9 w-9 place-items-center rounded-[10px] text-ink-3 transition hover:bg-subtle hover:text-ink"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : null
        ) : (
          <>
            <span className="min-w-0 truncate text-[11px] font-medium text-ink-3" title={adminEmail}>
              {adminEmail || "Cloudflare + Convex"}
            </span>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-2 transition hover:bg-subtle hover:text-ink"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sair</span>
              </button>
            )}
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      <aside
        className="admin-sidebar fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line lg:flex"
        style={{ width: "var(--sidebar-width)" }}
        aria-label="Menu lateral"
      >
        <div className={`relative isolate flex min-h-0 flex-1 flex-col ${collapsed ? "" : "overflow-hidden"}`}>
          {renderContent(collapsed)}
        </div>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Abrir o menu" : "Recolher o menu"}
          title={`${collapsed ? "Abrir" : "Recolher"} o menu (Ctrl+B)`}
          className="absolute -right-[13px] top-1/2 z-10 grid h-[26px] w-[26px] -translate-y-1/2 place-items-center rounded-full border border-line-strong bg-surface text-ink-2 shadow-[var(--shadow-lg)] transition hover:scale-110 hover:bg-ink hover:text-canvas"
        >
          <ChevronLeft
            className={`h-3.5 w-3.5 transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`}
            strokeWidth={2.5}
          />
        </button>
      </aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <Link to="/admin" className="flex items-center gap-2.5">
          <AvatarLogo size={30} />
          <span className="display text-[17px] font-extrabold tracking-[-0.03em] text-ink">
            promos.monster
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <ThemeToggleButton />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-subtle px-3 text-xs font-semibold text-ink"
          >
            <MenuIcon className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/35"
          />
          <aside className="relative isolate flex h-full w-[min(86vw,300px)] flex-col overflow-hidden border-r border-line bg-surface shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar"
              className="absolute right-3 top-4 z-20 grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface text-ink-2"
            >
              <X className="h-4 w-4" />
            </button>
            {renderContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
