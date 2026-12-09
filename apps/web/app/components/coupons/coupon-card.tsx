import { AlertTriangle, Check, Copy, RotateCcw, Send, Trash2 } from "lucide-react";
import { STORE_STYLES, cleanInternalText, cleanPublicValidity } from "./coupon-art";

export interface CouponItem {
  _id: string;
  code: string;
  store: string;
  description: string;
  minValue: number;
  status: "active" | "ending" | "expired";
  expiredReports: number;
  validity: string;
}

const STATUS_LABEL: Record<CouponItem["status"], string> = {
  active: "ativo",
  ending: "acabando",
  expired: "expirado",
};

export function CouponCard({
  coupon,
  copied,
  onCopy,
  onDispatch,
  onStatusChange,
  onRemove,
}: {
  coupon: CouponItem;
  copied: boolean;
  onCopy: (c: CouponItem) => void;
  onDispatch: (c: CouponItem) => void;
  onStatusChange: (id: string, status: CouponItem["status"]) => void;
  onRemove: (id: string) => void;
}) {
  const st = STORE_STYLES[coupon.store] || STORE_STYLES.outra!;
  const cleanValidity = cleanPublicValidity(coupon.validity);
  const cleanDesc = cleanInternalText(coupon.description);

  return (
    <article className="surface-card surface-card-hover flex flex-col justify-between overflow-hidden">
      {/* Store header strip */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{ backgroundColor: st.bg, color: st.fg }}
      >
        {st.logoUrl ? (
          <span
            className={`inline-flex items-center ${
              st.needsLightPill ? "rounded-md bg-white px-2 py-1" : ""
            }`}
          >
            <img
              src={st.logoUrl}
              alt={st.name}
              className="h-6 w-auto max-w-[130px] object-contain"
            />
          </span>
        ) : (
          <span className="text-xs font-bold tracking-wide">{st.name}</span>
        )}

        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
            coupon.status === "active"
              ? "bg-white/95 text-[#15803d]"
              : coupon.status === "ending"
                ? "bg-white/95 text-[#a16207]"
                : "bg-white/95 text-[#be123c]"
          }`}
        >
          {STATUS_LABEL[coupon.status]}
        </span>
      </div>

      {/* Centered code & rules */}
      <div className="flex flex-1 flex-col items-center justify-center p-5 text-center">
        <button
          type="button"
          onClick={() => onCopy(coupon)}
          title="Clique para copiar"
          className="group flex w-full items-center justify-center gap-2.5 rounded-[12px] border border-dashed border-line-strong bg-canvas px-4 py-4 transition hover:border-brand"
        >
          <span className="font-mono text-2xl font-extrabold tracking-wider text-ink">
            {coupon.code}
          </span>
          {copied ? (
            <Check className="size-4 text-ok" />
          ) : (
            <Copy className="size-4 text-ink-3 group-hover:text-brand" />
          )}
        </button>

        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-2">
          {cleanDesc || `Cupom ativo para compras na ${st.name}.`}
        </p>

        {(coupon.minValue > 0 || cleanValidity || coupon.expiredReports > 0) && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-ink-3">
            {coupon.minValue > 0 && <span>Mín. R$ {coupon.minValue.toFixed(0)}</span>}
            {cleanValidity && <span>· {cleanValidity}</span>}
            {coupon.expiredReports > 0 && (
              <span className="rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">
                {coupon.expiredReports} reporte(s)
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas/40 px-4 py-3">
        <button
          type="button"
          onClick={() => onDispatch(coupon)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-action px-3 py-2 text-xs font-semibold text-action-text transition hover:bg-action-strong"
        >
          <Send className="size-3.5" />
          <span>Disparar com arte</span>
        </button>

        <select
          aria-label={`Status do cupom ${coupon.code}`}
          value={coupon.status}
          onChange={(e) => onStatusChange(coupon._id, e.target.value as CouponItem["status"])}
          className="h-8 rounded-[8px] border border-line bg-surface px-2 text-[11px] font-semibold text-ink-2 outline-none transition focus:border-brand"
        >
          <option value="active">Ativo</option>
          <option value="ending">Acabando</option>
          <option value="expired">Expirado</option>
        </select>

        {coupon.status !== "expired" ? (
          <button
            type="button"
            onClick={() => onStatusChange(coupon._id, "expired")}
            title="Marcar como expirado"
            className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-3 transition hover:text-err"
          >
            <AlertTriangle className="size-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStatusChange(coupon._id, "active")}
            title="Reativar cupom"
            className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-3 transition hover:text-ok"
          >
            <RotateCcw className="size-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onRemove(coupon._id)}
          title="Excluir"
          className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-3 transition hover:text-err"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </article>
  );
}
