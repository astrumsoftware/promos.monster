import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useMutation } from "convex/react";
import { Activity, Check, Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "~/components/ui/drawer";
import { Switch } from "~/components/ui/switch";

export interface TelegramChannelOption {
  _id: Id<"channels">;
  name: string;
  destinationId: string;
  active: boolean;
}

export interface LandingPageRecord {
  _id: Id<"telegramLandingPages">;
  channelId: Id<"channels">;
  brandId: Id<"brands">;
  slug: string;
  internalName: string;
  channelKind: "channel" | "group";
  inviteUrl: string;
  published: boolean;
  eyebrow: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  ctaSubnote: string;
  memberCountLabel?: string;
  highlights: Array<{ title: string; description: string }>;
  faqItems: Array<{ question: string; answer: string }>;
  showLiveOffers: boolean;
  showActiveCoupons: boolean;
  accentColor?: string;
  zaraz: {
    enabled: boolean;
    pageviewEvent: string;
    ctaEvent: string;
    adConversionEvent?: string;
    conversionValue?: number;
    currency: string;
    campaignTag?: string;
    utmPassthrough: boolean;
    customPropertiesJson?: string;
  };
  ctaClicks: number;
  createdAt: number;
  updatedAt: number;
  channelName: string;
  channelDestinationId: string;
  channelActive: boolean;
  brandName: string;
  brandHandle: string;
  brandLogoUrl: string;
}

interface FormState {
  channelId: string;
  slug: string;
  internalName: string;
  channelKind: "channel" | "group";
  inviteUrl: string;
  published: boolean;
  eyebrow: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  ctaSubnote: string;
  memberCountLabel: string;
  highlights: Array<{ title: string; description: string }>;
  faqItems: Array<{ question: string; answer: string }>;
  showLiveOffers: boolean;
  showActiveCoupons: boolean;
  accentColor: string;
  zarazEnabled: boolean;
  pageviewEvent: string;
  ctaEvent: string;
  adConversionEvent: string;
  conversionValue: string;
  currency: string;
  campaignTag: string;
  utmPassthrough: boolean;
  customPropertiesJson: string;
}

const ACCENT_SWATCHES = [
  { label: "Terracota", hex: "#b45309" },
  { label: "Telegram", hex: "#0088cc" },
  { label: "Grafite", hex: "#1c1917" },
  { label: "Esmeralda", hex: "#15803d" },
];

const AD_EVENT_PRESETS = ["Lead", "Subscribe", "CompleteRegistration", ""] as const;

function toSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function defaultInviteForChannel(ch?: TelegramChannelOption): string {
  if (!ch) return "https://t.me/";
  const dest = ch.destinationId.trim();
  if (dest.startsWith("@") && dest.length > 1) {
    return `https://t.me/${dest.slice(1)}`;
  }
  return "https://t.me/";
}

function buildDefaultForm(channels: TelegramChannelOption[]): FormState {
  const first = channels[0];
  const baseName = first?.name || "Ofertas VIP";
  return {
    channelId: first?._id ?? "",
    slug: toSlug(baseName) || "ofertas-telegram",
    internalName: `${baseName} · Campanha Principal`,
    channelKind: "channel",
    inviteUrl: defaultInviteForChannel(first),
    published: true,
    eyebrow: "CANAL GRATUITO · OFERTAS EM TEMPO REAL",
    headline: "Receba os melhores achados e cupons direto no Telegram.",
    subheadline:
      "Monitoramos Amazon, Mercado Livre, Shopee e AliExpress o dia inteiro e enviamos só descontos reais antes de acabar o estoque.",
    ctaLabel: "Entrar no canal grátis",
    ctaSubnote: "100% gratuito · Sem spam · Saia quando quiser",
    memberCountLabel: "",
    highlights: [
      {
        title: "Alertas antes da vitrine",
        description: "Promoções relâmpago e erros de preço chegam primeiro para quem está no canal.",
      },
      {
        title: "Cupons testados na hora",
        description: "Só publicamos códigos ativos com indicação de loja oficial e valor mínimo.",
      },
      {
        title: "Curadoria sem excesso",
        description: "Nada de mensagens repetidas: filtramos histórico de preço para evitar falso desconto.",
      },
    ],
    faqItems: [
      {
        question: "Preciso pagar alguma coisa para entrar?",
        answer: "Não. O acesso ao canal no Telegram é totalmente gratuito.",
      },
      {
        question: "Os links levam para as lojas oficiais?",
        answer: "Sim. Todos os links redirecionam diretamente para Amazon, Mercado Livre, Shopee, AliExpress e demais lojas parceiras.",
      },
    ],
    showLiveOffers: true,
    showActiveCoupons: true,
    accentColor: "#b45309",
    zarazEnabled: true,
    pageviewEvent: "Pageview",
    ctaEvent: "telegram_join_click",
    adConversionEvent: "Lead",
    conversionValue: "",
    currency: "BRL",
    campaignTag: "",
    utmPassthrough: true,
    customPropertiesJson: "",
  };
}

function fromRecord(record: LandingPageRecord): FormState {
  return {
    channelId: record.channelId,
    slug: record.slug,
    internalName: record.internalName,
    channelKind: record.channelKind,
    inviteUrl: record.inviteUrl,
    published: record.published,
    eyebrow: record.eyebrow,
    headline: record.headline,
    subheadline: record.subheadline,
    ctaLabel: record.ctaLabel,
    ctaSubnote: record.ctaSubnote,
    memberCountLabel: record.memberCountLabel ?? "",
    highlights:
      record.highlights.length > 0
        ? record.highlights
        : [{ title: "", description: "" }],
    faqItems: record.faqItems,
    showLiveOffers: record.showLiveOffers,
    showActiveCoupons: record.showActiveCoupons,
    accentColor: record.accentColor || "#b45309",
    zarazEnabled: record.zaraz.enabled,
    pageviewEvent: record.zaraz.pageviewEvent,
    ctaEvent: record.zaraz.ctaEvent,
    adConversionEvent: record.zaraz.adConversionEvent ?? "",
    conversionValue:
      record.zaraz.conversionValue !== undefined ? String(record.zaraz.conversionValue) : "",
    currency: record.zaraz.currency || "BRL",
    campaignTag: record.zaraz.campaignTag ?? "",
    utmPassthrough: record.zaraz.utmPassthrough,
    customPropertiesJson: record.zaraz.customPropertiesJson ?? "",
  };
}

export function LandingPageDrawer({
  open,
  onClose,
  editing,
  channels,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: LandingPageRecord | null;
  channels: TelegramChannelOption[];
  onSaved: (message: string) => void;
}) {
  const createPage = useMutation(api.telegramLandingPages.create);
  const updatePage = useMutation(api.telegramLandingPages.update);

  const [tab, setTab] = useState<"content" | "zaraz">("content");
  const [form, setForm] = useState<FormState>(() => buildDefaultForm(channels));
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab("content");
    setError(null);
    if (editing) {
      setForm(fromRecord(editing));
      setSlugTouched(true);
    } else {
      setForm(buildDefaultForm(channels));
      setSlugTouched(false);
    }
  }, [open, editing, channels]);

  const jsonValidation = useMemo(() => {
    const raw = form.customPropertiesJson.trim();
    if (!raw) return { valid: true, message: "" };
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { valid: false, message: "Use um objeto JSON chave-valor, ex.: {\"funnel\":\"vip\"}" };
      }
      return { valid: true, message: "JSON válido" };
    } catch {
      return { valid: false, message: "Sintaxe JSON inválida" };
    }
  }, [form.customPropertiesJson]);

  function handleChannelSelect(channelId: string) {
    const ch = channels.find((c) => c._id === channelId);
    setForm((prev) => {
      const next: FormState = { ...prev, channelId };
      if (!editing && ch) {
        if (!slugTouched) {
          next.slug = toSlug(ch.name) || prev.slug;
        }
        next.internalName = `${ch.name} · Landing Page`;
        next.inviteUrl = defaultInviteForChannel(ch);
      }
      return next;
    });
  }

  function copySnippet(key: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.channelId) {
      setError("Selecione um canal ou grupo do Telegram.");
      return;
    }
    if (!jsonValidation.valid) {
      setTab("zaraz");
      setError(jsonValidation.message);
      return;
    }

    setSaving(true);
    setError(null);

    const parsedValue = form.conversionValue.trim()
      ? Number(form.conversionValue.replace(",", "."))
      : undefined;

    const payload = {
      channelId: form.channelId as Id<"channels">,
      slug: form.slug,
      internalName: form.internalName,
      channelKind: form.channelKind,
      inviteUrl: form.inviteUrl,
      published: form.published,
      eyebrow: form.eyebrow,
      headline: form.headline,
      subheadline: form.subheadline,
      ctaLabel: form.ctaLabel,
      ctaSubnote: form.ctaSubnote,
      memberCountLabel: form.memberCountLabel.trim() || undefined,
      highlights: form.highlights,
      faqItems: form.faqItems,
      showLiveOffers: form.showLiveOffers,
      showActiveCoupons: form.showActiveCoupons,
      accentColor: form.accentColor.trim() || undefined,
      zaraz: {
        enabled: form.zarazEnabled,
        pageviewEvent: form.pageviewEvent,
        ctaEvent: form.ctaEvent,
        adConversionEvent: form.adConversionEvent.trim() || undefined,
        conversionValue:
          parsedValue !== undefined && Number.isFinite(parsedValue) ? parsedValue : undefined,
        currency: form.currency,
        campaignTag: form.campaignTag.trim() || undefined,
        utmPassthrough: form.utmPassthrough,
        customPropertiesJson: form.customPropertiesJson.trim() || undefined,
      },
    };

    try {
      if (editing) {
        await updatePage({ id: editing._id, ...payload });
        onSaved("Landing page atualizada.");
      } else {
        await createPage(payload);
        onSaved("Landing page criada.");
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar landing page.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow={editing ? "Editar página" : "Nova página"}
      title={editing ? editing.internalName : "Nova Landing Page Telegram"}
      subtitle="Configure copy, destino no Telegram e eventos da Web API do Cloudflare Zaraz."
      widthClassName="max-w-[600px]"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Section Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-subtle p-1">
          <button
            type="button"
            onClick={() => setTab("content")}
            className={`h-9 rounded-lg text-xs font-bold transition ${
              tab === "content"
                ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            Conteúdo & Canal
          </button>
          <button
            type="button"
            onClick={() => setTab("zaraz")}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              tab === "zaraz"
                ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <Activity className="size-3.5 text-brand" />
            <span>Zaraz & Ads Tracking</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-err/30 bg-err-soft px-3.5 py-2.5 text-xs font-semibold text-err">
            {error}
          </div>
        )}

        {tab === "content" ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Canal ou grupo do Telegram
              </label>
              <select
                value={form.channelId}
                onChange={(e) => handleChannelSelect(e.target.value)}
                className="field-input"
                required
              >
                {channels.map((ch) => (
                  <option key={ch._id} value={ch._id}>
                    {ch.name} ({ch.destinationId}) {ch.active ? "" : "· pausado"}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Nome interno (Admin)
                </label>
                <input
                  value={form.internalName}
                  onChange={(e) => setForm((p) => ({ ...p, internalName: e.target.value }))}
                  placeholder="Ex.: Canal Principal · Meta Ads"
                  className="field-input"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">Tipo</label>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line-strong bg-canvas p-1">
                  {(["channel", "group"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, channelKind: kind }))}
                      className={`h-8.5 rounded-lg text-xs font-semibold transition ${
                        form.channelKind === kind
                          ? "bg-action text-action-text"
                          : "text-ink-2 hover:text-ink"
                      }`}
                    >
                      {kind === "channel" ? "Canal" : "Grupo"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Slug da URL
                </label>
                <input
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm((p) => ({ ...p, slug: toSlug(e.target.value) }));
                  }}
                  placeholder="canal-ofertas"
                  className="field-input font-mono text-xs"
                  required
                />
                <p className="mt-1 truncate font-mono text-[11px] text-ink-3">
                  /tg/{form.slug || "slug"}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Link de convite Telegram
                </label>
                <input
                  value={form.inviteUrl}
                  onChange={(e) => setForm((p) => ({ ...p, inviteUrl: e.target.value }))}
                  placeholder="https://t.me/+..."
                  className="field-input"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Selo superior (eyebrow)
              </label>
              <input
                value={form.eyebrow}
                onChange={(e) => setForm((p) => ({ ...p, eyebrow: e.target.value }))}
                placeholder="CANAL GRATUITO · OFERTAS EM TEMPO REAL"
                className="field-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Título principal (Headline)
              </label>
              <textarea
                rows={2}
                value={form.headline}
                onChange={(e) => setForm((p) => ({ ...p, headline: e.target.value }))}
                className="field-input min-h-[70px] resize-y"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Subtítulo de apoio
              </label>
              <textarea
                rows={2}
                value={form.subheadline}
                onChange={(e) => setForm((p) => ({ ...p, subheadline: e.target.value }))}
                className="field-input min-h-[76px] resize-y"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Texto do botão (CTA)
                </label>
                <input
                  value={form.ctaLabel}
                  onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  placeholder="Entrar no canal grátis"
                  className="field-input"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Contador de membros (opcional)
                </label>
                <input
                  value={form.memberCountLabel}
                  onChange={(e) => setForm((p) => ({ ...p, memberCountLabel: e.target.value }))}
                  placeholder="Ex.: +14 mil membros"
                  className="field-input"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Nota de confiança abaixo do CTA
              </label>
              <input
                value={form.ctaSubnote}
                onChange={(e) => setForm((p) => ({ ...p, ctaSubnote: e.target.value }))}
                placeholder="100% gratuito · Sem spam · Saia quando quiser"
                className="field-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Cor de destaque do CTA
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected = form.accentColor.toLowerCase() === swatch.hex;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, accentColor: swatch.hex }))}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition ${
                        selected ? "border-ink bg-subtle text-ink" : "border-line bg-surface text-ink-2"
                      }`}
                    >
                      <span
                        className="size-3 rounded-full"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
                <input
                  type="color"
                  aria-label="Escolher cor personalizada"
                  value={/^#[0-9a-fA-F]{6}$/.test(form.accentColor) ? form.accentColor : "#b45309"}
                  onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))}
                  className="h-8 w-10 cursor-pointer rounded-lg border border-line bg-surface p-0.5"
                />
              </div>
            </div>

            {/* Highlights list */}
            <div className="space-y-2 rounded-2xl border border-line bg-canvas/70 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-ink">Benefícios ({form.highlights.length}/6)</p>
                {form.highlights.length < 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        highlights: [...p.highlights, { title: "", description: "" }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-strong"
                  >
                    <Plus className="size-3.5" />
                    <span>Adicionar</span>
                  </button>
                )}
              </div>
              <div className="space-y-2.5">
                {form.highlights.map((item, idx) => (
                  <div key={idx} className="space-y-1.5 rounded-xl border border-line bg-surface p-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            highlights: p.highlights.map((h, i) =>
                              i === idx ? { ...h, title: val } : h
                            ),
                          }));
                        }}
                        placeholder="Título do benefício"
                        className="field-input min-h-9 py-1.5 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            highlights: p.highlights.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label="Remover benefício"
                        className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-err-soft hover:text-err"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <input
                      value={item.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((p) => ({
                          ...p,
                          highlights: p.highlights.map((h, i) =>
                            i === idx ? { ...h, description: val } : h
                          ),
                        }));
                      }}
                      placeholder="Descrição curta"
                      className="field-input min-h-9 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* FAQ list */}
            <div className="space-y-2 rounded-2xl border border-line bg-canvas/70 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-ink">Perguntas frequentes ({form.faqItems.length}/8)</p>
                {form.faqItems.length < 8 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        faqItems: [...p.faqItems, { question: "", answer: "" }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-strong"
                  >
                    <Plus className="size-3.5" />
                    <span>Adicionar</span>
                  </button>
                )}
              </div>
              {form.faqItems.length === 0 ? (
                <p className="text-xs text-ink-3">Nenhuma pergunta adicionada.</p>
              ) : (
                <div className="space-y-2.5">
                  {form.faqItems.map((item, idx) => (
                    <div key={idx} className="space-y-1.5 rounded-xl border border-line bg-surface p-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          value={item.question}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((p) => ({
                              ...p,
                              faqItems: p.faqItems.map((q, i) =>
                                i === idx ? { ...q, question: val } : q
                              ),
                            }));
                          }}
                          placeholder="Pergunta"
                          className="field-input min-h-9 py-1.5 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              faqItems: p.faqItems.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remover pergunta"
                          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-err-soft hover:text-err"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={item.answer}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            faqItems: p.faqItems.map((q, i) =>
                              i === idx ? { ...q, answer: val } : q
                            ),
                          }));
                        }}
                        placeholder="Resposta"
                        className="field-input min-h-[58px] resize-y py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Visibility toggles */}
            <div className="space-y-2.5 rounded-2xl border border-line bg-canvas/70 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-ink">Mostrar últimas ofertas do canal</p>
                  <p className="text-[11px] text-ink-3">Exibe os envios reais na prévia do Telegram</p>
                </div>
                <Switch
                  checked={form.showLiveOffers}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, showLiveOffers: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                <div>
                  <p className="text-xs font-semibold text-ink">Mostrar radar de cupons ativos</p>
                  <p className="text-[11px] text-ink-3">Lista cupons válidos da marca na página</p>
                </div>
                <Switch
                  checked={form.showActiveCoupons}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, showActiveCoupons: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                <div>
                  <p className="text-xs font-semibold text-ink">Publicada</p>
                  <p className="text-[11px] text-ink-3">
                    Rascunhos ficam visíveis apenas em prévia para admins
                  </p>
                </div>
                <Switch
                  checked={form.published}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, published: v }))}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/70 p-3.5">
              <div>
                <p className="text-xs font-bold text-ink">Ativar Cloudflare Zaraz Web API</p>
                <p className="text-[11px] text-ink-3">
                  Dispara <code className="font-mono">zaraz.set()</code> e <code className="font-mono">zaraz.track()</code> nesta página
                </p>
              </div>
              <Switch
                checked={form.zarazEnabled}
                onCheckedChange={(v) => setForm((p) => ({ ...p, zarazEnabled: v }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Evento de visualização
                </label>
                <input
                  value={form.pageviewEvent}
                  onChange={(e) => setForm((p) => ({ ...p, pageviewEvent: e.target.value }))}
                  placeholder="Pageview"
                  className="field-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Evento de clique no CTA
                </label>
                <input
                  value={form.ctaEvent}
                  onChange={(e) => setForm((p) => ({ ...p, ctaEvent: e.target.value }))}
                  placeholder="telegram_join_click"
                  className="field-input font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Evento de conversão para Ads (Meta / Google / TikTok)
              </label>
              <input
                value={form.adConversionEvent}
                onChange={(e) => setForm((p) => ({ ...p, adConversionEvent: e.target.value }))}
                placeholder="Ex.: Lead, Subscribe, CompleteRegistration"
                className="field-input font-mono text-xs"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {AD_EVENT_PRESETS.map((preset) => {
                  const active = form.adConversionEvent === preset;
                  return (
                    <button
                      key={preset || "none"}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, adConversionEvent: preset }))}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "bg-action text-action-text"
                          : "border border-line bg-surface text-ink-2 hover:text-ink"
                      }`}
                    >
                      {preset || "Desativar"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Valor estimado
                </label>
                <input
                  value={form.conversionValue}
                  onChange={(e) => setForm((p) => ({ ...p, conversionValue: e.target.value }))}
                  placeholder="0.00"
                  inputMode="decimal"
                  className="field-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">Moeda</label>
                <input
                  value={form.currency}
                  onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                  placeholder="BRL"
                  className="field-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Tag da campanha
                </label>
                <input
                  value={form.campaignTag}
                  onChange={(e) => setForm((p) => ({ ...p, campaignTag: e.target.value }))}
                  placeholder="meta-reels-jan"
                  className="field-input font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/70 p-3.5">
              <div>
                <p className="text-xs font-semibold text-ink">Capturar UTMs e Click IDs na sessão</p>
                <p className="text-[11px] text-ink-3">
                  Persiste <code className="font-mono">utm_*</code>, <code className="font-mono">fbclid</code>, <code className="font-mono">gclid</code> e <code className="font-mono">ttclid</code> via <code className="font-mono">zaraz.set(..., &#123; scope: &quot;session&quot; &#125;)</code>
                </p>
              </div>
              <Switch
                checked={form.utmPassthrough}
                onCheckedChange={(v) => setForm((p) => ({ ...p, utmPassthrough: v }))}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-ink-2">
                  Propriedades extras (JSON opcional)
                </label>
                {form.customPropertiesJson.trim() && (
                  <span
                    className={`text-[11px] font-semibold ${
                      jsonValidation.valid ? "text-ok" : "text-err"
                    }`}
                  >
                    {jsonValidation.message}
                  </span>
                )}
              </div>
              <textarea
                rows={3}
                value={form.customPropertiesJson}
                onChange={(e) => setForm((p) => ({ ...p, customPropertiesJson: e.target.value }))}
                placeholder='{"nicho":"eletronicos","criativo":"ugc-01"}'
                className="field-input min-h-[80px] resize-y font-mono text-xs"
              />
            </div>

            {/* Cloudflare Zaraz Trigger Mapping Cheat Sheet */}
            <div className="space-y-2.5 rounded-2xl border border-line bg-subtle/60 p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Sparkles className="size-3.5 text-brand" />
                <span>Mapa para Triggers no Cloudflare Zaraz</span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-2">
                No painel do Cloudflare → Zaraz → Triggers, crie regras do tipo <strong>Match rule → Event Name</strong> para disparar Meta Pixel, Google Ads ou TikTok:
              </p>

              <div className="space-y-1.5 font-mono text-[11px]">
                {[
                  { key: "cta", label: "Clique no Telegram", val: form.ctaEvent || "telegram_join_click" },
                  ...(form.adConversionEvent.trim()
                    ? [{ key: "ad", label: "Conversão Ads", val: form.adConversionEvent.trim() }]
                    : []),
                  { key: "pv", label: "Visualização", val: form.pageviewEvent || "Pageview" },
                  { key: "scroll", label: "Scroll 50%/90%", val: "telegram_lp_scroll" },
                ].map((ev) => (
                  <div
                    key={ev.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5"
                  >
                    <span className="truncate text-ink-2">
                      {ev.label}: <strong className="text-ink">{ev.val}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => copySnippet(ev.key, ev.val)}
                      className="inline-flex shrink-0 items-center gap-1 text-brand hover:text-brand-strong"
                    >
                      {copiedKey === ev.key ? <Check className="size-3" /> : <Copy className="size-3" />}
                    </button>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-ink-3">
                Contexto anexado automaticamente: <code className="font-mono">lp_slug</code>,{" "}
                <code className="font-mono">lp_campaign</code>,{" "}
                <code className="font-mono">cta_location</code>,{" "}
                <code className="font-mono">value</code>,{" "}
                <code className="font-mono">currency</code>,{" "}
                <code className="font-mono">utm_*</code>.
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? "Salvando..." : editing ? "Salvar alterações" : "Criar landing page"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
