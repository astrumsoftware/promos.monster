import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { formatOfferMessage } from "@promos.monster/core";
import { useAction, useMutation } from "convex/react";
import { Check, MessageSquareText, Save, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Drawer } from "~/components/ui/drawer";

export const MESSAGE_VARIABLES: Array<{ key: string; label: string; example: string }> = [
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

export const MESSAGE_PRESETS: Array<{ name: string; text: string }> = [
  {
    name: "Padrão Limpo",
    text: `🔥 *{{titulo}}*\n\n💰 {{bloco_preco}}\n{{bloco_cupom}}\n🏪 Loja: {{loja}}\n\n🛒 *Compre aqui:* {{link}}`,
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

export function formatTelegramMarkdownLine(line: string) {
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

export function MessagePreviewBubble({
  text,
  imageUrl,
}: {
  text: string;
  imageUrl?: string;
}) {
  return (
    <div className="flex-1 rounded-[16px] border border-line bg-[#efeae2] p-4 dark:bg-[#1a1815]">
      <div className="ml-auto max-w-[340px] overflow-hidden rounded-[12px] rounded-tr-[4px] bg-[#d9fdd3] p-2 shadow-sm dark:bg-[#005c4b]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt="Prévia do produto"
            className="h-32 w-full rounded-[8px] bg-white object-contain p-1"
          />
        ) : (
          <div className="flex h-28 items-center justify-center rounded-[8px] bg-white/90 text-xs font-semibold text-[#57524b]">
            [Foto oficial do produto]
          </div>
        )}
        <div className="mt-2 space-y-0.5 whitespace-pre-wrap break-words px-1 text-[12.5px] leading-snug text-[#111b21] dark:text-[#e9edef]">
          {text.split("\n").map((l, i) => (
            <p key={i} className={l === "" ? "h-2" : ""}>
              {formatTelegramMarkdownLine(l)}
            </p>
          ))}
        </div>
        <p className="mt-1 text-right text-[10px] text-[#667781] dark:text-white/60">19:42 ✓✓</p>
      </div>
    </div>
  );
}

interface OfferMessageEditorProps {
  brandId: Id<"brands">;
  brandName: string;
  initialTemplate: string;
  onSaved?: (newTemplate: string) => void;
}

export function OfferMessageEditor({
  brandId,
  brandName,
  initialTemplate,
  onSaved,
}: OfferMessageEditorProps) {
  const updateBrand = useMutation(api.brands.update);
  const [template, setTemplate] = useState(initialTemplate || MESSAGE_PRESETS[0]?.text || "");
  const [withCoupon, setWithCoupon] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setTemplate(initialTemplate || MESSAGE_PRESETS[0]?.text || "");
  }, [brandId, initialTemplate]);

  function insertVariable(key: string) {
    const el = textareaRef.current;
    if (!el) {
      setTemplate((t) => `${t}${t.endsWith(" ") || !t ? "" : " "}${key}`);
      return;
    }
    const start = el.selectionStart ?? template.length;
    const end = el.selectionEnd ?? template.length;
    const next = template.slice(0, start) + key + template.slice(end);
    setTemplate(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + key.length, start + key.length);
    });
  }

  async function handleSave() {
    setSaving(true);
    setSavedOk(false);
    try {
      await updateBrand({ id: brandId, messageTemplate: template });
      setSavedOk(true);
      onSaved?.(template);
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  const previewText = formatOfferMessage(
    {
      title: "Fone JBL Tune 520BT Bluetooth 57h",
      store: "amazon",
      price: 179.9,
      oldPrice: 299.0,
      discountPct: 40,
      coupon: withCoupon ? "JBL15" : "",
      urlAffiliate: "https://www.amazon.com.br/dp/B0C1/?tag=seucanal-20",
    },
    template,
    { brand: brandName || "Promos Monster", vitrine: "https://promos.monster" }
  );

  return (
    <section id="modelo-mensagem" className="surface-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-brand" />
            <h2 className="display text-base font-extrabold text-ink">
              Modelo da Mensagem nos Grupos &amp; Canais
            </h2>
          </div>
          <p className="mt-1 text-xs text-ink-3">
            Personalize exatamente como cada oferta cai no Telegram e nas redes. Linhas com variáveis
            vazias (ex.: oferta sem cupom) somem automaticamente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="btn-primary !min-h-[40px]"
        >
          {savedOk ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          <span>{saving ? "Salvando..." : savedOk ? "Modelo salvo!" : "Salvar modelo"}</span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-3">
          <Sparkles className="h-3 w-3" />
          Presets:
        </span>
        {MESSAGE_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setTemplate(p.text)}
            className="rounded-full border border-line-strong bg-canvas px-3 py-1 text-xs font-semibold text-ink-2 transition hover:border-ink hover:text-ink"
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Clique para inserir uma variável no texto:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_VARIABLES.map((v) => (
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
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="field-input font-mono text-xs leading-relaxed"
            placeholder="Escreva o modelo da mensagem..."
          />
          <p className="text-[11px] text-ink-3">
            Formatação suportada: <code>*negrito*</code>, <code>~riscado~</code>,{" "}
            <code>_itálico_</code> e <code>`cupom`</code>.
          </p>
        </div>

        <div className="flex flex-col lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Preview ao vivo no Telegram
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
          <MessagePreviewBubble text={previewText} />
        </div>
      </div>
    </section>
  );
}

export interface DispatchOfferTarget {
  _id: Id<"offers">;
  brandId: Id<"brands">;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  urlAffiliate: string;
  imageUrl: string;
}

export function OfferDispatchDrawer({
  offer,
  brandName,
  brandTemplate,
  channels,
  onClose,
  onDispatched,
}: {
  offer: DispatchOfferTarget | null;
  brandName: string;
  brandTemplate: string;
  channels: Array<{ _id: Id<"channels">; name: string; provider: string; network: string; active: boolean }>;
  onClose: () => void;
  onDispatched: (feedback: string) => void;
}) {
  const dispatchOffer = useAction(api.dispatcher.dispatchOfferToChannel);
  const [channelId, setChannelId] = useState<string>("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeChannels = channels.filter((c) => c.active);

  useEffect(() => {
    if (!offer) return;
    setError(null);
    setChannelId(activeChannels[0]?._id || channels[0]?._id || "");
    setMessage(
      formatOfferMessage(
        {
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: offer.urlAffiliate,
        },
        brandTemplate || MESSAGE_PRESETS[0]?.text || "*{{titulo}}*\n\n{{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}",
        { brand: brandName }
      )
    );
  }, [offer?._id]);

  async function handleSend() {
    if (!offer || !channelId) return;
    setSending(true);
    setError(null);
    try {
      const res = await dispatchOffer({
        channelId: channelId as Id<"channels">,
        offerId: offer._id,
        customMessage: message,
      });
      if (res.sent > 0) {
        onDispatched(res.detail || "Oferta disparada com sucesso.");
        onClose();
      } else {
        setError(res.detail || "Não foi possível disparar agora.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao disparar oferta.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Drawer
      open={Boolean(offer)}
      onClose={onClose}
      eyebrow="DISPARO & EDITOR"
      title="Editar mensagem e disparar"
      subtitle="Ajuste o texto antes de enviar para o canal escolhido."
    >
      {offer && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Canal de destino
            </label>
            {channels.length === 0 ? (
              <p className="rounded-[12px] border border-line bg-subtle/50 p-3 text-xs text-ink-2">
                Nenhum canal conectado. Configure em Conexões ou Outras Redes.
              </p>
            ) : (
              <select
                className="field-input"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
              >
                {channels.map((ch) => (
                  <option key={ch._id} value={ch._id}>
                    {ch.name} ({ch.provider === "telegram" ? "Telegram" : ch.network})
                    {!ch.active ? " · inativo" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Texto da mensagem
            </label>
            <textarea
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="field-input font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
              Prévia
            </span>
            <MessagePreviewBubble text={message} imageUrl={offer.imageUrl} />
          </div>

          {error && (
            <p className="rounded-[10px] bg-err-soft px-3 py-2 text-xs font-semibold text-err">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={sending || !channelId || !message.trim()}
            onClick={() => void handleSend()}
            className="btn-primary w-full"
          >
            <Send className="h-4 w-4" />
            <span>{sending ? "Disparando..." : "Disparar agora"}</span>
          </button>
        </div>
      )}
    </Drawer>
  );
}
