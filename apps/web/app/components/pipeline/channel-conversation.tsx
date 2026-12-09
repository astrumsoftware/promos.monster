import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { NICHES, OFFICIAL_STORES, STORE_NAMES, formatBRL } from "@promos.monster/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { ArrowLeft, Check } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Drawer } from "~/components/ui/drawer";
import { NetworkBadge, networkLabel } from "./network-badges";

export interface ChannelDoc {
  _id: Id<"channels">;
  name: string;
  provider: "telegram" | "buffer" | "webhook";
  network: string;
  niches: string[];
  stores: string[];
  mode: "manual" | "auto";
  minDiscount: number;
  minPrice: number;
  maxPrice: number;
  perCycle: number;
  intervalMin: number;
  active: boolean;
}

export interface ChannelSummaryItem {
  channelId: Id<"channels">;
  sentToday: number;
  queuedCount: number;
  discardedCount: number;
}

function formatShortTime(ms: number) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g).map((part, j) => {
            if (/^\*[^*]+\*$/.test(part)) return <strong key={j}>{part.slice(1, -1)}</strong>;
            if (/^_[^_]+_$/.test(part)) return <em key={j}>{part.slice(1, -1)}</em>;
            if (/^~[^~]+~$/.test(part)) return <s key={j}>{part.slice(1, -1)}</s>;
            if (/^https?:\/\//.test(part)) {
              return (
                <a
                  key={j}
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-sky-600 underline dark:text-sky-400"
                >
                  {part}
                </a>
              );
            }
            return <Fragment key={j}>{part}</Fragment>;
          })}
          {i < lines.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  );
}

function BigToggleSwitch({
  on,
  onToggle,
  label,
}: {
  on: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 text-xs font-bold"
    >
      <span
        className={`relative inline-block h-7 w-12 shrink-0 rounded-full transition-colors ${
          on ? "bg-ok" : "bg-line-strong"
        }`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            on ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
      <span className={on ? "text-ink" : "text-ink-3"}>{on ? "Ligado" : "Desligado"}</span>
    </button>
  );
}

const NICHE_NAME = new Map(NICHES.map((n) => [n.id, n.name]));

function channelSummaryText(ch: ChannelDoc): string {
  const nicheText = ch.niches.length
    ? ch.niches.map((id) => NICHE_NAME.get(id) || id).join(", ")
    : "Todos os tipos de oferta";
  const parts = [nicheText];
  if (ch.minDiscount > 0) parts.push(`a partir de ${ch.minDiscount}% de desconto`);
  if (ch.minPrice > 0 || ch.maxPrice > 0) {
    parts.push(
      ch.maxPrice > 0
        ? `de R$ ${ch.minPrice || 0} a R$ ${ch.maxPrice}`
        : `a partir de R$ ${ch.minPrice}`
    );
  }
  parts.push(`${ch.perCycle} a cada ${ch.intervalMin} min`);
  return parts.join(" · ");
}

export function ChannelConversationView({
  channels,
  summary,
  testMode,
  onFeedback,
}: {
  channels: ChannelDoc[];
  summary: ChannelSummaryItem[];
  testMode: boolean;
  onFeedback: (msg: string, isAlert?: boolean) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const summaryMap = useMemo(
    () => new Map(summary.map((s) => [s.channelId, s])),
    [summary]
  );

  useEffect(() => {
    const first = channels[0];
    if (!selectedId && first) setSelectedId(first._id);
    if (selectedId && !channels.some((c) => c._id === selectedId)) {
      setSelectedId(first?._id || "");
    }
  }, [channels, selectedId]);

  const current = channels.find((c) => c._id === selectedId) || null;

  return (
    <div className="surface-card grid h-[calc(100dvh-300px)] min-h-[540px] grid-cols-1 overflow-hidden md:grid-cols-[320px_minmax(0,1fr)]">
      {/* LISTA DE CANAIS */}
      <aside
        className={`flex min-h-0 flex-col border-line md:border-r ${
          mobileOpen ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="display text-base font-bold text-ink">Canais conectados</h2>
          <Link
            to="/admin/connections"
            className="text-xs font-semibold text-brand hover:underline"
          >
            + Conectar
          </Link>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {channels.length === 0 ? (
            <div className="m-4 rounded-[12px] border border-line bg-canvas p-4">
              <p className="text-sm font-bold text-ink">Nenhum canal conectado</p>
              <p className="mt-1 text-xs text-ink-2">
                Conecte um bot/grupo do Telegram em Conexões ou uma rede social em Outras Redes.
              </p>
            </div>
          ) : (
            <ul>
              {channels.map((ch) => {
                const active = ch._id === current?._id;
                const isAuto = ch.mode === "auto";
                const st = summaryMap.get(ch._id);
                return (
                  <li key={ch._id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(ch._id);
                        setMobileOpen(true);
                      }}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                        active ? "bg-brand-soft/75" : "hover:bg-subtle/50"
                      }`}
                    >
                      <NetworkBadge network={ch.network} size={42} />
                      <span className="min-w-0 flex-1 border-b border-line pb-3">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14.5px] font-semibold text-ink">
                            {ch.name}
                          </span>
                          <span className="num shrink-0 text-xs text-ink-3">
                            {st?.sentToday ?? 0} hoje
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs ${
                              isAuto ? "font-semibold text-ok" : "text-ink-3"
                            }`}
                          >
                            {isAuto ? "Automático ligado" : "Modo manual"} ·{" "}
                            {networkLabel(ch.network)}
                          </span>
                          {(st?.queuedCount ?? 0) > 0 && (
                            <span
                              className="num grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white"
                              title={`${st?.queuedCount} ofertas na fila`}
                            >
                              {st?.queuedCount}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* CONVERSA / STREAM DO CANAL */}
      <section className={`min-h-0 flex-col ${mobileOpen ? "flex" : "hidden md:flex"}`}>
        {current ? (
          <ChannelThread
            key={current._id}
            channel={current}
            testMode={testMode}
            onBack={() => setMobileOpen(false)}
            onFeedback={onFeedback}
          />
        ) : (
          <div className="grid flex-1 place-items-center bg-canvas p-8 text-center">
            <div>
              <p className="display text-lg font-bold text-ink">Escolha um canal</p>
              <p className="mt-1 text-sm text-ink-2">
                As ofertas enviadas e na fila aparecem aqui como conversa.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function ChannelThread({
  channel,
  testMode,
  onBack,
  onFeedback,
}: {
  channel: ChannelDoc;
  testMode: boolean;
  onBack: () => void;
  onFeedback: (msg: string, isAlert?: boolean) => void;
}) {
  const queue = useQuery(api.channels.getQueue, { channelId: channel._id });
  const updateChannel = useMutation(api.channels.update);
  const moveQueueItem = useMutation(api.channels.moveQueueItem);
  const dispatchOffer = useAction(api.dispatcher.dispatchOfferToChannel);

  const [markedIds, setMarkedIds] = useState<Id<"offers">[]>([]);
  const [sending, setSending] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [discardedOpen, setDiscardedOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const initialScrolled = useRef(false);

  useEffect(() => {
    if (queue && !initialScrolled.current) {
      initialScrolled.current = true;
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [queue]);

  const sentItems = useMemo(() => [...(queue?.sent || [])].reverse(), [queue?.sent]);
  const queuedItems = queue?.queued || [];
  const discardedItems = queue?.discarded || [];

  async function toggleAutoMode() {
    const nextMode = channel.mode === "auto" ? "manual" : "auto";
    await updateChannel({ id: channel._id, mode: nextMode });
    onFeedback(
      nextMode === "auto"
        ? `Envio automático ligado: ${channel.perCycle} oferta(s) a cada ${channel.intervalMin} min em ${channel.name}.`
        : `Envio automático desligado em ${channel.name}.`
    );
  }

  async function sendOfferIds(ids: Id<"offers">[]) {
    if (ids.length === 0) return;
    setSending(true);
    let sent = 0;
    let lastError = "";
    try {
      for (const offerId of ids) {
        const res = await dispatchOffer({ channelId: channel._id, offerId });
        if (res.sent > 0) sent++;
        else {
          lastError = res.detail || "Não foi possível enviar.";
          break;
        }
      }
      setMarkedIds([]);
      if (sent > 0) {
        onFeedback(
          `${sent === 1 ? "Oferta enviada" : `${sent} ofertas enviadas`} para ${channel.name}.`
        );
      }
      if (lastError) onFeedback(lastError, true);
    } finally {
      setSending(false);
      endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }

  async function discardOfferIds(ids: Id<"offers">[]) {
    setMarkedIds([]);
    for (const offerId of ids) {
      await moveQueueItem({ channelId: channel._id, offerId, status: "discarded" });
    }
  }

  function toggleMark(id: Id<"offers">) {
    setMarkedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-3 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar para a lista de canais"
          className="grid h-9 w-9 place-items-center rounded-full text-ink hover:bg-subtle md:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <NetworkBadge network={channel.network} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-ink">{channel.name}</p>
          <p className="line-clamp-1 text-xs text-ink-2">{channelSummaryText(channel)}</p>
        </div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-ink-2">Automático</span>
            <BigToggleSwitch
              on={channel.mode === "auto"}
              onToggle={() => void toggleAutoMode()}
              label="Envio automático"
            />
          </div>
          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="btn-secondary !min-h-[36px] !rounded-full !px-4 text-xs"
          >
            Configurar
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[#efeae2]/70 px-3 py-4 dark:bg-[#141210] sm:px-6">
        {testMode && (
          <p className="mx-auto mb-3 w-fit rounded-[8px] bg-warn-soft px-3 py-1.5 text-center text-xs font-semibold text-warn">
            Modo simulação: nada é enviado de verdade
          </p>
        )}

        {queue === undefined ? (
          <p className="py-10 text-center text-sm text-ink-3">Carregando...</p>
        ) : (
          <>
            {sentItems.length === 0 && (
              <p className="mx-auto mb-4 w-fit max-w-sm rounded-[10px] bg-surface/90 px-3.5 py-2 text-center text-xs text-ink-2 shadow-xs">
                Nada enviado para este canal ainda. As ofertas enviadas aparecem aqui como histórico.
              </p>
            )}

            <div className="space-y-2.5">
              {sentItems.map((i) => (
                <div key={i.queueId} className="flex justify-end">
                  <div className="max-w-[min(420px,88%)] rounded-[12px] rounded-tr-none bg-[#d9fdd3] p-2 text-[13.5px] leading-snug text-[#111b21] shadow-xs dark:bg-[#005c4b] dark:text-[#e9edef]">
                    {i.imageUrl && (
                      <img
                        src={i.imageUrl}
                        alt=""
                        loading="lazy"
                        className="mb-1.5 h-36 w-full rounded-[8px] bg-white object-contain"
                      />
                    )}
                    <div className="whitespace-pre-wrap break-words px-1">
                      <FormattedMessageText text={i.message || i.title} />
                    </div>
                    <p className="mt-1 flex items-center justify-end gap-1 px-1 text-[10.5px] opacity-70">
                      {formatShortTime(i.updatedAt)}
                      <Check className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <p className="mx-auto mb-3 w-fit rounded-[8px] bg-surface/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-ink-2 shadow-xs">
                {queuedItems.length
                  ? `Próximas a sair (${queue.totals.queued})${
                      channel.mode === "auto"
                        ? ` · ${channel.perCycle} a cada ${channel.intervalMin} min`
                        : ""
                    }`
                  : "Nenhuma oferta esperando agora"}
              </p>
              <div className="space-y-2.5">
                {queuedItems.map((i) => {
                  const marked = markedIds.includes(i.offerId);
                  return (
                    <div key={i.queueId} className="flex items-start justify-end gap-2">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={marked}
                        aria-label={`Marcar ${i.title}`}
                        onClick={() => toggleMark(i.offerId)}
                        className={`mt-3 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
                          marked
                            ? "border-ok bg-ok text-white"
                            : "border-line-strong bg-surface hover:border-ok"
                        }`}
                      >
                        {marked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </button>
                      <div
                        className={`max-w-[min(420px,85%)] rounded-[12px] border-2 border-dashed bg-surface p-2 text-[13.5px] leading-snug text-ink shadow-xs ${
                          marked ? "border-ok" : "border-line-strong"
                        }`}
                      >
                        {i.imageUrl && (
                          <img
                            src={i.imageUrl}
                            alt=""
                            loading="lazy"
                            className="mb-1.5 h-36 w-full rounded-[8px] bg-white object-contain"
                          />
                        )}
                        <div className="line-clamp-6 whitespace-pre-wrap break-words px-1">
                          <FormattedMessageText text={i.message || i.title} />
                        </div>
                        <div className="mt-2.5 flex gap-2 px-1 pb-0.5">
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void sendOfferIds([i.offerId])}
                            className="h-8 flex-1 rounded-full bg-ok text-xs font-bold text-white transition hover:brightness-95 disabled:opacity-50"
                          >
                            Enviar agora
                          </button>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void discardOfferIds([i.offerId])}
                            className="h-8 rounded-full border border-line-strong px-3.5 text-xs font-semibold text-ink-2 hover:bg-subtle"
                          >
                            Não enviar
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div ref={endRef} />
          </>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-3 py-2.5 sm:px-4">
        {markedIds.length > 0 ? (
          <>
            <span className="text-sm font-semibold text-ink">
              {markedIds.length} marcada{markedIds.length > 1 ? "s" : ""}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMarkedIds([])}
                className="h-9 rounded-full px-3 text-xs font-semibold text-ink-2 hover:bg-subtle"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void discardOfferIds(markedIds)}
                className="h-9 rounded-full border border-line-strong px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                Não enviar
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendOfferIds(markedIds)}
                className="h-9 rounded-full bg-ok px-4 text-xs font-bold text-white hover:brightness-95 disabled:opacity-50"
              >
                {sending ? "Enviando..." : `Enviar ${markedIds.length}`}
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setDiscardedOpen(true)}
              className="text-xs font-semibold text-ink-2 hover:text-ink"
            >
              Ofertas que não combinaram ({queue?.totals.discarded ?? 0})
            </button>
            {queuedItems.length > 0 && (
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendOfferIds(
                    queuedItems.slice(0, channel.perCycle).map((i) => i.offerId)
                  )
                }
                className="h-9 rounded-full bg-ok px-4 text-xs font-bold text-white hover:brightness-95 disabled:opacity-50"
              >
                {sending
                  ? "Enviando..."
                  : channel.perCycle === 1
                    ? "Enviar a próxima agora"
                    : `Enviar as próximas ${channel.perCycle} agora`}
              </button>
            )}
          </>
        )}
      </footer>

      {/* GAVETA: CONFIGURAR REGRAS DO CANAL */}
      <ChannelConfigDrawer
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        channel={channel}
        onSave={async (fields) => {
          await updateChannel({ id: channel._id, ...fields });
          setConfigOpen(false);
          onFeedback(`Pronto, ${channel.name} configurado.`);
        }}
      />

      {/* GAVETA: OFERTAS DESCARTADAS */}
      <Drawer
        open={discardedOpen}
        onClose={() => setDiscardedOpen(false)}
        eyebrow="FILTRO DO CANAL"
        title="Ofertas que não combinaram"
        subtitle={`Não vão para ${channel.name}. Ao lado de cada uma está o motivo.`}
      >
        <ul className="divide-y divide-line pb-4">
          {discardedItems.length === 0 ? (
            <li className="py-8 text-center text-sm text-ink-3">Nenhuma por enquanto.</li>
          ) : (
            discardedItems.map((i) => (
              <li key={i.queueId} className="flex gap-3 py-3">
                {i.imageUrl ? (
                  <img
                    src={i.imageUrl}
                    alt=""
                    loading="lazy"
                    className="h-12 w-12 shrink-0 rounded-[8px] bg-white object-contain"
                  />
                ) : (
                  <span className="h-12 w-12 shrink-0 rounded-[8px] bg-subtle" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium text-ink">{i.title}</p>
                  <p className="num text-xs text-ink-3">
                    {i.price > 0 ? formatBRL(i.price) : ""}
                    {i.discountPct ? ` · ${i.discountPct}% de desconto` : ""}
                  </p>
                  <p className="mt-1 text-xs text-ink-2">{i.reason || "Não combinou"}</p>
                </div>
                {i.reason !== "Sem link oficial de loja" && (
                  <button
                    type="button"
                    onClick={() =>
                      void moveQueueItem({
                        channelId: channel._id,
                        offerId: i.offerId,
                        status: "queued",
                      })
                    }
                    className="h-8 shrink-0 self-center rounded-full border border-line-strong px-3 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    Enviar mesmo assim
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </Drawer>
    </>
  );
}

function QuestionSection({
  number,
  title,
  help,
  children,
}: {
  number: number;
  title: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="border-b border-line pb-5">
      <legend className="flex items-center gap-2 text-sm font-bold text-ink">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-xs text-canvas">
          {number}
        </span>
        {title}
      </legend>
      {help && <p className="mt-1 text-xs text-ink-2">{help}</p>}
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

function ChannelConfigDrawer({
  open,
  onClose,
  channel,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  channel: ChannelDoc;
  onSave: (fields: {
    niches: string[];
    stores: string[];
    minDiscount: number;
    minPrice: number;
    maxPrice: number;
    perCycle: number;
    intervalMin: number;
  }) => Promise<void>;
}) {
  const [niches, setNiches] = useState<string[]>(channel.niches);
  const [stores, setStores] = useState<string[]>(channel.stores);
  const [minDiscount, setMinDiscount] = useState(channel.minDiscount);
  const [minPrice, setMinPrice] = useState(channel.minPrice);
  const [maxPrice, setMaxPrice] = useState(channel.maxPrice);
  const [perCycle, setPerCycle] = useState(channel.perCycle);
  const [intervalMin, setIntervalMin] = useState(channel.intervalMin);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNiches(channel.niches);
    setStores(channel.stores);
    setMinDiscount(channel.minDiscount);
    setMinPrice(channel.minPrice);
    setMaxPrice(channel.maxPrice);
    setPerCycle(channel.perCycle);
    setIntervalMin(channel.intervalMin);
  }, [open, channel]);

  const activeStores = stores.length ? stores : [...OFFICIAL_STORES];
  const parseNum = (v: string) => (v === "" ? 0 : Math.max(0, Number(v) || 0));

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow="REGRAS DO CANAL"
      title={`Configurar ${channel.name}`}
      subtitle="Três perguntas. Depois é só salvar."
    >
      <form
        className="space-y-5 pb-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSave({
              niches,
              stores,
              minDiscount,
              minPrice,
              maxPrice,
              perCycle: Math.max(1, perCycle),
              intervalMin: Math.max(1, intervalMin),
            });
          } finally {
            setSaving(false);
          }
        }}
      >
        <QuestionSection
          number={1}
          title="Que tipo de oferta vai para este canal?"
          help="Marque quantos quiser."
        >
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={niches.length === 0}
              onClick={() => setNiches([])}
              className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition ${
                niches.length === 0
                  ? "border-ink bg-ink text-canvas"
                  : "border-line-strong text-ink hover:bg-subtle"
              }`}
            >
              Todos os tipos
            </button>
            {NICHES.map((n) => {
              const on = niches.includes(n.id);
              return (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setNiches((prev) =>
                      on ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                    )
                  }
                  className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition ${
                    on
                      ? "border-ink bg-ink text-canvas"
                      : "border-line-strong text-ink hover:bg-subtle"
                  }`}
                >
                  {n.name}
                </button>
              );
            })}
          </div>
        </QuestionSection>

        <QuestionSection
          number={2}
          title="Quais ofertas podem ir?"
          help="Deixe em branco o que não importa."
        >
          <div className="space-y-3 text-xs text-ink">
            <label className="flex flex-wrap items-center gap-2 font-medium">
              Só com desconto de pelo menos
              <input
                type="number"
                min={0}
                value={minDiscount || ""}
                placeholder="0"
                onChange={(e) => setMinDiscount(parseNum(e.target.value))}
                className="field-input !min-h-[38px] !w-20 text-center"
              />
              %
            </label>
            <label className="flex flex-wrap items-center gap-2 font-medium">
              Preço entre R$
              <input
                type="number"
                min={0}
                value={minPrice || ""}
                placeholder="0"
                onChange={(e) => setMinPrice(parseNum(e.target.value))}
                className="field-input !min-h-[38px] !w-24 text-center"
              />
              e R$
              <input
                type="number"
                min={0}
                value={maxPrice || ""}
                placeholder="sem limite"
                onChange={(e) => setMaxPrice(parseNum(e.target.value))}
                className="field-input !min-h-[38px] !w-28 text-center"
              />
            </label>
            <div>
              <p className="font-medium">Das lojas:</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {OFFICIAL_STORES.map((st) => {
                  const on = activeStores.includes(st);
                  return (
                    <label
                      key={st}
                      className={`flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-xs font-semibold ${
                        on ? "border-ink" : "border-line-strong"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const next = on
                            ? activeStores.filter((x) => x !== st)
                            : [...activeStores, st];
                          if (next.length === 0) return;
                          setStores(next.length === OFFICIAL_STORES.length ? [] : next);
                        }}
                        className="h-4 w-4 accent-ok"
                      />
                      {STORE_NAMES[st]}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </QuestionSection>

        <QuestionSection
          number={3}
          title="Com que ritmo?"
          help="Vale quando o envio automático está ligado."
        >
          <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink">
            Enviar
            <input
              type="number"
              min={1}
              value={perCycle || ""}
              onChange={(e) => setPerCycle(parseNum(e.target.value))}
              className="field-input !min-h-[38px] !w-20 text-center"
            />
            oferta(s) a cada
            <input
              type="number"
              min={1}
              value={intervalMin || ""}
              onChange={(e) => setIntervalMin(parseNum(e.target.value))}
              className="field-input !min-h-[38px] !w-20 text-center"
            />
            minuto(s)
          </label>
        </QuestionSection>

        <button type="submit" disabled={saving} className="btn-primary w-full">
          {saving ? "Salvando..." : "Salvar regras do canal"}
        </button>
      </form>
    </Drawer>
  );
}
