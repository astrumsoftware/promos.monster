import { api } from "@promos.monster/backend/api";
import { STORE_NAMES, formatBRL, isValidTag, type DetectedStore } from "@promos.monster/core";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  ArrowRight,
  ExternalLink,
  Pause,
  Play,
  Radio,
  Send,
  Tag,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { DecisionHero, type HeroDecision } from "~/components/decision-hero";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { PageHeader } from "~/components/ui/page-header";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Painel Admin · Promos Monster" }];
}

const DEFAULT_STORE_STYLE = { bg: "#181614", logo: "", lightPill: false };

const STORE_FALLBACK_STYLE: Record<string, { bg: string; logo: string; lightPill: boolean }> = {
  mercadolivre: { bg: "#FFE600", logo: "/logos/mercadolivre-oficial.png", lightPill: false },
  amazon: { bg: "#131921", logo: "/logos/amazon.svg", lightPill: true },
  shopee: { bg: "#EE4D2D", logo: "/logos/shopee.svg", lightPill: true },
  aliexpress: { bg: "#E62E04", logo: "/logos/aliexpress.svg", lightPill: true },
  awin: { bg: "#0086FF", logo: "/logos/magalu.png", lightPill: false },
  outra: DEFAULT_STORE_STYLE,
};

function formatRelativeTime(ms: number): string {
  if (!ms) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `há ${diffD}d`;
}

export default function AdminDashboardPage() {
  const brands = useQuery(api.brands.list);
  const channels = useQuery(api.channels.list, {});
  const sources = useQuery(api.sources.list, {});
  const offers = useQuery(api.offers.list, { limit: 100 });
  const monitors = useQuery(api.monitors.listAllMonitors);
  const summary = useQuery(api.channels.getSummary, {});
  const settings = useQuery(api.settings.getOperational);
  const autoConfig = useQuery(api.automation.getAutomationConfig);
  const logs = useQuery(api.automation.getLogs, { limit: 15 });

  const seedDefaultBrand = useMutation(api.brands.seedDefault);
  const saveAuto = useMutation(api.automation.saveAutomationConfig);
  const setSetting = useMutation(api.settings.setSetting);

  const [dailyLimit, setDailyLimit] = useState("80");
  const [intervalSeconds, setIntervalSeconds] = useState("45");
  const [scheduleStart, setScheduleStart] = useState("08:00");
  const [scheduleEnd, setScheduleEnd] = useState("23:00");
  const [expireHours, setExpireHours] = useState("24");
  const [savingGuardrails, setSavingGuardrails] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDailyLimit(String(settings.dailyLimit));
    setIntervalSeconds(String(settings.intervalSeconds));
    setScheduleStart(settings.scheduleStart);
    setScheduleEnd(settings.scheduleEnd);
    setExpireHours(String(settings.expireOffersHours));
  }, [settings]);

  const activeSources = (sources ?? []).filter((s) => s.active).length;
  const newOffers = (offers ?? []).filter((o) => o.status === "new").length;
  const totalQueued = summary?.reduce((acc, s) => acc + s.queuedCount, 0) ?? 0;
  const totalSentToday = summary?.reduce((acc, s) => acc + s.sentToday, 0) ?? 0;
  const monitorsHit = (monitors ?? []).filter((m) => m.status === "target_hit").length;

  const firstBrand = brands?.[0];
  const hasRealTag = Boolean(
    firstBrand &&
      (isValidTag(firstBrand.amazonTag) ||
        isValidTag(firstBrand.shopeeId) ||
        isValidTag(firstBrand.mercadolivreTag) ||
        isValidTag(firstBrand.aliexpressId) ||
        isValidTag(firstBrand.awinId))
  );
  const hasActiveChannel = (channels ?? []).some((c) => c.active);
  const isProduction = !settings?.testMode;
  const dailyLimitNum = settings?.dailyLimit ?? 80;
  const schedStart = settings?.scheduleStart ?? "08:00";
  const schedEnd = settings?.scheduleEnd ?? "23:00";

  const decisions: HeroDecision[] = [];

  if (isProduction && brands && !hasRealTag) {
    decisions.push({
      id: "missing-tag",
      badge: "Atenção",
      context: "Contas de Afiliado",
      title: "Seus disparos estão saindo sem tag de afiliado.",
      description:
        "A operação está em modo produção, mas nenhuma loja tem tag conectada. Conecte Amazon, Mercado Livre ou Shopee para comissionar cada clique.",
      ctaLabel: "Conectar contas",
      ctaHref: "/admin/brands",
    });
  }

  if (isProduction && channels && !hasActiveChannel) {
    decisions.push({
      id: "no-channel",
      badge: "Canal offline",
      context: "Conexões",
      title: "Conecte um canal de envio para disparar nos seus grupos.",
      description:
        "Nenhum Telegram ou canal do Buffer está ativo no momento. Adicione seu Bot ou conta Buffer para liberar os disparos automáticos.",
      ctaLabel: "Conectar agora",
      ctaHref: "/admin/connections",
    });
  }

  if (newOffers > 0) {
    decisions.push({
      id: "new-offers",
      badge: "Aberta",
      context: "Catálogo de ofertas",
      title: `Revisar ${newOffers} ${newOffers === 1 ? "oferta nova" : "ofertas novas"} esperando no catálogo.`,
      description:
        totalQueued > 0
          ? `Você já tem ${totalQueued} na fila pronta para sair. Escolha as melhores ofertas novas para abastecer seus canais hoje.`
          : "As ofertas chegaram das suas fontes. Aprove as melhores para mandar pra Esteira.",
      ctaLabel: "Revisar agora",
      ctaHref: "/admin/offers",
      secondaryLabel: "Abrir Esteira",
      secondaryHref: "/admin/queue",
    });
  }

  if (monitorsHit > 0) {
    decisions.push({
      id: "monitor-hit",
      badge: "Preço-alvo",
      context: "Monitor de Preço",
      title: `${monitorsHit} ${monitorsHit === 1 ? "produto atingiu" : "produtos atingiram"} o preço-alvo.`,
      description:
        "O Monitor de Preço detectou queda abaixo do limite definido. Abra o monitor para acompanhar e disparar.",
      ctaLabel: "Abrir Monitor",
      ctaHref: "/admin/monitor",
    });
  }

  if (decisions.length === 0) {
    decisions.push({
      id: "daily-summary",
      badge: isProduction ? "Em produção" : "Simulação",
      context: `Janela ${schedStart}–${schedEnd}`,
      title: "Operação em dia hoje no Promos Monster.",
      description: `${activeSources} fontes ativas monitorando promoções e ${totalSentToday} disparos realizados até agora.`,
      ctaLabel: "Abrir Esteira",
      ctaHref: "/admin/queue",
      secondaryLabel: "Ver Ofertas",
      secondaryHref: "/admin/offers",
    });
  }

  const subtitleParts: string[] = [];
  if (newOffers > 0) {
    subtitleParts.push(`${newOffers} ${newOffers === 1 ? "oferta esperando revisão" : "ofertas esperando revisão"}`);
  }
  if (totalQueued > 0) {
    subtitleParts.push(`${totalQueued} na fila`);
  }
  const liveSubtitle =
    subtitleParts.length > 0
      ? `${subtitleParts.join(" e ")}.`
      : `${activeSources} fontes ativas operando na janela ${schedStart}–${schedEnd} via Telegram & Buffer.`;

  const todayFlow = [
    {
      label: "Fontes ativas",
      value: activeSources,
      caption: "sites e canais conectados",
      href: "/admin/sources",
      icon: Radio,
      bg: "var(--sec-sources-bg)",
      fg: "var(--sec-sources-fg)",
    },
    {
      label: "Novas no catálogo",
      value: newOffers,
      caption: "aguardando revisão",
      href: "/admin/offers",
      icon: Tag,
      bg: "var(--sec-offers-bg)",
      fg: "var(--sec-offers-fg)",
    },
    {
      label: "Na fila",
      value: totalQueued,
      caption: "prontas na esteira",
      href: "/admin/queue",
      icon: Activity,
      bg: "var(--sec-queue-bg)",
      fg: "var(--sec-queue-fg)",
    },
    {
      label: "Enviadas hoje",
      value: totalSentToday,
      caption: settings?.testMode ? "modo simulação" : "disparos reais",
      href: "/admin/tracking",
      icon: Send,
      bg: "var(--sec-groups-bg)",
      fg: "var(--sec-groups-fg)",
    },
  ];

  const recentOffers = (offers ?? []).filter((o) => o.status !== "discarded").slice(0, 8);

  async function handleSaveGuardrails(e: React.FormEvent) {
    e.preventDefault();
    setSavingGuardrails(true);
    try {
      await Promise.all([
        setSetting({ key: "dailyLimit", value: Number(dailyLimit) || 80 }),
        setSetting({ key: "intervalSeconds", value: Number(intervalSeconds) || 45 }),
        setSetting({ key: "scheduleStart", value: scheduleStart }),
        setSetting({ key: "scheduleEnd", value: scheduleEnd }),
        setSetting({ key: "expireOffersHours", value: Number(expireHours) || 24 }),
      ]);
    } finally {
      setSavingGuardrails(false);
    }
  }

  return (
    <div className="space-y-9 pb-10">
      <PageHeader
        subtitle={liveSubtitle}
        actions={
          <>
            <Link to="/" target="_blank" rel="noreferrer" className="btn-secondary">
              <span>Vitrine pública</span>
              <ExternalLink className="h-4 w-4" />
            </Link>
            {brands && brands.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  void seedDefaultBrand();
                }}
                className="btn-primary"
              >
                Criar marca inicial
              </button>
            )}
          </>
        }
      />

      <DecisionHero decisions={decisions} sentToday={totalSentToday} dailyLimit={dailyLimitNum} />

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="display text-[19px] font-extrabold text-ink">Seu fluxo hoje</h2>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {todayFlow.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                to={item.href}
                className="surface-card surface-card-hover group flex flex-col justify-between p-5"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="grid h-10 w-10 place-items-center rounded-[11px]"
                    style={{ backgroundColor: item.bg, color: item.fg }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <ArrowRight className="h-4 w-4 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                </div>

                <div className="mt-5">
                  <p className="num display text-[34px] font-extrabold leading-none text-ink">
                    {item.value}
                  </p>
                  <p className="mt-2 text-sm font-bold text-ink">{item.label}</p>
                  <p className="mt-0.5 text-xs text-ink-3">{item.caption}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="display text-[19px] font-extrabold text-ink">Últimas ofertas</h2>
          <Link
            to="/admin/offers"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
          >
            <span>Ver todas</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {recentOffers.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <p className="text-sm font-semibold text-ink">Nenhuma oferta captada ainda</p>
            <p className="mt-1 text-xs text-ink-3">
              Adicione fontes em Fontes &amp; Espelho ou use o Cola Rápida em Ofertas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recentOffers.map((o) => {
              const storeName =
                STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store || "Loja";
              const fallback = STORE_FALLBACK_STYLE[o.store] ?? DEFAULT_STORE_STYLE;
              const relativeTime = formatRelativeTime(o.createdAt);

              return (
                <Link
                  key={o._id}
                  to="/admin/offers"
                  className="surface-card surface-card-hover group flex flex-col overflow-hidden"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-subtle">
                    {o.imageUrl ? (
                      <img
                        src={o.imageUrl}
                        alt={o.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="grid h-full w-full place-items-center p-6"
                        style={{ backgroundColor: fallback.bg }}
                      >
                        {fallback.logo ? (
                          <span
                            className={`inline-flex items-center ${
                              fallback.lightPill ? "rounded-xl bg-white px-3.5 py-2" : ""
                            }`}
                          >
                            <img
                              src={fallback.logo}
                              alt={storeName}
                              className="max-h-10 w-auto object-contain"
                            />
                          </span>
                        ) : (
                          <span className="display text-lg font-extrabold text-white">{storeName}</span>
                        )}
                      </div>
                    )}

                    {o.discountPct && o.discountPct > 0 ? (
                      <span className="num absolute right-3 top-3 rounded-full bg-[#15803d] px-2.5 py-0.5 text-xs font-bold text-white shadow-sm">
                        -{o.discountPct}%
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[11.5px] font-medium text-ink-3">
                        <span className="font-semibold text-ink-2">{storeName}</span>
                        {relativeTime ? ` · ${relativeTime}` : ""}
                      </p>
                      <h3 className="mt-1.5 line-clamp-2 text-[14px] font-bold leading-snug text-ink group-hover:text-brand">
                        {o.title}
                      </h3>
                    </div>

                    <div className="mt-4 pt-2">
                      {o.oldPrice && o.oldPrice > o.price ? (
                        <p className="num text-xs text-ink-3 line-through">{formatBRL(o.oldPrice)}</p>
                      ) : null}
                      <p className="num text-[18px] font-extrabold tracking-tight text-ink">
                        {o.price > 0 ? formatBRL(o.price) : "Ver oferta"}
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Piloto Automático</CardTitle>
            <CardDescription>
              Controla a coleta automática nas fontes ativas e a checagem periódica de monitores.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-[14px] border border-line bg-canvas/60 p-3.5">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {autoConfig?.active ? "Piloto ligado" : "Piloto desligado"}
                </p>
                <p className="text-xs text-ink-3">
                  Coleta a cada 5 min · envio da esteira a cada 1 min
                </p>
              </div>
              <Button
                variant={autoConfig?.active ? "outline" : "default"}
                size="sm"
                onClick={() => {
                  void saveAuto({ active: !autoConfig?.active });
                }}
              >
                {autoConfig?.active ? (
                  <>
                    <Pause className="size-4" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="size-4" /> Ligar piloto
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between rounded-[14px] border border-line bg-canvas/60 p-3.5">
              <div>
                <p className="text-sm font-semibold text-ink">Modo Teste (simulação)</p>
                <p className="text-xs text-ink-3">
                  Registra disparos sem enviar de verdade para os canais.
                </p>
              </div>
              <Switch
                checked={Boolean(settings?.testMode)}
                onCheckedChange={(checked) => {
                  void setSetting({ key: "testMode", value: checked });
                }}
              />
            </div>

            <div className="flex items-center justify-between rounded-[14px] border border-line bg-canvas/60 p-3.5">
              <div>
                <p className="text-sm font-semibold text-ink">Coletar fontes automaticamente</p>
                <p className="text-xs text-ink-3">
                  Promobit, Pechinchou, Awin, RSS e canais públicos do Telegram.
                </p>
              </div>
              <Switch
                checked={Boolean(autoConfig?.collectSources)}
                onCheckedChange={(checked) => {
                  void saveAuto({ collectSources: checked });
                }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Travas de Segurança &amp; Horário</CardTitle>
            <CardDescription>
              Limites aplicados no fuso de Brasília (America/Sao_Paulo).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveGuardrails} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="daily-limit">Limite diário</Label>
                <Input
                  id="daily-limit"
                  type="number"
                  min={0}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="interval-sec">Intervalo mínimo (seg)</Label>
                <Input
                  id="interval-sec"
                  type="number"
                  min={0}
                  value={intervalSeconds}
                  onChange={(e) => setIntervalSeconds(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-start">Início da janela</Label>
                <Input
                  id="sched-start"
                  value={scheduleStart}
                  onChange={(e) => setScheduleStart(e.target.value)}
                  placeholder="08:00"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-end">Fim da janela</Label>
                <Input
                  id="sched-end"
                  value={scheduleEnd}
                  onChange={(e) => setScheduleEnd(e.target.value)}
                  placeholder="23:00"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="expire-hours">Expirar ofertas após (horas)</Label>
                <Input
                  id="expire-hours"
                  type="number"
                  min={0}
                  value={expireHours}
                  onChange={(e) => setExpireHours(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={savingGuardrails}>
                  {savingGuardrails ? "Salvando..." : "Salvar travas"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Logs recentes da automação</CardTitle>
        </CardHeader>
        <CardContent>
          {!logs || logs.length === 0 ? (
            <p className="text-sm text-ink-3">Nenhum ciclo registrado ainda.</p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-col justify-between gap-1 rounded-[12px] border border-line bg-canvas/50 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                >
                  <span className="font-medium text-ink">{log.detail}</span>
                  <span className="font-mono text-ink-3">
                    {new Date(log.createdAt).toLocaleString("pt-BR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
