import { api } from "@promos.monster/backend/api";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useQuery } from "convex/react";
import { Check, Copy, ExternalLink, Flame } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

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
    <div className="min-h-screen bg-canvas px-4 py-8 text-ink">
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
              className="mb-3 flex size-16 items-center justify-center rounded-full font-display text-2xl font-bold text-white shadow-[var(--shadow-card)]"
              style={{ backgroundColor: accentColor }}
            >
              {brandName.replace(/^@/, "").slice(0, 1).toUpperCase()}
            </div>
          )}
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">{brandName}</h1>
          <p className="mt-1 text-sm text-ink-2">
            {offers && offers.length > 0
              ? `As ${offers.length} ofertas que passaram nos stories`
              : "Ofertas dos stories"}
          </p>
        </header>

        {offers === undefined ? (
          <p className="py-12 text-center text-sm text-ink-3">Carregando...</p>
        ) : offers.length === 0 ? (
          <div className="surface-card flex flex-col items-center gap-4 px-6 py-12 text-center text-sm text-ink-2">
            <p>Nenhuma oferta nos stories desta semana. A vitrine pública segue atualizada.</p>
            <Link to="/" className="btn-secondary">
              Ver a vitrine
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {offers.map((offer) => {
              const storeName =
                STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
              const copied = copiedId === offer._id;
              return (
                <article key={offer._id} className="surface-card surface-card-hover flex flex-col overflow-hidden">
                  <div className="relative aspect-square w-full border-b border-line bg-white">
                    {offer.imageUrl ? (
                      <img
                        src={offer.imageUrl}
                        alt={offer.title}
                        className="h-full w-full object-contain p-4"
                        loading="lazy"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-ink-3">
                        <Flame className="size-8 opacity-40" />
                      </div>
                    )}
                    {offer.discountPct ? (
                      <span
                        className="pill-badge absolute left-3 top-3 text-white"
                        style={{ backgroundColor: accentColor }}
                      >
                        -{offer.discountPct}%
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
                    <div>
                      <span className="text-xs font-semibold" style={{ color: accentColor }}>
                        {storeName}
                      </span>
                      <h2 className="mt-1 line-clamp-2 min-h-10 text-sm font-semibold leading-snug text-ink">
                        {offer.title}
                      </h2>
                      <div className="mt-2 flex items-baseline gap-2">
                        {offer.price > 0 && (
                          <strong className="font-display text-xl font-bold text-ink">
                            {formatBRL(offer.price)}
                          </strong>
                        )}
                        {offer.oldPrice && offer.oldPrice > offer.price ? (
                          <s className="font-mono text-xs text-ink-3">{formatBRL(offer.oldPrice)}</s>
                        ) : null}
                      </div>

                      {offer.coupon && (
                        <button
                          type="button"
                          onClick={() => copyCoupon(offer._id, offer.coupon)}
                          aria-label={copied ? `Cupom ${offer.coupon} copiado` : `Copiar cupom ${offer.coupon}`}
                          className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-[8px] border border-dashed bg-subtle px-2.5 py-1 font-mono text-xs font-semibold text-ink"
                          style={{ borderColor: accentColor }}
                        >
                          <span>Cupom {offer.coupon}</span>
                          {copied ? <Check className="size-3 text-ok" /> : <Copy className="size-3 text-ink-3" />}
                        </button>
                      )}
                    </div>

                    <a
                      href={`/ir/${offer._id}`}
                      target="_blank"
                      rel="noreferrer sponsored"
                      className="btn-primary mt-1 w-full text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      <span>Ver na {storeName}</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <footer className="pb-6 text-center text-xs text-ink-3">
          Preços e estoque podem mudar a qualquer momento. Contém links de afiliado.
        </footer>
      </div>
    </div>
  );
}
