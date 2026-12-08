import { api } from "@promos.monster/backend/api";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useQuery } from "convex/react";
import { Check, Copy, ExternalLink, Flame } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";

export function meta() {
  return [{ title: "Link na Bio · Promos Monster" }];
}

export default function BioPage() {
  const config = useQuery(api.settings.getBioConfig);
  const offers = useQuery(api.offers.listBioOffers);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const brandName = config?.handle || config?.brandName || "@promosmonster";
  const accentColor = config?.color || "#b45309";

  function copyCoupon(id: string, code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8 text-foreground">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-col items-center text-center">
          {config?.logo ? (
            <img
              src={config.logo}
              alt={brandName}
              className="mb-3 h-14 max-w-[200px] object-contain"
            />
          ) : (
            <div
              className="mb-3 flex size-16 items-center justify-center rounded-full text-2xl font-bold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {brandName.replace(/^@/, "").slice(0, 1).toUpperCase()}
            </div>
          )}
          <h1 className="text-xl font-bold tracking-tight">{brandName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {offers && offers.length > 0
              ? `As ${offers.length} ofertas que passaram nos stories`
              : "Ofertas dos stories"}
          </p>
        </header>

        {offers === undefined ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>
        ) : offers.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Nenhuma oferta nos stories desta semana. Volte mais tarde.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {offers.map((offer) => {
              const storeName =
                STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
              const copied = copiedId === offer._id;
              return (
                <Card key={offer._id} className="overflow-hidden py-0">
                  <div className="relative aspect-square w-full border-b bg-white">
                    {offer.imageUrl ? (
                      <img
                        src={offer.imageUrl}
                        alt={offer.title}
                        className="h-full w-full object-contain p-4"
                        loading="lazy"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-muted-foreground">
                        <Flame className="size-8 opacity-40" />
                      </div>
                    )}
                    {offer.discountPct ? (
                      <Badge
                        className="absolute left-3 top-3 text-white"
                        style={{ backgroundColor: accentColor }}
                      >
                        -{offer.discountPct}%
                      </Badge>
                    ) : null}
                  </div>

                  <CardContent className="flex flex-col gap-2.5 p-4">
                    <span className="text-xs font-semibold" style={{ color: accentColor }}>
                      {storeName}
                    </span>
                    <h2 className="line-clamp-2 min-h-10 text-sm font-semibold leading-snug">
                      {offer.title}
                    </h2>
                    <div className="flex items-baseline gap-2">
                      {offer.price > 0 && (
                        <strong className="text-xl font-bold">{formatBRL(offer.price)}</strong>
                      )}
                      {offer.oldPrice && offer.oldPrice > offer.price ? (
                        <s className="text-xs text-muted-foreground">{formatBRL(offer.oldPrice)}</s>
                      ) : null}
                    </div>

                    {offer.coupon && (
                      <button
                        type="button"
                        onClick={() => copyCoupon(offer._id, offer.coupon)}
                        className="inline-flex w-fit items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1 font-mono text-xs"
                        style={{ borderColor: accentColor }}
                      >
                        <span>Cupom {offer.coupon}</span>
                        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                      </button>
                    )}

                    <Button
                      asChild
                      className="mt-1 w-full text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      <a href={`/ir/${offer._id}`} target="_blank" rel="noreferrer sponsored">
                        Ver na {storeName}
                        <ExternalLink className="size-3.5" />
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <footer className="pb-6 text-center text-xs text-muted-foreground">
          Preços e estoque podem mudar a qualquer momento. Contém links de afiliado.
        </footer>
      </div>
    </div>
  );
}
