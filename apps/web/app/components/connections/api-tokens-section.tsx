import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useMutation, useQuery } from "convex/react";
import { Check, Copy, KeyRound, Plus, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";

interface ApiTokensSectionProps {
  onNotice?: (msg: string) => void;
}

const DEFAULT_SCOPES = "ofertas,cupons,disparar,canais";

export function ApiTokensSection({ onNotice }: ApiTokensSectionProps) {
  const tokens = useQuery(api.apiTokens.list);
  const createToken = useMutation(api.apiTokens.create);
  const revokeToken = useMutation(api.apiTokens.revoke);

  const [newName, setNewName] = useState("");
  const [scopes, setScopes] = useState(DEFAULT_SCOPES);
  const [creating, setCreating] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const apiBaseUrl =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_CONVEX_SITE_URL) ||
    "https://auth.promos.monster";

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setFreshToken(null);
    try {
      const created = await createToken({
        name: newName.trim() || "OpenBot / IA",
        scopes: scopes.trim() || DEFAULT_SCOPES,
      });
      setFreshToken(created.token);
      setNewName("");
      onNotice?.("Token criado! Copie agora — ele não será exibido por inteiro novamente.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: Id<"apiTokens">) {
    await revokeToken({ id });
    onNotice?.("Token revogado.");
  }

  function copyToken(text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="surface-card p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand" />
            <h2 className="font-display text-base font-extrabold text-ink">
              API do Sistema &amp; Tokens (OpenBot, IAs, n8n, Make)
            </h2>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-3">
            Gere um token Bearer para conectar o OpenBot, agentes de IA, n8n ou Make diretamente ao seu Promos Monster — para consultar ofertas, criar ofertas/cupons e disparar nos canais por API.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleCreateToken(e)} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nome do token (ex.: OpenBot, Claude, n8n Produção)"
          className="field-input flex-1 text-sm"
        />
        <input
          value={scopes}
          onChange={(e) => setScopes(e.target.value)}
          placeholder="Escopos (ex.: ofertas,cupons,disparar,canais)"
          aria-label="Escopos do token"
          className="field-input font-mono text-xs sm:w-64"
        />
        <button
          type="submit"
          disabled={creating}
          className="btn-primary h-[44px] shrink-0 px-4 text-sm"
        >
          <Plus className="h-4 w-4" />
          <span>{creating ? "Gerando..." : "Gerar token de API"}</span>
        </button>
      </form>

      {freshToken && (
        <div className="mt-4 rounded-[12px] border border-ok/35 bg-ok-soft p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ok">
              Token gerado — copie e guarde agora (não será exibido novamente):
            </span>
            <button
              type="button"
              onClick={() => copyToken(freshToken)}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-ok px-3 py-1 text-xs font-semibold text-white transition hover:opacity-90"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copiado!" : "Copiar token"}</span>
            </button>
          </div>
          <p className="mt-2 break-all rounded-[8px] bg-white/90 px-3 py-2 font-mono text-xs text-[#181614]">
            {freshToken}
          </p>
        </div>
      )}

      {tokens && tokens.length > 0 && (
        <div className="mt-4 divide-y divide-line rounded-[12px] border border-line bg-canvas/60">
          {tokens.map((t) => (
            <div
              key={t._id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div>
                <p className="font-semibold text-ink">{t.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                  {t.tokenPreview} · escopos: {t.scopes}
                  {t.lastUsedAt
                    ? ` · último uso: ${new Date(t.lastUsedAt).toLocaleString("pt-BR")}`
                    : " · nunca usado"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRevoke(t._id)}
                className="inline-flex items-center gap-1 rounded-[8px] border border-line-strong bg-surface px-2.5 py-1 text-xs font-semibold text-ink-2 transition hover:border-err hover:text-err"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Revogar</span>
              </button>
            </div>
          ))}
        </div>
      )}

      <details className="mt-4 rounded-[12px] border border-line bg-canvas/60 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-ink">
          <span className="inline-flex items-center gap-2">
            <Terminal className="h-4 w-4 text-brand" />
            <span>Endpoints prontos da API v1 (Bearer Token)</span>
          </span>
          <span className="text-ink-3">Ver exemplos</span>
        </summary>
        <div className="mt-3 space-y-2.5 text-xs text-ink-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-[8px] border border-line bg-surface p-2.5 font-mono text-[11px]">
              <strong className="text-ok">GET</strong> /api/v1/status · Saúde e contadores
            </div>
            <div className="rounded-[8px] border border-line bg-surface p-2.5 font-mono text-[11px]">
              <strong className="text-ok">GET</strong> /api/v1/channels · Canais Telegram e Webhooks
            </div>
            <div className="rounded-[8px] border border-line bg-surface p-2.5 font-mono text-[11px]">
              <strong className="text-brand">GET/POST</strong> /api/v1/offers · Listar ou criar oferta
            </div>
            <div className="rounded-[8px] border border-line bg-surface p-2.5 font-mono text-[11px]">
              <strong className="text-brand">POST</strong> /api/v1/dispatch · Disparar nos canais
            </div>
            <div className="rounded-[8px] border border-line bg-surface p-2.5 font-mono text-[11px] sm:col-span-2">
              <strong className="text-ok">GET/POST</strong> /api/v1/coupons · Listar ou salvar cupom
            </div>
          </div>
          <pre className="overflow-x-auto rounded-[10px] bg-subtle p-3.5 font-mono text-[11px] leading-relaxed text-ink">
{`curl -X POST ${apiBaseUrl}/api/v1/offers \\
  -H "Authorization: Bearer SEU_TOKEN_PM_LIVE" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "SSD 1TB R$ 349 https://www.amazon.com.br/dp/B0BBWH1R8H", "dispatch": true}'`}
          </pre>
        </div>
      </details>
    </section>
  );
}
