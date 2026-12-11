import { STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import { ArrowUpRight, Check, Copy, Flame, Ticket } from "lucide-react";
import { useState } from "react";
import { STORE_STYLES } from "~/components/coupons/coupon-art";
import { formatRelativeTime, getContrastTextColor } from "~/components/public/public-helpers";

export interface TelegramLiveOffer {
  _id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  imageUrl: string;
  sentAt?: number;
  createdAt: number;
}

export function TelegramPaperPlaneIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M21.426 2.574a1.45 1.45 0 0 0-1.487-.236L2.46 9.39a1.45 1.45 0 0 0 .063 2.712l4.46 1.545 1.72 5.424a1.15 1.15 0 0 0 1.936.453l2.536-2.616 4.492 3.31a1.45 1.45 0 0 0 2.28-.882l2.426-14.79a1.45 1.45 0 0 0-.947-1.972ZM8.38 13.09l9.36-5.94-7.43 7.21a.75.75 0 0 0-.21.38l-.48 2.41-.99-3.13a.75.75 0 0 0-.25-.93Z" />
    </svg>
  );
}

const ILLUSTRATIVE_SAMPLE: TelegramLiveOffer = {
  _id: "sample",
  title: "Exemplo de alerta enviado no canal — Fone Bluetooth ANC com cupom verificado",
  store: "amazon",
  price: 249.9,
  oldPrice: 449.9,
  discountPct: 44,
  coupon: "EXEMPLO15",
  imageUrl: "",
  createdAt: 0,
};

export function TelegramFeedPreview({
  channelName,
  channelKind,
  channelPublicHandle,
  brandLogoUrl,
  accentColor,
  offers,
  ctaLabel,
  onJoinClick,
  onCopyCoupon,
}: {
  channelName: string;
  channelKind: "channel" | "group";
  channelPublicHandle?: string;
  brandLogoUrl?: string;
  accentColor: string;
  offers: TelegramLiveOffer[];
  ctaLabel: string;
  onJoinClick: () => void;
  onCopyCoupon?: (code: string) => void;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const accentFg = getContrastTextColor(accentColor);
  const visibleOffers = offers.slice(0, 3);
  const isIllustrative = visibleOffers.length === 0;
  const itemsToRender = isIllustrative ? [ILLUSTRATIVE_SAMPLE] : visibleOffers;

  function handleCopy(id: string, code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedId(id);
    onCopyCoupon?.(code);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  }

  return (
    <aside
      aria-label="Prévia das mensagens do canal no Telegram"
      className="surface-card overflow-hidden"
    >
      {/* Telegram channel frame header */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-subtle/60 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-bold shadow-xs"
            style={{ backgroundColor: accentColor, color: accentFg }}
          >
            {brandLogoUrl ? (
              <img src={brandLogoUrl} alt={channelName} className="size-full object-cover" />
            ) : (
              <TelegramPaperPlaneIcon className="size-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-bold leading-tight text-ink">
              {channelName}
            </p>
            <p className="mt-0.5 truncate text-xs text-ink-3">
              {channelPublicHandle || (channelKind === "group" ? "Grupo no Telegram" : "Canal no Telegram")}
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-1 text-[11px] font-semibold text-ok">
          <span className="size-1.5 rounded-full bg-ok pulse-dot" aria-hidden="true" />
          <span>{isIllustrative ? "Modelo" : "Ao vivo"}</span>
        </span>
      </div>

      {/* Message stream */}
      <div className="space-y-3 bg-canvas/55 p-3.5 sm:p-4">
        {itemsToRender.map((offer) => {
          const storeName =
            STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;
          const storeStyle = STORE_STYLES[offer.store] || STORE_STYLES.outra!;
          const relTime = isIllustrative
            ? "alerta ilustrativo"
            : formatRelativeTime(offer.sentAt ?? offer.createdAt);
          const copied = copiedId === offer._id;

          return (
            <article
              key={offer._id}
              className="rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-sm)]"
            >
              <div className="flex gap-3">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-white sm:size-[72px]">
                  {offer.imageUrl ? (
                    <img
                      src={offer.imageUrl}
                      alt={offer.title}
                      className="size-full object-contain p-1.5"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid size-full place-items-center bg-subtle text-ink-3">
                      <Flame className="size-5 opacity-50" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: storeStyle.accent || storeStyle.bg }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{storeName}</span>
                    </span>
                    {relTime && <span className="shrink-0 text-ink-3">{relTime}</span>}
                  </div>

                  <p className="mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
                    {offer.title}
                  </p>

                  <div className="mt-2 flex flex-wrap items-baseline gap-2">
                    {offer.price > 0 && (
                      <strong className="num font-display text-base font-extrabold text-ink">
                        {formatBRL(offer.price)}
                      </strong>
                    )}
                    {offer.oldPrice && offer.oldPrice > offer.price ? (
                      <s className="num text-[11px] text-ink-3">{formatBRL(offer.oldPrice)}</s>
                    ) : null}
                    {offer.discountPct && offer.discountPct > 0 ? (
                      <span
                        className="num rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: accentColor, color: accentFg }}
                      >
                        -{offer.discountPct}%
                      </span>
                    ) : null}
                  </div>

                  {offer.coupon && (
                    <button
                      type="button"
                      onClick={() => handleCopy(offer._id, offer.coupon)}
                      className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-[11px] font-semibold text-ink transition hover:border-brand"
                    >
                      <Ticket className="size-3 shrink-0 text-brand" />
                      <span className="truncate">{offer.coupon}</span>
                      {copied ? (
                        <Check className="size-3 shrink-0 text-ok" />
                      ) : (
                        <Copy className="size-3 shrink-0 text-ink-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Frame footer action */}
      <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 sm:px-5">
        <span className="text-xs text-ink-2">
          {isIllustrative
            ? "Alertas chegam com link direto de loja oficial"
            : "Últimas ofertas postadas direto no Telegram"}
        </span>
        <button
          type="button"
          onClick={onJoinClick}
          data-zaraz-location="feed"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand transition hover:text-brand-strong"
        >
          <span>{ctaLabel}</span>
          <ArrowUpRight className="size-3.5" />
        </button>
      </div>
    </aside>
  );
}
