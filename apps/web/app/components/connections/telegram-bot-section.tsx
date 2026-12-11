import { api } from "@promos.monster/backend/api";
import { useAction, useQuery } from "convex/react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  RefreshCw,
  Terminal,
  Trash2,
  Webhook,
} from "lucide-react";
import { useEffect, useState } from "react";

interface TelegramBotSectionProps {
  onNotice?: (msg: string) => void;
}

const REGISTERED_COMMANDS = [
  { command: "/start", description: "Menu principal" },
  { command: "/menu", description: "Opções do bot" },
  { command: "/categorias", description: "Alertas por categoria" },
  { command: "/meus", description: "Meus monitoramentos" },
  { command: "/cupons", description: "Cupons ativos" },
];

type LiveWebhookState = {
  configured: boolean;
  botUsername: string;
  botName: string;
  webhook: {
    url: string;
    pendingUpdateCount: number;
    lastErrorDate: number;
    lastErrorMessage: string;
  } | null;
};

export function TelegramBotSection({ onNotice }: TelegramBotSectionProps) {
  const status = useQuery(api.settings.getTelegramBotStatus);
  const saveAndConfigureBot = useAction(api.telegramBot.saveAndConfigureBot);
  const getBotWebhookStatus = useAction(api.telegramBot.getBotWebhookStatus);
  const registerCommands = useAction(api.telegramBot.registerCommands);
  const disconnectBot = useAction(api.telegramBot.disconnectBot);

  const apiBaseUrl =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_CONVEX_SITE_URL) ||
    "https://auth.promos.monster";

  const [token, setToken] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookUrlTouched, setWebhookUrlTouched] = useState(false);
  const [webhookSecret, setWebhookSecret] = useState("");

  const [saving, setSaving] = useState(false);
  const [syncingCmds, setSyncingCmds] = useState(false);
  const [checkingWebhook, setCheckingWebhook] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveWebhookState | null>(null);

  useEffect(() => {
    if (!status || webhookUrlTouched) return;
    const suggested =
      status.webhookUrl ||
      status.defaultWebhookUrl ||
      `${apiBaseUrl.replace(/\/$/, "")}/telegram/webhook`;
    setWebhookUrl(suggested);
  }, [status, webhookUrlTouched, apiBaseUrl]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setConfirmDisconnect(false);
    try {
      const res = await saveAndConfigureBot({
        token: token.trim() || undefined,
        webhookUrl: webhookUrl.trim() || undefined,
        webhookSecret: webhookSecret.trim() || undefined,
        registerWebhook: true,
        registerCommands: true,
      });
      setToken("");
      setWebhookSecret("");
      setWebhookUrlTouched(false);
      onNotice?.(
        `Bot @${res.botUsername || "telegram"} salvo, webhook ativado e comandos registrados.`
      );
      const checked = await getBotWebhookStatus({});
      setLiveStatus(checked);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao configurar bot do Telegram.";
      setErrorMsg(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncCommands() {
    setSyncingCmds(true);
    setErrorMsg(null);
    try {
      const res = await registerCommands({});
      onNotice?.(`${res.commandsCount} comandos sincronizados no Telegram.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao sincronizar comandos.");
    } finally {
      setSyncingCmds(false);
    }
  }

  async function handleCheckWebhook() {
    setCheckingWebhook(true);
    setErrorMsg(null);
    try {
      const res = await getBotWebhookStatus({});
      setLiveStatus(res);
      if (!res.configured) {
        onNotice?.("Bot individual ainda não configurado.");
      } else if (res.webhook?.url) {
        onNotice?.(`Webhook verificado: ${res.webhook.url}`);
      } else {
        onNotice?.("Bot conectado, mas nenhum webhook ativo no Telegram.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao verificar webhook.");
    } finally {
      setCheckingWebhook(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      await disconnectBot({ deleteWebhook: true, clearCredentials: true });
      setLiveStatus(null);
      setToken("");
      setWebhookSecret("");
      setWebhookUrlTouched(false);
      setConfirmDisconnect(false);
      onNotice?.("Bot individual desconectado e credenciais do painel removidas.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao desconectar bot.");
    } finally {
      setDisconnecting(false);
    }
  }

  const configured = Boolean(status?.configured);
  const sourceLabel =
    status?.tokenSource === "panel"
      ? "Configurado no painel"
      : status?.tokenSource === "env"
        ? "Variável de ambiente"
        : "Não configurado";

  return (
    <section className="surface-card p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="h-4 w-4 text-brand" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Bot Individual do Telegram (Chat Privado, Alertas &amp; Comandos)
            </h2>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-3">
            Configure aqui o bot para atendimento individual (comandos{" "}
            <code className="font-mono">/start</code>, alertas de preço e cupons no chat privado).{" "}
            <strong className="text-ink">
              Canais e grupos do Telegram abaixo continuam separados e com credenciais independentes.
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`pill-badge ${configured ? "pill-ok" : "pill-warn"}`}>
            {configured ? "Ativo" : "Não configurado"}
          </span>
          {status?.botUsername && (
            <span className="pill-badge pill-info font-mono">@{status.botUsername}</span>
          )}
          <span className="pill-badge">{sourceLabel}</span>
          {status?.webhookUrl && (
            <span className="pill-badge pill-ok">
              <Webhook className="h-3 w-3" />
              <span>Webhook ativo</span>
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-err/30 bg-err-soft px-4 py-3 text-xs font-medium text-err">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
            Bot Token (@BotFather)
          </label>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={
              status?.hasPanelToken
                ? "Token salvo no painel (deixe em branco para manter)"
                : status?.hasEnvToken
                  ? "Usando variável de ambiente (preencha para sobrescrever)"
                  : "123456789:AAH..."
            }
            autoComplete="new-password"
            className="field-input font-mono text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
            URL do Webhook (HTTPS)
          </label>
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => {
              setWebhookUrlTouched(true);
              setWebhookUrl(e.target.value);
            }}
            placeholder={`${apiBaseUrl.replace(/\/$/, "")}/telegram/webhook`}
            className="field-input font-mono text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
            Webhook Secret (opcional)
          </label>
          <input
            type="password"
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
            placeholder={
              status?.hasWebhookSecret
                ? "Secret configurado (em branco para manter)"
                : "Gerado automaticamente se ficar vazio"
            }
            autoComplete="new-password"
            className="field-input font-mono text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1 md:col-span-3">
          <button
            type="submit"
            disabled={saving || (!configured && !token.trim())}
            className="btn-primary h-[40px] min-h-0 px-4 text-xs"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{saving ? "Salvando e ativando..." : "Salvar e ativar webhook"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSyncCommands()}
            disabled={!configured || syncingCmds}
            className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-line-strong px-3.5 text-xs font-semibold text-ink transition hover:border-brand disabled:opacity-50"
          >
            <Terminal className="h-3.5 w-3.5 text-brand" />
            <span>{syncingCmds ? "Sincronizando..." : "Sincronizar comandos"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCheckWebhook()}
            disabled={!configured || checkingWebhook}
            className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-line-strong px-3.5 text-xs font-semibold text-ink transition hover:border-brand disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-brand ${checkingWebhook ? "animate-spin" : ""}`} />
            <span>{checkingWebhook ? "Verificando..." : "Verificar webhook"}</span>
          </button>

          {status?.hasPanelToken || status?.webhookUrl ? (
            confirmDisconnect ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  disabled={disconnecting}
                  className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-err bg-err px-3.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{disconnecting ? "Desconectando..." : "Confirmar desconexão"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(false)}
                  className="inline-flex h-[40px] items-center rounded-[10px] border border-line-strong px-3 text-xs font-semibold text-ink-2 hover:text-ink"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDisconnect(true)}
                className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-line-strong px-3.5 text-xs font-semibold text-ink-3 transition hover:border-err hover:text-err"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Desconectar bot</span>
              </button>
            )
          ) : null}
        </div>
      </form>

      {/* Commands overview & Live webhook details */}
      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-[12px] border border-line bg-canvas/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3">
              Comandos do bot ({REGISTERED_COMMANDS.length})
            </span>
            {status?.commandsSyncedAt ? (
              <span className="text-[11px] text-ink-3">
                Sincronizado em {new Date(status.commandsSyncedAt).toLocaleString("pt-BR")}
              </span>
            ) : null}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {REGISTERED_COMMANDS.map((c) => (
              <span
                key={c.command}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-[11px]"
              >
                <code className="font-mono font-semibold text-brand">{c.command}</code>
                <span className="text-ink-3">{c.description}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-[12px] border border-line bg-canvas/60 p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-3">
            Diagnóstico ao vivo do Webhook
          </span>
          {liveStatus ? (
            <div className="mt-2 space-y-1 text-xs text-ink-2">
              <p>
                Bot:{" "}
                <strong className="text-ink">
                  {liveStatus.botName || "—"}
                  {liveStatus.botUsername ? ` (@${liveStatus.botUsername})` : ""}
                </strong>
              </p>
              <p className="truncate font-mono text-[11px]">
                URL: {liveStatus.webhook?.url || "Nenhum webhook ativo no Telegram"}
              </p>
              <p>
                Updates pendentes:{" "}
                <strong className="text-ink">
                  {liveStatus.webhook?.pendingUpdateCount ?? 0}
                </strong>
              </p>
              {liveStatus.webhook?.lastErrorMessage ? (
                <p className="text-err">
                  Último erro: {liveStatus.webhook.lastErrorMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-xs text-ink-3">
              Clique em <strong className="text-ink">Verificar webhook</strong> para consultar o
              status atual diretamente na API do Telegram (`getMe` / `getWebhookInfo`).
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
