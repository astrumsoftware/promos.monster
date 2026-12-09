import { STORE_NAMES, type DetectedStore } from "@promos.monster/core";
import { Check, Copy, Flag, Ticket } from "lucide-react";
import { useState } from "react";
import type { CouponItem } from "./coupon-card";
import { cleanInternalText } from "./coupon-art";

export function CouponShowcase({
  coupons,
  onReportExpired,
}: {
  coupons: CouponItem[];
  onReportExpired?: (id: string) => Promise<void>;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const visible = coupons.filter((c) => c.status !== "expired").slice(0, 8);
  if (visible.length === 0) return null;

  function copy(c: CouponItem) {
    void navigator.clipboard?.writeText(c.code);
    setCopiedId(c._id);
    setTimeout(() => setCopiedId((cur) => (cur === c._id ? null : cur)), 1500);
  }

  async function report(id: string) {
    if (reportedIds.includes(id) || !onReportExpired) return;
    setReportedIds((prev) => [...prev, id]);
    await onReportExpired(id);
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow">PRÉVIA NA VITRINE · RADAR DE CUPONS ATIVOS</p>
        <span className="num text-xs text-ink-3">{visible.length} disponíveis</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((c) => {
          const storeLabel = STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store;
          const desc = cleanInternalText(c.description);
          return (
            <div key={c._id} className="surface-card hatch-bg flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="pill-badge pill-info uppercase">{storeLabel}</span>
                  <span className={`pill-badge ${c.status === "active" ? "pill-ok" : "pill-warn"}`}>
                    {c.status === "active" ? "ativo" : "acabando"}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 min-h-8 text-xs text-ink-2">
                  {desc || `Cupom verificado para ${storeLabel}`}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <button
                  type="button"
                  onClick={() => copy(c)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-xs font-bold text-ink transition hover:border-ink"
                >
                  <Ticket className="size-3 text-info" />
                  <span>{c.code}</span>
                  {copiedId === c._id ? (
                    <Check className="size-3 text-ok" />
                  ) : (
                    <Copy className="size-3 text-ink-3" />
                  )}
                </button>

                {onReportExpired && (
                  <button
                    type="button"
                    onClick={() => void report(c._id)}
                    disabled={reportedIds.includes(c._id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-3 transition hover:text-warn disabled:opacity-50"
                    title="Avisar que o cupom expirou"
                  >
                    <Flag className="size-3" />
                    <span>{reportedIds.includes(c._id) ? "Reportado" : "Expirou?"}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
