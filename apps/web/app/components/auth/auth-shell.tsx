import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft, BellRing, Mail, Tag, TicketPercent } from "lucide-react";
import { ThemePill } from "~/components/layout/theme";
import { AvatarLogo } from "~/components/ui/avatar-logo";

const CUSTOMER_BENEFITS = [
  {
    icon: BellRing,
    name: "Alertas de queda de preço",
    summary: "Cole o link do produto e defina o valor ideal para ser avisado na hora.",
    iconBg: "var(--sec-home-bg)",
    iconFg: "var(--sec-home-fg)",
  },
  {
    icon: Tag,
    name: "Categorias e palavras-chave",
    summary: "Escolha o que você procura e acompanhe só as ofertas que interessam.",
    iconBg: "var(--sec-groups-bg)",
    iconFg: "var(--sec-groups-fg)",
  },
  {
    icon: TicketPercent,
    name: "Cupons verificados",
    summary: "Códigos ativos para copiar em um clique antes de fechar o carrinho.",
    iconBg: "var(--sec-coupons-bg)",
    iconFg: "var(--sec-coupons-fg)",
  },
  {
    icon: Mail,
    name: "Avisos no seu ritmo",
    summary: "Receba notificações no navegador ou por e-mail, sem precisar recarregar páginas.",
    iconBg: "var(--sec-sources-bg)",
    iconFg: "var(--sec-sources-fg)",
  },
] as const;

export function AuthShell({
  title,
  subtitle,
  mascotMood = "idle",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  mascotMood?: "idle" | "happy" | "working";
  children: ReactNode;
}) {
  return (
    <div className="auth-shell">
      <aside className="auth-showcase" aria-label="Benefícios da sua conta no Promos Monster">
        <div>
          <p className="auth-headline font-display">
            Nunca mais pague caro pelo que você quer comprar.
          </p>
          <p className="auth-lead">
            Salve produtos, acompanhe quedas de preço e receba alertas quando a oferta realmente
            valer a pena.
          </p>
        </div>

        <ul className="auth-feature-list">
          {CUSTOMER_BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <li key={benefit.name} className="auth-feature-item">
                <span
                  className="auth-feature-icon"
                  style={{
                    backgroundColor: benefit.iconBg,
                    color: benefit.iconFg,
                  }}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <strong>{benefit.name}</strong>
                  <span>{benefit.summary}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <p className="auth-showcase-footer">
          Monitoramos ofertas em Amazon, Mercado Livre, Shopee, AliExpress e Magalu.
        </p>
      </aside>

      <main className="auth-panel">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <AvatarLogo size={34} mood={mascotMood} className="shrink-0" />
            <div className="min-w-0 leading-none">
              <span className="auth-brand font-display truncate text-base font-extrabold tracking-tight">
                promos.monster
              </span>
              <span className="auth-brand-sub mt-0.5 block truncate text-[11px] font-medium">
                ofertas e alertas de preço
              </span>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <ThemePill />
            <Link
              to="/"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[color:var(--auth-line)] bg-[color:var(--auth-surface)] px-3 py-1.5 text-xs font-semibold text-[color:var(--auth-ink-2)] transition hover:border-[color:var(--auth-ink-3)] hover:text-[color:var(--auth-ink)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Vitrine</span>
            </Link>
          </div>
        </div>

        <div className="auth-content">
          <h1 className="auth-title font-display">{title}</h1>
          {subtitle ? <p className="auth-subtitle">{subtitle}</p> : null}
          <div className="auth-body">{children}</div>
        </div>

        <p className="auth-footer">
          Só quer dar uma olhada?{" "}
          <Link to="/" className="auth-link">
            Explorar ofertas sem cadastro
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
