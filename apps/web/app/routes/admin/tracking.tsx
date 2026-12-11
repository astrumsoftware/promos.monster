import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { Check, Pencil, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ChannelBadge } from "~/components/tracking/channel-badge";
import { ChannelTrackingEditor } from "~/components/tracking/channel-tracking-editor";
import { ShortLinkCard, type ShortLinkConfig } from "~/components/tracking/short-link-card";
import {
  BestTimeHeatmap,
  DailyPerformanceChart,
  LiveClicksBar,
  SegmentedControl,
  formatRelativeTime,
} from "~/components/tracking/tracking-charts";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Rastreamento & Conversões · Admin" }];
}

export default function AdminTrackingPage() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [editingChannelId, setEditingChannelId] = useState<string>("");
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [testMeta, setTestMeta] = useState<{ testedAt?: number; testOk?: boolean }>({});

  const dashboard = useQuery(api.tracking.getDashboard, { days });
  const config = useQuery(api.settings.getSocialAndStoryConfig);

  const saveChannelTracking = useMutation(api.tracking.saveChannelTracking);
  const setSetting = useMutation(api.settings.setSetting);
  const syncSales = useAction(api.salesSync.syncSales);
  const testCustomShortLink = useAction(api.tracking.testCustomShortLink);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.ok ? 5000 : 10_000);
    return () => clearTimeout(t);
  }, [notice]);

  async function handleSyncSales() {
    setSyncing(true);
    setNotice(null);
    try {
      const r = await syncSales({});
      const parts: string[] = [];
      if (!r.shopee.skipped) {
        parts.push(
          r.shopee.ok ? `Shopee: ${r.shopee.sales} venda(s)` : `Shopee: ${r.shopee.error}`
        );
      }
      if (!r.awin.skipped) {
        parts.push(r.awin.ok ? `Awin: ${r.awin.sales} venda(s)` : `Awin: ${r.awin.error}`);
      }
      const failed = Boolean(
        (r.shopee.error && !r.shopee.skipped) || (r.awin.error && !r.awin.skipped)
      );
      setNotice({
        ok: !failed,
        text: parts.length
          ? parts.join(" · ")
          : "Nenhuma loja com API ligada. Configure a Shopee ou a Awin em Contas de Afiliado.",
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao sincronizar vendas.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleTestShortLink(baseUrl: string) {
    const res = await testCustomShortLink({ baseUrl });
    setTestMeta({ testedAt: Date.now(), testOk: res.ok });
    setNotice({ ok: res.ok, text: res.detail });
    return { ok: res.ok, detail: res.detail };
  }

  async function handleSaveShortLink(next: ShortLinkConfig) {
    const cleanBase = next.baseUrl.trim().replace(/\/+$/, "");
    let finalBase = cleanBase;
    let testResult: { ok: boolean; detail: string } | null = null;

    if (next.enabled && cleanBase) {
      const tested = await testCustomShortLink({ baseUrl: cleanBase });
      finalBase = tested.normalizedUrl || cleanBase;
      testResult = { ok: tested.ok, detail: tested.detail };
      setTestMeta({ testedAt: Date.now(), testOk: tested.ok });
    }

    await setSetting({
      key: "customShortLinkConfig",
      value: {
        enabled: next.enabled,
        mode: next.mode ?? (next.enabled ? "worker" : "none"),
        baseUrl: finalBase,
        stores: next.stores,
      },
    });

    setNotice(
      testResult
        ? { ok: testResult.ok, text: testResult.detail }
        : {
            ok: true,
            text: next.enabled
              ? "Link próprio atualizado. Novos disparos já usam o encurtador."
              : "Link próprio desativado.",
          }
    );
    return { ok: true };
  }

  if (!dashboard) {
    return (
      <div className="space-y-4" aria-busy>
        <div className="h-5 w-2/3 animate-pulse rounded-full bg-subtle" />
        <div className="h-24 animate-pulse rounded-[18px] bg-subtle" />
        <div className="h-72 animate-pulse rounded-[18px] bg-subtle" />
      </div>
    );
  }

  const rawShort = (config?.customShortLink ?? dashboard.customShortLink) as {
    enabled?: boolean;
    mode?: "none" | "worker" | "tunnel";
    baseUrl?: string;
    stores?: string[];
  };

  const shortLinkConfig: ShortLinkConfig = {
    enabled: Boolean(rawShort.enabled),
    mode: rawShort.mode ?? (rawShort.enabled ? "worker" : "none"),
    baseUrl: String(rawShort.baseUrl ?? ""),
    stores: Array.isArray(rawShort.stores) ? rawShort.stores : ["shopee", "aliexpress"],
    testedAt: testMeta.testedAt,
    testOk: testMeta.testOk,
  };

  const t = dashboard.totals;
  const channels = dashboard.channels;
  const maxCommission = Math.max(1, ...channels.map((c) => c.commission));
  const activePostChannels = channels.filter((c) => c.posts > 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="De onde vem a sua comissão. Cada grupo e cada rede sai com a própria identificação na loja, as vendas voltam ligadas ao canal e, com o link próprio, cada clique é contado na hora."
        actions={
          <>
            <SegmentedControl
              label="Período"
              value={String(days) as "7" | "30" | "90"}
              onChange={(v) => setDays(Number(v) as 7 | 30 | 90)}
              options={[
                { id: "7", label: "7 dias" },
                { id: "30", label: "30 dias" },
                { id: "90", label: "90 dias" },
              ]}
            />
            <button
              type="button"
              onClick={() => void handleSyncSales()}
              disabled={syncing}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-action px-4 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Buscando..." : "Buscar vendas"}</span>
            </button>
          </>
        }
      />

      {notice && (
        <div
          role={notice.ok ? "status" : "alert"}
          className={`rounded-[12px] px-4 py-3 text-sm font-medium ${
            notice.ok ? "bg-ok-soft text-ok" : "bg-err-soft text-err"
          }`}
        >
          {notice.text}
        </div>
      )}

      {shortLinkConfig.enabled && <LiveClicksBar data={dashboard.live} />}

      {/* 5-column KPI Summary Strip */}
      <section aria-label="Resumo" className="surface-card grid grid-cols-2 overflow-hidden sm:grid-cols-5">
        <div className="col-span-2 bg-[var(--sec-tracking-bg)] px-5 py-4 sm:col-span-1">
          <dt className="text-xs font-semibold text-[var(--sec-tracking-fg)]">Comissão</dt>
          <dd className="num mt-1 text-[28px] font-bold leading-none tracking-tight text-ink">
            {formatBRL(t.commission)}
          </dd>
          <dd className="mt-1.5 text-xs text-ink-3">{`${formatBRL(t.amount)} vendidos`}</dd>
        </div>

        {(
          [
            [
              "Vendas",
              String(t.sales),
              t.unattributedSales > 0 ? `${t.unattributedSales} sem canal` : "todas com canal",
            ],
            [
              "Cliques",
              shortLinkConfig.enabled || t.clicks > 0 ? t.clicks.toLocaleString("pt-BR") : "—",
              shortLinkConfig.enabled || t.clicks > 0
                ? `${t.uniqueClicks.toLocaleString("pt-BR")} únicos · ${t.clicks ? Math.round((t.mobileClicks / t.clicks) * 100) : 0}% celular`
                : "ligue o link próprio",
            ],
            ["Posts", String(t.posts), `em ${activePostChannels} canal(is)`],
            [
              t.clicks > 0 ? "Cliques por post" : "Comissão por post",
              t.clicks > 0
                ? t.posts > 0
                  ? (t.clicks / t.posts).toFixed(1).replace(".", ",")
                  : "—"
                : t.posts > 0
                  ? formatBRL(t.commission / t.posts)
                  : "—",
              t.clicks > 0
                ? `${t.clicks && t.sales ? ((t.sales / t.clicks) * 100).toFixed(1).replace(".", ",") : "0"}% viram venda`
                : "média do período",
            ],
          ] as const
        ).map(([label, val, note]) => (
          <div key={label} className="px-5 py-4">
            <dt className="text-xs font-semibold text-ink-3">{label}</dt>
            <dd className="num mt-1 text-[28px] font-bold leading-none tracking-tight text-ink">
              {val}
            </dd>
            <dd className="mt-1.5 text-xs text-ink-3">{note}</dd>
          </div>
        ))}
      </section>

      {/* Chart + Heatmap */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="surface-card p-5">
          <h2 className="font-display text-[15px] font-bold text-ink">
            Posts e comissão por dia
          </h2>
          <div className="mt-3">
            <DailyPerformanceChart series={dashboard.series} />
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="font-display text-[15px] font-bold text-ink">Melhor horário</h2>
          <div className="mt-3">
            <BestTimeHeatmap heatmap={dashboard.heatmap} />
          </div>
        </section>
      </div>

      {/* Canais */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 px-5 pb-3 pt-4">
          <div>
            <h2 className="font-display text-[15px] font-bold text-ink">Canais</h2>
            <p className="text-xs text-ink-3">
              Com o que o link de cada canal sai: verde é a tag própria do canal, cinza é a da
              conta. Toque no lápis para dar ao canal a tag da Amazon ou a etiqueta do ML.
            </p>
          </div>
        </div>

        {channels.length === 0 ? (
          <div className="flex flex-col items-center border-t border-line px-6 py-14 text-center">
            <h3 className="text-base font-bold text-ink">Nenhum canal ainda</h3>
            <p className="mt-1 max-w-sm text-sm text-ink-3">
              Conecte grupos no Telegram em Conexões ou perfis sociais em Outras Redes. Cada um
              ganha um sub-ID sozinho.
            </p>
            <div className="mt-4 flex gap-2">
              <Link
                to="/admin/connections"
                className="inline-flex h-9 items-center rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Abrir Conexões
              </Link>
              <Link
                to="/admin/social"
                className="inline-flex h-9 items-center rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Abrir Outras Redes
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div
              aria-hidden
              className="hidden gap-x-4 border-t border-line bg-subtle/50 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_80px_70px_minmax(140px,1fr)_40px]"
            >
              <span>Canal</span>
              <span>O link sai com</span>
              <span className="text-right">Cliques</span>
              <span className="text-right">Vendas</span>
              <span className="text-right">Comissão</span>
              <span />
            </div>

            <ul className="divide-y divide-line border-t border-line">
              {channels.map((ch) => {
                const isBio = ch.channelId === "bio";
                const isEditing = !isBio && editingChannelId === ch.channelId;
                return (
                  <li key={ch.channelId}>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_80px_70px_minmax(140px,1fr)_40px]">
                      <span className="flex min-w-0 items-center gap-3">
                        <ChannelBadge provider={ch.provider} network={ch.network} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-ink">
                            {ch.name}
                          </span>
                          <span className="num block truncate text-xs text-ink-3">
                            {isBio
                              ? `${t.bioVisits.toLocaleString("pt-BR")} visita(s) na página`
                              : `${ch.posts} post(s) · ${
                                  ch.perPost > 0
                                    ? `${formatBRL(ch.perPost)}/post`
                                    : "sem venda ainda"
                                }`}
                          </span>
                        </span>
                      </span>

                      <span className="col-span-2 row-start-2 flex flex-wrap gap-1.5 lg:col-span-1 lg:row-start-auto">
                        <span
                          className="num rounded-[7px] bg-subtle px-2 py-1 font-mono text-[11px] text-ink-2"
                          title="Sub-ID (Shopee e Awin)"
                        >
                          {ch.tracking.subId}
                        </span>
                        <span
                          className={`rounded-[7px] px-2 py-1 text-[11px] font-semibold ${
                            ch.tracking.amazonTag
                              ? "bg-ok-soft text-ok"
                              : "bg-subtle text-ink-3"
                          }`}
                          title={ch.tracking.amazonTag || "Usa a tag da conta"}
                        >
                          <span className="inline-flex items-center gap-1">
                            {ch.tracking.amazonTag && <Check className="size-3" />} Amazon
                          </span>
                        </span>
                        <span
                          className={`rounded-[7px] px-2 py-1 text-[11px] font-semibold ${
                            ch.tracking.mlTool ? "bg-ok-soft text-ok" : "bg-subtle text-ink-3"
                          }`}
                          title={
                            ch.tracking.mlTool
                              ? `${ch.tracking.mlWord} · ${ch.tracking.mlTool}`
                              : "Usa a etiqueta da conta"
                          }
                        >
                          <span className="inline-flex items-center gap-1">
                            {ch.tracking.mlTool && <Check className="size-3" />} ML
                          </span>
                        </span>
                      </span>

                      <span
                        className="num hidden text-right text-sm text-ink lg:block"
                        title={`${ch.uniqueClicks} únicos`}
                      >
                        {ch.clicks > 0 ? (
                          ch.clicks.toLocaleString("pt-BR")
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </span>
                      <span className="num hidden text-right text-sm text-ink lg:block">
                        {ch.salesCount}
                      </span>
                      <span className="hidden items-center gap-2 lg:flex">
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-subtle">
                          <span
                            className="block h-full rounded-full bg-[var(--sec-tracking-fg)] transition-all"
                            style={{ width: `${(ch.commission / maxCommission) * 100}%` }}
                          />
                        </span>
                        <span className="num w-20 text-right text-sm font-semibold text-ink">
                          {formatBRL(ch.commission)}
                        </span>
                      </span>

                      {!isBio ? (
                        <button
                          type="button"
                          aria-label={`Editar identificação de ${ch.name}`}
                          aria-expanded={isEditing}
                          onClick={() => setEditingChannelId(isEditing ? "" : ch.channelId)}
                          className="col-start-2 row-start-1 grid size-9 place-items-center justify-self-end rounded-[10px] text-ink-3 transition hover:bg-subtle hover:text-ink lg:col-start-auto lg:row-start-auto"
                        >
                          <Pencil className="size-4" />
                        </button>
                      ) : (
                        <span className="hidden lg:block" />
                      )}
                    </div>

                    {isEditing && (
                      <ChannelTrackingEditor
                        channelName={ch.name}
                        amazonTag={ch.tracking.amazonTag}
                        mlWord={ch.tracking.mlWord}
                        mlTool={ch.tracking.mlTool}
                        subId={ch.tracking.subId}
                        isAutoSubId={ch.tracking.isAutoSubId}
                        onClose={() => setEditingChannelId("")}
                        onSave={async (payload) => {
                          await saveChannelTracking({
                            channelId: ch.channelId as Id<"channels">,
                            amazonTag: payload.amazonTag,
                            mlLink: payload.mlLink,
                            clearMl: payload.clearMl,
                            subId: payload.subId,
                          });
                          setEditingChannelId("");
                          setNotice({
                            ok: true,
                            text: `${ch.name}: identificação salva. Os próximos posts já saem com ela.`,
                          });
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {/* Campeãs de clique + Link próprio */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="surface-card overflow-hidden">
          <h2 className="px-5 pt-4 font-display text-[15px] font-bold text-ink">
            Campeãs de clique
          </h2>
          {dashboard.topOffers.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <h3 className="text-base font-bold text-ink">
                {shortLinkConfig.enabled
                  ? "Nenhum clique ainda"
                  : "Os cliques aparecem com o link próprio"}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-ink-3">
                {shortLinkConfig.enabled
                  ? "Os próximos posts já saem com o link curto. Cada clique aparece aqui em segundos."
                  : "Ligue o link próprio ao lado para saber quais ofertas o seu público clica de verdade."}
              </p>
            </div>
          ) : (
            <ol className="mt-2 divide-y divide-line">
              {dashboard.topOffers.map((o, i) => {
                const storeLabel =
                  STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store;
                return (
                  <li key={o.offerId} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="num w-5 shrink-0 text-center text-xs font-bold text-ink-3">
                      {i + 1}
                    </span>
                    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-white ring-1 ring-line">
                      {o.imageUrl ? (
                        <img
                          src={o.imageUrl}
                          alt=""
                          className="h-full w-full object-contain p-1"
                          loading="lazy"
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {o.title}
                      </span>
                      <span className="block truncate text-xs text-ink-3">
                        {[
                          storeLabel,
                          o.price > 0 ? formatBRL(o.price) : "",
                          o.channelName ? `mais em ${o.channelName}` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-sm font-bold text-ink">
                        {o.clicks.toLocaleString("pt-BR")}
                      </span>
                      <span className="num block text-[11px] text-ink-3">
                        {`${o.uniqueClicks} únicos`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <ShortLinkCard
          config={shortLinkConfig}
          onSave={handleSaveShortLink}
          onTest={handleTestShortLink}
        />
      </div>

      {/* Últimas vendas + Como cada loja devolve a venda */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="surface-card overflow-hidden">
          <h2 className="px-5 pt-4 font-display text-[15px] font-bold text-ink">Últimas vendas</h2>
          {dashboard.recentSales.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <h3 className="text-base font-bold text-ink">Nenhuma venda devolvida ainda</h3>
              <p className="mt-1 max-w-sm text-sm text-ink-3">
                {dashboard.integrations.shopee || dashboard.integrations.awin
                  ? "Toque em Buscar vendas. A loja leva algumas horas para mostrar um pedido."
                  : "Ligue a API da Shopee ou o token da Awin em Contas de Afiliado para as vendas voltarem sozinhas."}
              </p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {dashboard.recentSales.map((s) => {
                const storeLabel =
                  STORE_NAMES[(s.store as DetectedStore) || "outra"] || s.store;
                return (
                  <li key={s._id} className="flex items-center gap-3 px-5 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {s.product}
                      </span>
                      <span className="block truncate text-xs text-ink-3">
                        {`${storeLabel} · ${s.channelName || "sem canal"} · ${formatRelativeTime(s.purchasedAt)}`}
                      </span>
                    </span>
                    <span className="num shrink-0 text-sm font-semibold text-[var(--sec-tracking-fg)]">
                      {`+${formatBRL(s.commission)}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface-card p-5">
          <h2 className="font-display text-[15px] font-bold text-ink">
            Como cada loja devolve a venda
          </h2>
          <ul className="mt-3 space-y-3 text-sm">
            {(
              [
                [
                  "Shopee",
                  dashboard.integrations.shopee,
                  dashboard.integrations.shopee
                    ? "Automático pela API, com o sub-ID do canal."
                    : "Ligue AppID e Secret em Contas de Afiliado.",
                ],
                [
                  "Awin",
                  dashboard.integrations.awin,
                  dashboard.integrations.awin
                    ? "Automático pela API, pelo clickref do canal."
                    : "Precisa do token e do ID de publisher da Awin.",
                ],
                [
                  "Amazon",
                  null,
                  "No relatório da Amazon, filtre por ID de rastreamento: cada canal com tag própria aparece separado.",
                ],
                [
                  "Mercado Livre",
                  null,
                  "Em Métricas do afiliado, filtre pela etiqueta do canal.",
                ],
              ] as const
            ).map(([name, auto, text]) => (
              <li key={name} className="flex gap-3">
                <span
                  className={`mt-1.5 size-2.5 shrink-0 rounded-full ${
                    auto === true ? "bg-ok" : auto === false ? "bg-line-strong" : "bg-warn"
                  }`}
                  aria-hidden
                />
                <span>
                  <strong className="text-ink">{name}</strong>
                  <span className="block text-xs text-ink-3">{text}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-ink-3">
            {dashboard.lastSyncAt
              ? `Última busca de vendas ${formatRelativeTime(dashboard.lastSyncAt)}.`
              : "Ainda não buscou vendas."}
          </p>
        </section>
      </div>
    </div>
  );
}
