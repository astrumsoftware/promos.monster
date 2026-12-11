import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { NICHES, STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  Check,
  ExternalLink,
  GripVertical,
  Play,
  Save,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  ChannelConversationView,
  type ChannelDoc,
} from "~/components/pipeline/channel-conversation";
import {
  DEFAULT_SOCIAL_RULES_STATE,
  DEFAULT_TELEGRAM_RULES,
  SocialRulesPanel,
  TelegramRulesPanel,
  type SocialRulesState,
  type TelegramRulesState,
} from "~/components/pipeline/rules-panels";
import {
  UnifiedPipeline,
  type UnifiedPipelineCard,
  type UnifiedPipelineData,
} from "~/components/pipeline/unified-pipeline";
import { Drawer } from "~/components/ui/drawer";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Esteira & Fila · Admin" }];
}

type QueueViewTab = "unified" | "channels" | "rules" | "kanban";
type RulesSubTab = "telegram" | "buffer";
type KanbanColId = "new" | "approved" | "sent";

function HowItWorksBanner() {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("rastreia-promo:entendi:esteira") === "1") setOpen(false);
    } catch {
      /* ignore */
    }
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem("rastreia-promo:entendi:esteira", "1");
    } catch {
      /* ignore */
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs font-semibold text-brand hover:underline"
      >
        Como funciona a Esteira?
      </button>
    );
  }

  const steps = [
    {
      title: "Chegam",
      text: "Suas fontes buscam ofertas sozinhas e aplicam sua tag de afiliado.",
    },
    {
      title: "Cada canal separa",
      text: "Só entra na fila de um canal o que combina com ele (nicho, %OFF, preço, loja).",
    },
    {
      title: "Esperam a vez",
      text: "Na fila, cada oferta espera o ritmo do canal. Você pode enviar na hora ou pular.",
    },
    {
      title: "São enviadas",
      text: "Com o envio automático ligado, saem sozinhas para Telegram e Buffer.",
    },
  ];

  return (
    <div className="surface-card p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-ink">Como funciona</p>
        <button
          type="button"
          onClick={dismiss}
          className="btn-secondary !min-h-[32px] !rounded-full !px-3.5 text-xs"
        >
          Entendi
        </button>
      </div>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-canvas">
              {i + 1}
            </span>
            <span>
              <span className="block text-sm font-bold text-ink">{s.title}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-2">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function AdminQueuePage() {
  const channels = useQuery(api.channels.list, {});
  const summary = useQuery(api.channels.getSummary, {});
  const offers = useQuery(api.offers.list, { limit: 150 });
  const operational = useQuery(api.settings.getOperational);
  const autoConfig = useQuery(api.automation.getAutomationConfig);
  const channelRules = useQuery(api.settings.getChannelRules);

  const setSetting = useMutation(api.settings.setSetting);
  const saveAutomation = useMutation(api.automation.saveAutomationConfig);
  const saveSocialRules = useMutation(api.settings.saveSocialRules);
  const saveTelegramRules = useMutation(api.settings.saveTelegramRules);
  const updateOfferStatus = useMutation(api.offers.updateStatus);
  const moveQueueItem = useMutation(api.channels.moveQueueItem);
  const dispatchOffer = useAction(api.dispatcher.dispatchOfferToChannel);
  const runCycleNow = useAction(api.automation.runCycleNow);

  const [viewTab, setViewTab] = useState<QueueViewTab>("unified");
  const [rulesSubTab, setRulesSubTab] = useState<RulesSubTab>("telegram");
  const [selectedUnifiedChannel, setSelectedUnifiedChannel] = useState<string>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [runningCycle, setRunningCycle] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const unifiedPipeline = useQuery(api.channels.getUnifiedPipeline, {
    channelId:
      selectedUnifiedChannel === "all"
        ? undefined
        : (selectedUnifiedChannel as Id<"channels">),
    limit: 80,
  });

  // Guardrails drawer state
  const [guardrailsOpen, setGuardrailsOpen] = useState(false);
  const [testMode, setTestMode] = useState(false);
  const [dailyLimit, setDailyLimit] = useState("80");
  const [intervalSeconds, setIntervalSeconds] = useState("45");
  const [scheduleStart, setScheduleStart] = useState("08:00");
  const [scheduleEnd, setScheduleEnd] = useState("23:00");
  const [expireHours, setExpireHours] = useState("24");
  const [autoIntervalMin, setAutoIntervalMin] = useState("5");
  const [savingGuardrails, setSavingGuardrails] = useState(false);

  // Distinct Rules states (Telegram vs Buffer)
  const [telegramRules, setTelegramRules] = useState<TelegramRulesState>(DEFAULT_TELEGRAM_RULES);
  const [savingTelegramRules, setSavingTelegramRules] = useState(false);
  const [socialRules, setSocialRules] = useState<SocialRulesState>(DEFAULT_SOCIAL_RULES_STATE);
  const [savingSocialRules, setSavingSocialRules] = useState(false);

  // Classic Kanban state
  const [kanbanTargetChannelId, setKanbanTargetChannelId] = useState<string>("");
  const [kanbanNiche, setKanbanNiche] = useState<Record<KanbanColId, string>>({
    new: "all",
    approved: "all",
    sent: "all",
  });
  const [draggingId, setDraggingId] = useState<Id<"offers"> | null>(null);
  const [hoverCol, setHoverCol] = useState<KanbanColId | null>(null);
  const [kanbanBusyId, setKanbanBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!operational) return;
    setTestMode(operational.testMode);
    setDailyLimit(String(operational.dailyLimit));
    setIntervalSeconds(String(operational.intervalSeconds));
    setScheduleStart(operational.scheduleStart);
    setScheduleEnd(operational.scheduleEnd);
    setExpireHours(String(operational.expireOffersHours));
  }, [operational]);

  useEffect(() => {
    if (!autoConfig) return;
    setAutoIntervalMin(String(autoConfig.intervalMinutes));
  }, [autoConfig]);

  useEffect(() => {
    if (!channelRules) return;
    setSocialRules(channelRules.socialRules);
    setTelegramRules(channelRules.telegramRules);
  }, [channelRules]);

  useEffect(() => {
    const first = channels?.[0];
    if (!kanbanTargetChannelId && first) {
      setKanbanTargetChannelId(first._id);
    }
  }, [channels, kanbanTargetChannelId]);

  function notify(text: string, isAlert = false) {
    setFeedback({ ok: !isAlert, text });
  }

  const unifiedData: UnifiedPipelineData | null = useMemo(() => {
    if (!unifiedPipeline) return null;
    const defaultChannel = channels?.[0];
    return {
      arrived: unifiedPipeline.arrived.map((o) => ({
        offerId: o.offerId,
        title: o.title,
        store: o.store,
        price: o.price,
        discountPct: o.discountPct,
        coupon: o.coupon,
        imageUrl: o.imageUrl,
        urlAffiliate: o.urlAffiliate,
        createdAt: o.createdAt,
        channelId: defaultChannel?._id,
        channelName: o.channelName || defaultChannel?.name || "Esteira",
        destinations: o.destinations,
      })),
      queued: unifiedPipeline.queued.map((i) => ({
        offerId: i.offerId,
        title: i.title,
        store: i.store,
        price: i.price,
        discountPct: i.discountPct,
        coupon: i.coupon,
        imageUrl: i.imageUrl,
        urlAffiliate: i.urlAffiliate,
        createdAt: i.createdAt,
        channelId: i.channelId,
        channelName: i.channelName,
        channelNetwork: i.channelNetwork,
        channelProvider: i.channelProvider,
        reason: i.reason,
        updatedAt: i.updatedAt,
      })),
      sent: unifiedPipeline.sent.map((i) => ({
        offerId: i.offerId,
        title: i.title,
        store: i.store,
        price: i.price,
        discountPct: i.discountPct,
        coupon: i.coupon,
        imageUrl: i.imageUrl,
        urlAffiliate: i.urlAffiliate,
        createdAt: i.createdAt,
        channelId: i.channelId,
        channelName: i.channelName,
        channelNetwork: i.channelNetwork,
        channelProvider: i.channelProvider,
        reason: i.reason,
        updatedAt: i.updatedAt,
      })),
      discarded: unifiedPipeline.discarded.map((i) => ({
        offerId: i.offerId,
        title: i.title,
        store: i.store,
        price: i.price,
        discountPct: i.discountPct,
        coupon: i.coupon,
        imageUrl: i.imageUrl,
        urlAffiliate: i.urlAffiliate,
        createdAt: i.createdAt,
        channelId: i.channelId,
        channelName: i.channelName,
        channelNetwork: i.channelNetwork,
        channelProvider: i.channelProvider,
        reason: i.reason,
        updatedAt: i.updatedAt,
      })),
      totals: unifiedPipeline.totals,
    };
  }, [unifiedPipeline, channels]);

  async function handleRunCycleNow() {
    setRunningCycle(true);
    setFeedback(null);
    try {
      const res = await runCycleNow({ force: true });
      notify(res.detail || "Ciclo executado.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao buscar ofertas.", true);
    } finally {
      setRunningCycle(false);
    }
  }

  async function handleSaveGuardrails(e: React.FormEvent) {
    e.preventDefault();
    setSavingGuardrails(true);
    try {
      await Promise.all([
        setSetting({ key: "testMode", value: testMode }),
        setSetting({ key: "dailyLimit", value: Number(dailyLimit) || 80 }),
        setSetting({ key: "intervalSeconds", value: Number(intervalSeconds) || 45 }),
        setSetting({ key: "scheduleStart", value: scheduleStart }),
        setSetting({ key: "scheduleEnd", value: scheduleEnd }),
        setSetting({ key: "expireOffersHours", value: Number(expireHours) || 24 }),
        saveAutomation({
          intervalMinutes: Math.max(1, Math.min(240, Number(autoIntervalMin) || 5)),
        }),
      ]);
      setGuardrailsOpen(false);
      notify("Travas de segurança e ritmo salvos.");
    } finally {
      setSavingGuardrails(false);
    }
  }

  async function handleSaveSocialRules() {
    setSavingSocialRules(true);
    try {
      const res = await saveSocialRules({
        rules: socialRules,
        applyToChannels: true,
        syncMode: false,
      });
      notify(
        res.appliedCount
          ? `Regras das Redes Sociais salvas e aplicadas em ${res.appliedCount} canal(is).`
          : "Regras das Redes Sociais (Buffer) salvas."
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao salvar regras das redes.", true);
    } finally {
      setSavingSocialRules(false);
    }
  }

  async function handleSaveTelegramRules() {
    setSavingTelegramRules(true);
    try {
      const res = await saveTelegramRules({
        rules: telegramRules,
        applyToChannels: true,
        syncMode: true,
      });
      notify(
        res.appliedCount
          ? `Regras do Telegram salvas e aplicadas em ${res.appliedCount} canal(is).`
          : "Regras e modo automático do Telegram salvos."
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao salvar regras do Telegram.", true);
    } finally {
      setSavingTelegramRules(false);
    }
  }

  async function handleUnifiedDispatch(card: UnifiedPipelineCard) {
    if (!card.channelId) {
      notify("Conecte um canal para disparar.", true);
      return;
    }
    const key = `${card.channelId}:${card.offerId}`;
    setBusyKey(key);
    try {
      const res = await dispatchOffer({ channelId: card.channelId, offerId: card.offerId });
      if (res.sent > 0) notify(`Enviada para ${card.channelName}: ${res.detail}`);
      else notify(res.detail || "Não foi possível enviar.", true);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnifiedMove(card: UnifiedPipelineCard, status: "queued" | "discarded") {
    if (!card.channelId) return;
    const key = `${card.channelId}:${card.offerId}`;
    setBusyKey(key);
    try {
      await moveQueueItem({ channelId: card.channelId, offerId: card.offerId, status });
    } finally {
      setBusyKey(null);
    }
  }

  async function moveKanbanOffer(offerId: Id<"offers">, target: KanbanColId) {
    setKanbanBusyId(offerId);
    try {
      if (target === "sent") {
        const chId = (kanbanTargetChannelId || channels?.[0]?._id) as Id<"channels"> | undefined;
        if (!chId) {
          notify("Conecte um canal para disparar ofertas.", true);
          return;
        }
        const res = await dispatchOffer({ channelId: chId, offerId });
        notify(
          res.sent > 0 ? `Oferta disparada! ${res.detail}` : res.detail || "Disparo bloqueado.",
          res.sent === 0
        );
      } else {
        await updateOfferStatus({ id: offerId, status: target });
        notify(
          target === "approved"
            ? "Oferta movida para Na Fila."
            : "Oferta devolvida para Captadas."
        );
      }
    } finally {
      setKanbanBusyId(null);
    }
  }

  const nicheNameMap = useMemo(
    () => new Map(NICHES.map((n) => [n.id, n.name.split(" ")[0]])),
    []
  );
  const telegramChannels = (channels ?? []).filter((c) => c.provider === "telegram");
  const bufferChannels = (channels ?? []).filter((c) => c.provider === "buffer");

  const kanbanCols: Array<{
    id: KanbanColId;
    stage: string;
    title: string;
    empty: string;
    headerStyle: { backgroundColor: string; color: string };
    items: NonNullable<typeof offers>;
  }> = [
    {
      id: "new",
      stage: "ETAPA 1",
      title: "Captadas",
      empty: "As ofertas das suas fontes chegam aqui.",
      headerStyle: { backgroundColor: "var(--sec-offers-bg)", color: "var(--sec-offers-fg)" },
      items: (offers ?? []).filter(
        (o) =>
          o.status === "new" &&
          (kanbanNiche.new === "all" ||
            (kanbanNiche.new === "none" ? o.niches.length === 0 : o.niches.includes(kanbanNiche.new)))
      ),
    },
    {
      id: "approved",
      stage: "ETAPA 2",
      title: "Na Fila",
      empty: "Arraste uma oferta captada para cá para preparar o disparo.",
      headerStyle: { backgroundColor: "var(--sec-queue-bg)", color: "var(--sec-queue-fg)" },
      items: (offers ?? []).filter(
        (o) =>
          o.status === "approved" &&
          (kanbanNiche.approved === "all" ||
            (kanbanNiche.approved === "none"
              ? o.niches.length === 0
              : o.niches.includes(kanbanNiche.approved)))
      ),
    },
    {
      id: "sent",
      stage: "ETAPA 3",
      title: "Disparadas & Vitrine",
      empty: "Arraste da Fila para cá para disparar e publicar na Vitrine.",
      headerStyle: { backgroundColor: "var(--sec-groups-bg)", color: "var(--sec-groups-fg)" },
      items: (offers ?? []).filter(
        (o) =>
          o.status === "sent" &&
          (kanbanNiche.sent === "all" ||
            (kanbanNiche.sent === "none"
              ? o.niches.length === 0
              : o.niches.includes(kanbanNiche.sent)))
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        subtitle="O caminho de cada oferta, da esquerda para a direita: chegou, entrou na fila do canal, foi enviada. Configure regras separadas para Telegram e Redes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRunCycleNow()}
              disabled={runningCycle}
              className="btn-secondary !min-h-[40px] !px-3.5 text-xs"
            >
              <Play className="h-4 w-4" />
              <span>{runningCycle ? "Buscando..." : "Buscar ofertas agora"}</span>
            </button>
            <button
              type="button"
              onClick={() => setGuardrailsOpen(true)}
              className="btn-primary !min-h-[40px] !px-4 text-xs"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Travas de segurança</span>
            </button>
          </div>
        }
      />

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-ok/30 bg-ok-soft text-ok"
              : "border-brand/30 bg-brand-soft text-brand"
          }`}
        >
          {feedback.ok ? (
            <Check className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <HowItWorksBanner />

      {/* ABAS PRINCIPAIS DA ESTEIRA */}
      <div
        role="tablist"
        aria-label="Visualização da Esteira"
        className="flex flex-wrap gap-1 border-b border-line pb-1"
      >
        {(
          [
            { id: "unified", label: "Esteira Unificada" },
            { id: "channels", label: `Por Canal (${channels?.length ?? 0})` },
            { id: "rules", label: "Regras: Telegram & Redes" },
            { id: "kanban", label: "Kanban Clássico" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={viewTab === tab.id}
            onClick={() => setViewTab(tab.id)}
            className={`relative -mb-[5px] inline-flex h-10 items-center border-b-2 px-4 text-sm font-semibold transition ${
              viewTab === tab.id
                ? "border-ink text-ink"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ABA 1: ESTEIRA UNIFICADA */}
      {viewTab === "unified" && (
        <UnifiedPipeline
          channels={(channels ?? []) as ChannelDoc[]}
          selectedChannelId={selectedUnifiedChannel}
          onSelectChannel={setSelectedUnifiedChannel}
          data={unifiedData}
          busyKey={busyKey}
          onDispatch={handleUnifiedDispatch}
          onMoveItem={handleUnifiedMove}
        />
      )}

      {/* ABA 2: POR CANAL (CONVERSA & CONFIGURAÇÃO INDIVIDUAL) */}
      {viewTab === "channels" && (
        <ChannelConversationView
          channels={(channels ?? []) as ChannelDoc[]}
          summary={summary ?? []}
          testMode={Boolean(operational?.testMode)}
          onFeedback={notify}
        />
      )}

      {/* ABA 3: PAINÉIS DISTINTOS DE REGRAS (TELEGRAM vs BUFFER SOCIAL) */}
      {viewTab === "rules" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-[12px] bg-subtle p-1">
              <button
                type="button"
                onClick={() => setRulesSubTab("telegram")}
                className={`inline-flex h-9 items-center gap-2 rounded-[9px] px-4 text-xs font-bold transition ${
                  rulesSubTab === "telegram"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                <Send className="h-3.5 w-3.5 text-[#1d4ed8]" />
                <span>Grupos &amp; Canais Telegram ({telegramChannels.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setRulesSubTab("buffer")}
                className={`inline-flex h-9 items-center gap-2 rounded-[9px] px-4 text-xs font-bold transition ${
                  rulesSubTab === "buffer"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                <Share2 className="h-3.5 w-3.5 text-[#be123c]" />
                <span>Conexões Sociais Buffer ({bufferChannels.length})</span>
              </button>
            </div>
            <p className="text-xs text-ink-3">
              Cada destino tem suas próprias regras de aprovação, filtros e cadência.
            </p>
          </div>

          {rulesSubTab === "telegram" ? (
            <TelegramRulesPanel
              rules={telegramRules}
              onChange={setTelegramRules}
              onSave={handleSaveTelegramRules}
              saving={savingTelegramRules}
              telegramChannelsCount={telegramChannels.length}
            />
          ) : (
            <SocialRulesPanel
              rules={socialRules}
              onChange={setSocialRules}
              onSave={handleSaveSocialRules}
              saving={savingSocialRules}
              bufferChannelsCount={bufferChannels.length}
              sampleOffers={offers ?? []}
            />
          )}
        </div>
      )}

      {/* ABA 4: KANBAN CLÁSSICO DRAG & DROP */}
      {viewTab === "kanban" && (
        <div className="space-y-4">
          <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                <Send className="h-3.5 w-3.5 text-brand" />
                <span>Disparar manualmente em:</span>
              </span>
              {(channels ?? []).map((ch) => (
                <button
                  key={ch._id}
                  type="button"
                  onClick={() => setKanbanTargetChannelId(ch._id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    kanbanTargetChannelId === ch._id
                      ? "bg-action text-action-text"
                      : "border border-line bg-canvas text-ink-2 hover:text-ink"
                  }`}
                >
                  {ch.name}
                </button>
              ))}
              {(!channels || channels.length === 0) && (
                <span className="text-xs text-ink-3">Nenhum canal conectado</span>
              )}
            </div>
            <Link
              to="/admin/offers"
              className="btn-secondary !min-h-[34px] !px-3 text-xs"
            >
              Editar texto padrão
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {kanbanCols.map((col) => (
              <section
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (hoverCol !== col.id) setHoverCol(col.id);
                }}
                onDragLeave={() => setHoverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = (e.dataTransfer.getData("text/plain") ||
                    draggingId) as Id<"offers">;
                  setDraggingId(null);
                  setHoverCol(null);
                  if (id) void moveKanbanOffer(id, col.id);
                }}
                className={`surface-card flex min-h-[420px] flex-col overflow-hidden transition ${
                  hoverCol === col.id ? "ring-2 ring-brand" : ""
                }`}
              >
                <div
                  className="flex items-center justify-between px-5 py-4"
                  style={col.headerStyle}
                >
                  <div>
                    <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-80">
                      {col.stage}
                    </span>
                    <h2 className="display text-base font-extrabold">{col.title}</h2>
                  </div>
                  <span className="num display text-2xl font-extrabold leading-none">
                    {col.items.length}
                  </span>
                </div>

                <div className="border-b border-line px-3.5 py-2.5">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-ink-2">
                    <span className="shrink-0">Nicho</span>
                    <select
                      value={kanbanNiche[col.id]}
                      onChange={(e) =>
                        setKanbanNiche({ ...kanbanNiche, [col.id]: e.target.value })
                      }
                      aria-label={`Filtrar ${col.title} por nicho`}
                      className="field-input !min-h-[32px] !h-8 flex-1 !py-0 text-xs font-semibold"
                    >
                      <option value="all">Todos os nichos</option>
                      {NICHES.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                      <option value="none">Sem nicho</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-3.5">
                  {col.items.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-[14px] bg-canvas/70 p-8 text-center">
                      <Send className="h-5 w-5 text-ink-3 opacity-60" />
                      <p className="mt-3 text-sm font-bold text-ink">Nada por aqui</p>
                      <p className="mt-1 max-w-[24ch] text-xs text-ink-3">{col.empty}</p>
                    </div>
                  ) : (
                    col.items.slice(0, 18).map((o) => {
                      const storeName =
                        STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store;
                      return (
                        <article
                          key={o._id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(o._id);
                            e.dataTransfer.setData("text/plain", o._id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setHoverCol(null);
                          }}
                          className={`group cursor-grab rounded-[13px] border border-line bg-surface p-3.5 shadow-xs transition hover:shadow-[var(--shadow-sm)] active:cursor-grabbing ${
                            draggingId === o._id ? "opacity-45" : ""
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <GripVertical className="mt-1 h-4 w-4 shrink-0 text-ink-3/60 group-hover:text-ink-2" />
                            {o.imageUrl ? (
                              <img
                                src={o.imageUrl}
                                alt={o.title}
                                className="h-14 w-14 shrink-0 rounded-[10px] border border-line bg-white object-contain"
                              />
                            ) : (
                              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-subtle px-1 text-center text-[10px] font-bold text-ink-2">
                                {storeName}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-3">
                                    {o.originLabel || storeName}
                                  </span>
                                  {o.niches[0] && (
                                    <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 text-[9.5px] font-semibold text-ink-2">
                                      {nicheNameMap.get(o.niches[0]) || o.niches[0]}
                                    </span>
                                  )}
                                </span>
                                {o.discountPct ? (
                                  <span className="num rounded bg-ok-soft px-1.5 py-0.5 text-[10px] font-bold text-ok">
                                    -{o.discountPct}%
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-ink">
                                {o.title}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between">
                                <span className="num text-xs font-bold text-ink">
                                  {o.price > 0 ? formatBRL(o.price) : "--"}
                                </span>
                                {o.coupon && (
                                  <span className="rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">
                                    {o.coupon}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                            {col.id === "new" && (
                              <button
                                type="button"
                                disabled={kanbanBusyId === o._id}
                                onClick={() => void moveKanbanOffer(o._id, "approved")}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-canvas py-1.5 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand disabled:opacity-50"
                              >
                                <span>Enviar para Fila</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {col.id === "approved" && (
                              <button
                                type="button"
                                disabled={kanbanBusyId === o._id}
                                onClick={() => void moveKanbanOffer(o._id, "sent")}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] bg-action px-2 py-1.5 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {kanbanBusyId === o._id ? "Disparando..." : "Disparar no canal"}
                                </span>
                              </button>
                            )}
                            {col.id === "sent" && (
                              <div className="flex w-full items-center justify-between text-[11px] text-ink-3">
                                <span className="num font-semibold text-ink-2">
                                  {o.clicks} cliques
                                </span>
                                <Link
                                  to="/"
                                  target="_blank"
                                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                                >
                                  <span>Vitrine</span>
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* GAVETA: TRAVAS DE SEGURANÇA */}
      <Drawer
        open={guardrailsOpen}
        onClose={() => setGuardrailsOpen(false)}
        eyebrow="SEGURANÇA"
        title="Travas de segurança"
        subtitle="Valem para os modos automáticos: horário, limite do dia e ritmo das buscas."
      >
        <form onSubmit={(e) => void handleSaveGuardrails(e)} className="space-y-4">
          <label className="flex cursor-pointer items-center justify-between rounded-[12px] border border-line bg-canvas/60 p-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">Modo Simulação</p>
              <p className="text-xs text-ink-3">
                Grava histórico sem enviar de verdade nos canais.
              </p>
            </div>
            <input
              type="checkbox"
              checked={testMode}
              onChange={(e) => setTestMode(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Limite diário global</label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className="field-input"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Intervalo (seg)</label>
              <input
                type="number"
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Início</label>
              <input
                type="time"
                value={scheduleStart}
                onChange={(e) => setScheduleStart(e.target.value)}
                className="field-input"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Fim</label>
              <input
                type="time"
                value={scheduleEnd}
                onChange={(e) => setScheduleEnd(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-ink-2">
              Expirar ofertas não enviadas após
            </label>
            <select
              value={expireHours}
              onChange={(e) => setExpireHours(e.target.value)}
              className="field-input"
            >
              <option value="6">6 horas (super leve)</option>
              <option value="12">12 horas</option>
              <option value="24">24 horas (padrão recomendado)</option>
              <option value="48">48 horas</option>
              <option value="72">72 horas</option>
              <option value="0">Nunca expirar</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-ink-2">
              Frequência de busca automática das fontes (min)
            </label>
            <input
              type="number"
              min={1}
              max={240}
              value={autoIntervalMin}
              onChange={(e) => setAutoIntervalMin(e.target.value)}
              className="field-input"
            />
          </div>

          <button type="submit" disabled={savingGuardrails} className="btn-primary w-full">
            <Save className="h-4 w-4" />
            <span>{savingGuardrails ? "Salvando..." : "Salvar regras"}</span>
          </button>
        </form>
      </Drawer>
    </div>
  );
}
