import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Calendar, Inbox, Plug, Share2, Workflow } from "lucide-react";
import { ThemePill } from "./theme";

const SCREEN_TITLES: Array<[string, string]> = [
  ["/admin", "Visão geral"],
  ["/admin/sources", "Fontes & Espelho"],
  ["/admin/offers", "Ofertas"],
  ["/admin/queue", "Esteira & Fila"],
  ["/admin/social", "Outras Redes"],
  ["/admin/tracking", "Rastreamento"],
  ["/admin/landing-pages", "Páginas Telegram"],
  ["/admin/coupons", "Radar de Cupons"],
  ["/admin/crm", "Pedidos VIP"],
  ["/admin/monitor", "Monitor de Preço"],
  ["/admin/connections", "Conexões"],
  ["/admin/brands", "Contas de Afiliado"],
  ["/admin/account", "Conta"],
];

function getScreenTitle(pathname: string) {
  return (
    SCREEN_TITLES.filter(([href]) =>
      href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`)
    ).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? "Painel"
  );
}

export function TopBar({ pendingOffers = 0 }: { pendingOffers?: number }) {
  const { pathname } = useLocation();
  const [todayLabel, setTodayLabel] = useState("");

  useEffect(() => {
    setTodayLabel(
      new Date()
        .toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })
        .replace(/\./g, "")
        .replace(/^./, (c) => c.toUpperCase())
    );
  }, []);

  const roundButton =
    "relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2 transition-colors hover:bg-subtle hover:text-ink";
  const activeClass = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) ? " text-ink ring-1 ring-ink/25" : "";

  return (
    <div className="mb-7 grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="font-display truncate text-[20px] font-extrabold leading-[1.15] tracking-[-0.035em] text-ink sm:text-[24px] xl:text-[28px]">
          {getScreenTitle(pathname)}
        </h1>
        <span className="hidden h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-[12px] font-semibold tabular-nums text-ink-2 xl:inline-flex">
          <Calendar className="h-3.5 w-3.5" />
          {todayLabel || " "}
        </span>
      </div>

      <ThemePill className="hidden shrink-0 justify-self-center sm:inline-flex" />

      <nav aria-label="Atalhos" className="flex min-w-0 items-center justify-end gap-2">
        <Link
          to="/admin/offers"
          className={roundButton + activeClass("/admin/offers")}
          title="Ofertas para revisar"
          aria-label={`Ofertas${pendingOffers ? `, ${pendingOffers} para revisar` : ""}`}
        >
          <Inbox className="h-4 w-4" />
          {pendingOffers > 0 && (
            <span className="num absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
              {pendingOffers > 99 ? "99+" : pendingOffers}
            </span>
          )}
        </Link>
        <Link
          to="/admin/queue"
          className={roundButton + activeClass("/admin/queue")}
          title="Esteira & Fila"
          aria-label="Esteira e Fila"
        >
          <Workflow className="h-4 w-4" />
        </Link>
        <Link
          to="/admin/social"
          className={`${roundButton}${activeClass("/admin/social")} max-md:hidden`}
          title="Outras Redes"
          aria-label="Outras Redes"
        >
          <Share2 className="h-4 w-4" />
        </Link>
        <Link
          to="/admin/connections"
          className={`${roundButton}${activeClass("/admin/connections")} max-md:hidden`}
          title="Conexões"
          aria-label="Conexões"
        >
          <Plug className="h-4 w-4" />
        </Link>
      </nav>
    </div>
  );
}
