import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft, BellRing, Mail, Tag, TicketPercent } from "lucide-react";
import { ThemePill } from "~/components/layout/theme";
import { AvatarLogo } from "~/components/ui/avatar-logo";

export function GoogleIcon({ className = "h-[19px] w-[19px] shrink-0" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.14 3.58-8.85Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l3.99 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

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
