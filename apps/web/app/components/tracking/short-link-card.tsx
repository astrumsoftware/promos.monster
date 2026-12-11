import { SHORT_LINK_STORES, STORE_NAMES, type DetectedStore } from "@rastreia.promo/core";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { SegmentedControl, formatRelativeTime } from "./tracking-charts";

export type ShortLinkMode = "none" | "worker" | "tunnel";

export interface ShortLinkConfig {
  enabled: boolean;
  mode?: ShortLinkMode;
  baseUrl: string;
  stores: string[];
  testedAt?: number;
  testOk?: boolean;
}

function CopyInlineButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-subtle active:scale-[0.98]"
    >
      {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      <span>{copied ? "Copiado" : "Copiar"}</span>
    </button>
  );
}

export function ShortLinkCard({
  config,
  onSave,
  onTest,
}: {
  config: ShortLinkConfig;
  onSave: (next: ShortLinkConfig) => Promise<{ ok: boolean; detail?: string }>;
  onTest?: (baseUrl: string) => Promise<{ ok: boolean; detail: string }>;
}) {
  const initialMode: ShortLinkMode = config.enabled ? config.mode || "worker" : "none";
  const [mode, setMode] = useState<ShortLinkMode>(initialMode);
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [stores, setStores] = useState<string[]>(config.stores);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const [error, setError] = useState("");
  const [originFallback, setOriginFallback] = useState("https://rastreia.promo");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOriginFallback(window.location.origin);
    }
  }, []);

  useEffect(() => {
    setMode(config.enabled ? config.mode || "worker" : "none");
    setBaseUrl(config.baseUrl);
    setStores(config.stores);
  }, [config.enabled, config.mode, config.baseUrl, config.stores]);

  const cleanUrl = baseUrl.trim().replace(/\/+$/, "");
  const effectiveBioBase = cleanUrl || originFallback;
  const dirty =
    mode !== (config.enabled ? config.mode || "worker" : "none") ||
    cleanUrl !== config.baseUrl.replace(/\/+$/, "") ||
    stores.slice().sort().join() !== config.stores.slice().sort().join();

  const status: "ok" | "error" | "pending" | null = !config.enabled
    ? null
    : config.testOk === true
      ? "ok"
      : config.testedAt && config.testOk === false
        ? "error"
        : config.baseUrl
          ? "ok"
          : "pending";

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setError("");
    try {
      const res = await onSave({
        enabled: mode !== "none",
        mode,
        baseUrl: cleanUrl || originFallback,
        stores,
      });
      if (!res.ok && res.detail) setError(res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não deu para salvar.");
    } finally {
      setBusy("");
    }
  }

  async function handleTest() {
    if (!onTest) return;
    setBusy("test");
    setError("");
    try {
      const res = await onTest(cleanUrl || originFallback);
      if (!res.ok) setError(res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao testar endereço.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="surface-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-bold text-ink">Link próprio (/l/:codigo)</h2>
        {status && (
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              status === "ok"
                ? "bg-ok-soft text-ok"
                : status === "error"
                  ? "bg-err-soft text-err"
                  : "bg-warn-soft text-warn"
            }`}
          >
            {status === "ok"
              ? "Ligado e contando"
              : status === "error"
                ? "Endereço não abriu"
                : "Falta testar"}
          </span>
        )}
      </div>

      <p className="mt-1 text-xs text-ink-3">
        Um link curto no seu endereço conta cada clique e leva para a loja. A Amazon nunca passa por
        ele: ela tira a comissão de compra redirecionada.
      </p>

      <div className="mt-4">
        <SegmentedControl
          label="Como o link abre na internet"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setError("");
            if (next === "none" && config.enabled) {
              void onSave({
                enabled: false,
                mode: "none",
                baseUrl: cleanUrl,
                stores,
              });
            }
          }}
          options={[
            { id: "none", label: "Sem link próprio" },
            { id: "worker", label: "Cloudflare Worker" },
            { id: "tunnel", label: "Domínio customizado" },
          ]}
        />
      </div>

      {mode === "none" ? (
        <p className="mt-4 text-sm text-ink-2">
          Sem link no meio: as vendas continuam separadas por canal pela tag, etiqueta e sub-ID. Só
          não há contagem de clique no Worker nem rastreio por oferta.
        </p>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
          <label className="block">
            <span className="text-[13px] font-semibold text-ink">Domínio público</span>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={originFallback}
              inputMode="url"
              autoComplete="off"
              className="field-input mt-1.5 !min-h-10 font-mono text-xs"
            />
          </label>

          <fieldset>
            <legend className="text-[13px] font-semibold text-ink">
              Lojas que passam pelo link curto
            </legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SHORT_LINK_STORES.map((st) => {
                const active = stores.includes(st);
                const label = STORE_NAMES[(st as DetectedStore) || "outra"] || st;
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setStores((prev) =>
                        prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                      )
                    }
                    className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${
                      active
                        ? "border-transparent bg-action text-action-text"
                        : "border-line-strong text-ink-2 hover:bg-subtle"
                    }`}
                  >
                    {active && <Check className="size-3" />} {label}
                  </button>
                );
              })}
              <span
                className="inline-flex h-8 cursor-not-allowed items-center rounded-full border border-dashed border-line-strong px-3 text-xs font-semibold text-ink-3"
                title="A Amazon desqualifica compra que passa por redirecionamento"
              >
                Amazon nunca
              </span>
            </div>
            {stores.includes("mercadolivre") && (
              <p className="mt-2 text-[11px] text-warn">
                Antes de ligar no Mercado Livre, confira as regras do programa de afiliados sobre
                links encurtados.
              </p>
            )}
          </fieldset>

          {error && (
            <p role="alert" className="text-xs font-medium text-err">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-action px-3.5 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
            >
              {busy === "save" ? "Salvando..." : dirty ? "Salvar configuração" : "Salvar"}
            </button>
            {onTest && config.enabled && !dirty && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handleTest()}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
              >
                {busy === "test" ? "Testando..." : "Testar rota"}
              </button>
            )}
            {config.testedAt && !dirty && (
              <span className="text-[11px] text-ink-3">
                {`Testado ${formatRelativeTime(config.testedAt)}`}
              </span>
            )}
          </div>

          <div className="rounded-[12px] bg-subtle p-3">
            <p className="text-[13px] font-semibold text-ink">Link na bio</p>
            <p className="mt-0.5 text-[11px] text-ink-3">
              Coloque na bio do Instagram: mostra as ofertas que passaram nos stories e direciona
              com seu rastreio.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="num min-w-0 flex-1 truncate rounded-[8px] bg-surface px-2.5 py-2 font-mono text-xs text-ink">
                {`${effectiveBioBase}/bio`}
              </code>
              <CopyInlineButton text={`${effectiveBioBase}/bio`} label="Copiar link na bio" />
              <a
                href="/bio"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-ink transition hover:bg-subtle"
                aria-label="Ver a página da bio"
              >
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          </div>

          <details className="group rounded-[12px] border border-line">
            <summary className="cursor-pointer list-none px-3 py-2.5 text-[13px] font-semibold text-ink marker:hidden">
              Como funciona o link curto no Worker
              <span className="float-right text-ink-3 transition group-open:rotate-90">›</span>
            </summary>
            <div className="space-y-2 border-t border-line px-3 py-3 text-xs text-ink-2">
              <p>
                A rota <code className="text-ink">/l/:codigo</code> roda diretamente no Worker do{" "}
                <strong className="text-ink">Rastreia Promo</strong>, registra o clique (único ou
                repetido, celular ou desktop) no Convex e redireciona instantaneamente para o link
                com sua tag e sub-ID.
              </p>
              <p>
                Crawlers de preview (WhatsApp, Telegram, X, Facebook) recebem o redirecionamento sem
                inflar a contagem de cliques reais.
              </p>
            </div>
          </details>
        </form>
      )}
    </section>
  );
}
