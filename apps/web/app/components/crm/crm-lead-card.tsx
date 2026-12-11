import { formatBRL } from "@rastreia.promo/core";
import { Check, Copy, MessageCircle, Plus, Send, Sparkles, Trash2, UserCheck } from "lucide-react";
import { useState } from "react";

export interface CrmOfferMatch {
  id: string;
  title: string;
  price: number;
  coupon?: string;
  urlAffiliate?: string;
  imageUrl?: string;
}

export interface CrmCardItem {
  id: string;
  source: "vip" | "subscriber";
  name: string;
  kindLabel: string;
  contactLabel: string;
  telegramUsername?: string;
  telegramChatId?: string;
  phone?: string;
  email?: string;
  desiredProduct: string;
  maxPrice: number;
  tags: string[];
  notes?: string;
  status: "active" | "notified" | "converted";
  monitorsCount?: number;
  categoriesCount?: number;
  matchedOffer?: CrmOfferMatch | null;
}

const AVATAR_COLORS = ["#F06526", "#2563EB", "#16A34A", "#9333EA", "#DB2777", "#0891B2"];

function getInitials(name: string): string {
  const parts = (name || "VIP").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase() || "VP";
}

function getAvatarColor(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]!;
}

const STATUS_LABELS: Record<CrmCardItem["status"], string> = {
  active: "ativo",
  notified: "avisado",
  converted: "comprou",
};

function buildDirectMessage(item: CrmCardItem, match: CrmOfferMatch): string {
  const firstName = item.name.trim().split(/\s+/)[0] || "";
  const lines = [
    `Oi${firstName ? `, ${firstName}` : ""}! Apareceu o que você pediu:`,
    "",
    match.title,
    match.price > 0 ? `Preço: ${formatBRL(match.price)}` : "",
    match.coupon ? `Cupom: ${match.coupon}` : "",
    match.urlAffiliate || "",
  ].filter(Boolean);
  return lines.join("\n");
}

export function CrmLeadCard({
  item,
  sending,
  onNotifyTelegram,
  onMarkNotified,
  onMarkConverted,
  onRemove,
}: {
  item: CrmCardItem;
  sending?: boolean;
  onNotifyTelegram?: (item: CrmCardItem, offer: CrmOfferMatch) => void;
  onMarkNotified?: (item: CrmCardItem) => void;
  onMarkConverted?: (item: CrmCardItem) => void;
  onRemove?: (item: CrmCardItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const match = item.matchedOffer ?? null;
  const color = getAvatarColor(item.name);
  const telegramHref = item.telegramUsername
    ? `https://t.me/${item.telegramUsername.replace(/^@/, "")}`
    : null;
  const whatsappDigits = (item.phone || "").replace(/\D/g, "");
  const whatsappHref = whatsappDigits
    ? match
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(buildDirectMessage(item, match))}`
      : `https://wa.me/${whatsappDigits}`
    : null;

  return (
    <article
      className={`surface-card surface-card-hover flex flex-col justify-between overflow-hidden ${
        match ? "ring-1 ring-ok/40" : ""
      }`}
    >
      {/* Top profile strip */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/50 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
            style={{ backgroundColor: color }}
          >
            {getInitials(item.name)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate font-display text-sm font-bold text-ink">{item.name}</p>
              <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-2">
                {item.kindLabel}
              </span>
            </div>
            <p className="truncate font-mono text-[11px] text-ink-3">
              {item.contactLabel || "Sem contato"}
            </p>
          </div>
        </div>

        <span
          className={`pill-badge ${
            match
              ? "pill-ok"
              : item.status === "converted"
                ? "pill-ok"
                : item.status === "notified"
                  ? "pill-info"
                  : ""
          }`}
        >
          {match ? "Achou!" : STATUS_LABELS[item.status]}
        </span>
      </div>

      {/* Request bubble */}
      <div className="flex-1 space-y-3 p-4">
        <div className="rounded-[12px] rounded-tl-none border border-line bg-canvas px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">
              {item.source === "vip" ? "Procurando" : "Monitoramento"}
            </p>
            {item.source === "subscriber" && (
              <span className="text-[11px] font-medium text-ink-3">
                {item.monitorsCount ?? 0} links · {item.categoriesCount ?? 0} categ.
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm font-bold text-ink">
            {item.desiredProduct || "Produto não informado"}
          </p>
          {item.maxPrice > 0 && (
            <p className="mt-1 text-xs font-semibold text-brand">
              Até {formatBRL(item.maxPrice)}
            </p>
          )}
          {item.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium text-ink-2"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {match ? (
          <div className="flex items-center gap-3 rounded-[12px] border border-ok/30 bg-ok-soft/60 p-3">
            {match.imageUrl ? (
              <img
                src={match.imageUrl}
                alt={match.title}
                className="size-14 shrink-0 rounded-[9px] border border-ok/20 bg-surface object-cover"
              />
            ) : (
              <div className="grid size-14 shrink-0 place-items-center rounded-[9px] bg-ok/15 text-ok">
                <Sparkles className="size-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-ok">
                <span>Oferta pronta</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-ink">{match.title}</p>
              <p className="num mt-1 text-xs font-extrabold text-ok">
                {match.price > 0 ? formatBRL(match.price) : "Em oferta"}{" "}
                {match.coupon ? `· ${match.coupon}` : ""}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-ink-3">
            {item.notes?.trim()
              ? item.notes
              : "Vigiando novas ofertas em tempo real — assim que bater o preço, aparece aqui."}
          </p>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas/40 px-4 py-3">
        {match && item.source === "vip" && item.telegramChatId && onNotifyTelegram ? (
          <button
            type="button"
            disabled={sending}
            onClick={() => onNotifyTelegram(item, match)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#0284c7] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-50"
          >
            <Send className="size-3.5" />
            <span>{sending ? "Enviando..." : "Enviar no Telegram"}</span>
          </button>
        ) : match && whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (item.source === "vip" && onMarkNotified) onMarkNotified(item);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#15803d]"
          >
            <Send className="size-3.5" />
            <span>Enviar no WhatsApp</span>
          </a>
        ) : match ? (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(buildDirectMessage(item, match));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
              if (item.source === "vip" && onMarkNotified) onMarkNotified(item);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
          >
            {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
            <span>{copied ? "Copiado!" : "Copiar oferta"}</span>
          </button>
        ) : telegramHref ? (
          <a
            href={telegramHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
          >
            <MessageCircle className="size-3.5 text-[#0284c7]" />
            <span>Abrir Telegram</span>
          </a>
        ) : whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
          >
            <MessageCircle className="size-3.5 text-[#16A34A]" />
            <span>Abrir WhatsApp</span>
          </a>
        ) : (
          <span className="flex-1 truncate text-xs text-ink-3">
            {item.email ? item.email : "Aguardando contato"}
          </span>
        )}

        {onMarkConverted && item.status !== "converted" && (
          <button
            type="button"
            onClick={() => onMarkConverted(item)}
            title="Marcar que comprou"
            className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-3 transition hover:text-ok"
          >
            <UserCheck className="size-3.5" />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(item)}
            title="Remover"
            className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-3 transition hover:text-err"
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}

export function CrmEmptyState({ onOpenCreate }: { onOpenCreate?: () => void }) {
  return (
    <div className="surface-card flex flex-col items-center justify-center p-12 text-center">
      <div className="grid size-11 place-items-center rounded-full bg-subtle text-ink-3">
        <Plus className="size-5" />
      </div>
      <p className="mt-3 text-sm font-semibold text-ink">Nenhum pedido VIP neste filtro</p>
      <p className="mt-1 max-w-md text-xs text-ink-3">
        Cadastre pedidos VIP ou conecte assinantes via Bot do Telegram e Web (/rastrear) para
        acompanhar matches automáticos de preço.
      </p>
      {onOpenCreate && (
        <button
          type="button"
          onClick={onOpenCreate}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-action px-4 text-xs font-semibold text-action-text transition hover:bg-action-strong"
        >
          <Plus className="size-3.5" />
          <span>Novo pedido VIP</span>
        </button>
      )}
    </div>
  );
}
