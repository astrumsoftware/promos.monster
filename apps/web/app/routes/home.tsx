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
  Flame,
  Search,
  Tag,
  TicketPercent,
  TrendingDown,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";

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

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="space-y-2">
          <Badge variant="secondary">
            {vitrineConfig?.brandHandle || "@promosmonster"} · Vitrine ao vivo
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {vitrineConfig?.vitrineName || "Ofertas verificadas do dia"}
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
            {vitrineConfig?.vitrineSubtitle ||
              "Promoções garimpadas com link direto de loja oficial, cupons ativos e alertas de queda de preço."}
          </p>
        </div>

        <Button size="lg" asChild>
          <Link to="/rastrear">
            <BellRing className="size-4" />
            Rastrear produto
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>

      {coupons && coupons.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <TicketPercent className="size-4 text-primary" />
            <h2 className="text-base font-semibold">Radar de Cupons Ativos</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {coupons.map((c) => {
              const copied = copiedId === `cup:${c._id}`;
              return (
                <Card key={c._id} className="gap-3 py-4">
                  <CardContent className="space-y-2.5 px-4">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline">
                        {STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store}
                      </Badge>
                      {c.status === "ending" && (
                        <Badge variant="destructive">Acabando</Badge>
                      )}
                    </div>
                    <p className="line-clamp-2 min-h-9 text-xs text-muted-foreground">
                      {c.description || "Cupom verificado"}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => copyCode(`cup:${c._id}`, c.code)}
                        className="inline-flex flex-1 items-center justify-between rounded-md border border-dashed px-2.5 py-1.5 font-mono text-xs font-semibold hover:bg-muted"
                      >
                        <span>{c.code}</span>
                        {copied ? (
                          <Check className="size-3.5 text-primary" />
                        ) : (
                          <Copy className="size-3.5 text-muted-foreground" />
                        )}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] text-muted-foreground"
                        disabled={Boolean(reportedIds[c._id])}
                        onClick={() => void handleReportExpired(c._id)}
                      >
                        {reportedIds[c._id] ? "Reportado" : "Expirou?"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar oferta por produto ou marca..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STORE_FILTERS.map((st) => (
              <Button
                key={st.id || "all"}
                size="sm"
                variant={selectedStore === st.id ? "default" : "outline"}
                onClick={() => setSelectedStore(st.id)}
              >
                {st.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={selectedNiche === "" ? "default" : "outline"}
            onClick={() => setSelectedNiche("")}
          >
            Todos os nichos
          </Button>
          {NICHES.map((niche) => (
            <Button
              key={niche.id}
              size="sm"
              variant={selectedNiche === niche.id ? "default" : "outline"}
              onClick={() => setSelectedNiche(niche.id === selectedNiche ? "" : niche.id)}
            >
              {niche.name}
            </Button>
          ))}
        </div>
      </section>

      {offers === undefined ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          Carregando ofertas...
        </div>
      ) : offers.length === 0 ? (
        <Card>
          <CardHeader className="items-center text-center">
            <Tag className="size-8 text-primary" />
            <CardTitle>Nenhuma oferta encontrada</CardTitle>
            <CardDescription>
              Tente limpar os filtros ou aguarde os próximos envios da esteira.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => {
            const storeLabel = STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
            const couponCopied = copiedId === `ofr:${offer._id}`;
            return (
              <Card key={offer._id} className="flex flex-col overflow-hidden py-0">
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b bg-muted/40">
                  {offer.imageUrl ? (
                    <img
                      src={offer.imageUrl}
                      alt={offer.title}
                      className="h-full w-full object-contain p-3"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-muted-foreground">
                      <Flame className="size-8 opacity-40" />
                    </div>
                  )}

                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <Badge className="bg-black/80 text-white hover:bg-black/80">{storeLabel}</Badge>
                    {offer.discountPct ? (
                      <Badge variant="default">-{offer.discountPct}%</Badge>
                    ) : null}
                  </div>

                  {offer.isLowestPrice && (
                    <Badge className="absolute right-3 top-3 bg-emerald-600 text-white hover:bg-emerald-600">
                      <TrendingDown className="size-3" />
                      Menor preço
                    </Badge>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div className="space-y-3">
                    <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-snug">
                      {offer.title}
                    </h3>

                    {offer.coupon && (
                      <button
                        type="button"
                        onClick={() => copyCode(`ofr:${offer._id}`, offer.coupon)}
                        className="inline-flex items-center gap-2 rounded-md border border-dashed bg-muted/40 px-2.5 py-1 font-mono text-xs hover:bg-muted"
                      >
                        <span className="text-muted-foreground">Cupom:</span>
                        <span className="font-semibold">{offer.coupon}</span>
                        {couponCopied ? (
                          <Check className="size-3 text-primary" />
                        ) : (
                          <Copy className="size-3 text-muted-foreground" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-2 border-t pt-4">
                    <div>
                      {offer.oldPrice && offer.oldPrice > offer.price ? (
                        <span className="block font-mono text-xs text-muted-foreground line-through">
                          {formatBRL(offer.oldPrice)}
                        </span>
                      ) : null}
                      <span className="text-2xl font-bold tracking-tight">
                        {offer.price > 0 ? formatBRL(offer.price) : "Ver preço"}
                      </span>
                    </div>

                    <Button asChild>
                      <a href={`/ir/${offer._id}`} target="_blank" rel="noreferrer sponsored">
                        Pegar
                        <ArrowUpRight className="size-4" />
                      </a>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}
