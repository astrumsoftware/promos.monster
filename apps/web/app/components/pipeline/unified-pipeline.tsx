import type { Id } from "@rastreia.promo/backend/dataModel";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { NetworkBadge } from "./network-badges";

export type PipelineItemStatus = "queued" | "sent" | "discarded";

export interface UnifiedPipelineCard {
  offerId: Id<"offers">;
  title: string;
  store: string;
  price: number;
  discountPct: number | null;
  coupon: string;
  imageUrl: string;
  urlAffiliate: string;
  createdAt: number;
  channelId?: Id<"channels">;
  channelName: string;
  channelNetwork?: string;
  channelProvider?: string;
  reason?: string;
  updatedAt?: number;
  destinations?: Array<{
    channelId: Id<"channels">;
    channelName: string;
    status: PipelineItemStatus;
  }>;
}

export interface UnifiedPipelineData {
  arrived: UnifiedPipelineCard[];
  queued: UnifiedPipelineCard[];
  sent: UnifiedPipelineCard[];
  discarded: UnifiedPipelineCard[];
  totals: {
    arrived: number;
    queued: number;
    sent: number;
    discarded: number;
  };
}

export interface PipelineChannelSummary {
  _id: Id<"channels">;
  name: string;
  provider: "telegram" | "buffer" | "webhook";
  network: string;
  mode: "manual" | "auto";
  perCycle: number;
  intervalMin: number;
  active: boolean;
}

const DEST_STATUS_LABEL: Record<PipelineItemStatus, string> = {
  queued: "na fila",
  sent: "enviada",
  discarded: "não combinou",
};

function formatTime(ms: number) {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? `hoje ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
    : d.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function UnifiedPipeline({
  channels,
  selectedChannelId,
  onSelectChannel,
  data,
  busyKey,
  onDispatch,
  onMoveItem,
}: {
  channels: PipelineChannelSummary[];
  selectedChannelId: string;
  onSelectChannel: (id: string) => void;
  data: UnifiedPipelineData | null;
  busyKey: string | null;
  onDispatch: (card: UnifiedPipelineCard) => Promise<void>;
  onMoveItem: (card: UnifiedPipelineCard, status: "queued" | "discarded") => Promise<void>;
}) {
  const multipleChannels = channels.length > 1 && selectedChannelId === "all";
  const filteredChannel = channels.find((c) => c._id === selectedChannelId);
  const rhythmText = filteredChannel
    ? filteredChannel.mode === "auto"
      ? `Saem sozinhas: ${filteredChannel.perCycle} a cada ${filteredChannel.intervalMin} min.`
      : "O envio automático deste canal está desligado: você escolhe o que sai."
    : "Canais com envio automático ligado mandam sozinhos, no ritmo de cada um.";

  const columns: Array<{
    id: keyof Omit<UnifiedPipelineData, "totals">;
    number: string;
    title: string;
    help: string;
    color: string;
    empty: ReactNode;
  }> = [
    {
      id: "arrived",
      number: "1",
      title: "Chegaram",
      help: "Ofertas que as suas fontes acharam. Embaixo de cada uma: para qual canal ela foi.",
      color: "var(--sec-offers-fg)",
      empty:
        "Nenhuma oferta ainda. As fontes buscam sozinhas; você também pode clicar em Buscar ofertas agora.",
    },
    {
      id: "queued",
      number: "2",
      title: "Na fila",
      help: rhythmText,
      color: "var(--sec-queue-fg)",
      empty: channels.length ? (
        "Nada esperando. Quando chegar oferta que combina com um canal, ela aparece aqui."
      ) : (
        <>
          Conecte um canal Telegram em{" "}
          <Link to="/admin/connections" className="font-semibold text-brand hover:underline">
            Conexões
          </Link>{" "}
          ou uma rede em{" "}
          <Link to="/admin/social" className="font-semibold text-brand hover:underline">
            Outras Redes
          </Link>
          .
        </>
      ),
    },
    {
      id: "sent",
      number: "3",
      title: "Enviadas",
      help: "O que já foi para os canais, da mais nova para a mais antiga.",
      color: "var(--sec-groups-fg)",
      empty: "Nada enviado ainda.",
    },
    {
      id: "discarded",
      number: "×",
      title: "Não combinaram",
      help: "Não foram porque não batem com o que você configurou no canal. O motivo está em cada uma.",
      color: "var(--ink-3)",
      empty: "Nada por aqui.",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Filtro: todos os canais ou um só */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ink-2">Mostrar:</span>
        <button
          type="button"
          aria-pressed={selectedChannelId === "all"}
          onClick={() => onSelectChannel("all")}
          className={`h-9 rounded-full border px-4 text-xs font-semibold transition ${
            selectedChannelId === "all"
              ? "border-ink bg-ink text-canvas"
              : "border-line-strong bg-surface text-ink hover:bg-subtle"
          }`}
        >
          Todos os canais
        </button>
        {channels.map((ch) => {
          const active = selectedChannelId === ch._id;
          return (
            <button
              key={ch._id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectChannel(ch._id)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-xs font-semibold transition ${
                active
                  ? "border-ink bg-ink text-canvas"
                  : "border-line-strong bg-surface text-ink hover:bg-subtle"
              }`}
            >
              <NetworkBadge network={ch.network} size={22} />
              <span>{ch.name}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((col) => {
          const items = data?.[col.id] || [];
          return (
            <section
              key={col.id}
              className="surface-card relative flex min-h-[460px] flex-col overflow-hidden"
            >
              <header className="border-b border-line px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="display flex items-center gap-2 text-[15px] font-extrabold text-ink">
                    <span
                      className="grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: col.color }}
                    >
                      {col.number}
                    </span>
                    {col.title}
                  </h2>
                  <span className="num text-xl font-extrabold text-ink">
                    {data ? data.totals[col.id] : "–"}
                  </span>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-snug text-ink-2">{col.help}</p>
              </header>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-3" style={{ maxHeight: 680 }}>
                {data === null ? (
                  <p className="p-3 text-sm text-ink-3">Carregando...</p>
                ) : items.length === 0 ? (
                  <p className="rounded-[12px] bg-canvas p-4 text-center text-xs leading-relaxed text-ink-2">
                    {col.empty}
                  </p>
                ) : (
                  items.map((c) => {
                    const key = `${c.channelId}:${c.offerId}`;
                    const storeName =
                      STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store;
                    return (
                      <article
                        key={key}
                        className="rounded-[12px] border border-line bg-surface p-3"
                      >
                        <div className="flex gap-3">
                          {c.imageUrl ? (
                            <img
                              src={c.imageUrl}
                              alt=""
                              loading="lazy"
                              className="h-14 w-14 shrink-0 rounded-[9px] border border-line bg-white object-contain"
                            />
                          ) : (
                            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[9px] bg-subtle text-[10px] font-bold text-ink-3">
                              {storeName}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <a
                              href={c.urlAffiliate}
                              target="_blank"
                              rel="noreferrer"
                              className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink hover:underline"
                            >
                              {c.title}
                            </a>
                            <p className="num mt-1 text-xs text-ink-2">
                              <strong className="text-ink">
                                {c.price > 0 ? formatBRL(c.price) : "Ver oferta"}
                              </strong>
                              {c.discountPct ? (
                                <span className="text-ok"> · -{c.discountPct}%</span>
                              ) : null}
                              {` · ${storeName}`}
                            </p>
                          </div>
                        </div>

                        {col.id === "arrived" && (
                          <p className="mt-2 text-xs leading-relaxed text-ink-2">
                            {channels.length === 0
                              ? "Nenhum canal conectado ainda."
                              : !c.destinations || c.destinations.length === 0
                                ? "Separando..."
                                : c.destinations.map((d, i) => (
                                    <span key={d.channelId}>
                                      {i > 0 ? " · " : ""}
                                      <span className="font-semibold text-ink">
                                        {d.channelName}
                                      </span>{" "}
                                      <span
                                        className={
                                          d.status === "discarded"
                                            ? "text-ink-3"
                                            : d.status === "sent"
                                              ? "text-ok"
                                              : "text-brand"
                                        }
                                      >
                                        {DEST_STATUS_LABEL[d.status]}
                                      </span>
                                    </span>
                                  ))}
                          </p>
                        )}

                        {col.id === "queued" && (
                          <>
                            {multipleChannels && (
                              <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-2">
                                <NetworkBadge network={c.channelNetwork || "telegram"} size={16} />
                                <span>
                                  Para <strong className="text-ink">{c.channelName}</strong>
                                </span>
                              </p>
                            )}
                            <div className="mt-2.5 flex gap-2">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void onDispatch(c)}
                                className="h-8 flex-1 rounded-full bg-action text-xs font-bold text-action-text transition hover:bg-action-strong disabled:opacity-50"
                              >
                                {busyKey === key ? "Enviando..." : "Enviar agora"}
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void onMoveItem(c, "discarded")}
                                className="h-8 rounded-full border border-line-strong px-3 text-xs font-semibold text-ink-2 hover:text-ink disabled:opacity-50"
                              >
                                Não enviar
                              </button>
                            </div>
                          </>
                        )}

                        {col.id === "sent" && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-2">
                            {multipleChannels && (
                              <>
                                <NetworkBadge network={c.channelNetwork || "telegram"} size={16} />
                                <strong className="text-ink">{c.channelName}</strong>
                                <span>·</span>
                              </>
                            )}
                            <span>{formatTime(c.updatedAt ?? c.createdAt)}</span>
                          </p>
                        )}

                        {col.id === "discarded" && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-ink-2">
                              {multipleChannels && (
                                <>
                                  <strong className="text-ink">{c.channelName}</strong>:{" "}
                                </>
                              )}
                              {c.reason || "Não combinou"}
                            </p>
                            {c.reason !== "Sem link oficial de loja" && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void onMoveItem(c, "queued")}
                                className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
                              >
                                Mandar pra fila
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
