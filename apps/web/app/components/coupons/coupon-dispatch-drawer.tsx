import { Check, Copy, Download, ImagePlus, Link2, Palette, Save, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Drawer } from "~/components/ui/drawer";
import {
  DEFAULT_COUPON_PATTERN,
  buildCouponCaption,
  renderCouponArtPng,
  type CouponPatternConfig,
} from "./coupon-art";
import type { CouponItem } from "./coupon-card";

export interface DispatchChannelOption {
  _id: string;
  name: string;
  provider: string;
  active: boolean;
  mode: string;
}

export function CouponDispatchDrawer({
  coupon,
  pattern,
  resolvedLinks,
  handle,
  projectLogoUrl,
  channels,
  canDispatchToBackend,
  onChangePattern,
  onSavePattern,
  onDispatch,
  onClose,
}: {
  coupon: CouponItem | null;
  pattern: CouponPatternConfig;
  resolvedLinks: Record<string, string>;
  handle: string;
  projectLogoUrl?: string;
  channels: DispatchChannelOption[];
  canDispatchToBackend: boolean;
  onChangePattern: (next: CouponPatternConfig) => void;
  onSavePattern: (next: CouponPatternConfig) => Promise<void>;
  onDispatch?: (payload: {
    couponId: string;
    channelIds: string[];
    message: string;
    imageBase64: string;
    link: string;
  }) => Promise<{ ok: boolean; detail: string }>;
  onClose: () => void;
}) {
  const [editorTab, setEditorTab] = useState<"message" | "art">("message");
  const [couponLink, setCouponLink] = useState("");
  const [messageText, setMessageText] = useState("");
  const [manualMessageEdited, setManualMessageEdited] = useState(false);
  const [artPreview, setArtPreview] = useState("");
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [savingPattern, setSavingPattern] = useState(false);
  const [patternSavedMsg, setPatternSavedMsg] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const eligibleChannels = channels.filter(
    (c) => c.provider === "telegram" || c.provider === "webhook"
  );

  useEffect(() => {
    if (!coupon) return;
    const initialLink = resolvedLinks[coupon.store] || pattern.storeLinks?.[coupon.store] || "";
    setEditorTab("message");
    setCouponLink(initialLink);
    setManualMessageEdited(false);
    setPatternSavedMsg(null);
    setDispatchError(null);
    setMessageText(
      buildCouponCaption({
        template: pattern.messageTemplate,
        code: coupon.code,
        store: coupon.store,
        link: initialLink,
        handle,
        minValue: coupon.minValue,
        validity: coupon.validity,
      })
    );
    const activeTg = eligibleChannels.filter((c) => c.active).map((c) => c._id);
    setSelectedChannels(activeTg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coupon?._id]);

  useEffect(() => {
    if (!coupon || manualMessageEdited) return;
    setMessageText(
      buildCouponCaption({
        template: pattern.messageTemplate,
        code: coupon.code,
        store: coupon.store,
        link: couponLink,
        handle,
        minValue: coupon.minValue,
        validity: coupon.validity,
      })
    );
  }, [coupon, pattern.messageTemplate, couponLink, handle, manualMessageEdited]);

  useEffect(() => {
    if (!coupon) return;
    let active = true;
    void renderCouponArtPng({
      code: coupon.code,
      store: coupon.store,
      handle,
      projectLogoUrl,
      minValue: coupon.minValue,
      validity: coupon.validity,
      pattern,
    }).then((dataUrl) => {
      if (active) setArtPreview(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [coupon, pattern, handle, projectLogoUrl]);

  function handleBackgroundUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (dataUrl) {
        onChangePattern({
          ...pattern,
          style: "custom",
          backgroundDataUrl: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSavePattern() {
    setSavingPattern(true);
    setPatternSavedMsg(null);
    try {
      const payload: CouponPatternConfig = {
        ...pattern,
        storeLinks: coupon
          ? { ...pattern.storeLinks, [coupon.store]: couponLink.trim() }
          : pattern.storeLinks,
      };
      await onSavePattern(payload);
      setPatternSavedMsg("Padrão de arte e mensagem salvo para os próximos cupons.");
    } finally {
      setSavingPattern(false);
    }
  }

  function handleRestorePattern() {
    onChangePattern(DEFAULT_COUPON_PATTERN);
    setManualMessageEdited(false);
    setPatternSavedMsg("Padrão restaurado (clique em Salvar para fixar).");
  }

  function handleDownloadPng() {
    if (!artPreview || !coupon) return;
    const a = document.createElement("a");
    a.href = artPreview;
    a.download = `cupom-${coupon.store}-${coupon.code}.png`;
    a.click();
  }

  async function handleSend() {
    if (!coupon || !onDispatch || selectedChannels.length === 0 || dispatching) return;
    setDispatching(true);
    setDispatchError(null);
    try {
      const res = await onDispatch({
        couponId: coupon._id,
        channelIds: selectedChannels,
        message: messageText.trim(),
        imageBase64: artPreview,
        link: couponLink.trim(),
      });
      if (!res.ok) setDispatchError(res.detail);
      else onClose();
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : "Falha ao disparar cupom.");
    } finally {
      setDispatching(false);
    }
  }

  return (
    <Drawer
      open={Boolean(coupon)}
      onClose={onClose}
      eyebrow="Disparo com Arte"
      title={coupon ? `Disparar ${coupon.code}` : "Disparar cupom"}
      subtitle="Personalize sua arte, seu link e o texto do canal — e salve como padrão."
    >
      {coupon && (
        <div className="space-y-4">
          {artPreview && (
            <div className="mx-auto max-w-[320px] overflow-hidden rounded-[14px] border border-line bg-canvas shadow-sm">
              <img src={artPreview} alt="Prévia da arte do cupom" className="w-full object-cover" />
            </div>
          )}

          {/* Switcher: Link & Mensagem vs Padrão da Arte */}
          <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-canvas p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setEditorTab("message")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-[8px] py-2 transition ${
                editorTab === "message"
                  ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                  : "text-ink-3 hover:text-ink"
              }`}
            >
              <Link2 className="size-3.5" />
              <span>Link & Mensagem</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorTab("art")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-[8px] py-2 transition ${
                editorTab === "art"
                  ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                  : "text-ink-3 hover:text-ink"
              }`}
            >
              <Palette className="size-3.5" />
              <span>Padrão da Arte</span>
            </button>
          </div>

          {editorTab === "message" ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Link para testar o cupom (seu link de afiliado)
                </label>
                <input
                  value={couponLink}
                  onChange={(e) => setCouponLink(e.target.value)}
                  placeholder="https://www.mercadolivre.com.br/cupons"
                  className="field-input !min-h-10 text-xs"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink-2">
                    Mensagem para os canais
                  </label>
                  <div className="flex items-center gap-3">
                    {manualMessageEdited && (
                      <button
                        type="button"
                        onClick={() => setManualMessageEdited(false)}
                        className="text-[11px] font-medium text-brand hover:underline"
                      >
                        Voltar ao template
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(messageText);
                        setCopiedMsg(true);
                        setTimeout(() => setCopiedMsg(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-3 hover:text-ink"
                    >
                      {copiedMsg ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}
                      {copiedMsg ? "Copiado" : "Copiar texto"}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    setManualMessageEdited(true);
                  }}
                  className="field-input font-mono text-xs leading-relaxed"
                />
                <p className="mt-1 text-[11px] text-ink-3">
                  Variáveis no template padrão: <code>{"{loja}"}</code>, <code>{"{codigo}"}</code>,{" "}
                  <code>{"{link}"}</code>, <code>{"{arroba}"}</code>.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                  Estilo da arte
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { id: "official", label: "Oficial loja" },
                      { id: "dark", label: "Dark Impacto" },
                      { id: "custom", label: "Minha imagem" },
                    ] as const
                  ).map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => onChangePattern({ ...pattern, style: op.id })}
                      className={`rounded-[9px] border px-2.5 py-2 font-semibold transition ${
                        pattern.style === op.id
                          ? "border-brand bg-brand-soft text-brand"
                          : "border-line bg-surface text-ink-2 hover:bg-canvas"
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              {pattern.style === "custom" && (
                <div className="rounded-[10px] border border-dashed border-line-strong bg-canvas p-3 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBackgroundUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <ImagePlus className="size-3.5" />
                    <span>
                      {pattern.backgroundDataUrl
                        ? "Trocar imagem de fundo"
                        : "Subir minha arte base (PNG/JPG)"}
                    </span>
                  </button>
                  <p className="mt-1 text-[11px] text-ink-3">
                    O sistema encaixa o código do cupom por cima da sua imagem.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">
                    Faixa / Título
                  </label>
                  <input
                    value={pattern.title}
                    onChange={(e) => onChangePattern({ ...pattern, title: e.target.value })}
                    placeholder="CUPOM NOVO"
                    className="field-input !min-h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">Subtítulo</label>
                  <input
                    value={pattern.subtitle}
                    onChange={(e) => onChangePattern({ ...pattern, subtitle: e.target.value })}
                    placeholder="Aplique no carrinho"
                    className="field-input !min-h-10 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Chamada inferior na arte
                </label>
                <input
                  value={pattern.cta}
                  onChange={(e) => onChangePattern({ ...pattern, cta: e.target.value })}
                  placeholder="Teste agora no link da mensagem"
                  className="field-input !min-h-10 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Template padrão de texto (para todos os cupons)
                </label>
                <textarea
                  rows={4}
                  value={pattern.messageTemplate}
                  onChange={(e) => {
                    onChangePattern({ ...pattern, messageTemplate: e.target.value });
                    setManualMessageEdited(false);
                  }}
                  className="field-input font-mono text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-ink-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pattern.showStoreLogo}
                    onChange={(e) =>
                      onChangePattern({ ...pattern, showStoreLogo: e.target.checked })
                    }
                    className="accent-brand"
                  />
                  <span>Mostrar logo da loja</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pattern.showHandle}
                    onChange={(e) => onChangePattern({ ...pattern, showHandle: e.target.checked })}
                    className="accent-brand"
                  />
                  <span>Mostrar logo do projeto + {handle}</span>
                </label>
              </div>
              <p className="text-[11px] text-ink-3">
                A logo e o @ do rodapé vêm da identidade da operação — personalize em{" "}
                <Link to="/admin/brands" className="font-semibold text-brand underline">
                  Contas de Afiliado
                </Link>
                .
              </p>
            </div>
          )}

          {/* Save / Restore pattern */}
          <div className="flex items-center justify-between gap-2 rounded-[10px] border border-line bg-canvas/60 px-3 py-2">
            <button
              type="button"
              disabled={savingPattern}
              onClick={() => void handleSavePattern()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline disabled:opacity-50"
            >
              <Save className="size-3.5" />
              <span>{savingPattern ? "Salvando..." : "Salvar como meu padrão"}</span>
            </button>
            <button
              type="button"
              onClick={handleRestorePattern}
              className="text-[11px] font-medium text-ink-3 hover:text-ink"
            >
              Restaurar padrão
            </button>
          </div>

          {patternSavedMsg && <p className="text-xs font-medium text-ok">{patternSavedMsg}</p>}

          {/* Channel picker */}
          <div>
            <p className="mb-2 text-xs font-semibold text-ink-2">
              Canais do Telegram & Webhooks ({selectedChannels.length} selecionados):
            </p>
            {eligibleChannels.length === 0 ? (
              <p className="rounded-[10px] border border-line bg-canvas p-3 text-xs text-ink-3">
                Conecte seu bot/grupo do Telegram em{" "}
                <Link to="/admin/connections" className="font-semibold text-brand underline">
                  Conexões
                </Link>{" "}
                para disparar direto, ou baixe a arte abaixo.
              </p>
            ) : (
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-[10px] border border-line p-2">
                {eligibleChannels.map((ch) => {
                  const checked = selectedChannels.includes(ch._id);
                  return (
                    <label
                      key={ch._id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-xs hover:bg-canvas"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedChannels((prev) =>
                              prev.includes(ch._id)
                                ? prev.filter((x) => x !== ch._id)
                                : [...prev, ch._id]
                            )
                          }
                          className="accent-brand"
                        />
                        <span className="truncate font-medium text-ink">{ch.name}</span>
                      </div>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          ch.active ? "bg-ok-soft text-ok" : "bg-subtle text-ink-3"
                        }`}
                      >
                        {ch.active ? ch.mode : "pausado"}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {dispatchError && (
            <p role="alert" className="text-xs font-medium text-err">
              {dispatchError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-4 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <Download className="size-4" />
              <span>Baixar PNG</span>
            </button>
            <button
              type="button"
              disabled={!canDispatchToBackend || dispatching || selectedChannels.length === 0}
              onClick={() => void handleSend()}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-action px-4 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-45"
            >
              <Send className="size-4" />
              <span>{dispatching ? "Enviando..." : "Enviar nos canais"}</span>
            </button>
          </div>
        </div>
      )}
    </Drawer>
  );
}
