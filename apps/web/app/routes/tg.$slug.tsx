import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { ConvexHttpClient } from "convex/browser";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, ChevronDown, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CouponShowcase } from "~/components/coupons/coupon-showcase";
import { ThemePill } from "~/components/layout/theme";
import { getContrastTextColor } from "~/components/public/public-helpers";
import {
  TelegramFeedPreview,
  TelegramPaperPlaneIcon,
} from "~/components/telegram-lp/telegram-feed-preview";
import { AvatarLogo } from "~/components/ui/avatar-logo";
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  buildMeta,
  getConvexUrl,
  serializeJsonLd,
} from "~/lib/seo";
import {
  initTelegramLandingZaraz,
  trackTelegramJoinClick,
  zarazTrack,
  type TelegramLandingZarazContext,
} from "~/lib/zaraz";
import type { Route } from "./+types/tg.$slug";

const OFFICIAL_STORES = ["Amazon", "Mercado Livre", "Shopee", "AliExpress"] as const;

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const slug = params.slug?.trim() || "";
  if (!slug) {
    throw new Response("Página não encontrada", { status: 404 });
  }

  const url = new URL(request.url);
  const preview = url.searchParams.get("preview") === "1";

  try {
    const convex = new ConvexHttpClient(getConvexUrl(context));
    const page = await convex.query(api.telegramLandingPages.getPublicBySlug, {
      slug,
      preview,
    });
    if (!page && !preview) {
      throw new Response("Página não encontrada", { status: 404 });
    }
    return { initialPage: page ?? null, slug, preview };
  } catch (err) {
    if (err instanceof Response) throw err;
    return { initialPage: null, slug, preview };
  }
}

export function meta({ data }: Route.MetaArgs) {
  const page = data?.initialPage;
  if (!page) {
    return buildMeta({
      title: `Canal no Telegram · ${SITE_NAME}`,
      description: "Entre no canal oficial de ofertas verificadas e cupons no Telegram.",
      path: `/tg/${data?.slug || ""}`,
      noindex: true,
    });
  }

  return buildMeta({
    title: `${page.headline} · ${page.brandName}`,
    description: page.subheadline || `Entre no ${page.channelKind === "group" ? "grupo" : "canal"} ${page.channelName} no Telegram.`,
    path: `/tg/${page.slug}`,
    image: page.brandLogoUrl || DEFAULT_OG_IMAGE,
    siteName: page.brandName || SITE_NAME,
    noindex: !page.published,
    imageAlt: `${page.channelName} — ${page.brandName}`,
  });
}

export default function TelegramLandingRoute({ loaderData }: Route.ComponentProps) {
  const livePage = useQuery(api.telegramLandingPages.getPublicBySlug, {
    slug: loaderData.slug,
    preview: loaderData.preview,
  });
  const recordCtaClick = useMutation(api.telegramLandingPages.recordCtaClick);

  const page = livePage === undefined ? loaderData.initialPage : livePage;

  const heroCtaRef = useRef<HTMLButtonElement | null>(null);
  const zarazInitSlugRef = useRef<string | null>(null);
  const attributionRef = useRef<Record<string, string>>({});
  const scrollMilestonesRef = useRef<{ p50: boolean; p90: boolean }>({ p50: false, p90: false });
  const [showStickyBar, setShowStickyBar] = useState(false);

  const zarazContext: TelegramLandingZarazContext | null = useMemo(() => {
    if (!page) return null;
    return {
      slug: page.slug,
      channelName: page.channelName,
      channelKind: page.channelKind,
      brandName: page.brandName,
      zaraz: page.zaraz,
    };
  }, [page]);

  // Initialize Cloudflare Zaraz Web API (set page/session context + fire Pageview & LP view)
  useEffect(() => {
    if (!zarazContext || !page?.published) return;
    if (zarazInitSlugRef.current === zarazContext.slug) return;
    zarazInitSlugRef.current = zarazContext.slug;

    void initTelegramLandingZaraz(zarazContext, window.location.search).then((attribution) => {
      attributionRef.current = attribution;
    });
  }, [zarazContext, page?.published]);

  // Track scroll depth milestones (50% and 90%) in Zaraz
  useEffect(() => {
    if (!zarazContext || !zarazContext.zaraz.enabled || !page?.published) return;

    function onScroll() {
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 120) return;
      const pct = (window.scrollY / maxScroll) * 100;

      if (pct >= 50 && !scrollMilestonesRef.current.p50) {
        scrollMilestonesRef.current.p50 = true;
        void zarazTrack("telegram_lp_scroll", {
          lp_slug: zarazContext!.slug,
          depth_percent: 50,
          ...attributionRef.current,
        });
      }
      if (pct >= 90 && !scrollMilestonesRef.current.p90) {
        scrollMilestonesRef.current.p90 = true;
        void zarazTrack("telegram_lp_scroll", {
          lp_slug: zarazContext!.slug,
          depth_percent: 90,
          ...attributionRef.current,
        });
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [zarazContext, page?.published]);

  // Reveal mobile sticky bar once hero CTA scrolls out of view
  useEffect(() => {
    const el = heroCtaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [page?._id]);

  const structuredData = useMemo(() => {
    if (!page) return null;
    const graph: Array<Record<string, unknown>> = [
      {
        "@type": "WebPage",
        url: `${SITE_URL}/tg/${page.slug}`,
        name: page.headline,
        description: page.subheadline,
        inLanguage: "pt-BR",
        publisher: {
          "@type": "Organization",
          name: page.brandName || SITE_NAME,
          url: SITE_URL,
          logo: page.brandLogoUrl || DEFAULT_OG_IMAGE,
        },
      },
    ];
    if (page.faqItems.length > 0) {
      graph.push({
        "@type": "FAQPage",
        mainEntity: page.faqItems.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      });
    }
    return {
      "@context": "https://schema.org",
      "@graph": graph,
    };
  }, [page]);

  if (livePage === undefined && !loaderData.initialPage) {
    return (
      <div className="min-h-screen bg-canvas px-4 py-10">
        <div className="mx-auto max-w-5xl space-y-8">
          <div className="h-10 w-44 animate-pulse rounded-xl bg-subtle" />
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="h-12 w-full animate-pulse rounded-2xl bg-subtle" />
              <div className="h-24 w-4/5 animate-pulse rounded-2xl bg-subtle" />
              <div className="h-14 w-64 animate-pulse rounded-xl bg-subtle" />
            </div>
            <div className="h-96 animate-pulse rounded-2xl bg-subtle lg:col-span-5" />
          </div>
        </div>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink">
        <div className="surface-card max-w-md p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-ink">Página indisponível</h1>
          <p className="mt-2 text-sm text-ink-2">
            {loaderData.preview
              ? "Entre como administrador para visualizar esta prévia de rascunho."
              : "Este link de convite do Telegram não existe ou foi pausado pelo administrador."}
          </p>
        </div>
      </div>
    );
  }

  const accentColor = page.accentColor || "#b45309";
  const accentFg = getContrastTextColor(accentColor);
  const kindLabel = page.channelKind === "group" ? "Grupo no Telegram" : "Canal no Telegram";

  async function handleJoinTelegram(location: "hero" | "feed" | "sticky" | "final") {
    if (!page) return;
    const popup = window.open(page.inviteUrl, "_blank", "noopener,noreferrer");

    if (page.published) {
      void recordCtaClick({ id: page._id as Id<"telegramLandingPages"> }).catch(() => {});
      if (zarazContext) {
        await trackTelegramJoinClick(
          zarazContext,
          location,
          page.inviteUrl,
          attributionRef.current
        );
      }
    }

    if (!popup) {
      window.location.href = page.inviteUrl;
    }
  }

  function handleCouponCopy(code: string) {
    if (!zarazContext || !zarazContext.zaraz.enabled || !page?.published) return;
    void zarazTrack("telegram_lp_coupon_copy", {
      lp_slug: zarazContext.slug,
      coupon_code: code,
      ...attributionRef.current,
    });
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
        />
      )}

      {!page.published && (
        <div className="border-b border-warn/30 bg-warn-soft px-4 py-2 text-center text-xs font-semibold text-warn">
          Prévia de rascunho — esta página ainda não está publicada e o disparo do Zaraz está pausado neste modo.
        </div>
      )}

      {/* Minimal distraction-free top bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pt-5 pb-2 sm:px-6 sm:pt-7">
        <div className="flex min-w-0 items-center gap-2.5">
          {page.brandLogoUrl ? (
            <img
              src={page.brandLogoUrl}
              alt={page.brandName}
              className="size-9 shrink-0 rounded-xl border border-line bg-surface object-contain p-0.5"
            />
          ) : (
            <AvatarLogo size={36} className="shrink-0" />
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em] text-ink">
              {page.brandName}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-ink-3">{kindLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {page.memberCountLabel && (
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
              <span className="num">{page.memberCountLabel}</span>
            </span>
          )}
          <ThemePill />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl space-y-14 px-4 pt-6 pb-24 sm:space-y-20 sm:px-6 sm:pt-10 sm:pb-20">
        {/* First Viewport: Persuasion Thesis + Live Telegram Channel Preview */}
        <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-2 shadow-[var(--shadow-sm)]">
                <span className="size-2 rounded-full bg-ok pulse-dot" aria-hidden="true" />
                <span>{page.eyebrow || kindLabel}</span>
              </span>
              {page.memberCountLabel && (
                <span className="inline-flex items-center rounded-full bg-subtle px-3 py-1.5 text-xs font-semibold text-ink sm:hidden">
                  {page.memberCountLabel}
                </span>
              )}
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-[32px] font-extrabold leading-[1.06] tracking-[-0.035em] text-ink sm:text-[46px] lg:text-[52px]">
                {page.headline}
              </h1>
              {page.subheadline && (
                <p className="max-w-xl text-base leading-relaxed text-ink-2 sm:text-[18px]">
                  {page.subheadline}
                </p>
              )}
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  ref={heroCtaRef}
                  type="button"
                  onClick={() => void handleJoinTelegram("hero")}
                  data-zaraz-event={page.zaraz.ctaEvent}
                  data-zaraz-location="hero"
                  className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl px-7 text-[15px] font-bold shadow-[var(--shadow-lg)] transition duration-150 hover:-translate-y-0.5 hover:opacity-95 active:translate-y-0 sm:w-auto"
                  style={{ backgroundColor: accentColor, color: accentFg }}
                >
                  <TelegramPaperPlaneIcon className="size-5 shrink-0" />
                  <span>{page.ctaLabel}</span>
                  <ArrowRight className="size-4 shrink-0" />
                </button>
              </div>

              {page.ctaSubnote && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
                  <ShieldCheck className="size-4 shrink-0 text-ok" />
                  <span>{page.ctaSubnote}</span>
                </p>
              )}
            </div>

            <div className="border-t border-line pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                Monitoramento direto de lojas oficiais
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {OFFICIAL_STORES.map((store) => (
                  <span
                    key={store}
                    className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2"
                  >
                    {store}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <TelegramFeedPreview
              channelName={page.channelName}
              channelKind={page.channelKind}
              channelPublicHandle={page.channelPublicHandle}
              brandLogoUrl={page.brandLogoUrl}
              accentColor={accentColor}
              offers={page.liveOffers}
              ctaLabel={page.ctaLabel}
              onJoinClick={() => void handleJoinTelegram("feed")}
              onCopyCoupon={handleCouponCopy}
            />
          </div>
        </section>

        {/* Value Proof Highlights */}
        {page.highlights.length > 0 && (
          <section aria-labelledby="highlights-heading" className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <h2
                id="highlights-heading"
                className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                Por que acompanhar pelo Telegram
              </h2>
              <p className="text-sm text-ink-2 sm:text-[15px]">
                Curadoria contínua para você chegar antes que o cupom acabe ou o estoque vire.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {page.highlights.map((item, idx) => (
                <article
                  key={`${item.title}-${idx}`}
                  className="surface-card flex flex-col justify-between p-5 sm:p-6"
                >
                  <div>
                    <h3 className="font-display text-[17px] font-bold text-ink">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-2">{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Active Coupons Proof */}
        {page.showActiveCoupons && page.coupons.length > 0 && (
          <section aria-label="Cupons ativos monitorados">
            <CouponShowcase
              coupons={page.coupons}
              eyebrow="CUPONS ATIVOS NO RADAR"
              compact
            />
          </section>
        )}

        {/* FAQ Accordion */}
        {page.faqItems.length > 0 && (
          <section aria-labelledby="tg-faq-heading" className="space-y-5">
            <div className="max-w-2xl">
              <h2
                id="tg-faq-heading"
                className="font-display text-2xl font-bold tracking-tight text-ink"
              >
                Dúvidas frequentes
              </h2>
            </div>
            <div className="surface-card divide-y divide-line overflow-hidden">
              {page.faqItems.map((item, idx) => (
                <details key={`${item.question}-${idx}`} className="group px-5 py-4 sm:px-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink marker:content-none sm:text-[15px]">
                    <span>{item.question}</span>
                    <ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-ink-2">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* Closing Editorial Dark Conversion Band */}
        <section className="editorial-hero px-6 py-8 sm:px-10 sm:py-12">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2.5">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Entre agora no {page.channelName}
              </h2>
              <p className="text-sm leading-relaxed text-white/75 sm:text-[15px]">
                {page.ctaSubnote ||
                  "Acesso gratuito pelo aplicativo do Telegram. Notificações apenas quando uma oferta real vale a pena."}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleJoinTelegram("final")}
              data-zaraz-event={page.zaraz.ctaEvent}
              data-zaraz-location="final"
              className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2.5 rounded-2xl px-7 text-[15px] font-bold shadow-lg transition hover:-translate-y-0.5 hover:opacity-95"
              style={{ backgroundColor: accentColor, color: accentFg }}
            >
              <TelegramPaperPlaneIcon className="size-5 shrink-0" />
              <span>{page.ctaLabel}</span>
              <ArrowRight className="size-4 shrink-0" />
            </button>
          </div>
        </section>

        <footer className="border-t border-line pt-6 text-center text-xs text-ink-3">
          {page.brandName} · Preços, cupons e disponibilidade podem mudar sem aviso prévio nas lojas oficiais. Links podem conter identificação de afiliado.
        </footer>
      </main>

      {/* Mobile sticky bottom CTA once hero CTA scrolls out */}
      {showStickyBar && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] backdrop-blur-md md:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-ink">{page.channelName}</p>
              <p className="truncate text-[11px] text-ink-3">{kindLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleJoinTelegram("sticky")}
              data-zaraz-event={page.zaraz.ctaEvent}
              data-zaraz-location="sticky"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-sm"
              style={{ backgroundColor: accentColor, color: accentFg }}
            >
              <TelegramPaperPlaneIcon className="size-4 shrink-0" />
              <span>{page.ctaLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
