import { api } from "@rastreia.promo/backend/api";
import { useAction, useQuery } from "convex/react";
import { Check, KeyRound, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

export function ShopeeApiCard() {
  const status = useQuery(api.settings.getShopeeStatus);
  const saveAndTest = useAction(api.dispatcher.saveAndTestShopeeApi);

  const [appId, setAppId] = useState("");
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!status) return;
    setAppId(status.appId || "");
  }, [status]);

  async function handleSave() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await saveAndTest({
        appId: appId.trim(),
        ...(secret.trim() ? { secret: secret.trim() } : {}),
      });
      setSecret("");
      if (!res.configured) {
        setMsg({
          ok: true,
          text: "API desligada. Os links usam utm_source=an_<seu ID>.",
        });
      } else if (res.test?.ok) {
        setMsg({
          ok: true,
          text: `Funcionando! Link de teste: ${res.test.link}`,
        });
      } else {
        setMsg({
          ok: false,
          text: `Salvo, mas a Shopee recusou: ${res.test?.error || "erro desconhecido"}`,
        });
      }
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Não foi possível salvar/testar a Shopee API.",
      });
    } finally {
      setSaving(false);
    }
  }

  const configured = Boolean(status?.configured);

  return (
    <div className="mt-3 rounded-[12px] border border-line bg-canvas/80 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <KeyRound className="h-3.5 w-3.5 text-brand" />
          <span>API oficial da Shopee (recomendado)</span>
        </p>
        <span className={`pill-badge ${configured ? "pill-ok" : "pill-warn"}`}>
          {configured ? "ligada" : "desligada"}
        </span>
      </div>
      <p className="mb-2.5 text-[11.5px] leading-snug text-ink-3">
        Gera o link curto <code className="font-mono">s.shopee.com.br</code>, que é o jeito garantido de a venda cair na sua conta. Peça o AppID e a Secret em{" "}
        <span className="font-medium text-ink-2">affiliate.shopee.com.br → Open API</span>.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          value={appId}
          onChange={(e) => setAppId(e.target.value)}
          placeholder="AppID"
          className="field-input min-h-0 py-2 font-mono text-xs"
        />
        <input
          type="password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder={configured ? "Secret salva (deixe vazio pra manter)" : "Secret"}
          className="field-input min-h-0 py-2 font-mono text-xs"
          autoComplete="off"
        />
      </div>
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={saving}
        className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-action px-3 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-60"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        <span>{saving ? "Testando..." : "Salvar e testar"}</span>
      </button>
      {msg && (
        <p
          className={`mt-2 break-all text-[11.5px] font-semibold ${
            msg.ok ? "text-ok" : "text-err"
          }`}
        >
          {msg.text}
        </p>
      )}
    </div>
  );
}
