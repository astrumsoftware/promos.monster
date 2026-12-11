import {
  NICHES,
  OFFICIAL_STORES,
  STORE_NAMES,
  formatBRL,
  offerDiscount,
  scoreOffer,
  type DetectedStore,
} from "@rastreia.promo/core";
import { Check, Send, Share2, ShieldCheck } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { Switch } from "~/components/ui/switch";

export interface TelegramRulesState {
  autoSend: boolean;
  autoApprove: boolean;
  requireAffiliateTag: boolean;
  minDiscountPct: number;
  niches: string[];
  stores: string[];
  minPrice: number;
  maxPrice: number;
  dailyLimit: number;
  intervalMinutes: number;
  intervalSeconds: number;
  scheduleStart: string;
  scheduleEnd: string;
  noRepeatDays: number;
}

export const DEFAULT_TELEGRAM_RULES: TelegramRulesState = {
  autoSend: false,
  autoApprove: false,
  requireAffiliateTag: true,
  minDiscountPct: 0,
  niches: [],
  stores: [],
  minPrice: 0,
  maxPrice: 0,
  dailyLimit: 80,
  intervalMinutes: 5,
  intervalSeconds: 45,
  scheduleStart: "08:00",
  scheduleEnd: "23:00",
  noRepeatDays: 1,
};

export type SocialLevel = "all" | "good" | "hot" | "custom";

export interface SocialRulesState {
  level: SocialLevel;
  minScore: number;
  niches: string[];
  stores: string[];
  minDiscount: number;
  minPrice: number;
  maxPrice: number;
  dailyLimit: number;
  intervalMinutes: number;
  scheduleStart: string;
  scheduleEnd: string;
  noRepeatDays: number;
  autoSend: boolean;
}

export const DEFAULT_SOCIAL_RULES_STATE: SocialRulesState = {
  level: "good",
  minScore: 60,
  niches: [],
  stores: [],
  minDiscount: 0,
  minPrice: 0,
  maxPrice: 0,
  dailyLimit: 8,
  intervalMinutes: 30,
  scheduleStart: "09:00",
  scheduleEnd: "22:00",
  noRepeatDays: 7,
  autoSend: false,
};

const LEVELS: Array<{ id: SocialLevel; name: string; score: number | null; text: string }> = [
  { id: "all", name: "Tudo", score: 0, text: "Volume alto. Passa quase tudo." },
  { id: "good", name: "Boas", score: 60, text: "Nota 60 ou mais. Bom equilíbrio." },
  { id: "hot", name: "Só as bombas", score: 80, text: "Nota 80 ou mais. Poucas e fortes." },
  { id: "custom", name: "Do meu jeito", score: null, text: "Você escolhe a nota mínima." },
];

function RuleSection({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <section className="p-5 sm:p-6">
      <h3 className="text-[15px] font-bold text-ink">{title}</h3>
      {text && <p className="mt-0.5 text-xs text-ink-3">{text}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MultiChips({
  options,
  value,
  onChange,
  label,
  accentClass = "border-brand bg-brand-soft text-brand",
}: {
  options: Array<{ id: string; name: string }>;
  value: string[];
  onChange: (v: string[]) => void;
  label: string;
  accentClass?: string;
}) {
  const allSelected = value.length === 0;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      <button
        type="button"
        aria-pressed={allSelected}
        onClick={() => onChange([])}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
          allSelected
            ? "border-ink bg-ink text-canvas"
            : "border-line-strong text-ink-2 hover:bg-subtle"
        }`}
      >
        {allSelected && <Check className="h-3.5 w-3.5" />} Todos
      </button>
      {options.map((o) => {
        const active = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() =>
              onChange(active ? value.filter((x) => x !== o.id) : [...value, o.id])
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
              active
                ? accentClass
                : "border-line-strong text-ink-2 hover:bg-subtle"
            }`}
          >
            {active && <Check className="h-3.5 w-3.5" />}
            {o.name}
          </button>
        );
      })}
    </div>
  );
}

function NumberInputField({
  label,
  value,
  onChange,
  suffix,
  prefix,
  help,
  max,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  prefix?: string;
  help?: string;
  max?: number;
  min?: number;
}) {
  return (
    <label className="block">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      <span className="mt-1.5 flex h-10 items-center rounded-[12px] border border-line-strong bg-surface px-3 focus-within:border-brand">
        {prefix && <span className="mr-1.5 text-sm text-ink-3">{prefix}</span>}
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value || ""}
          placeholder="0"
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange(Number.isFinite(parsed) ? Math.max(min, parsed) : min);
          }}
          className="num w-full min-w-0 bg-transparent text-sm text-ink outline-none"
        />
        {suffix && <span className="ml-1.5 shrink-0 text-xs text-ink-3">{suffix}</span>}
      </span>
      {help && <span className="mt-1 block text-[11px] text-ink-3">{help}</span>}
    </label>
  );
}

export function TelegramRulesPanel({
  rules,
  onChange,
  onSave,
  saving,
  telegramChannelsCount,
}: {
  rules: TelegramRulesState;
  onChange: (next: TelegramRulesState) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  telegramChannelsCount: number;
}) {
  const update = <K extends keyof TelegramRulesState>(k: K, v: TelegramRulesState[K]) =>
    onChange({ ...rules, [k]: v });

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-subtle/35 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px]"
            style={{ backgroundColor: "var(--sec-sources-bg)", color: "var(--sec-sources-fg)" }}
          >
            <Send className="h-5 w-5" />
          </span>
          <div>
            <h2 className="display text-base font-extrabold text-ink">
              Regras dos Grupos &amp; Canais do Telegram
            </h2>
            <p className="text-xs text-ink-3">
              Independente das Redes (Buffer). Controla aprovação automática, proteção de tag e
              ritmo dos {telegramChannelsCount} canal(is) Telegram.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave()}
          className="btn-primary !min-h-[38px] text-xs"
        >
          {saving ? "Salvando..." : "Salvar regras Telegram"}
        </button>
      </div>

      <div className="divide-y divide-line">
        <RuleSection
          title="Modo Automático do Telegram"
          text="Defina quando novas ofertas coletadas podem ser aprovadas e enviadas automaticamente aos grupos/canais do Telegram."
        >
          <div className="mb-3 flex items-center justify-between gap-3 rounded-[14px] border border-line bg-subtle/40 p-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Envio automático nos grupos/canais Telegram</p>
              <p className="mt-0.5 text-xs text-ink-3">
                Liga o envio automático no ritmo configurado abaixo para todos os canais Telegram.
              </p>
            </div>
            <Switch
              checked={rules.autoSend}
              aria-label="Envio automático Telegram"
              onCheckedChange={(checked) => update("autoSend", checked)}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-canvas/60 p-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Aprovação automática</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  Aprova ofertas novas que cumprirem os critérios ao lado.
                </p>
              </div>
              <Switch
                checked={rules.autoApprove}
                aria-label="Aprovação automática no Telegram"
                onCheckedChange={(checked) => update("autoApprove", checked)}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-canvas/60 p-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Exigir tag/link próprio</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  Só aprova e envia se o link tiver a sua tag de afiliado.
                </p>
              </div>
              <Switch
                checked={rules.requireAffiliateTag}
                aria-label="Exigir tag ou link próprio de afiliado"
                onCheckedChange={(checked) => update("requireAffiliateTag", checked)}
              />
            </div>

            <div className="rounded-[14px] border border-line bg-canvas/60 p-4">
              <NumberInputField
                label="Desconto mínimo (%OFF)"
                value={rules.minDiscountPct}
                onChange={(v) => update("minDiscountPct", v)}
                suffix="% OFF"
                max={95}
                help="0 = aprova sem exigir desconto mínimo"
              />
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 rounded-[12px] border border-line bg-subtle/40 px-3.5 py-2.5 text-xs text-ink-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-ok" />
            <span>
              {rules.autoApprove
                ? `Modo automático ativo: novas ofertas${
                    rules.requireAffiliateTag ? " com sua tag de afiliado" : ""
                  }${
                    rules.minDiscountPct > 0 ? ` e mínimo de ${rules.minDiscountPct}% OFF` : ""
                  } entram direto na fila aprovada para disparo no Telegram.`
                : "Aprovação manual ativa: novas ofertas aguardam sua revisão ou envio manual na Esteira."}
            </span>
          </div>
        </RuleSection>

        <RuleSection
          title="Ritmo & Janela dos Grupos Telegram"
          text="Limites exclusivos dos grupos e canais do Telegram."
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <NumberInputField
              label="Limite diário"
              value={rules.dailyLimit}
              onChange={(v) => update("dailyLimit", v)}
              suffix="envios/dia"
              help="0 = usa limite global"
            />
            <NumberInputField
              label="Intervalo entre ciclos"
              value={rules.intervalMinutes}
              onChange={(v) => update("intervalMinutes", Math.max(1, v))}
              suffix="min"
              min={1}
            />
            <NumberInputField
              label="Intervalo entre posts"
              value={rules.intervalSeconds}
              onChange={(v) => update("intervalSeconds", v)}
              suffix="seg"
              min={0}
            />
            <label className="block">
              <span className="text-[13px] font-semibold text-ink">Começa às</span>
              <input
                type="time"
                value={rules.scheduleStart}
                onChange={(e) => update("scheduleStart", e.target.value)}
                className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-ink">Para às</span>
              <input
                type="time"
                value={rules.scheduleEnd}
                onChange={(e) => update("scheduleEnd", e.target.value)}
                className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              />
            </label>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <NumberInputField
              label="Preço mínimo"
              value={rules.minPrice}
              onChange={(v) => update("minPrice", v)}
              prefix="R$"
            />
            <NumberInputField
              label="Preço máximo"
              value={rules.maxPrice}
              onChange={(v) => update("maxPrice", v)}
              prefix="R$"
            />
            <NumberInputField
              label="Não repetir produto"
              value={rules.noRepeatDays}
              onChange={(v) => update("noRepeatDays", v)}
              suffix="dias"
              max={60}
            />
          </div>
        </RuleSection>

        <RuleSection title="Nichos permitidos no Telegram" text="Nada marcado = todos os nichos.">
          <MultiChips
            label="Nichos do Telegram"
            options={NICHES.map((n) => ({ id: n.id, name: n.name }))}
            value={rules.niches}
            onChange={(v) => update("niches", v)}
            accentClass="border-[#1d4ed8] bg-[#dbeafe] text-[#1d4ed8] dark:bg-sky-950/60 dark:text-sky-300"
          />
        </RuleSection>

        <RuleSection title="Lojas aceitas no Telegram" text="Nada marcado = todas as lojas oficiais.">
          <MultiChips
            label="Lojas do Telegram"
            options={OFFICIAL_STORES.map((s) => ({ id: s, name: STORE_NAMES[s] }))}
            value={rules.stores}
            onChange={(v) => update("stores", v)}
            accentClass="border-[#1d4ed8] bg-[#dbeafe] text-[#1d4ed8] dark:bg-sky-950/60 dark:text-sky-300"
          />
        </RuleSection>
      </div>
    </div>
  );
}

export interface PreviewOfferCandidate {
  _id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  imageUrl: string;
  niches: string[];
  createdAt: number;
}

export function SocialRulesPanel({
  rules,
  onChange,
  onSave,
  saving,
  bufferChannelsCount,
  sampleOffers,
}: {
  rules: SocialRulesState;
  onChange: (next: SocialRulesState) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  bufferChannelsCount: number;
  sampleOffers: PreviewOfferCandidate[];
}) {
  const update = <K extends keyof SocialRulesState>(k: K, v: SocialRulesState[K]) =>
    onChange({ ...rules, [k]: v });

  const minScore =
    rules.level === "custom"
      ? rules.minScore
      : LEVELS.find((l) => l.id === rules.level)?.score ?? 0;

  const preview = useMemo(() => {
    const threeDaysAgo = Date.now() - 3 * 86_400_000;
    const recent = sampleOffers.filter((o) => o.createdAt >= threeDaysAgo);
    const pool = recent.length > 0 ? recent : sampleOffers;

    const buckets = Array.from({ length: 10 }, () => 0);
    const reasonCounts = new Map<string, number>();
    const passing: Array<{
      id: string;
      title: string;
      store: string;
      price: number;
      imageUrl: string;
      score: number;
      discount: number;
    }> = [];

    for (const o of pool) {
      const disc = offerDiscount({
        price: o.price,
        oldPrice: o.oldPrice ?? null,
        discountPct: o.discountPct ?? null,
      });
      const { score } = scoreOffer({
        title: o.title,
        store: o.store,
        price: o.price,
        oldPrice: o.oldPrice ?? null,
        discountPct: o.discountPct ?? null,
        coupon: o.coupon,
        imageUrl: o.imageUrl,
      });
      const bucketIdx = Math.min(9, Math.floor(score / 10));
      buckets[bucketIdx] = (buckets[bucketIdx] ?? 0) + 1;

      let blockReason = "";
      if (rules.stores.length > 0 && !rules.stores.includes(o.store)) {
        blockReason = `${STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store} desmarcada`;
      } else if (rules.niches.length > 0 && !o.niches.some((n) => rules.niches.includes(n))) {
        blockReason = "Fora dos nichos escolhidos";
      } else if (rules.minDiscount > 0 && disc < rules.minDiscount) {
        blockReason = `Desconto abaixo de ${rules.minDiscount}%`;
      } else if (rules.minPrice > 0 && o.price < rules.minPrice) {
        blockReason = `Abaixo de ${formatBRL(rules.minPrice)}`;
      } else if (rules.maxPrice > 0 && o.price > rules.maxPrice) {
        blockReason = `Acima de ${formatBRL(rules.maxPrice)}`;
      } else if (score < minScore) {
        blockReason = `Nota abaixo de ${minScore}`;
      }

      if (blockReason) {
        reasonCounts.set(blockReason, (reasonCounts.get(blockReason) || 0) + 1);
      } else {
        passing.push({
          id: o._id,
          title: o.title,
          store: o.store,
          price: o.price,
          imageUrl: o.imageUrl,
          score,
          discount: disc,
        });
      }
    }

    passing.sort((a, b) => b.score - a.score || b.discount - a.discount);
    const reasons = Array.from(reasonCounts.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    const daysSpan = recent.length > 0 ? 3 : 1;
    const perDay = Math.round(passing.length / daysSpan);

    return {
      analyzed: pool.length,
      wouldPass: passing.length,
      perDay,
      reasons,
      best: passing.slice(0, 5),
      buckets,
    };
  }, [sampleOffers, rules, minScore]);

  const maxBucket = Math.max(1, ...preview.buckets);
  const effectiveDaily =
    rules.dailyLimit > 0 ? Math.min(rules.dailyLimit, preview.perDay) : preview.perDay;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="surface-card divide-y divide-line overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-subtle/35 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px]"
              style={{ backgroundColor: "var(--sec-social-bg)", color: "var(--sec-social-fg)" }}
            >
              <Share2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="display text-base font-extrabold text-ink">
                Regras das Redes Sociais (Buffer)
              </h2>
              <p className="text-xs text-ink-3">
                Vale para Instagram, X, Threads, Bluesky, Facebook e LinkedIn. Os grupos do Telegram
                seguem o painel próprio deles.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSave()}
            className="btn-primary !min-h-[38px] text-xs"
          >
            {saving ? "Salvando..." : "Salvar regras das redes"}
          </button>
        </div>

        <RuleSection
          title="Nível de seleção"
          text="Cada oferta ganha uma nota de 0 a 100: desconto (até 50), preço antigo confirmado, cupom, foto, loja e título."
        >
          <div
            role="radiogroup"
            aria-label="Nível de seleção das redes"
            className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
          >
            {LEVELS.map((l) => {
              const active = rules.level === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onChange({
                      ...rules,
                      level: l.id,
                      minScore: l.score ?? rules.minScore,
                    })
                  }
                  className={`flex flex-col items-start rounded-[14px] p-3.5 text-left transition ${
                    active ? "bg-ink text-canvas" : "bg-subtle text-ink hover:bg-subtle/75"
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-bold">{l.name}</span>
                    {l.score !== null && (
                      <span className={`num text-xs ${active ? "opacity-75" : "text-ink-3"}`}>
                        {l.score ? `${l.score}+` : "0+"}
                      </span>
                    )}
                  </span>
                  <span className={`mt-1 text-xs leading-snug ${active ? "opacity-80" : "text-ink-3"}`}>
                    {l.text}
                  </span>
                </button>
              );
            })}
          </div>
          {rules.level === "custom" && (
            <label className="mt-4 block">
              <span className="flex justify-between text-[13px] font-semibold text-ink">
                Nota mínima <span className="num">{rules.minScore}</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={rules.minScore}
                onChange={(e) => update("minScore", Number(e.target.value))}
                className="mt-2 w-full accent-brand"
              />
            </label>
          )}
        </RuleSection>

        <RuleSection title="Nichos" text="Nada marcado: todos os nichos.">
          <MultiChips
            label="Nichos das redes"
            options={NICHES.map((n) => ({ id: n.id, name: n.name }))}
            value={rules.niches}
            onChange={(v) => update("niches", v)}
            accentClass="border-[var(--sec-social-fg)] bg-[var(--sec-social-bg)] text-[var(--sec-social-fg)]"
          />
        </RuleSection>

        <RuleSection title="Lojas">
          <MultiChips
            label="Lojas das redes"
            options={OFFICIAL_STORES.map((s) => ({ id: s, name: STORE_NAMES[s] }))}
            value={rules.stores}
            onChange={(v) => update("stores", v)}
            accentClass="border-[var(--sec-social-fg)] bg-[var(--sec-social-bg)] text-[var(--sec-social-fg)]"
          />
        </RuleSection>

        <RuleSection title="Preço e desconto" text="Deixe 0 para não limitar.">
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberInputField
              label="Desconto mínimo"
              value={rules.minDiscount}
              onChange={(v) => update("minDiscount", v)}
              suffix="%"
              max={95}
            />
            <NumberInputField
              label="Preço mínimo"
              value={rules.minPrice}
              onChange={(v) => update("minPrice", v)}
              prefix="R$"
            />
            <NumberInputField
              label="Preço máximo"
              value={rules.maxPrice}
              onChange={(v) => update("maxPrice", v)}
              prefix="R$"
            />
          </div>
        </RuleSection>

        <RuleSection
          title="Ritmo de cada canal Buffer"
          text="Rede social pune excesso. O sistema escolhe as melhores notas da fila, não as mais novas."
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <NumberInputField
              label="Posts por dia"
              value={rules.dailyLimit}
              onChange={(v) => update("dailyLimit", v)}
              suffix="por canal"
              help="0 = sem limite"
              max={100}
            />
            <label className="block">
              <span className="text-[13px] font-semibold text-ink">Começa às</span>
              <input
                type="time"
                value={rules.scheduleStart}
                onChange={(e) => update("scheduleStart", e.target.value)}
                className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-ink">Para às</span>
              <input
                type="time"
                value={rules.scheduleEnd}
                onChange={(e) => update("scheduleEnd", e.target.value)}
                className="field-input mt-1.5 !min-h-[40px] !py-1.5 text-sm"
              />
            </label>
            <NumberInputField
              label="Não repetir produto"
              value={rules.noRepeatDays}
              onChange={(v) => update("noRepeatDays", v)}
              suffix="dias"
              help="No mesmo canal"
              max={60}
            />
          </div>
        </RuleSection>
      </div>

      {/* PRÉVIA AO VIVO */}
      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start" aria-live="polite">
        <div className="surface-card p-5">
          <h3 className="text-[15px] font-bold text-ink">Com essas regras</h3>
          <p className="mt-0.5 text-xs text-ink-3">
            Simulação nas {preview.analyzed} ofertas recentes
          </p>
          <div className="mt-4 flex items-end gap-3">
            <span className="display num text-[42px] font-bold leading-none text-ink">
              {preview.wouldPass}
            </span>
            <span className="pb-1 text-sm text-ink-2">
              {preview.wouldPass === 1 ? "passaria" : "passariam"}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-2">
            {preview.perDay === 0
              ? "Nenhuma por dia. Afrouxe alguma regra."
              : `Cerca de ${preview.perDay} por dia. Cada canal posta até ${effectiveDaily} por dia${
                  rules.dailyLimit > 0 && preview.perDay > rules.dailyLimit
                    ? ", priorizando as de nota mais alta"
                    : ""
                }.`}
          </p>

          <div className="mt-5" aria-label="Distribuição de notas das ofertas">
            <div className="flex h-20 items-end gap-1">
              {preview.buckets.map((n, i) => (
                <span
                  key={i}
                  title={`Nota ${i * 10}–${i === 9 ? 100 : i * 10 + 9}: ${n} oferta(s)`}
                  className="flex-1 rounded-t-[4px] transition-all"
                  style={{
                    height: `${Math.max(n ? 8 : 3, (n / maxBucket) * 100)}%`,
                    background:
                      i * 10 + 9 >= minScore ? "var(--sec-social-fg)" : "var(--line-strong)",
                    opacity: i * 10 + 9 >= minScore ? 1 : 0.65,
                  }}
                />
              ))}
            </div>
            <div className="num mt-1.5 flex justify-between text-[10px] text-ink-3">
              <span>0</span>
              <span>nota</span>
              <span>100</span>
            </div>
          </div>

          {preview.reasons.length > 0 && (
            <div className="mt-5">
              <h4 className="text-xs font-semibold text-ink-2">O que mais barra</h4>
              <ul className="mt-2 space-y-1.5 text-xs">
                {preview.reasons.map((r) => (
                  <li key={r.reason} className="flex justify-between gap-3">
                    <span className="truncate text-ink-2">{r.reason}</span>
                    <span className="num shrink-0 text-ink-3">{r.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {preview.best.length > 0 && (
          <div className="surface-card overflow-hidden">
            <h4 className="px-5 pt-4 text-xs font-semibold text-ink-2">
              As primeiras que sairiam
            </h4>
            <ul className="mt-2 divide-y divide-line">
              {preview.best.map((o) => (
                <li key={o.id} className="flex items-center gap-3 px-5 py-2.5">
                  {o.imageUrl ? (
                    <img
                      src={o.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-[8px] bg-white object-contain p-0.5 ring-1 ring-line"
                    />
                  ) : (
                    <span className="h-10 w-10 shrink-0 rounded-[8px] bg-subtle" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink">{o.title}</span>
                    <span className="num text-[11px] text-ink-3">
                      {o.price > 0 ? formatBRL(o.price) : "Ver loja"}
                      {o.discount ? ` · -${o.discount}%` : ""}
                    </span>
                  </span>
                  <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--sec-social-bg)] text-xs font-bold text-[var(--sec-social-fg)]">
                    {o.score}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {bufferChannelsCount === 0 && (
          <p className="text-xs leading-relaxed text-ink-3">
            Nenhum canal Buffer ligado ainda. As regras passam a valer assim que ligar um canal em{" "}
            <Link to="/admin/social" className="font-semibold text-ink underline">
              Outras Redes
            </Link>
            .
          </p>
        )}
      </aside>
    </div>
  );
}
