import { api } from "@promos.monster/backend/api";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { ConvexHttpClient } from "convex/browser";
import { useQuery } from "convex/react";
import {
  ArrowLeft,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Search,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { STORE_STYLES } from "~/components/coupons/coupon-art";
import { CouponShowcase } from "~/components/coupons/coupon-showcase";
import { ThemePill } from "~/components/layout/theme";
import { formatRelativeTime, getContrastTextColor } from "~/components/public/public-helpers";
import { AvatarLogo } from "~/components/ui/avatar-logo";
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  buildMeta,
  getConvexUrl,
  serializeJsonLd,
} from "~/lib/seo";
import type { Route } from "./+types/bio";

export async function loader({ context }: Route.LoaderArgs) {
  try {
    const convex = new ConvexHttpClient(getConvexUrl(context));
    const [initialConfig, initialOffers, initialCoupons] = await Promise.all([
      convex.query(api.settings.getBioConfig, {}),
      convex.query(api.offers.listBioOffers, {}),
      convex.query(api.coupons.listPublic, { limit: 6 }),
    ]);
    return { initialConfig, initialOffers, initialCoupons };
  } catch {
    return { initialConfig: null, initialOffers: null, initialCoupons: null };
  }
}

export function meta({ data }: Route.MetaArgs) {
  const brandHandle = data?.initialConfig?.handle || data?.initialConfig?.brandName || SITE_NAME;
  const siteName = data?.initialConfig?.brandName || SITE_NAME;
  const offerCount = data?.initialOffers?.length ?? 0;
  const description =
    offerCount > 0
      ? `Confira as ${offerCount} ofertas selecionadas dos stories de ${brandHandle} com cupons ativos e link direto de loja oficial.`
      : `Ofertas selecionadas dos stories de ${brandHandle} com cupons ativos e link direto de loja oficial.`;

  return buildMeta({
    title: `Link na Bio · ${brandHandle}`,
    description,
    path: "/bio",
    type: "profile",
    siteName,
    imageAlt: `${brandHandle} — Link na Bio e ofertas dos stories`,
  });
}

export default function BioPage({ loaderData }: Route.ComponentProps) {
  const liveConfig = useQuery(api.settings.getBioConfig);
  const liveOffers = useQuery(api.offers.listBioOffers);
  const liveCoupons = useQuery(api.coupons.listPublic, { limit: 6 });

  const config = liveConfig ?? loaderData.initialConfig ?? undefined;
  const offers = liveOffers ?? loaderData.initialOffers ?? undefined;
  const coupons = liveCoupons ?? loaderData.initialCoupons ?? undefined;

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedStore, setSelectedStore] = useState("");

  const brandHandle = config?.handle || config?.brandName || "@promosmonster";
  const accentColor = config?.color || "#b45309";
  const accentFg = getContrastTextColor(accentColor);
  const configLoading = config === undefined;

  function copyCoupon(id: string, code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  }

  const availableStores = useMemo(() => {
    if (!offers) return [];
    const seen = new Set<string>();
    for (const o of offers) {
      if (o.store) seen.add(o.store);
    }
    return Array.from(seen);
  }, [offers]);

  const filteredOffers = useMemo(() => {
    if (!offers) return undefined;
    const q = search.trim().toLowerCase();
    return offers.filter((offer) => {
      if (selectedStore && offer.store !== selectedStore) return false;
      if (q && !offer.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [offers, search, selectedStore]);

  const structuredData = useMemo(() => {
    const bioOffers = (offers ?? []).slice(0, 12);
    return {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: `${SITE_URL}/bio`,
      name: `Link na Bio · ${brandHandle}`,
      inLanguage: "pt-BR",
      mainEntity: {
        "@type": "Organization",
        name: config?.brandName || SITE_NAME,
        alternateName: brandHandle,
        url: SITE_URL,
        logo: DEFAULT_OG_IMAGE,
      },
      ...(bioOffers.length > 0
        ? {
            hasPart: {
              "@type": "ItemList",
              name: `Ofertas dos stories · ${brandHandle}`,
              numberOfItems: bioOffers.length,
              itemListElement: bioOffers.map((offer, idx) => {
                const storeName =
                  STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
                return {
                  "@type": "ListItem",
                  position: idx + 1,
                  item: {
                    "@type": "Product",
                    name: offer.title,
                    image: offer.imageUrl || DEFAULT_OG_IMAGE,
                    url: `${SITE_URL}/ir/${offer._id}`,
                    offers: {
                      "@type": "Offer",
                      price: offer.price > 0 ? offer.price.toFixed(2) : undefined,
                      priceCurrency: "BRL",
                      availability: "https://schema.org/InStock",
                      url: `${SITE_URL}/ir/${offer._id}`,
                      seller: {
                        "@type": "Organization",
                        name: storeName,
                      },
                    },
                  },
                };
              }),
            },
          }
        : {}),
    };
  }, [brandHandle, config?.brandName, offers]);

  return (
    <div className="min-h-screen bg-canvas px-4 py-5 text-ink sm:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />

      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink-2 transition hover:border-line-strong hover:text-ink"
          >
            <ArrowLeft className="size-3.5" />
            <span>Vitrine</span>
          </Link>
          <ThemePill />
        </div>

        <header className="surface-card hatch-bg px-5 py-6 text-center">
          {configLoading ? (
            <div className="flex flex-col items-center">
              <div className="mb-3.5 size-16 animate-pulse rounded-2xl bg-subtle" />
              <div className="h-7 w-40 animate-pulse rounded-lg bg-subtle" />
              <div className="mt-2 h-4 w-56 animate-pulse rounded bg-subtle" />
            </div>
          ) : (
            <>
              <div
                className="mx-auto mb-3.5 flex size-16 items-center justify-center overflow-hidden rounded-2xl p-1 shadow-[var(--shadow-sm)]"
                style={{
                  backgroundColor: config?.logo ? "var(--bg-surface)" : accentColor,
                  border: `2px solid ${accentColor}`,
                }}
              >
                {config?.logo ? (
                  <img
                    src={config.logo}
                    alt={brandHandle}
                    className="h-full w-full rounded-xl object-contain"
                  />
                ) : (
                  <AvatarLogo size={48} />
                )}
              </div>

              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                {brandHandle}
              </h1>
              <p className="mt-1 text-sm text-ink-2">
                {offers && offers.length > 0
                  ? `As ${offers.length} ofertas que passaram nos stories`
                  : "Ofertas selecionadas dos stories"}
              </p>
            </>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
            >
              <Sparkles className="size-3.5 text-brand" />
              <span>Ver vitrine completa</span>
            </Link>
            <Link
              to="/rastrear"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3.5 text-xs font-semibold text-ink-2 transition hover:text-ink"
            >
              <BellRing className="size-3.5" />
              <span>Rastrear preços</span>
            </Link>
          </div>
        </header>

        <main className="space-y-5">
          {coupons && coupons.length > 0 && (
            <CouponShowcase coupons={coupons} eyebrow="CUPONS ATIVOS AGORA" compact />
          )}

          {offers && offers.length > 0 && (
            <section className="space-y-2.5" aria-label="Filtrar ofertas dos stories">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar oferta dos stories..."
                  aria-label="Buscar oferta dos stories"
                  className="field-input pl-10 pr-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-ink-3 transition hover:bg-subtle hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {availableStores.length > 1 && (
                <div className="scroll-chips flex gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStore("")}
                    className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                      selectedStore === ""
                        ? "bg-action text-action-text shadow-xs"
                        : "border border-line-strong bg-surface text-ink-2 hover:bg-subtle hover:text-ink"
                    }`}
                  >
                    Todas ({offers.length})
                  </button>
                  {availableStores.map((storeId) => {
                    const active = selectedStore === storeId;
                    const label = STORE_NAMES[(storeId as DetectedStore) || "outra"] || storeId;
                    return (
                      <button
                        key={storeId}
                        type="button"
                        onClick={() => setSelectedStore(active ? "" : storeId)}
                        className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                          active
                            ? "bg-action text-action-text shadow-xs"
                            : "border border-line-strong bg-surface text-ink-2 hover:bg-subtle hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {filteredOffers === undefined ? (
            <div
              className="grid gap-3.5 sm:grid-cols-2 sm:gap-4"
              role="status"
              aria-label="Carregando ofertas dos stories"
            >
              {Array.from({ length: 4 }, (_, i) => (
                <div
                  key={i}
                  className="surface-card flex flex-row overflow-hidden sm:flex-col"
                >
                  <div className="w-28 shrink-0 animate-pulse bg-subtle sm:aspect-[4/3] sm:w-full" />
                  <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
                    <div className="space-y-2">
                      <div className="h-3 w-20 animate-pulse rounded bg-subtle" />
                      <div className="h-4 w-full animate-pulse rounded bg-subtle" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-subtle" />
                    </div>
                    <div className="h-9 w-full animate-pulse rounded-[10px] bg-subtle" />
                  </div>
                </div>
              ))}
            </div>
          ) : offers && offers.length === 0 ? (
            <div className="surface-card flex flex-col items-center gap-4 px-6 py-12 text-center text-sm text-ink-2">
              <Flame className="size-8 text-brand opacity-70" />
              <p className="max-w-sm">
                Nenhuma oferta nos stories desta semana. A vitrine pública segue atualizada com os achados do dia.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link to="/" className="btn-primary">
                  Ver a vitrine
                </Link>
                <Link to="/rastrear" className="btn-secondary">
                  Rastrear produto
                </Link>
              </div>
            </div>
          ) : filteredOffers.length === 0 ? (
            <div className="surface-card flex flex-col items-center gap-3 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-ink">Nenhuma oferta encontrada com esse filtro.</p>
              <p className="text-xs text-ink-3">Limpe a busca para ver todos os links dos stories.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedStore("");
                }}
                className="btn-secondary mt-1"
              >
                Limpar busca
              </button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4">
              {filteredOffers.map((offer) => {
                const storeName =
                  STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
                const storeStyle = STORE_STYLES[offer.store] || STORE_STYLES.outra!;
                const copied = copiedId === offer._id;
                const relativeTime = formatRelativeTime(offer.sentAt ?? offer.createdAt);
                const href = `/ir/${offer._id}`;

                return (
                  <article
                    key={offer._id}
                    className="group surface-card surface-card-hover flex flex-row overflow-hidden sm:flex-col"
                  >
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer sponsored"
                      aria-label={`Abrir ${offer.title} na ${storeName}`}
                      className="relative block w-28 shrink-0 overflow-hidden border-r border-line bg-white sm:aspect-[4/3] sm:w-full sm:border-b sm:border-r-0"
                    >
                      {offer.imageUrl ? (
                        <img
                          src={offer.imageUrl}
                          alt={offer.title}
                          className="h-full w-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-[1.03] sm:p-4"
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center bg-subtle text-ink-3">
                          <Flame className="size-7 opacity-40" />
                        </div>
                      )}
                      {offer.discountPct && offer.discountPct > 0 ? (
                        <span
                          className="absolute left-2 top-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold shadow-xs sm:left-3 sm:top-3 sm:px-2.5 sm:text-[11px]"
                          style={{ backgroundColor: accentColor, color: accentFg }}
                        >
                          -{offer.discountPct}%
                        </span>
                      ) : null}
                    </a>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: storeStyle.accent || storeStyle.bg }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{storeName}</span>
                          </span>
                          {relativeTime && (
                            <span className="shrink-0 text-ink-3">{relativeTime}</span>
                          )}
                        </div>

                        <a href={href} target="_blank" rel="noreferrer sponsored" className="block">
                          <h2 className="mt-1 line-clamp-2 min-h-[38px] text-[13.5px] font-semibold leading-snug text-ink transition-colors group-hover:text-brand sm:min-h-10 sm:text-sm">
                            {offer.title}
                          </h2>
                        </a>

                        <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                          {offer.price > 0 && (
                            <strong className="font-display text-lg font-extrabold tracking-tight text-ink tabular-nums sm:text-xl">
                              {formatBRL(offer.price)}
                            </strong>
                          )}
                          {offer.oldPrice && offer.oldPrice > offer.price ? (
                            <s className="font-mono text-[11px] text-ink-3 sm:text-xs">
                              {formatBRL(offer.oldPrice)}
                            </s>
                          ) : null}
                        </div>

                        {offer.coupon && (
                          <button
                            type="button"
                            onClick={() => copyCoupon(offer._id, offer.coupon)}
                            aria-label={
                              copied ? `Cupom ${offer.coupon} copiado` : `Copiar cupom ${offer.coupon}`
                            }
                            className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-[8px] border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-[11px] font-semibold text-ink transition hover:border-brand sm:text-xs"
                          >
                            <Ticket className="size-3 shrink-0 text-brand" />
                            <span className="truncate">{offer.coupon}</span>
                            {copied ? (
                              <span className="inline-flex shrink-0 items-center gap-0.5 text-ok">
                                <Check className="size-3" />
                                <span>Copiado!</span>
                              </span>
                            ) : (
                              <Copy className="size-3 shrink-0 text-ink-3" />
                            )}
                          </button>
                        )}
                      </div>

                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer sponsored"
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[11px] px-3.5 text-xs font-semibold shadow-xs transition hover:opacity-95 sm:min-h-11 sm:text-sm"
                        style={{ backgroundColor: accentColor, color: accentFg }}
                      >
                        <span className="truncate">Ver na {storeName}</span>
                        <ExternalLink className="size-3.5 shrink-0" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        <footer className="border-t border-line pt-5 pb-6 text-center text-xs text-ink-3">
          Preços e estoque podem mudar a qualquer momento. Contém links de afiliado.
        </footer>
      </div>
    </div>
  );
}
