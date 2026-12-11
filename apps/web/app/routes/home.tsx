import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { NICHES, STORE_NAMES, type DetectedStore } from "@rastreia.promo/core";
import { ConvexHttpClient } from "convex/browser";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, ArrowUpRight, BellRing, ChevronDown, Search, Tag, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { CouponShowcase } from "~/components/coupons/coupon-showcase";
import { OfferCard, OfferCardSkeleton } from "~/components/public/offer-card";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  buildMeta,
  getConvexUrl,
  serializeJsonLd,
} from "~/lib/seo";
import type { Route } from "./+types/home";

const VITRINE_FAQS = [
  {
    q: "Como as ofertas da vitrine são selecionadas?",
    a: "Monitoramos em tempo real promoções das principais lojas oficiais do Brasil — como Amazon, Mercado Livre, Shopee, AliExpress e Magalu — validando preço, histórico recente e disponibilidade antes de publicar.",
  },
  {
    q: "Como usar um cupom encontrado no Radar de Cupons?",
    a: "Clique no código do cupom para copiá-lo para a área de transferência, acesse a loja pelo botão Pegar da oferta e cole o código no carrinho ou na etapa de pagamento antes de finalizar.",
  },
  {
    q: "Como funcionam os alertas de queda de preço?",
    a: "Na página Rastrear preços, você pode cadastrar o link direto de um produto ou escolher categorias de interesse. Quando o valor atingir o alvo definido ou houver queda relevante, o sistema envia uma notificação.",
  },
  {
    q: "Os preços e estoques podem mudar após a publicação?",
    a: "Sim. Promoções relâmpago e verbas de cupons dependem de cada loja e podem encerrar sem aviso prévio. Os links de saída contêm identificadores de afiliado sem custo extra para você.",
  },
] as const;

export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const initialSearch = url.searchParams.get("q")?.trim() || "";
  const initialStore = url.searchParams.get("loja")?.trim() || "";
  const initialNiche = url.searchParams.get("nicho")?.trim() || "";

  try {
    const convex = new ConvexHttpClient(getConvexUrl(context));
    const [initialConfig, initialOffers, initialCoupons] = await Promise.all([
      convex.query(api.settings.getPublicVitrineConfig, {}),
      convex.query(api.offers.listVitrine, {
        search: initialSearch || undefined,
        store: initialStore || undefined,
        niche: initialNiche || undefined,
        limit: 60,
      }),
      convex.query(api.coupons.listPublic, { limit: 16 }),
    ]);
    return {
      initialConfig,
      initialOffers,
      initialCoupons,
      initialSearch,
      initialStore,
      initialNiche,
    };
  } catch {
    return {
      initialConfig: null,
      initialOffers: null,
      initialCoupons: null,
      initialSearch,
      initialStore,
      initialNiche,
    };
  }
}

export function meta({ data }: Route.MetaArgs) {
  const vitrineName = data?.initialConfig?.vitrineName || SITE_NAME;
  const description = data?.initialConfig?.vitrineSubtitle
    ? `${data.initialConfig.vitrineSubtitle} Cupons ativos e alertas de queda de preço em Amazon, Mercado Livre, Shopee e AliExpress.`
    : DEFAULT_DESCRIPTION;

  return buildMeta({
    title: `${vitrineName} · Ofertas verificadas e alertas de preço`,
    description,
    path: "/",
    siteName: vitrineName,
    imageAlt: `${vitrineName} — Ofertas verificadas e cupons ativos`,
  });
}

const STORE_FILTERS = [
  { id: "", label: "Todas as lojas" },
  { id: "amazon", label: "Amazon" },
  { id: "mercadolivre", label: "Mercado Livre" },
  { id: "shopee", label: "Shopee" },
  { id: "aliexpress", label: "AliExpress" },
];

type SortOption = "recent" | "discount" | "price_asc";

export default function HomePage({ loaderData }: Route.ComponentProps) {
  const [search, setSearch] = useState(loaderData.initialSearch);
  const [selectedNiche, setSelectedNiche] = useState<string>(loaderData.initialNiche);
  const [selectedStore, setSelectedStore] = useState<string>(loaderData.initialStore);
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const liveConfig = useQuery(api.settings.getPublicVitrineConfig);
  const liveOffers = useQuery(api.offers.listVitrine, {
    niche: selectedNiche || undefined,
    store: selectedStore || undefined,
    search: search.trim() || undefined,
    limit: 60,
  });
  const liveCoupons = useQuery(api.coupons.listPublic, { limit: 16 });
  const reportExpired = useMutation(api.coupons.reportExpired);

  const matchesInitialQuery =
    search.trim() === loaderData.initialSearch &&
    selectedStore === loaderData.initialStore &&
    selectedNiche === loaderData.initialNiche;

  const vitrineConfig = liveConfig ?? loaderData.initialConfig ?? undefined;
  const offers =
    liveOffers ?? (matchesInitialQuery ? (loaderData.initialOffers ?? undefined) : undefined);
  const coupons = liveCoupons ?? loaderData.initialCoupons ?? undefined;

  function copyCode(key: string, code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedId(key);
    setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1800);
  }

  async function handleReportExpired(id: string) {
    await reportExpired({ id: id as Id<"coupons"> });
  }

  const sortedOffers = useMemo(() => {
    if (!offers) return undefined;
    if (sortBy === "recent") return offers;
    const copy = [...offers];
    if (sortBy === "discount") {
      return copy.sort((a, b) => {
        const diff = (b.discountPct ?? 0) - (a.discountPct ?? 0);
        if (diff !== 0) return diff;
        return (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt);
      });
    }
    return copy.sort((a, b) => {
      const aPrice = a.price > 0 ? a.price : Number.POSITIVE_INFINITY;
      const bPrice = b.price > 0 ? b.price : Number.POSITIVE_INFINITY;
      if (aPrice !== bPrice) return aPrice - bPrice;
      return (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt);
    });
  }, [offers, sortBy]);

  const hasActiveFilters = Boolean(search || selectedNiche || selectedStore || sortBy !== "recent");

  function clearFilters() {
    setSearch("");
    setSelectedNiche("");
    setSelectedStore("");
    setSortBy("recent");
  }

  const brandHandle = vitrineConfig?.brandHandle || "@rastreiapromo";
  const vitrineName = vitrineConfig?.vitrineName || SITE_NAME;
  const vitrineSubtitle =
    vitrineConfig?.vitrineSubtitle ||
    "Promoções garimpadas com link direto de loja oficial, cupons ativos e alertas de queda de preço.";

  const structuredData = useMemo(() => {
    const listedOffers = (sortedOffers ?? []).slice(0, 12);
    const graph: Array<Record<string, unknown>> = [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: vitrineName,
        alternateName: brandHandle,
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: DEFAULT_OG_IMAGE,
          width: 400,
          height: 400,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: vitrineName,
        url: SITE_URL,
        inLanguage: "pt-BR",
        publisher: { "@id": `${SITE_URL}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: VITRINE_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ];

    if (listedOffers.length > 0) {
      graph.push({
        "@type": "ItemList",
        "@id": `${SITE_URL}/#offers`,
        name: `Ofertas verificadas · ${vitrineName}`,
        numberOfItems: listedOffers.length,
        itemListElement: listedOffers.map((offer, idx) => {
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
      });
    }

    return {
      "@context": "https://schema.org",
      "@graph": graph,
    };
  }, [brandHandle, sortedOffers, vitrineName]);

  return (
    <div className="space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />

      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2.5">
            <span className="size-1.5 rounded-full bg-ok pulse-dot" aria-hidden="true" />
            <span>VITRINE AO VIVO · {brandHandle}</span>
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {vitrineName}
            <span className="text-brand">.</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">{vitrineSubtitle}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link to="/bio" className="btn-secondary">
            <span>Ofertas dos stories</span>
            <ArrowUpRight className="size-4 text-ink-3" />
          </Link>
          <Link to="/rastrear" className="btn-primary">
            <BellRing className="size-4" />
            <span>Rastrear produto</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {coupons && coupons.length > 0 && (
        <CouponShowcase
          coupons={coupons}
          eyebrow="RADAR DE CUPONS ATIVOS"
          selectedStore={selectedStore}
          initialLimit={8}
          onReportExpired={handleReportExpired}
        />
      )}

      <section className="space-y-3" aria-label="Filtros e busca de ofertas">
        <div className="surface-card space-y-3 p-3.5 sm:p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar oferta por produto ou marca..."
                aria-label="Buscar oferta por produto ou marca"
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

            <div className="flex items-center gap-2 sm:w-52">
              <label htmlFor="vitrine-sort" className="sr-only">
                Ordenar ofertas
              </label>
              <select
                id="vitrine-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="field-input cursor-pointer"
              >
                <option value="recent">Mais recentes</option>
                <option value="discount">Maior desconto</option>
                <option value="price_asc">Menor preço</option>
              </select>
            </div>
          </div>

          <div className="scroll-chips flex gap-1.5 overflow-x-auto pb-0.5">
            {STORE_FILTERS.map((st) => {
              const active = selectedStore === st.id;
              return (
                <button
                  key={st.id || "all"}
                  type="button"
                  onClick={() => setSelectedStore(st.id)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition ${
                    active
                      ? "bg-action text-action-text shadow-xs"
                      : "border border-line-strong bg-canvas text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          <div className="scroll-chips flex gap-1.5 overflow-x-auto border-t border-line pt-3 pb-0.5 sm:flex-wrap sm:overflow-visible">
            <button
              type="button"
              onClick={() => setSelectedNiche("")}
              className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                selectedNiche === ""
                  ? "bg-brand text-white"
                  : "bg-subtle text-ink-2 hover:text-ink"
              }`}
            >
              Todos os nichos
            </button>
            {NICHES.map((niche) => {
              const active = selectedNiche === niche.id;
              return (
                <button
                  key={niche.id}
                  type="button"
                  onClick={() => setSelectedNiche(niche.id === selectedNiche ? "" : niche.id)}
                  className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                    active ? "bg-brand text-white" : "bg-subtle text-ink-2 hover:text-ink"
                  }`}
                >
                  {niche.name}
                </button>
              );
            })}
          </div>
        </div>

        {sortedOffers !== undefined && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-ink-3">
            <p className="num font-medium">
              {hasActiveFilters
                ? `${sortedOffers.length} ${sortedOffers.length === 1 ? "oferta encontrada" : "ofertas encontradas"}`
                : `${sortedOffers.length} ${sortedOffers.length === 1 ? "oferta na vitrine" : "ofertas na vitrine"}`}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 font-semibold text-brand transition hover:text-brand-strong"
              >
                <X className="size-3.5" />
                <span>Limpar filtros</span>
              </button>
            )}
          </div>
        )}
      </section>

      {sortedOffers === undefined ? (
        <div
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Carregando ofertas"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <OfferCardSkeleton key={i} />
          ))}
        </div>
      ) : sortedOffers.length === 0 ? (
        <div className="surface-card p-12 text-center">
          <Tag className="mx-auto h-8 w-8 text-brand" />
          <p className="mt-3 text-[15px] font-semibold text-ink">Nenhuma oferta encontrada.</p>
          <p className="mt-1 text-xs text-ink-3">
            {search || selectedNiche || selectedStore
              ? "Nada bate com essa busca. Limpe os filtros para ver o que está na vitrine."
              : "A esteira ainda não publicou ofertas nesta vitrine."}
          </p>
          {(search || selectedNiche || selectedStore || sortBy !== "recent") && (
            <button type="button" onClick={clearFilters} className="btn-secondary mt-5">
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label="Ofertas verificadas"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {sortedOffers.map((offer) => (
            <OfferCard
              key={offer._id}
              offer={offer}
              copied={copiedId === `ofr:${offer._id}`}
              onCopyCoupon={(code) => copyCode(`ofr:${offer._id}`, code)}
            />
          ))}
        </section>
      )}

      <section aria-labelledby="faq-heading" className="pt-4">
        <div className="surface-card divide-y divide-line overflow-hidden">
          <div className="px-5 py-4 sm:px-6">
            <h2 id="faq-heading" className="font-display text-lg font-bold text-ink">
              Perguntas frequentes
            </h2>
            <p className="mt-0.5 text-xs text-ink-3">
              Como validamos promoções, cupons e alertas de preço na vitrine.
            </p>
          </div>
          {VITRINE_FAQS.map((item) => (
            <details key={item.q} className="group px-5 py-3.5 sm:px-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink marker:content-none">
                <span>{item.q}</span>
                <ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <p className="mt-2 max-w-3xl text-xs leading-relaxed text-ink-2 sm:text-[13px]">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
