import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { AvatarLogo } from "~/components/ui/avatar-logo";

function MirrorIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#dcfce7" />
      <circle cx="13" cy="13" r="5" fill="#16a34a" />
      <circle cx="13" cy="13" r="2.6" fill="#86efac" />
      <circle cx="31" cy="13" r="5" fill="#16a34a" />
      <circle cx="31" cy="13" r="2.6" fill="#86efac" />
      <ellipse cx="22" cy="24" rx="12" ry="10.5" fill="#22c55e" />
      <rect x="11.5" y="19" width="9.2" height="5.6" rx="2.4" fill="#141311" />
      <rect x="23.3" y="19" width="9.2" height="5.6" rx="2.4" fill="#141311" />
      <path d="M20.7 21.3h2.6" stroke="#141311" strokeWidth="2" />
      <path d="M13.6 20.8l2.2 2M25.4 20.8l2.2 2" stroke="#86efac" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="22" cy="26.8" r="1.7" fill="#14532d" />
      <path d="M18.8 29.6c1.8 1.5 4.8 1.4 6.5-.2" stroke="#14532d" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M11 26.8l3.5.4M11.4 29.4l3.3-.6M33 26.8l-3.5.4M32.6 29.4l-3.3-.6" stroke="#14532d" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function LinkSwapperIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#fef3c7" />
      <circle cx="22" cy="23" r="11.5" fill="#1f1d1a" />
      <rect x="11.5" y="18.2" width="21" height="7" rx="3.5" fill="#fde68a" />
      <path d="M32.5 18.5l5-2.5M32.8 21l4.8 1.6" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="18.4" cy="21.7" r="2.2" fill="#141311" />
      <circle cx="26.4" cy="21.7" r="2.2" fill="#141311" />
      <circle cx="19.1" cy="21.1" r="0.8" fill="#ffffff" />
      <circle cx="27.1" cy="21.1" r="0.8" fill="#ffffff" />
      <path d="M15.4 18.4l5.2 1.1M28.8 18.4l-5.2 1.1" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="15" y="29" width="14" height="6.2" rx="3.1" fill="#f59e0b" />
      <circle cx="18.2" cy="32.1" r="1.1" fill="#fffbeb" />
      <path d="M21 32.1h5.4" stroke="#fffbeb" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M9.5 11.5v4M7.5 13.5h4" stroke="#d97706" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CouponsIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#e0e7ff" />
      <g transform="rotate(-8 22 22)">
        <rect x="8" y="13" width="28" height="18" rx="4" fill="#4f46e5" />
        <circle cx="8" cy="22" r="3.2" fill="#e0e7ff" />
        <circle cx="36" cy="22" r="3.2" fill="#e0e7ff" />
        <circle cx="16.5" cy="20" r="2.6" fill="#ffffff" />
        <circle cx="27.5" cy="20" r="2.6" fill="#ffffff" />
        <circle cx="17.2" cy="20" r="1.2" fill="#1e1b4b" />
        <circle cx="28.2" cy="20" r="1.2" fill="#1e1b4b" />
        <path d="M18.5 25.2c2 2.2 5 2.2 7 0" stroke="#fde047" strokeWidth="2" strokeLinecap="round" fill="none" />
      </g>
      <circle cx="33.5" cy="11.5" r="5" fill="#facc15" />
      <text x="33.5" y="14.3" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#1e1b4b">%</text>
    </svg>
  );
}

function QueueIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#f3e8ff" />
      <path d="M12 20c0-6 4.5-10 10-10s10 4 10 10H12z" fill="#facc15" />
      <rect x="10" y="18.5" width="24" height="3.2" rx="1.6" fill="#eab308" />
      <rect x="20.4" y="10" width="3.2" height="8.5" rx="1.2" fill="#fef08a" />
      <rect x="13" y="21.5" width="18" height="12.5" rx="4.5" fill="#7c3aed" />
      <rect x="15.5" y="24" width="13" height="6.2" rx="3" fill="#1e1b4b" />
      <path d="M18 27.6c.7-1.1 1.7-1.1 2.4 0M23.6 27.6c.7-1.1 1.7-1.1 2.4 0" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M33.5 26l4 1.6v3.2c0 2.5-1.7 4.4-4 5.2-2.3-.8-4-2.7-4-5.2v-3.2l4-1.6z" fill="#22c55e" stroke="#f3e8ff" strokeWidth="1.2" />
      <path d="M31.9 31l1.2 1.2 2.2-2.3" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#fee2e2" />
      <path d="M12 15l4.5 3.5h11L32 15l-1 15.5c0 3.2-4 5.5-9 5.5s-9-2.3-9-5.5L12 15z" fill="#dc2626" />
      <circle cx="17.5" cy="22.5" r="4.6" fill="#ffffff" />
      <circle cx="26.5" cy="22.5" r="4.6" fill="#ffffff" />
      <circle cx="18.2" cy="22.8" r="2.1" fill="#141311" />
      <circle cx="25.8" cy="22.8" r="2.1" fill="#141311" />
      <circle cx="19" cy="21.8" r="0.8" fill="#ffffff" />
      <circle cx="26.6" cy="21.8" r="0.8" fill="#ffffff" />
      <path d="M22 25.2l-2 3h4l-2-3z" fill="#facc15" />
      <path d="M8 10l4 4 2.5-2 3.5 3.5" stroke="#991b1b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M15.8 15.5H18v-2.2" stroke="#991b1b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function AlertsIcon() {
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#e0f2fe" />
      <path d="M15.5 14l2-5 4.5 3.2L26.5 9l2 5h-13z" fill="#f59e0b" />
      <path d="M22 14.5c-5.5 0-9.2 4-9.2 9.5v4.5l-2 2.5h22.4l-2-2.5V24c0-5.5-3.7-9.5-9.2-9.5z" fill="#0284c7" />
      <circle cx="22" cy="33.2" r="2.6" fill="#f59e0b" />
      <circle cx="18.6" cy="23.5" r="1.5" fill="#ffffff" />
      <circle cx="25.4" cy="23.5" r="1.5" fill="#ffffff" />
      <circle cx="16.2" cy="25.8" r="1.3" fill="#fda4af" opacity="0.8" />
      <circle cx="27.8" cy="25.8" r="1.3" fill="#fda4af" opacity="0.8" />
      <path d="M19.2 26.8c1.5 1.6 4.1 1.6 5.6 0" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M8.5 19.5c-1 1.6-1 3.4 0 5M35.5 19.5c1 1.6 1 3.4 0 5" stroke="#0369a1" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const FEATURES = [
  {
    icon: MirrorIcon,
    name: "Espelho & Fontes",
    summary: "garimpa ofertas de canais Telegram, feeds e vitrines ao vivo",
  },
  {
    icon: LinkSwapperIcon,
    name: "Trocador de Links",
    summary: "desencurta e aplica suas tags de afiliado por marca",
  },
  {
    icon: CouponsIcon,
    name: "Radar de Cupons",
    summary: "captura códigos e exibe com arte e selo na vitrine",
  },
  {
    icon: QueueIcon,
    name: "Esteira Inteligente",
    summary: "fila multi-canal para Telegram e Buffer com travas de horário",
  },
  {
    icon: MonitorIcon,
    name: "Monitor de Preço",
    summary: "vigia produtos 24h na nuvem e avisa quando o preço cair",
  },
  {
    icon: AlertsIcon,
    name: "Alertas & Bot",
    summary: "notifica assinantes na Web e no Bot do Telegram",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="auth-shell">
      <aside className="auth-showcase" aria-label="O que o Promos Monster faz">
        <div>
          <p className="auth-eyebrow">Cloudflare + Convex · multi-marca</p>
          <p className="auth-headline font-display">
            Seus canais de ofertas, tocados no piloto automático.
          </p>
        </div>

        <ul className="auth-feature-list">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <li key={feature.name} className="auth-feature-item">
                <Icon />
                <span>
                  <strong>{feature.name}</strong>
                  <span>{feature.summary}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <p className="auth-showcase-footer">
          Roda na borda da Cloudflare com Convex, Telegram Bot API, Buffer e suas tags de afiliado.
        </p>
      </aside>

      <main className="auth-panel">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <AvatarLogo size={34} />
            <div className="leading-none">
              <span className="auth-brand font-display text-base font-extrabold tracking-tight">
                promos.monster
              </span>
              <span className="auth-brand-sub mt-0.5 block text-[11px] font-medium">
                ofertas no automático
              </span>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[color:var(--auth-line)] px-3 py-1.5 text-xs font-semibold text-[color:var(--auth-ink-2)] transition hover:text-[color:var(--auth-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Vitrine</span>
          </Link>
        </div>

        <div className="auth-content">
          <h1 className="auth-title font-display">{title}</h1>
          {subtitle ? <p className="auth-subtitle">{subtitle}</p> : null}
          <div className="auth-body">{children}</div>
        </div>

        <p className="auth-footer">
          Vitrine aberta e alertas gratuitos em{" "}
          <Link to="/rastrear" className="auth-link">
            Rastrear preços
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
