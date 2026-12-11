import { STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import { ArrowUpRight, Check, Copy, Flame, Ticket, TrendingDown } from "lucide-react";
import { STORE_STYLES } from "~/components/coupons/coupon-art";
import { formatRelativeTime } from "./public-helpers";

export interface PublicOfferItem {
  _id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  imageUrl: string;
  isLowestPrice?: boolean;
  sentAt?: number;
  createdAt: number;
}

export function OfferCard({
  offer,
  copied,
  onCopyCoupon,
}: {
  offer: PublicOfferItem;
  copied: boolean;
  onCopyCoupon: (code: string) => void;
}) {
  const storeLabel = STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
  const storeStyle = STORE_STYLES[offer.store] || STORE_STYLES.outra!;
  const dotColor = storeStyle.accent || storeStyle.bg || "#b45309";
  const relativeTime = formatRelativeTime(offer.sentAt ?? offer.createdAt);
  const href = `/ir/${offer._id}`;

  return (
    <article className="group surface-card surface-card-hover flex flex-col overflow-hidden">
      <a
        href={href}
        target="_blank"
        rel="noreferrer sponsored"
        aria-label={`Abrir oferta ${offer.title} na ${storeLabel}`}
        className="relative block aspect-[16/10] w-full overflow-hidden border-b border-line bg-white"
      >
        {offer.imageUrl ? (
          <img
            src={offer.imageUrl}
            alt={offer.title}
            className="h-full w-full object-contain p-4 transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-subtle text-ink-3">
            <Flame className="h-8 w-8 opacity-40" />
          </div>
        )}

        {offer.discountPct && offer.discountPct > 0 ? (
          <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-xs">
            -{offer.discountPct}%
          </span>
        ) : null}

        {offer.isLowestPrice && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-ok px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
            <TrendingDown className="h-3 w-3" />
            <span>Menor preço</span>
          </span>
        )}
      </a>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink-2">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
                aria-hidden="true"
              />
              <span className="truncate">{storeLabel}</span>
            </span>
            {relativeTime && (
              <span className="shrink-0 font-medium text-ink-3">{relativeTime}</span>
            )}
          </div>

          <a href={href} target="_blank" rel="noreferrer sponsored" className="block">
            <h2 className="mt-1.5 line-clamp-2 min-h-[42px] text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-brand">
              {offer.title}
            </h2>
          </a>

          {offer.coupon && (
            <button
              type="button"
              onClick={() => onCopyCoupon(offer.coupon)}
              aria-label={copied ? `Cupom ${offer.coupon} copiado` : `Copiar cupom ${offer.coupon}`}
              className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-[9px] border border-dashed border-line-strong bg-subtle/80 px-2.5 py-1.5 font-mono text-xs text-ink transition hover:border-brand"
            >
              <Ticket className="h-3.5 w-3.5 shrink-0 text-brand" />
              <span className="truncate font-semibold">{offer.coupon}</span>
              {copied ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ok">
                  <Check className="h-3 w-3" />
                  Copiado!
                </span>
              ) : (
                <Copy className="h-3 w-3 shrink-0 text-ink-3" />
              )}
            </button>
          )}
        </div>

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3.5">
          <div className="min-w-0">
            {offer.oldPrice && offer.oldPrice > offer.price ? (
              <span className="block font-mono text-xs text-ink-3 line-through">
                {formatBRL(offer.oldPrice)}
              </span>
            ) : null}
            <span className="font-display block truncate text-[22px] font-extrabold leading-none tracking-tight text-ink tabular-nums sm:text-2xl">
              {offer.price > 0 ? formatBRL(offer.price) : "Ver preço"}
            </span>
          </div>

          <a
            href={href}
            target="_blank"
            rel="noreferrer sponsored"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[11px] bg-action px-4 text-[13.5px] font-semibold text-action-text shadow-xs transition hover:bg-action-strong"
          >
            <span>Pegar</span>
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function OfferCardSkeleton() {
  return (
    <div className="surface-card overflow-hidden">
      <div className="aspect-[16/10] animate-pulse bg-subtle" />
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="h-3 w-20 animate-pulse rounded bg-subtle" />
          <div className="h-3 w-12 animate-pulse rounded bg-subtle" />
        </div>
        <div className="space-y-1.5">
          <div className="h-4 w-11/12 animate-pulse rounded bg-subtle" />
          <div className="h-4 w-3/5 animate-pulse rounded bg-subtle" />
        </div>
        <div className="flex items-end justify-between border-t border-line pt-3.5">
          <div className="h-7 w-24 animate-pulse rounded bg-subtle" />
          <div className="h-10 w-24 animate-pulse rounded-[11px] bg-subtle" />
        </div>
      </div>
    </div>
  );
}
