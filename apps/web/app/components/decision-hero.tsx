import { useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AvatarLogo } from "~/components/ui/avatar-logo";

export interface HeroDecision {
  id: string;
  badge: string;
  context: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
}

interface DecisionHeroProps {
  decisions: HeroDecision[];
  sentToday: number;
  dailyLimit: number;
}

export function DecisionHero({ decisions, sentToday, dailyLimit }: DecisionHeroProps) {
  const [index, setIndex] = useState(0);
  const total = decisions.length;
  const current = decisions[Math.min(index, Math.max(0, total - 1))];

  const pct = Math.min(100, Math.round((sentToday / Math.max(1, dailyLimit)) * 100));
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  function prev() {
    setIndex((i) => (i <= 0 ? total - 1 : i - 1));
  }

  function next() {
    setIndex((i) => (i >= total - 1 ? 0 : i + 1));
  }

  if (!current) return null;

  return (
    <section className="editorial-hero p-6 sm:p-8 lg:p-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "repeating-linear-gradient(135deg, #ffffff 0 1px, transparent 1px 12px)",
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-7 right-4 hidden select-none opacity-95 md:block lg:right-10"
      >
        <AvatarLogo size={215} mood="happy" />
      </div>

      <div className="relative z-10 max-w-[640px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative grid h-14 w-14 shrink-0 place-items-center">
              <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden>
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                />
              </svg>
              <span className="num absolute text-[12px] font-extrabold text-white">
                {sentToday}/{dailyLimit}
              </span>
            </div>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/75">HOJE</p>
              <p className="num text-[13.5px] font-semibold text-white">
                {sentToday} de {dailyLimit} disparos feitos
              </p>
            </div>
          </div>

          {total > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prev}
                aria-label="Decisão anterior"
                className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="num rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
                {index + 1} de {total}
              </span>
              <button
                type="button"
                onClick={next}
                aria-label="Próxima decisão"
                className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-white backdrop-blur-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#fef08a]" />
            <span>{current.badge}</span>
          </span>
          <span className="text-xs font-medium text-white/85">{current.context}</span>
        </div>

        <h2 className="display mt-3.5 text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-[36px]">
          {current.title}
        </h2>

        <p className="mt-3 max-w-[54ch] text-[14.5px] leading-relaxed text-white/88">
          {current.description}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to={current.ctaHref}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-white px-5 text-sm font-bold text-[#181614] shadow-sm transition hover:-translate-y-0.5 hover:bg-white/95"
          >
            {current.ctaLabel}
          </Link>

          {current.secondaryLabel && current.secondaryHref && (
            <Link
              to={current.secondaryHref}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-white/30 bg-white/12 px-4 text-sm font-semibold text-white transition hover:bg-white/22"
            >
              {current.secondaryLabel}
            </Link>
          )}

          {total > 1 && (
            <button
              type="button"
              onClick={next}
              className="inline-flex min-h-[44px] items-center justify-center px-3 text-sm font-semibold text-white/80 transition hover:text-white"
            >
              Depois
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
