import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Bot,
  Check,
  CheckCircle2,
  Plug,
  Plus,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ApiTokensSection } from "~/components/connections/api-tokens-section";
import { TelegramBotSection } from "~/components/connections/telegram-bot-section";
import { Drawer } from "~/components/ui/drawer";
import { PageHeader } from "~/components/ui/page-header";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Conexões & API · Admin" }];
}

type ChannelKind = "telegram" | "webhook";

export default function AdminConnectionsPage() {
  const brands = useQuery(api.brands.list);
  const allChannels = useQuery(api.channels.list, {});
  const createTelegram = useMutation(api.channels.createTelegram);
  const createWebhook = useMutation(api.channels.createWebhook);
  const updateChannel = useMutation(api.channels.update);
  const removeChannel = useMutation(api.channels.remove);
  const testTelegram = useAction(api.dispatcher.testTelegramChannel);
  const testWebhook = useAction(api.dispatcher.testWebhookChannel);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kind, setKind] = useState<ChannelKind>("telegram");
  const [brandId, setBrandId] = useState("");
  const [name, setName] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [botToken, setBotToken] = useState("");
  const [mode, setMode] = useState<"manual" | "auto">("manual");
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;
  const directChannels =
    allChannels?.filter((c) => c.provider === "telegram" || c.provider === "webhook") ?? [];
  const telegramCount = directChannels.filter((c) => c.provider === "telegram").length;
  const activeTelegramCount = directChannels.filter(
    (c) => c.provider === "telegram" && c.active
  ).length;
  const bufferCount = allChannels?.filter((c) => c.provider === "buffer" && c.active).length ?? 0;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrandId) return;
    setSaving(true);
    setNotice(null);
    try {
      if (kind === "telegram") {
        if (!destinationId.trim() || !botToken.trim()) return;
        await createTelegram({
          brandId: activeBrandId,
          name: name.trim() || `Telegram ${destinationId.trim()}`,
          destinationId: destinationId.trim(),
          botToken: botToken.trim(),
          mode,
        });
      } else {
        if (!endpoint.trim()) return;
        await createWebhook({
          brandId: activeBrandId,
          name: name.trim() || "Webhook",
          endpoint: endpoint.trim(),
          destinationId: destinationId.trim() || undefined,
          token: botToken.trim() || undefined,
          mode,
        });
      }
      setName("");
      setDestinationId("");
      setEndpoint("");
      setBotToken("");
      setDrawerOpen(false);
      setNotice("Conexão salva.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erro ao salvar conexão.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(ch: (typeof directChannels)[number]) {
    setTestingId(ch._id);
    setNotice(null);
    try {
      const r =
        ch.provider === "webhook"
          ? await testWebhook({ channelId: ch._id })
          : await testTelegram({ channelId: ch._id });
      setNotice(r.ok ? `Teste OK: ${r.detail}` : `Falha: ${r.detail}`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erro ao testar conexão.");
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Conecte canais e grupos do Telegram via Bot API oficial, Webhooks (n8n / Make) e gere tokens para conectar OpenBot ou outras IAs."
        actions={
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn-primary h-10 min-h-0 px-4 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Adicionar canal</span>
          </button>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 rounded-[12px] border border-ok/30 bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Hero summary card matching pega-oferta visual weight */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="editorial-hero flex flex-col justify-between p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <Bot className="h-3 w-3" />
                  <span>Telegram Bot API</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#181614]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      activeTelegramCount > 0 ? "bg-[#15803d]" : "bg-[#b45309]"
                    }`}
                  />
                  {activeTelegramCount > 0 ? "Canais ativos" : "Aguardando canal"}
                </span>
              </div>

              <h2 className="display mt-3 text-xl font-extrabold text-white">
                {activeTelegramCount > 0
                  ? `${activeTelegramCount} canal(is) do Telegram ativo(s)`
                  : "Conecte seu primeiro grupo ou canal"}
              </h2>
              <p className="mt-1 text-xs text-white/80">
                Adicione seu bot como administrador no Telegram e informe o Chat ID (ex.:{" "}
                <code className="font-mono">@canal</code> ou{" "}
                <code className="font-mono">-100...</code>).
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setKind("telegram");
                setDrawerOpen(true);
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-white px-4 text-xs font-bold text-[#181614] transition hover:bg-white/90"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Novo Telegram</span>
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-white/75">
            <span>Total cadastrado: {telegramCount}</span>
            <Link to="/admin/queue" className="font-semibold text-white hover:underline">
              Configurar regras na Esteira →
            </Link>
          </div>
        </article>

        <article className="surface-card flex flex-col justify-between p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill-badge">
                  <Webhook className="h-3 w-3" />
                  <span>Webhooks &amp; Automação</span>
                </span>
                <span className="pill-badge pill-info">
                  n8n · Make · Zapier
                </span>
              </div>
              <h2 className="display mt-3 text-xl font-extrabold text-ink">
                Envio direto para fluxos externos
              </h2>
              <p className="mt-1 text-xs text-ink-3">
                Dispare ofertas aprovadas para qualquer endpoint HTTP (n8n, Make ou servidor próprio) com assinatura Bearer opcional.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setKind("webhook");
                setDrawerOpen(true);
              }}
              className="btn-primary h-10 min-h-0 shrink-0 px-4 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Novo Webhook</span>
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-3">
            <span>
              Webhooks ativos:{" "}
              <strong className="text-ink">
                {directChannels.filter((c) => c.provider === "webhook" && c.active).length}
              </strong>
            </span>
            <span>Disparos automáticos e manuais</span>
          </div>
        </article>
      </section>

      {/* Link card to Social (Buffer) page */}
      <Link
        to="/admin/social"
        className="surface-card flex items-center justify-between gap-4 p-5 transition hover:bg-subtle/60"
      >
        <span>
          <span className="display block text-base font-extrabold text-ink">
            Instagram, X, Threads e outras redes {bufferCount > 0 ? `(${bufferCount} ativo)` : ""}
          </span>
          <span className="text-xs text-ink-3">
            Têm página própria: Outras Redes, no menu.
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-ink">Abrir →</span>
      </Link>

      {/* Individual Telegram Bot (Private Chat, Webhook & Commands) */}
      <TelegramBotSection onNotice={setNotice} />

      {/* System API & Tokens */}
      <ApiTokensSection onNotice={setNotice} />

      {/* Connected Channels List */}
      <section className="surface-card divide-y divide-line overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="display text-base font-extrabold text-ink">
            Canais conectados ({directChannels.length})
          </h2>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="text-xs font-semibold text-brand hover:underline"
          >
            + Adicionar canal
          </button>
        </div>

        {directChannels.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-ink-3">
            Nenhum canal do Telegram ou Webhook cadastrado ainda. Clique em{" "}
            <strong className="text-ink">Adicionar canal</strong> para conectar.
          </div>
        ) : (
          directChannels.map((ch) => {
            const isOk =
              ch.lastStatus === "conectada" ||
              ch.lastStatus === "ok" ||
              ch.lastStatus === "enviada";
            const isErr = ch.lastStatus === "erro" || ch.lastStatus === "error";
            return (
              <div
                key={ch._id}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pill-badge pill-info">
                      <Plug className="h-3 w-3" />
                      {ch.provider === "webhook"
                        ? "Webhook (n8n / Make)"
                        : "Telegram (Bot API)"}
                    </span>
                    <span
                      className={`pill-badge ${
                        isOk ? "pill-ok" : isErr ? "pill-err" : "pill-warn"
                      }`}
                    >
                      {ch.lastStatus}
                    </span>
                    <span className="pill-badge">
                      {ch.mode === "auto" ? "Automático" : "Manual"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-ink">{ch.name}</p>
                  <p className="truncate font-mono text-xs text-ink-3">
                    Destino: {ch.destinationId || "—"}
                    {ch.endpoint ? ` · ${ch.endpoint}` : ""}
                    {ch.lastSentAt
                      ? ` · último envio: ${new Date(ch.lastSentAt).toLocaleString("pt-BR")}`
                      : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <Switch
                    checked={ch.active}
                    onCheckedChange={(checked) => {
                      void updateChannel({ id: ch._id, active: checked });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleTest(ch)}
                    disabled={testingId === ch._id}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line-strong px-3 text-xs font-semibold text-ink transition hover:border-brand"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-brand" />
                    <span>{testingId === ch._id ? "Testando..." : "Testar"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeChannel({ id: ch._id })}
                    aria-label="Remover conexão"
                    className="grid h-9 w-9 place-items-center rounded-[9px] border border-line-strong text-ink-3 transition hover:border-err hover:text-err"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Drawer: Add Channel */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        eyebrow="CONEXÕES"
        title="Adicionar canal de envio"
        subtitle="Telegram Bot API oficial ou Webhook genérico (n8n / Make)."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
              Canal
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ChannelKind)}
              className="field-input"
            >
              <option value="telegram">Telegram (Bot API oficial)</option>
              <option value="webhook">Webhook genérico (n8n / Make)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
              Marca
            </label>
            <select
              value={activeBrandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="field-input"
            >
              {brands?.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
              Nome interno
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                kind === "telegram" ? "Ex.: Canal Principal Telegram" : "Ex.: Fluxo n8n Ofertas"
              }
              className="field-input"
            />
          </div>

          {kind === "telegram" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Canal ou Chat ID (@meu_canal ou -100...)
                </label>
                <input
                  type="text"
                  required
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  placeholder="@promosmonster ou -100123456789"
                  className="field-input font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Bot Token
                </label>
                <input
                  type="password"
                  required
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="123456:ABC..."
                  className="field-input font-mono text-sm"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  URL do Webhook
                </label>
                <input
                  type="url"
                  required
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="https://n8n.seusite.com/webhook/ofertas"
                  className="field-input font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Identificador de destino (opcional)
                </label>
                <input
                  type="text"
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  placeholder="Ex.: grupo-vip-n8n"
                  className="field-input font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Bearer Token / API Key (opcional)
                </label>
                <input
                  type="password"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="Enviado no header Authorization"
                  className="field-input font-mono text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
              Modo de envio
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "manual" | "auto")}
              className="field-input"
            >
              <option value="manual">Manual</option>
              <option value="auto">Automático</option>
            </select>
          </div>

          <button type="submit" disabled={saving || !activeBrandId} className="btn-primary w-full">
            <Plus className="h-4 w-4" />
            <span>{saving ? "Salvando..." : "Salvar conexão"}</span>
          </button>
        </form>
      </Drawer>
    </div>
  );
}
