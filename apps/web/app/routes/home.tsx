import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { NICHES, STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  Copy,
  Flag,
  Flame,
  Search,
  Tag,
  Ticket,
  TrendingDown,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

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

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [selectedNiche, setSelectedNiche] = useState<string>("");
  const [selectedStore, setSelectedStore] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});

  const vitrineConfig = useQuery(api.settings.getPublicVitrineConfig);
  const offers = useQuery(api.offers.listVitrine, {
    niche: selectedNiche || undefined,
    store: selectedStore || undefined,
    search: search.trim() || undefined,
    limit: 60,
  });
  const coupons = useQuery(api.coupons.listPublic, { limit: 12 });
  const reportExpired = useMutation(api.coupons.reportExpired);

  function copyCode(key: string, code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedId(key);
    setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1800);
  }

  async function handleReportExpired(id: Id<"coupons">) {
    if (reportedIds[id]) return;
    setReportedIds((prev) => ({ ...prev, [id]: true }));
    await reportExpired({ id });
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
          <p className="eyebrow mb-2">OFERTAS VERIFICADAS · {brandHandle}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {vitrineName}
            <span className="text-brand">.</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">{vitrineSubtitle}</p>
        </div>

        <Link to="/rastrear" className="btn-primary shrink-0">
          <BellRing className="size-4" />
          <span>Rastrear produto</span>
          <ArrowRight className="size-4" />
        </Link>
      </section>

      {coupons && coupons.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <p className="eyebrow">RADAR DE CUPONS ATIVOS</p>
            <span className="num text-xs text-ink-3">{coupons.length} disponíveis</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {coupons.map((c) => {
              const copied = copiedId === `cup:${c._id}`;
              const storeLabel = STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store;
              return (
                <div key={c._id} className="surface-card hatch-bg flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="pill-badge pill-info uppercase">{storeLabel}</span>
                      <span className={`pill-badge ${c.status === "ending" ? "pill-warn" : "pill-ok"}`}>
                        {c.status === "ending" ? "acabando" : "ativo"}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 min-h-8 text-xs text-ink-2">
                      {c.description || "Cupom verificado"}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                    <button
                      type="button"
                      onClick={() => copyCode(`cup:${c._id}`, c.code)}
                      aria-label={copied ? `Cupom ${c.code} copiado` : `Copiar cupom ${c.code}`}
                      className="inline-flex min-w-0 items-center gap-1.5 rounded-[8px] border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-xs font-bold text-ink transition hover:border-ink"
                    >
                      <Ticket className="h-3 w-3 shrink-0 text-info" />
                      <span className="truncate">{c.code}</span>
                      {copied ? (
                        <Check className="h-3 w-3 shrink-0 text-ok" />
                      ) : (
                        <Copy className="h-3 w-3 shrink-0 text-ink-3" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(reportedIds[c._id])}
                      onClick={() => void handleReportExpired(c._id)}
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-ink-3 transition hover:text-warn disabled:opacity-50"
                      title="Avisar que o cupom expirou"
                    >
                      <Flag className="h-3 w-3" />
                      <span>{reportedIds[c._id] ? "Reportado" : "Expirou?"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar oferta por produto ou marca..."
              aria-label="Buscar oferta por produto ou marca"
              className="field-input pl-10"
            />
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
                      : "border border-line-strong bg-surface text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="scroll-chips -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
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
      </section>

      {offers === undefined ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Carregando ofertas">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="surface-card overflow-hidden">
              <div className="aspect-[16/10] animate-pulse bg-subtle" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-4/5 animate-pulse rounded bg-subtle" />
                <div className="h-4 w-2/5 animate-pulse rounded bg-subtle" />
                <div className="h-8 w-24 animate-pulse rounded bg-subtle" />
              </div>
            </div>
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="surface-card p-12 text-center">
          <Tag className="mx-auto h-8 w-8 text-brand" />
          <p className="mt-3 text-[15px] font-semibold text-ink">Nenhuma oferta encontrada.</p>
          <p className="mt-1 text-xs text-ink-3">
            {search || selectedNiche || selectedStore
              ? "Nada bate com essa busca. Limpe os filtros para ver o que está na vitrine."
              : "A esteira ainda não publicou ofertas nesta vitrine."}
          </p>
          {(search || selectedNiche || selectedStore) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedNiche("");
                setSelectedStore("");
              }}
              className="btn-secondary mt-5"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => {
            const storeLabel = STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
            const couponCopied = copiedId === `ofr:${offer._id}`;
            return (
              <article key={offer._id} className="surface-card surface-card-hover flex flex-col overflow-hidden">
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-line bg-subtle">
                  {offer.imageUrl ? (
                    <img
                      src={offer.imageUrl}
                      alt={offer.title}
                      className="h-full w-full object-contain p-3"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-ink-3">
                      <Flame className="h-8 w-8 opacity-40" />
                    </div>
                  )}

                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                      {storeLabel}
                    </span>
                    {offer.discountPct ? (
                      <span className="rounded-full bg-brand px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                        -{offer.discountPct}%
                      </span>
                    ) : null}
                  </div>

                  {offer.isLowestPrice && (
                    <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-ok px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      <TrendingDown className="h-3 w-3" />
                      Menor preço
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h2 className="line-clamp-2 min-h-[44px] text-[15px] font-semibold leading-snug text-ink">
                      {offer.title}
                    </h2>

                    {offer.coupon && (
                      <button
                        type="button"
                        onClick={() => copyCode(`ofr:${offer._id}`, offer.coupon)}
                        aria-label={
                          couponCopied ? `Cupom ${offer.coupon} copiado` : `Copiar cupom ${offer.coupon}`
                        }
                        className="mt-3 inline-flex items-center gap-1.5 rounded-[8px] border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-xs text-ink transition hover:border-ink"
                      >
                        <span className="text-ink-3">Cupom:</span>
                        <span className="font-semibold">{offer.coupon}</span>
                        {couponCopied ? (
                          <Check className="h-3 w-3 text-ok" />
                        ) : (
                          <Copy className="h-3 w-3 text-ink-3" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-2 border-t border-line pt-4">
                    <div>
                      {offer.oldPrice && offer.oldPrice > offer.price ? (
                        <span className="block font-mono text-xs text-ink-3 line-through">
                          {formatBRL(offer.oldPrice)}
                        </span>
                      ) : null}
                      <span className="font-display text-2xl font-bold text-ink">
                        {offer.price > 0 ? formatBRL(offer.price) : "Ver preço"}
                      </span>
                    </div>

                    <a
                      href={`/ir/${offer._id}`}
                      target="_blank"
                      rel="noreferrer sponsored"
                      className="brand-glow inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-action px-4 text-sm font-semibold text-action-text transition hover:bg-action-strong"
                    >
                      <span>Pegar</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
