import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { NICHES } from "@promos.monster/core";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, ArrowUpRight, BellRing, Search, Tag, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { CouponShowcase } from "~/components/coupons/coupon-showcase";
import { OfferCard, OfferCardSkeleton } from "~/components/public/offer-card";

export function meta() {
  return [
    { title: "Promos Monster · Ofertas verificadas e alertas de preço" },
    { name: "description", content: "Achados verificados do dia com cupom e rastreamento de preços." },
  ];
}

const STORE_FILTERS = [
  { id: "", label: "Todas as lojas" },
  { id: "amazon", label: "Amazon" },
  { id: "mercadolivre", label: "Mercado Livre" },
  { id: "shopee", label: "Shopee" },
  { id: "aliexpress", label: "AliExpress" },
];

type SortOption = "recent" | "discount" | "price_asc";

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [selectedNiche, setSelectedNiche] = useState<string>("");
  const [selectedStore, setSelectedStore] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const vitrineConfig = useQuery(api.settings.getPublicVitrineConfig);
  const offers = useQuery(api.offers.listVitrine, {
    niche: selectedNiche || undefined,
    store: selectedStore || undefined,
    search: search.trim() || undefined,
    limit: 60,
  });
  const coupons = useQuery(api.coupons.listPublic, { limit: 16 });
  const reportExpired = useMutation(api.coupons.reportExpired);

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

  const brandHandle = vitrineConfig?.brandHandle || "@promosmonster";
  const vitrineName = vitrineConfig?.vitrineName || "Promos Monster";
  const vitrineSubtitle =
    vitrineConfig?.vitrineSubtitle ||
    "Promoções garimpadas com link direto de loja oficial, cupons ativos e alertas de queda de preço.";

  return (
    <div className="space-y-8">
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

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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

      <section className="space-y-3">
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
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
    </div>
  );
}
