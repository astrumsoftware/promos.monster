import { api } from "@promos.monster/backend/api";
import { formatBRL } from "@promos.monster/core";
import { useAction } from "convex/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImagePlus,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";

export type StoryLayout = "card" | "vitrine" | "tag";
export type LogoPosition = "left" | "center" | "right";

export interface StoryTemplateState {
  layout: StoryLayout;
  theme: "light" | "dark";
  color: string;
  logo: string;
  logoPosition: LogoPosition;
  logoHeight: number;
  handle: string;
  cta: string;
  subCta: string;
}

export interface StorySampleOffer {
  _id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  imageUrl: string;
}

const COLORS = [
  "#b45309",
  "#e11d48",
  "#db2777",
  "#7c3aed",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#0f0f0f",
];

function LayoutThumbnail({
  layout,
  color,
  dark,
}: {
  layout: StoryLayout;
  color: string;
  dark: boolean;
}) {
  const bg = dark ? "#141210" : "#f7f5f0";
  const fg = dark ? "#f5f1ea" : "#181614";
  const line = (w: string, c = fg, h = 3) => (
    <span className="block rounded-full" style={{ width: w, height: h, background: c, opacity: 0.85 }} />
  );
  if (layout === "vitrine") {
    return (
      <span className="flex h-full w-full flex-col bg-white">
        <span className="flex flex-1 items-center justify-center">
          <span className="h-9 w-9 rounded-[6px] bg-[#d9d4cc]" />
        </span>
        <span
          className="flex flex-col gap-1 rounded-t-[8px] px-2 pb-2 pt-2"
          style={{ background: dark ? "#141210" : color }}
        >
          {line("70%", "#ffffff", 2)}
          {line("55%", dark ? color : "#ffffff", 5)}
          <span className="mt-0.5 block h-2.5 rounded-full bg-white" />
        </span>
      </span>
    );
  }
  if (layout === "tag") {
    return (
      <span className="flex h-full w-full flex-col items-center gap-1.5 px-2 py-3" style={{ background: bg }}>
        <span
          className="h-10 w-10 rounded-full bg-white"
          style={{ border: `2px solid ${color}` }}
        />
        {line("70%", fg, 2)}
        <span
          className="my-auto block h-4 w-[70%] -rotate-6 rounded-[3px]"
          style={{ background: color }}
        />
        {line("60%", fg, 3)}
      </span>
    );
  }
  return (
    <span className="flex h-full w-full flex-col gap-1 px-2 py-3" style={{ background: bg }}>
      <span className="flex flex-1 items-center justify-center rounded-[5px] bg-white">
        <span className="h-7 w-7 rounded-[4px] bg-[#d9d4cc]" />
      </span>
      {line("80%", fg, 2)}
      {line("55%", color, 5)}
      <span
        className="block h-3 rounded-[3px]"
        style={{ background: dark ? color : "#1c1917" }}
      />
    </span>
  );
}

const DEFAULT_FALLBACK_OFFER: StorySampleOffer = {
  _id: "sample",
  title: "Fone Bluetooth JBL Tune 520BT com Microfone e Bateria 57h",
  store: "amazon",
  price: 179.9,
  oldPrice: 299.9,
  discountPct: 40,
  coupon: "JBL10",
  imageUrl: "",
};

export function StoryArtEditor({
  template,
  savedTemplate,
  onChange,
  onSave,
  saving,
  sampleOffers,
  instagramName,
  onError,
}: {
  template: StoryTemplateState;
  savedTemplate: StoryTemplateState;
  onChange: (next: StoryTemplateState) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  sampleOffers: StorySampleOffer[];
  instagramName?: string;
  onError: (msg: string) => void;
}) {
  const previewStoryArt = useAction(api.dispatcher.previewStoryArt);
  const [index, setIndex] = useState(0);
  const [previewUri, setPreviewUri] = useState("");
  const [generating, setGenerating] = useState(false);
  const [showBars, setShowBars] = useState(true);

  const list = sampleOffers.length > 0 ? sampleOffers : [DEFAULT_FALLBACK_OFFER];
  const sample = list[Math.min(index, list.length - 1)] ?? DEFAULT_FALLBACK_OFFER;
  const unchanged = JSON.stringify(template) === JSON.stringify(savedTemplate);
  const profileLabel = (template.handle || instagramName || "seuperfil").replace(/^@/, "");

  function update<K extends keyof StoryTemplateState>(k: K, v: StoryTemplateState[K]) {
    onChange({ ...template, [k]: v });
  }

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      setGenerating(true);
      try {
        const res = await previewStoryArt({
          title: sample.title,
          store: sample.store,
          price: sample.price > 0 ? sample.price : 149.9,
          oldPrice: sample.oldPrice,
          discountPct: sample.discountPct,
          coupon: sample.coupon,
          imageUrl: sample.imageUrl || undefined,
          template,
        });
        if (!cancelled) setPreviewUri(res.dataUri);
      } catch (err) {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : "Erro ao gerar prévia do story.");
        }
      } finally {
        if (!cancelled) setGenerating(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [template, sample._id]);

  function handleLogoUpload(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
      onError("Use um logo em PNG, JPG, WebP ou SVG.");
      return;
    }
    if (file.size > 512 * 1024) {
      onError("Logo grande demais (máximo 512 KB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => update("logo", String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  const labelClass = "text-[13px] font-semibold text-ink";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="surface-card divide-y divide-line">
        <div className="p-5">
          <h3 className={labelClass}>Modelo</h3>
          <div role="radiogroup" aria-label="Modelo da arte" className="mt-3 grid grid-cols-3 gap-3">
            {(
              [
                ["card", "Cartão", "Foto num cartão, preço e chamada embaixo"],
                ["vitrine", "Vitrine", "Foto grande e faixa colorida com o preço"],
                ["tag", "Etiqueta", "Preço numa etiqueta de loja inclinada"],
              ] as const
            ).map(([id, name, desc]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={template.layout === id}
                title={desc}
                onClick={() => update("layout", id)}
                className={`group flex flex-col items-center gap-2 rounded-[14px] p-2 text-left transition ${
                  template.layout === id ? "bg-subtle ring-2 ring-ink" : "hover:bg-subtle/70"
                }`}
              >
                <span className="block aspect-[9/16] w-full max-w-[96px] overflow-hidden rounded-[10px] ring-1 ring-line transition group-hover:-translate-y-0.5">
                  <LayoutThumbnail
                    layout={id}
                    color={template.color}
                    dark={template.theme === "dark"}
                  />
                </span>
                <span className="text-xs font-semibold text-ink">{name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr]">
          <div>
            <h3 className={labelClass}>Tema</h3>
            <div
              role="radiogroup"
              aria-label="Tema da arte"
              className="mt-2 inline-flex gap-1 rounded-[12px] bg-subtle p-1"
            >
              {(["light", "dark"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={template.theme === t}
                  onClick={() => update("theme", t)}
                  className={`inline-flex h-9 items-center gap-2 rounded-[9px] px-3 text-xs font-semibold transition ${
                    template.theme === t
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <span
                    className={`h-4 w-3 rounded-[3px] ring-1 ring-line-strong ${
                      t === "light" ? "bg-[#f7f5f0]" : "bg-[#141210]"
                    }`}
                  />
                  {t === "light" ? "Claro" : "Escuro"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className={labelClass}>Cor de destaque</h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  aria-pressed={template.color === c}
                  onClick={() => update("color", c)}
                  className={`h-8 w-8 rounded-full transition hover:scale-110 ${
                    template.color === c ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""
                  }`}
                  style={{ background: c }}
                />
              ))}
              <label
                className={`relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-line-strong ${
                  COLORS.includes(template.color)
                    ? ""
                    : "ring-2 ring-ink ring-offset-2 ring-offset-surface"
                }`}
                title="Outra cor"
                style={COLORS.includes(template.color) ? undefined : { background: template.color }}
              >
                <input
                  type="color"
                  value={template.color}
                  onChange={(e) => update("color", e.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  aria-label="Outra cor"
                />
                {COLORS.includes(template.color) && (
                  <span className="grid h-full w-full place-items-center text-sm text-ink-3">+</span>
                )}
              </label>
              <span className="num ml-1 font-mono text-xs text-ink-3">{template.color}</span>
            </div>
          </div>
        </div>

        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className={labelClass}>Logo</h3>
              <p id="logo-rule" className="text-xs text-ink-3">
                PNG, JPG, WebP ou SVG, até 512 KB
              </p>
            </div>
            <span className="flex gap-2">
              <label className="btn-secondary !min-h-[36px] cursor-pointer !px-3 text-xs">
                <ImagePlus className="h-3.5 w-3.5" /> {template.logo ? "Trocar" : "Enviar logo"}
                <input
                  type="file"
                  aria-describedby="logo-rule"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                />
              </label>
              {template.logo && (
                <button
                  type="button"
                  className="btn-secondary !min-h-[36px] !px-3 text-xs"
                  onClick={() => update("logo", "")}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Tirar
                </button>
              )}
            </span>
          </div>

          {template.logo && (
            <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr_1fr] sm:items-center">
              <span className="grid h-16 w-24 place-items-center rounded-[10px] bg-subtle p-2">
                <img
                  src={template.logo}
                  alt="Seu logo"
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <div
                role="radiogroup"
                aria-label="Posição do logo"
                className="inline-flex gap-1 rounded-[12px] bg-subtle p-1"
              >
                {(
                  [
                    ["left", AlignLeft, "Esquerda"],
                    ["center", AlignCenter, "Centro"],
                    ["right", AlignRight, "Direita"],
                  ] as const
                ).map(([pos, Icon, name]) => (
                  <button
                    key={pos}
                    type="button"
                    role="radio"
                    aria-checked={template.logoPosition === pos}
                    aria-label={name}
                    title={name}
                    onClick={() => update("logoPosition", pos)}
                    className={`grid h-9 flex-1 place-items-center rounded-[9px] transition ${
                      template.logoPosition === pos
                        ? "bg-surface text-ink shadow-xs"
                        : "text-ink-3 hover:text-ink"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
              <label className="block">
                <span className="flex justify-between text-xs font-semibold text-ink-2">
                  Tamanho <span className="num font-normal text-ink-3">{template.logoHeight}px</span>
                </span>
                <input
                  type="range"
                  min={50}
                  max={200}
                  step={5}
                  value={template.logoHeight}
                  onChange={(e) => update("logoHeight", Number(e.target.value))}
                  className="mt-2 w-full accent-brand"
                />
              </label>
            </div>
          )}
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <label className="block">
            <span className={labelClass}>@ do perfil</span>
            <input
              value={template.handle}
              onChange={(e) => update("handle", e.target.value)}
              placeholder="@promosmonster"
              className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              maxLength={31}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Chamada</span>
            <input
              value={template.cta}
              onChange={(e) => update("cta", e.target.value)}
              className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              maxLength={28}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Linha de baixo</span>
            <input
              value={template.subCta}
              onChange={(e) => update("subCta", e.target.value)}
              className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              maxLength={40}
            />
          </label>
          <p className="text-xs leading-relaxed text-ink-3 sm:col-span-3">
            O Instagram não permite que APIs coloquem o adesivo de link no story. Por isso a arte
            chama para o seu grupo ou vitrine, e o link fica na bio.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <span className="text-xs text-ink-3">
            {unchanged ? "Os próximos stories saem assim." : "Mudanças ainda não salvas."}
          </span>
          <span className="flex gap-2">
            {!unchanged && (
              <button
                type="button"
                className="btn-secondary !min-h-[38px] text-xs"
                onClick={() => onChange(savedTemplate)}
              >
                Desfazer
              </button>
            )}
            <button
              type="button"
              className="btn-primary !min-h-[38px] text-xs"
              disabled={saving || unchanged}
              onClick={() => void onSave()}
            >
              {unchanged ? "Modelo salvo" : saving ? "Salvando..." : "Salvar modelo"}
            </button>
          </span>
        </div>
      </div>

      {/* MOLDURA IPHONE */}
      <div className="lg:sticky lg:top-6 lg:self-start">
        <div className="mx-auto w-full max-w-[300px]">
          <div className="relative aspect-[9/19.5] overflow-hidden rounded-[46px] bg-[#0f0f0f] p-[9px] shadow-[0_30px_60px_-24px_rgba(0,0,0,0.55)]">
            <div className="relative h-full w-full overflow-hidden rounded-[38px] bg-[#1c1917]">
              {previewUri ? (
                <img
                  src={previewUri}
                  alt="Prévia do story"
                  className={`absolute inset-x-0 top-1/2 w-full -translate-y-1/2 transition-opacity duration-300 ${
                    generating ? "opacity-70" : "opacity-100"
                  }`}
                />
              ) : (
                <span className="grid h-full place-items-center text-xs text-white/60">
                  Gerando prévia...
                </span>
              )}
              {showBars && previewUri && (
                <>
                  <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/45 to-transparent px-3.5 pb-8 pt-9">
                    <div className="flex gap-1">
                      <span className="h-[2px] flex-1 rounded-full bg-white" />
                      <span className="h-[2px] flex-1 rounded-full bg-white/40" />
                      <span className="h-[2px] flex-1 rounded-full bg-white/40" />
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 text-[11px] font-semibold text-white">
                      <span className="grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-white/20 text-[10px] ring-2 ring-[#d62976]">
                        {profileLabel.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="truncate">{profileLabel}</span>
                      <span className="font-normal text-white/70">agora</span>
                    </div>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 bg-gradient-to-t from-black/45 to-transparent px-3.5 pb-6 pt-10">
                    <span className="flex-1 rounded-full border border-white/70 px-3 py-2 text-[11px] text-white">
                      Enviar mensagem
                    </span>
                    <Heart className="h-5 w-5 text-white" />
                    <Send className="h-5 w-5 text-white" />
                  </div>
                </>
              )}
              <span className="absolute left-1/2 top-2.5 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-black" />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary !min-h-[36px] w-9 shrink-0 !px-0"
              disabled={index <= 0}
              onClick={() => setIndex((i) => i - 1)}
              aria-label="Oferta anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <span className="block truncate text-xs font-semibold text-ink">{sample.title}</span>
              <span className="num block text-[11px] text-ink-3">
                {`${formatBRL(sample.price)} · oferta ${index + 1} de ${list.length}`}
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary !min-h-[36px] w-9 shrink-0 !px-0"
              disabled={index >= list.length - 1}
              onClick={() => setIndex((i) => i + 1)}
              aria-label="Próxima oferta"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 text-xs text-ink-3">
            <input
              type="checkbox"
              checked={showBars}
              onChange={(e) => setShowBars(e.target.checked)}
              className="accent-brand"
            />
            Mostrar as barras do Instagram
          </label>
        </div>
      </div>
    </div>
  );
}
