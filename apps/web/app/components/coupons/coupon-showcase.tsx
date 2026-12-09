import { STORE_NAMES, type DetectedStore } from "@promos.monster/core";
import { Check, ChevronDown, ChevronUp, Copy, Flag, Ticket } from "lucide-react";
import { useState } from "react";
import { STORE_STYLES, cleanInternalText, cleanPublicValidity } from "./coupon-art";
import type { CouponItem } from "./coupon-card";

export function CouponShowcase({
  coupons,
  onReportExpired,
  eyebrow = "PRÉVIA NA VITRINE · RADAR DE CUPONS ATIVOS",
  selectedStore = "",
  initialLimit = 8,
  compact = false,
}: {
  coupons: CouponItem[];
  onReportExpired?: (id: string) => Promise<void>;
  eyebrow?: string;
  selectedStore?: string;
  initialLimit?: number;
  compact?: boolean;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);

  const nonExpired = coupons.filter((c) => c.status !== "expired");
  if (nonExpired.length === 0) return null;

  const prioritized = selectedStore
    ? [
        ...nonExpired.filter((c) => c.store === selectedStore),
        ...nonExpired.filter((c) => c.store !== selectedStore),
      ]
    : nonExpired;

  const hasMore = !compact && prioritized.length > initialLimit;
  const visible = compact || expanded ? prioritized : prioritized.slice(0, initialLimit);

  function copy(c: CouponItem) {
    void navigator.clipboard?.writeText(c.code);
    setCopiedId(c._id);
    setTimeout(() => setCopiedId((cur) => (cur === c._id ? null : cur)), 1800);
  }

  async function report(id: string) {
    if (reportedIds.includes(id) || !onReportExpired) return;
    setReportedIds((prev) => [...prev, id]);
    await onReportExpired(id);
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <p className="eyebrow">{eyebrow}</p>
          <span className="num text-xs font-medium text-ink-3">
            {nonExpired.length} {nonExpired.length === 1 ? "disponível" : "disponíveis"}
          </span>
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2 transition hover:border-line-strong hover:text-ink"
          >
            <span>{expanded ? "Mostrar menos" : `Ver todos (${prioritized.length})`}</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        )}
      </div>

      <div
        className={
          compact
            ? "scroll-chips -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 sm:mx-0 sm:scroll-px-0 sm:px-0"
            : "grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        }
      >
        {visible.map((c) => {
          const storeLabel = STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store;
          const storeStyle = STORE_STYLES[c.store] || STORE_STYLES.outra!;
          const desc = cleanInternalText(c.description);
          const validity = cleanPublicValidity(c.validity);
          const copied = copiedId === c._id;
          const reported = reportedIds.includes(c._id);
          const isStoreMatch = Boolean(selectedStore && c.store === selectedStore);

          const metaParts = [
            c.minValue > 0 ? `Mín. R$ ${c.minValue.toFixed(0)}` : null,
            validity || null,
          ].filter(Boolean);

          return (
            <article
              key={c._id}
              className={`surface-card surface-card-hover relative flex flex-col justify-between overflow-hidden ${
                compact ? "w-[248px] shrink-0 snap-start" : ""
              } ${isStoreMatch ? "ring-1 ring-brand/45" : ""}`}
            >
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: storeStyle.bg }}
                aria-hidden="true"
              />

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: storeStyle.accent || storeStyle.bg }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{storeLabel}</span>
                    </span>
                    <span
                      className={`pill-badge shrink-0 ${c.status === "active" ? "pill-ok" : "pill-warn"}`}
                    >
                      {c.status === "active" ? "ativo" : "acabando"}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 min-h-8 text-xs leading-relaxed text-ink-2">
                    {desc || `Cupom verificado para compras na ${storeLabel}.`}
                  </p>

                  {metaParts.length > 0 && (
                    <p className="mt-1.5 truncate text-[11px] font-medium text-ink-3">
                      {metaParts.join(" · ")}
                    </p>
                  )}
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => copy(c)}
                    aria-label={
                      copied ? `Cupom ${c.code} copiado` : `Copiar cupom ${c.code}`
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-dashed border-line-strong bg-canvas px-3 py-2 font-mono text-xs font-bold tracking-wider text-ink transition hover:border-brand"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Ticket className="size-3.5 shrink-0 text-brand" />
                      <span className="truncate">{c.code}</span>
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 font-sans text-[11px] font-semibold tracking-normal ${
                        copied ? "text-ok" : "text-ink-3"
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="size-3.5" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </span>
                  </button>

                  {onReportExpired && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void report(c._id)}
                        disabled={reported}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-3 transition hover:text-warn disabled:opacity-50"
                        title="Avisar que o cupom expirou"
                      >
                        <Flag className="size-3" />
                        <span>{reported ? "Reportado" : "Expirou?"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
