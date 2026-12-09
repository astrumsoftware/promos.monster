import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useMutation } from "convex/react";
import { Check, MessageSquareText, Save, Send, Sparkles } from "lucide-react";
import { useRef, useState } from "react";

interface OfferMessageEditorProps {
  brandId: Id<"brands">;
  brandName: string;
  initialMessageTemplate: string;
  initialTelegramTemplate?: string;
  onSaved?: (templates: { messageTemplate: string; telegramTemplate: string }) => void;
}

const VARIABLES: Array<{ key: string; label: string; example: string }> = [
  { key: "{{titulo}}", label: "Título", example: "Fone JBL Tune 520BT Bluetooth" },
  { key: "{{loja}}", label: "Loja", example: "Amazon" },
  { key: "{{bloco_preco}}", label: "Bloco Preço", example: "De ~R$ 299,00~ por *R$ 179,90* (-40%)" },
  { key: "{{preco}}", label: "Preço atual", example: "R$ 179,90" },
  { key: "{{preco_antigo}}", label: "Preço antigo", example: "R$ 299,00" },
  { key: "{{desconto}}", label: "Desconto %", example: "40%" },
  { key: "{{economia}}", label: "Economia R$", example: "R$ 119,10" },
  { key: "{{parcelas}}", label: "Parcelas", example: "10x de R$ 17,99 sem juros" },
  { key: "{{bloco_cupom}}", label: "Bloco Cupom", example: "🏷️ Cupom: `JBL15`" },
  { key: "{{cupom}}", label: "Só o código", example: "JBL15" },
  { key: "{{link}}", label: "Link afiliado", example: "https://amzn.to/promos" },
  { key: "{{marca}}", label: "Sua marca", example: "Promos Monster" },
  { key: "{{vitrine}}", label: "Sua vitrine", example: "https://promos.monster" },
];

const DEFAULT_PRESET_TEXT = `🔥 *{{titulo}}*\n\n💰 {{bloco_preco}}\n{{bloco_cupom}}\n🏪 Loja: {{loja}}\n\n🛒 *Compre aqui:* {{link}}`;

const PRESETS: Array<{ name: string; text: string }> = [
  {
    name: "Padrão Limpo",
    text: DEFAULT_PRESET_TEXT,
  },
  {
    name: "Urgente / Relâmpago",
    text: `🚨 *BAIXOU MUITO na {{loja}}!*\n\n*{{titulo}}*\n\n💸 De ~{{preco_antigo}}~ por *{{preco}}* ({{desconto}} OFF)\n✨ Você economiza *{{economia}}*\n{{bloco_cupom}}\n\n👉 Garanta antes que acabe:\n{{link}}`,
  },
  {
    name: "Minimalista",
    text: `*{{titulo}}*\n{{bloco_preco}}\n{{bloco_cupom}}\n{{link}}`,
  },
  {
    name: "Completo c/ Parcelas",
    text: `⚡ *{{titulo}}*\n\n💰 {{bloco_preco}}\n💳 {{parcelas}}\n{{bloco_cupom}}\n🏪 {{loja}}\n\n🔗 *Link oficial:* {{link}}\n\n_{{marca}}_`,
  },
];

function renderPreview(template: string, withCoupon: boolean, brandName: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://promos.monster";
  const map: Record<string, string> = {
    "{{titulo}}": "Fone JBL Tune 520BT Bluetooth 57h",
    "{{loja}}": "Amazon",
    "{{bloco_preco}}": "De ~R$ 299,00~ por *R$ 179,90* (-40%)",
    "{{preco}}": "R$ 179,90",
    "{{preco_antigo}}": "R$ 299,00",
    "{{desconto}}": "40%",
    "{{economia}}": "R$ 119,10",
    "{{parcelas}}": "10x de R$ 17,99 sem juros",
    "{{bloco_cupom}}": withCoupon ? "🏷️ Cupom: `JBL15`" : "",
    "{{cupom}}": withCoupon ? "JBL15" : "",
    "{{link}}": "https://www.amazon.com.br/dp/B0C1.../?tag=seucanal-20",
    "{{marca}}": brandName || "Promos Monster",
    "{{vitrine}}": origin,
  };

  const lines = template.split(/\r?\n/);
  const output: string[] = [];
  for (const line of lines) {
    const vars = line.match(/\{\{[a-z_]+\}\}/g) || [];
    let s = line;
    for (const [k, v] of Object.entries(map)) s = s.replaceAll(k, v);
    if (vars.length > 0 && !vars.some((v) => Boolean(map[v]))) continue;
    output.push(s.replace(/[ \t]+$/g, ""));
  }
  return output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function formatMessageLine(line: string) {
  const parts = line.split(/(\*[^*]+\*|~[^~]+~|`[^`]+`|_[^_]+_)/g);
  return parts.map((p, idx) => {
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
      return <strong key={idx}>{p.slice(1, -1)}</strong>;
    }
    if (p.startsWith("~") && p.endsWith("~") && p.length > 2) {
      return (
        <span key={idx} className="line-through opacity-65">
          {p.slice(1, -1)}
        </span>
      );
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
      return (
        <code key={idx} className="rounded bg-black/10 px-1 py-0.5 font-mono text-[11px] font-bold">
          {p.slice(1, -1)}
        </code>
      );
    }
    if (p.startsWith("_") && p.endsWith("_") && p.length > 2) {
      return <em key={idx}>{p.slice(1, -1)}</em>;
    }
    return <span key={idx}>{p}</span>;
  });
}

export function OfferMessageEditor({
  brandId,
  brandName,
  initialMessageTemplate,
  initialTelegramTemplate,
  onSaved,
}: OfferMessageEditorProps) {
  const updateTemplate = useMutation(api.brands.updateTemplate);

  const [target, setTarget] = useState<"telegram" | "default">("telegram");
  const [telegramTemplate, setTelegramTemplate] = useState(
    initialTelegramTemplate || initialMessageTemplate || DEFAULT_PRESET_TEXT
  );
  const [messageTemplate, setMessageTemplate] = useState(
    initialMessageTemplate || DEFAULT_PRESET_TEXT
  );
  const [withCoupon, setWithCoupon] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeTemplate = target === "telegram" ? telegramTemplate : messageTemplate;

  function setActiveTemplate(next: string) {
    if (target === "telegram") {
      setTelegramTemplate(next);
    } else {
      setMessageTemplate(next);
    }
  }

  function insertVariable(variableKey: string) {
    const el = textareaRef.current;
    if (!el) {
      setActiveTemplate(
        `${activeTemplate}${activeTemplate.endsWith(" ") || !activeTemplate ? "" : " "}${variableKey}`
      );
      return;
    }
    const start = el.selectionStart ?? activeTemplate.length;
    const end = el.selectionEnd ?? activeTemplate.length;
    const next = activeTemplate.slice(0, start) + variableKey + activeTemplate.slice(end);
    setActiveTemplate(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + variableKey.length, start + variableKey.length);
    });
  }

  async function handleSave() {
    setSaving(true);
    setSavedOk(false);
    try {
      await updateTemplate({
        id: brandId,
        messageTemplate,
        telegramTemplate,
      });
      setSavedOk(true);
      onSaved?.({ messageTemplate, telegramTemplate });
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  const previewText = renderPreview(activeTemplate, withCoupon, brandName);

  return (
    <section id="modelo-mensagem" className="surface-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-brand" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Modelo da Mensagem nos Grupos e Canais (Telegram)
            </h2>
          </div>
          <p className="mt-1 text-xs text-ink-3">
            Personalize exatamente como cada oferta cai nos grupos e canais do Telegram. Linhas com variáveis vazias (ex.: oferta sem cupom) somem automaticamente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="btn-primary h-10 min-h-0 px-4 text-sm"
        >
          {savedOk ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          <span>{saving ? "Salvando..." : savedOk ? "Modelo salvo!" : "Salvar modelo"}</span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[10px] border border-line bg-canvas p-1">
          <button
            type="button"
            onClick={() => setTarget("telegram")}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
              target === "telegram"
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            <Send className="h-3.5 w-3.5 text-brand" />
            <span>Grupos &amp; Canais Telegram</span>
          </button>
          <button
            type="button"
            onClick={() => setTarget("default")}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
              target === "default"
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            <span>Template Padrão</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-3">
            <Sparkles className="h-3 w-3" />
            Presets:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setActiveTemplate(p.text)}
              className="rounded-full border border-line-strong bg-canvas px-3 py-1 text-xs font-semibold text-ink-2 transition hover:border-ink hover:text-ink"
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Clique para inserir uma variável no texto:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLES.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => insertVariable(v.key)}
                  title={`Exemplo: ${v.example}`}
                  className="rounded-[7px] border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-ink transition hover:border-brand hover:text-brand"
                >
                  {v.key}
                </button>
              ))}
            </div>
          </div>

          <textarea
            ref={textareaRef}
            rows={9}
            value={activeTemplate}
            onChange={(e) => setActiveTemplate(e.target.value)}
            className="field-input font-mono text-xs leading-relaxed"
            placeholder="Escreva o modelo da mensagem..."
          />
          <p className="text-[11px] text-ink-3">
            Formatação suportada no Telegram: <code>*negrito*</code>, <code>~riscado~</code>,{" "}
            <code>_itálico_</code> e <code>`cupom`</code>.
          </p>
        </div>

        <div className="flex flex-col lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Preview ao vivo ({target === "telegram" ? "Telegram" : "Mensagem"})
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink-2">
              <input
                type="checkbox"
                checked={withCoupon}
                onChange={(e) => setWithCoupon(e.target.checked)}
                className="h-3.5 w-3.5 accent-brand"
              />
              <span>Simular com cupom</span>
            </label>
          </div>

          <div className="flex-1 rounded-[16px] border border-line bg-[#e7eff7] p-4 dark:bg-[#17212b]">
            <div className="mx-auto max-w-[330px] overflow-hidden rounded-[14px] bg-white p-2.5 shadow-sm dark:bg-[#182533]">
              <div className="flex h-28 items-center justify-center rounded-[10px] bg-[#f1f5f9] text-xs font-semibold text-[#475569] dark:bg-[#223244] dark:text-[#94a3b8]">
                [Foto oficial do produto]
              </div>
              <div className="mt-2.5 space-y-0.5 whitespace-pre-wrap break-words px-1 text-[12.5px] leading-snug text-[#111827] dark:text-[#f8fafc]">
                {previewText.split("\n").map((line, idx) => (
                  <p key={idx} className={line === "" ? "h-2" : ""}>
                    {formatMessageLine(line)}
                  </p>
                ))}
              </div>
              <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-[#64748b] dark:text-[#94a3b8]">
                <span>{brandName || "Promos Monster"}</span>
                <span>19:42 ✓✓</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
