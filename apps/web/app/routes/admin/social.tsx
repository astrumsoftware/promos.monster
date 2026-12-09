import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Check,
  FlaskConical,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  NetworkBadge,
  SegmentedFilter,
  formatRelativeShort,
  networkLabel,
} from "~/components/pipeline/network-badges";
import {
  DEFAULT_SOCIAL_RULES_STATE,
  SocialRulesPanel,
  type SocialRulesState,
} from "~/components/pipeline/rules-panels";
import { SocialTextPreviews } from "~/components/pipeline/social-text-previews";
import { SocialPostsTab, type BufferDispatchItem } from "~/components/pipeline/social-posts-tab";
import {
  StoryArtEditor,
  type StoryTemplateState,
} from "~/components/pipeline/story-art-editor";
import { PageHeader } from "~/components/ui/page-header";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Outras Redes (Buffer) & Arte · Admin" }];
}

type SocialTab = "canais" | "regras" | "arte" | "textos" | "posts" | "contas";
type ChannelStatusFilter = "all" | "active" | "available" | "unavailable";

const CADENCE_OPTIONS = [5, 10, 15, 30, 45, 60, 120, 240];

const DEFAULT_STORY_STATE: StoryTemplateState = {
  layout: "card",
  theme: "light",
  color: "#b45309",
  logo: "",
  logoPosition: "center",
  logoHeight: 110,
  handle: "",
  cta: "ENTRE NO NOSSO GRUPO",
  subCta: "link na bio",
};

export default function AdminSocialPage() {
  const brands = useQuery(api.brands.list);
  const accounts = useQuery(api.channels.listBufferAccounts);
  const allChannels = useQuery(api.channels.list, {});
  const summary = useQuery(api.channels.getSummary, {});
  const config = useQuery(api.settings.getSocialAndStoryConfig);
  const channelRules = useQuery(api.settings.getChannelRules);
  const operational = useQuery(api.settings.getOperational);
  const offers = useQuery(api.offers.list, { limit: 120 });
  const bufferDispatches = useQuery(api.channels.listBufferDispatches, { limit: 100 });

  const saveBufferAccount = useAction(api.dispatcher.saveBufferAccount);
  const listBufferChannels = useAction(api.dispatcher.listBufferAccountChannels);
  const removeBufferAccount = useMutation(api.channels.removeBufferAccount);
  const renameBufferAccount = useMutation(api.channels.renameBufferAccount);
  const upsertBufferChannel = useMutation(api.channels.upsertBufferChannel);
  const updateChannel = useMutation(api.channels.update);
  const removeChannel = useMutation(api.channels.remove);
  const saveSocialRules = useMutation(api.settings.saveSocialRules);
  const setSetting = useMutation(api.settings.setSetting);

  const [tab, setTab] = useState<SocialTab>("canais");
  const [brandId, setBrandId] = useState("");
  const [accountName, setAccountName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [discovered, setDiscovered] = useState<
    Awaited<ReturnType<typeof listBufferChannels>> | null
  >(null);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRealMode, setConfirmRealMode] = useState(false);

  // Canais filters
  const [channelSearch, setChannelSearch] = useState("");
  const [networkFilter, setNetworkFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<ChannelStatusFilter>("all");
  const [selectedAvailable, setSelectedAvailable] = useState<Set<string>>(new Set());

  // Rules & Story states
  const [socialRules, setSocialRules] = useState<SocialRulesState>(DEFAULT_SOCIAL_RULES_STATE);
  const [savingRules, setSavingRules] = useState(false);
  const [storyTemplate, setStoryTemplate] = useState<StoryTemplateState>(DEFAULT_STORY_STATE);
  const [savedStoryTemplate, setSavedStoryTemplate] =
    useState<StoryTemplateState>(DEFAULT_STORY_STATE);
  const [savingStory, setSavingStory] = useState(false);

  // Contas tab inline edit states
  const [addingAccount, setAddingAccount] = useState(false);
  const [renamingAccountId, setRenamingAccountId] = useState<Id<"bufferAccounts"> | null>(null);
  const [renameAccountName, setRenameAccountName] = useState("");
  const [replacingKeyId, setReplacingKeyId] = useState<Id<"bufferAccounts"> | null>(null);
  const [replaceKeyValue, setReplaceKeyValue] = useState("");
  const [removingAccountId, setRemovingAccountId] = useState<string>("");

  const activeBrand = brands?.find((b) => b._id === brandId) || brands?.[0] || null;
  const activeBrandId = (activeBrand?._id || "") as Id<"brands">;

  useEffect(() => {
    if (!config) return;
    setStoryTemplate(config.storyTemplate);
    setSavedStoryTemplate(config.storyTemplate);
  }, [config]);

  useEffect(() => {
    if (!channelRules) return;
    setSocialRules(channelRules.socialRules);
  }, [channelRules]);

  const fetchChannels = useCallback(async () => {
    setLoadingChannels(true);
    try {
      const res = await listBufferChannels({});
      setDiscovered(res);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao buscar canais do Buffer.",
      });
    } finally {
      setLoadingChannels(false);
    }
  }, [listBufferChannels]);

  useEffect(() => {
    if (accounts && accounts.length > 0 && discovered === null && !loadingChannels) {
      void fetchChannels();
    }
  }, [accounts, discovered, loadingChannels, fetchChannels]);

  const bufferPipelineChannels = useMemo(
    () => (allChannels ?? []).filter((c) => c.provider === "buffer"),
    [allChannels]
  );
  const pipelineByDestId = useMemo(
    () => new Map(bufferPipelineChannels.map((c) => [c.destinationId, c])),
    [bufferPipelineChannels]
  );
  const summaryMap = useMemo(
    () => new Map((summary ?? []).map((s) => [s.channelId, s])),
    [summary]
  );
  const accountNameMap = useMemo(
    () => new Map((accounts ?? []).map((a) => [a._id, a.name])),
    [accounts]
  );

  async function handleConnectAccount(e: React.FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    setFeedback(null);
    try {
      await saveBufferAccount({ name: accountName, apiKey });
      setAccountName("");
      setApiKey("");
      setAddingAccount(false);
      setFeedback({
        ok: true,
        text: "Conta Buffer conectada! Buscando seus canais...",
      });
      await fetchChannels();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao conectar conta Buffer.",
      });
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleReplaceKey(accountId: Id<"bufferAccounts">) {
    if (!replaceKeyValue.trim()) return;
    setSavingAccount(true);
    setFeedback(null);
    try {
      await saveBufferAccount({ id: accountId, apiKey: replaceKeyValue.trim() });
      setReplacingKeyId(null);
      setReplaceKeyValue("");
      setFeedback({ ok: true, text: "Chave Buffer atualizada e verificada." });
      await fetchChannels();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Chave inválida.",
      });
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleToggleTestMode(next: boolean) {
    await setSetting({ key: "testMode", value: next });
    setConfirmRealMode(false);
    setFeedback({
      ok: true,
      text: next
        ? "Modo teste ligado. Nada sai de verdade até você desligar."
        : "Modo teste desligado. Canais no automático já publicam de verdade.",
    });
  }

  async function handleSaveRules() {
    setSavingRules(true);
    try {
      const res = await saveSocialRules({ rules: socialRules, applyToChannels: true });
      setFeedback({
        ok: true,
        text: res.appliedCount
          ? `Regras das redes salvas e aplicadas em ${res.appliedCount} canal(is).`
          : "Regras de qualidade das redes salvas.",
      });
    } finally {
      setSavingRules(false);
    }
  }

  async function handleSaveStory() {
    setSavingStory(true);
    try {
      await setSetting({ key: "storyTemplate", value: storyTemplate });
      setSavedStoryTemplate(storyTemplate);
      setFeedback({ ok: true, text: "Modelo da arte salvo. Os próximos stories saem assim." });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao salvar arte do story.",
      });
    } finally {
      setSavingStory(false);
    }
  }

  async function handleAddSingleChannel(c: NonNullable<typeof discovered>["channels"][number]) {
    if (!activeBrandId) return;
    await upsertBufferChannel({
      brandId: activeBrandId,
      bufferAccountId: c.accountId as Id<"bufferAccounts">,
      destinationId: c.id,
      network: c.network as any,
      name: `${networkLabel(c.network)} · ${c.name}`,
    });
    setFeedback({
      ok: true,
      text: `${c.name} entrou na Esteira (modo manual). Ligue o automático quando quiser.`,
    });
  }

  async function handleBatchAddChannels() {
    if (!activeBrandId || !discovered) return;
    const targets = discovered.channels.filter((c) => selectedAvailable.has(c.id));
    for (const c of targets) {
      await upsertBufferChannel({
        brandId: activeBrandId,
        bufferAccountId: c.accountId as Id<"bufferAccounts">,
        destinationId: c.id,
        network: c.network as any,
        name: `${networkLabel(c.network)} · ${c.name}`,
      });
    }
    setSelectedAvailable(new Set());
    setFeedback({
      ok: true,
      text: `${targets.length} canal(is) ligado(s) na Esteira.`,
    });
  }

  const autoChannelsCount = bufferPipelineChannels.filter((c) => c.mode === "auto").length;
  const postsTodayCount = bufferPipelineChannels.reduce(
    (acc, ch) => acc + (summaryMap.get(ch._id)?.sentToday ?? 0),
    0
  );
  const discoveredChannels = discovered?.channels ?? [];
  const supportedDiscoveredCount = discoveredChannels.filter((c) => c.supported).length;
  const storyModified = JSON.stringify(storyTemplate) !== JSON.stringify(savedStoryTemplate);

  function getChannelIssue(c: (typeof discoveredChannels)[number]): string {
    if (!c.supported) return "Rede sem suporte automático";
    if (c.reminderOnly) return "Instagram pessoal: mude para Profissional";
    if (c.locked) return "Desconectado: reconecte no Buffer";
    return "";
  }

  function getChannelSituation(c: (typeof discoveredChannels)[number]): ChannelStatusFilter {
    if (pipelineByDestId.has(c.id)) return "active";
    if (getChannelIssue(c)) return "unavailable";
    return "available";
  }

  const baseDiscovered = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    return discoveredChannels.filter(
      (c) =>
        (!q || c.name.toLowerCase().includes(q)) &&
        (accountFilter === "all" || c.accountId === accountFilter)
    );
  }, [discoveredChannels, channelSearch, accountFilter]);

  const networkCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of baseDiscovered) {
      if (statusFilter === "all" || getChannelSituation(c) === statusFilter) {
        m.set(c.network, (m.get(c.network) || 0) + 1);
      }
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [baseDiscovered, statusFilter, pipelineByDestId]);

  const inNetwork = baseDiscovered.filter(
    (c) => networkFilter === "all" || c.network === networkFilter
  );
  const countByStatus = (s: ChannelStatusFilter) =>
    s === "all"
      ? inNetwork.length
      : inNetwork.filter((c) => getChannelSituation(c) === s).length;

  const visibleDiscovered = inNetwork
    .filter((c) => statusFilter === "all" || getChannelSituation(c) === statusFilter)
    .sort((a, b) => {
      const order: Record<ChannelStatusFilter, number> = {
        active: 0,
        available: 1,
        unavailable: 2,
        all: 3,
      };
      return (
        order[getChannelSituation(a)] - order[getChannelSituation(b)] ||
        a.name.localeCompare(b.name)
      );
    });

  const subtitle =
    "Instagram, X, Threads, Bluesky, Facebook e LinkedIn pela API oficial do Buffer. Cada canal ganha fila e ritmo próprios na Esteira, com regras separadas do Telegram.";

  // SEM CONTA BUFFER: ONBOARDING 3 PASSOS
  if (accounts && accounts.length === 0) {
    return (
      <div className="space-y-6 pb-10">
        <PageHeader subtitle={subtitle} />

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${
              feedback.ok
                ? "border-ok/30 bg-ok-soft text-ok"
                : "border-err/30 bg-err-soft text-err"
            }`}
          >
            <span>{feedback.text}</span>
          </div>
        )}

        <section className="surface-card overflow-hidden">
          <div className="grid md:grid-cols-[1.15fr_1fr]">
            <div className="p-6 sm:p-8">
              <h2 className="display text-2xl font-extrabold tracking-tight text-ink">
                Ligue suas redes em 3 passos
              </h2>
              <ol className="mt-6 space-y-5 text-sm text-ink-2">
                {[
                  [
                    "Crie uma conta grátis no Buffer",
                    "Em buffer.com, conecte o Instagram (conta Profissional), X, Threads e as outras redes que quiser.",
                  ],
                  [
                    "Gere a chave da API",
                    "No Buffer, abra Settings e depois API. Marque a permissão de enviar imagens (assets).",
                  ],
                  [
                    "Cole a chave aqui",
                    "O sistema confere na hora e lista seus canais. Tem mais de 3 redes? Some outra conta grátis depois.",
                  ],
                ].map(([title, desc], i) => (
                  <li key={title} className="flex gap-3">
                    <span
                      className="num grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: "var(--sec-social-bg)",
                        color: "var(--sec-social-fg)",
                      }}
                    >
                      {i + 1}
                    </span>
                    <span>
                      <strong className="block text-ink">{title}</strong>
                      {desc}
                    </span>
                  </li>
                ))}
              </ol>

              <form
                onSubmit={(e) => void handleConnectAccount(e)}
                className="mt-7 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Nome (ex: Loja 1)"
                  maxLength={40}
                  className="field-input !min-h-[42px] sm:w-40"
                />
                <input
                  required
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Cole a chave da API do Buffer"
                  className="field-input !min-h-[42px] flex-1 font-mono text-xs"
                />
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="btn-primary !min-h-[42px] !px-4 text-xs"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{savingAccount ? "Conferindo..." : "Conectar Buffer"}</span>
                </button>
              </form>
            </div>

            <div className="relative hidden items-center justify-center overflow-hidden bg-subtle p-8 md:flex">
              <div className="grid grid-cols-3 gap-6">
                {["instagram", "twitter", "threads", "facebook", "linkedin", "bluesky"].map(
                  (net, i) => (
                    <span
                      key={net}
                      className="flex flex-col items-center gap-2"
                      style={{ transform: `translateY(${i % 2 ? 12 : -12}px)` }}
                    >
                      <NetworkBadge network={net} size={62} />
                      <span className="text-xs font-semibold text-ink-2">{networkLabel(net)}</span>
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const instagramChannel = bufferPipelineChannels.find((c) => c.network === "instagram");
  const isTestMode = Boolean(operational?.testMode);

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        subtitle={subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {brands && brands.length > 1 && (
              <select
                aria-label="Marca destino"
                value={activeBrandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="field-input !min-h-[38px] !w-auto !py-1 text-xs font-semibold"
              >
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void fetchChannels()}
              disabled={loadingChannels}
              className="btn-secondary !min-h-[38px] !px-3.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingChannels ? "animate-spin" : ""}`} />
              <span>{loadingChannels ? "Atualizando..." : "Atualizar canais"}</span>
            </button>
          </div>
        }
      />

      {/* RESUMO + MODO TESTE */}
      <section
        aria-label="Resumo das redes"
        className="surface-card flex flex-col overflow-hidden lg:flex-row lg:items-stretch"
      >
        <dl className="grid flex-1 grid-cols-2 sm:grid-cols-4">
          {(
            [
              [
                "Na Esteira",
                String(bufferPipelineChannels.length),
                `de ${supportedDiscoveredCount || bufferPipelineChannels.length} canais`,
              ],
              [
                "No automático",
                String(autoChannelsCount),
                autoChannelsCount ? "publicando sozinhos" : "nenhum ainda",
              ],
              ["Posts hoje", String(postsTodayCount), "nas redes Buffer"],
              [
                "Contas Buffer",
                String(accounts?.length ?? 0),
                "conectadas na API",
              ],
            ] as const
          ).map(([label, val, note]) => (
            <div key={label} className="px-5 py-4">
              <dt className="text-xs font-semibold text-ink-3">{label}</dt>
              <dd className="display num mt-1 text-[28px] font-bold leading-none text-ink">
                {val}
              </dd>
              <dd className="mt-1.5 text-xs text-ink-3">{note}</dd>
            </div>
          ))}
        </dl>

        {isTestMode ? (
          <div className="flex flex-col justify-center gap-2.5 border-t border-line bg-warn-soft px-5 py-4 text-warn lg:max-w-[320px] lg:border-l lg:border-t-0">
            <p className="flex items-start gap-3 text-xs leading-relaxed">
              <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                <strong className="block text-sm">Modo teste ligado</strong>
                {confirmRealMode
                  ? "Vale para toda a operação: Telegram e redes passam a publicar de verdade."
                  : "Os posts ficam só simulados. Nada sai nas redes."}
              </span>
            </p>
            {confirmRealMode ? (
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleTestMode(false)}
                  className="btn-secondary !min-h-[32px] !border-err/40 !px-3 text-xs !text-err"
                >
                  Sim, publicar de verdade
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRealMode(false)}
                  className="btn-secondary !min-h-[32px] !px-3 text-xs"
                >
                  Cancelar
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRealMode(true)}
                className="btn-secondary !min-h-[32px] self-start !px-3 text-xs"
              >
                Desligar modo teste
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col justify-center gap-2.5 border-t border-line bg-err-soft px-5 py-4 text-err lg:max-w-[300px] lg:border-l lg:border-t-0">
            <p className="flex items-start gap-3 text-xs leading-relaxed">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                <strong className="block text-sm">Publicando de verdade</strong>
                Canal no automático posta nas redes.
              </span>
            </p>
            <button
              type="button"
              onClick={() => void handleToggleTestMode(true)}
              className="btn-secondary !min-h-[32px] self-start !px-3 text-xs"
            >
              <FlaskConical className="h-3.5 w-3.5" /> Ligar modo teste
            </button>
          </div>
        )}
      </section>

      {/* ABAS */}
      <div
        role="tablist"
        aria-label="Outras Redes"
        className="scroll-chips -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
      >
        {(
          [
            ["canais", "Canais", discoveredChannels.length || bufferPipelineChannels.length, false],
            ["regras", "Regras das Redes", null, false],
            ["arte", "Arte do Story", null, storyModified],
            ["textos", "Textos", null, false],
            ["posts", "Posts", postsTodayCount, false],
            ["contas", "Contas Buffer", accounts?.length ?? 0, false],
          ] as const
        ).map(([id, label, count, dot]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`relative -mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm font-semibold transition-colors ${
              tab === id
                ? "border-ink text-ink"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <span>{label}</span>
            {count !== null && (
              <span className="num rounded-full bg-subtle px-1.5 py-0.5 text-[11px] text-ink-2">
                {count}
              </span>
            )}
            {dot && (
              <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-label="alterações não salvas" />
            )}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-ok/30 bg-ok-soft text-ok"
              : "border-err/30 bg-err-soft text-err"
          }`}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ABA 1: CANAIS */}
      {tab === "canais" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
                <span className="sr-only">Buscar canal</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                <input
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  placeholder="Buscar canal"
                  className="field-input !min-h-[38px] !py-1.5 !pl-9 text-sm"
                />
              </label>

              {accounts && accounts.length > 1 && (
                <select
                  aria-label="Filtrar por conta Buffer"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="field-input !min-h-[38px] !w-auto !py-1.5 text-xs font-semibold"
                >
                  <option value="all">Todas as contas</option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <SegmentedFilter
              label="Situação"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { id: "all", name: "Todos", count: countByStatus("all") },
                { id: "active", name: "Na Esteira", count: countByStatus("active") },
                { id: "available", name: "Fora", count: countByStatus("available") },
                { id: "unavailable", name: "Indisponíveis", count: countByStatus("unavailable") },
              ]}
            />
          </div>

          {networkCounts.length > 1 && (
            <div role="radiogroup" aria-label="Rede" className="flex flex-wrap gap-2">
              {(
                [["all", networkCounts.reduce((t, [, n]) => t + n, 0)] as const, ...networkCounts]
              ).map(([net, count]) => (
                <button
                  key={net}
                  type="button"
                  role="radio"
                  aria-checked={networkFilter === net}
                  onClick={() => setNetworkFilter(net)}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3 text-xs font-semibold transition ${
                    networkFilter === net
                      ? "border-ink bg-ink text-canvas"
                      : "border-line-strong bg-surface text-ink-2 hover:bg-subtle"
                  } ${net === "all" ? "pl-3" : ""}`}
                >
                  {net !== "all" && <NetworkBadge network={net} size={22} />}
                  <span>{net === "all" ? "Todas as redes" : networkLabel(net)}</span>
                  <span className="num opacity-65">{count}</span>
                </button>
              ))}
            </div>
          )}

          <div className="surface-card overflow-hidden">
            {loadingChannels && discoveredChannels.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-ink-3">
                Buscando canais nas contas Buffer...
              </p>
            ) : visibleDiscovered.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-bold text-ink">
                  {discoveredChannels.length === 0
                    ? "Nenhum canal encontrado no Buffer"
                    : "Nenhum canal com esses filtros"}
                </p>
                <p className="mt-1 text-xs text-ink-3">
                  Conecte Instagram, X, Threads ou outras redes em buffer.com e clique em
                  &ldquo;Atualizar canais&rdquo;.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {visibleDiscovered.map((c) => {
                  const dest = pipelineByDestId.get(c.id);
                  const issue = getChannelIssue(c);
                  const isFree = !dest && !issue;
                  const st = dest ? summaryMap.get(dest._id) : undefined;
                  const checked = selectedAvailable.has(c.id);

                  return (
                    <li
                      key={c.id}
                      className="flex flex-col gap-3 px-5 py-3.5 transition hover:bg-subtle/30 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="w-5 shrink-0">
                          {isFree && (
                            <input
                              type="checkbox"
                              checked={checked}
                              aria-label={`Marcar ${c.name}`}
                              onChange={(e) => {
                                const next = new Set(selectedAvailable);
                                if (e.target.checked) next.add(c.id);
                                else next.delete(c.id);
                                setSelectedAvailable(next);
                              }}
                              className="h-4 w-4 accent-brand"
                            />
                          )}
                        </span>

                        <NetworkBadge network={c.network} avatar={c.avatar} size={36} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                          <p className="truncate text-xs text-ink-3">
                            {networkLabel(c.network)}
                            {accounts && accounts.length > 1
                              ? ` · ${accountNameMap.get(c.accountId as Id<"bufferAccounts">) || ""}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pl-8 lg:pl-0">
                        {dest ? (
                          <>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={dest.mode === "auto"}
                                aria-label={`Envio automático em ${c.name}`}
                                onCheckedChange={(on) =>
                                  void updateChannel({
                                    id: dest._id,
                                    mode: on ? "auto" : "manual",
                                  })
                                }
                              />
                              <span className="text-xs leading-tight">
                                <span
                                  className={`block font-semibold ${
                                    dest.mode === "auto" ? "text-ok" : "text-ink-2"
                                  }`}
                                >
                                  {dest.mode === "auto" ? "Automático" : "Manual"}
                                </span>
                                {(st?.queuedCount ?? 0) > 0 && (
                                  <span className="num text-[11px] text-ink-3">
                                    {st?.queuedCount} na fila
                                  </span>
                                )}
                              </span>
                            </div>

                            <select
                              aria-label={`Ritmo de ${c.name}`}
                              value={CADENCE_OPTIONS.includes(dest.intervalMin) ? dest.intervalMin : ""}
                              onChange={(e) =>
                                void updateChannel({
                                  id: dest._id,
                                  intervalMin: Number(e.target.value),
                                })
                              }
                              className="field-input !min-h-[34px] !h-8 !w-auto !py-0 px-2.5 text-xs"
                            >
                              {!CADENCE_OPTIONS.includes(dest.intervalMin) && (
                                <option value="">{dest.intervalMin} min</option>
                              )}
                              {CADENCE_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                  {m < 60 ? `a cada ${m} min` : `a cada ${m / 60} h`}
                                </option>
                              ))}
                            </select>

                            <span className="num hidden text-xs text-ink-3 sm:inline">
                              {st?.sentToday ?? 0} hoje · {formatRelativeShort(dest.lastSentAt)}
                            </span>

                            <Link
                              to="/admin/queue"
                              className="btn-secondary !min-h-[34px] !px-3 text-xs"
                            >
                              Fila
                            </Link>
                            <button
                              type="button"
                              onClick={() => void removeChannel({ id: dest._id })}
                              className="btn-secondary !min-h-[34px] !px-3 text-xs"
                            >
                              Tirar
                            </button>
                          </>
                        ) : issue ? (
                          <span className="text-xs text-ink-3">{issue}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!activeBrandId}
                            onClick={() => void handleAddSingleChannel(c)}
                            className="btn-primary !min-h-[34px] !px-4 text-xs"
                          >
                            Ligar
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {selectedAvailable.size > 0 && (
            <div className="sticky bottom-4 z-20 mx-auto flex w-fit items-center gap-3 rounded-full bg-ink py-2 pl-5 pr-2 text-sm text-canvas shadow-[var(--shadow-lg)]">
              <span className="num font-semibold">{selectedAvailable.size} marcado(s)</span>
              <button
                type="button"
                className="text-xs font-semibold opacity-75 hover:opacity-100"
                onClick={() => setSelectedAvailable(new Set())}
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => void handleBatchAddChannels()}
                className="inline-flex h-9 items-center rounded-full bg-surface px-4 text-xs font-bold text-ink transition hover:opacity-90"
              >
                Ligar na Esteira
              </button>
            </div>
          )}
        </div>
      )}

      {/* ABA 2: REGRAS DAS REDES (BUFFER) */}
      {tab === "regras" && (
        <SocialRulesPanel
          rules={socialRules}
          onChange={setSocialRules}
          onSave={handleSaveRules}
          saving={savingRules}
          bufferChannelsCount={bufferPipelineChannels.length}
          sampleOffers={offers ?? []}
        />
      )}

      {/* ABA 3: ARTE DO STORY */}
      {tab === "arte" && (
        <StoryArtEditor
          template={storyTemplate}
          savedTemplate={savedStoryTemplate}
          onChange={setStoryTemplate}
          onSave={handleSaveStory}
          saving={savingStory}
          sampleOffers={offers ?? []}
          instagramName={instagramChannel?.name}
          onError={(msg) => setFeedback({ ok: false, text: msg })}
        />
      )}

      {/* ABA 4: TEXTOS */}
      {tab === "textos" && (
        <SocialTextPreviews
          offers={offers ?? []}
          connectedChannels={bufferPipelineChannels}
          brandTemplate={activeBrand?.messageTemplate || ""}
        />
      )}

      {/* ABA 5: POSTS (HISTÓRICO) */}
      {tab === "posts" && (
        <SocialPostsTab
          posts={(bufferDispatches ?? []).map(
            (d): BufferDispatchItem => ({
              _id: d._id,
              channelId: d.channelId,
              channelName: d.channelName,
              network: d.channelNetwork,
              destination: d.destination,
              status: d.status,
              detail: d.detail,
              createdAt: d.createdAt,
              offerTitle: d.offerTitle,
              offerImageUrl: d.offerImageUrl,
              offerPrice: d.offerPrice,
            })
          )}
          channels={bufferPipelineChannels}
          loading={bufferDispatches === undefined}
        />
      )}

      {/* ABA 6: CONTAS BUFFER */}
      {tab === "contas" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="surface-card overflow-hidden">
            <ul className="divide-y divide-line">
              {(accounts ?? []).map((acc) => {
                const linkedCount = bufferPipelineChannels.filter(
                  (c) => c.bufferAccountId === acc._id
                ).length;
                const discoveredCount = discoveredChannels.filter(
                  (c) => c.accountId === acc._id
                ).length;
                return (
                  <li key={acc._id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-4">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold"
                        style={{
                          backgroundColor: "var(--sec-social-bg)",
                          color: "var(--sec-social-fg)",
                        }}
                      >
                        {acc.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        {renamingAccountId === acc._id ? (
                          <form
                            className="flex flex-wrap gap-2"
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!renameAccountName.trim()) return;
                              await renameBufferAccount({
                                id: acc._id,
                                name: renameAccountName.trim(),
                              });
                              setRenamingAccountId(null);
                              setFeedback({ ok: true, text: "Nome da conta atualizado." });
                            }}
                          >
                            <input
                              value={renameAccountName}
                              onChange={(e) => setRenameAccountName(e.target.value)}
                              maxLength={40}
                              autoFocus
                              className="field-input !min-h-[34px] !h-8 w-44 !py-1 text-xs"
                            />
                            <button type="submit" className="btn-primary !min-h-[32px] !px-3 text-xs">
                              Salvar
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingAccountId(null)}
                              className="btn-secondary !min-h-[32px] !px-3 text-xs"
                            >
                              Cancelar
                            </button>
                          </form>
                        ) : (
                          <>
                            <p className="truncate text-sm font-semibold text-ink">{acc.name}</p>
                            <p className="text-xs text-ink-3">
                              <span className="num font-mono">{acc.maskedKey}</span>
                              {` · ${discoveredCount} canal(is) · ${linkedCount} na Esteira`}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRenameAccountName(acc.name);
                            setRenamingAccountId(renamingAccountId === acc._id ? null : acc._id);
                          }}
                          className="btn-secondary !min-h-[34px] !px-3 text-xs"
                        >
                          Renomear
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReplacingKeyId(replacingKeyId === acc._id ? null : acc._id)
                          }
                          className="btn-secondary !min-h-[34px] !px-3 text-xs"
                        >
                          Trocar chave
                        </button>
                        {removingAccountId === acc._id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeBufferAccount({ id: acc._id });
                                setRemovingAccountId("");
                                setFeedback({
                                  ok: true,
                                  text: `${acc.name} desconectada.`,
                                });
                              }}
                              className="btn-secondary !min-h-[34px] !border-err/40 !px-3 text-xs !text-err"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setRemovingAccountId("")}
                              className="btn-secondary !min-h-[34px] !px-3 text-xs"
                            >
                              Não
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Desconectar ${acc.name}`}
                            onClick={() => setRemovingAccountId(acc._id)}
                            className="grid h-9 w-9 place-items-center rounded-[10px] border border-line-strong text-ink-3 hover:border-err hover:text-err"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {replacingKeyId === acc._id && (
                      <div className="mt-3 flex gap-2 pl-14">
                        <input
                          type="password"
                          value={replaceKeyValue}
                          onChange={(e) => setReplaceKeyValue(e.target.value)}
                          placeholder="Nova API Key do Buffer"
                          className="field-input !min-h-[38px] flex-1 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={savingAccount}
                          onClick={() => void handleReplaceKey(acc._id)}
                          className="btn-primary !min-h-[38px] !px-4 text-xs"
                        >
                          Salvar chave
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-line bg-subtle/40 px-5 py-4">
              {addingAccount ? (
                <form
                  onSubmit={(e) => void handleConnectAccount(e)}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Nome (ex: Loja 2)"
                    maxLength={40}
                    className="field-input !min-h-[38px] sm:w-40"
                  />
                  <input
                    required
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Cole a chave da API do Buffer"
                    className="field-input !min-h-[38px] flex-1 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="btn-primary !min-h-[38px] !px-4 text-xs"
                  >
                    Somar conta
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingAccount(true)}
                  className="btn-secondary !min-h-[36px] !px-3.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Somar outra conta do Buffer
                </button>
              )}
            </div>
          </div>

          <aside className="space-y-3 text-sm leading-relaxed text-ink-2">
            <h3 className="text-[13px] font-semibold text-ink">Por que mais de uma conta?</h3>
            <p>
              A conta grátis do Buffer liga até 3 redes. Para mais perfis, crie outra conta grátis
              com outro e-mail, conecte as redes nela e some aqui. O sistema junta os canais de
              todas numa lista só.
            </p>
            <p className="text-xs text-ink-3">
              Cada conta tem os próprios limites do Buffer (cerca de 30 posts por dia em cada
              canal). A tela mostra apenas o final da chave.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
