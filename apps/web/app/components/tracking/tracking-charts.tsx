import { formatBRL } from "@rastreia.promo/core";
import { useState } from "react";

export interface DailySeriesPoint {
  day: string;
  posts: number;
  commission: number;
  sales: number;
  clicks: number;
}

export interface LiveClicksData {
  totalLastHour: number;
  slices12: number[];
  lastClickAt: number | null;
}

export interface HeatmapData {
  posts: number[][];
  sales: number[][];
  clicks: number[][];
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function formatRelativeTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  return new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string; count?: number }>;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-[12px] bg-subtle p-1"
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="radio"
          aria-checked={value === opt.id}
          onClick={() => onChange(opt.id)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-xs font-semibold transition ${
            value === opt.id
              ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
              : "text-ink-3 hover:text-ink"
          }`}
        >
          {opt.label}
          {opt.count !== undefined && <span className="num text-ink-3">{opt.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Cliques da última hora, em 12 fatias de 5 minutos. */
export function LiveClicksBar({ data }: { data: LiveClicksData }) {
  const max = Math.max(1, ...data.slices12);
  return (
    <section
      aria-label="Cliques ao vivo"
      className="surface-card flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5"
    >
      <span className="flex items-center gap-2.5">
        <span className="relative flex h-2.5 w-2.5" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--sec-tracking-fg)] opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--sec-tracking-fg)]" />
        </span>
        <span className="text-xs font-bold uppercase tracking-wide text-[var(--sec-tracking-fg)]">
          Ao vivo
        </span>
      </span>

      <p className="text-sm text-ink-2" aria-live="polite">
        <strong className="num text-lg text-ink">{data.totalLastHour}</strong>{" "}
        {data.totalLastHour === 1 ? "clique" : "cliques"} na última hora
      </p>

      <span className="flex h-7 items-end gap-[3px]" aria-hidden>
        {data.slices12.map((n, i) => (
          <span
            key={i}
            className="w-2 rounded-[2px] bg-[var(--sec-tracking-fg)] transition-all duration-500"
            style={{ height: `${n ? 20 + (n / max) * 80 : 8}%`, opacity: n ? 1 : 0.25 }}
          />
        ))}
      </span>

      <span className="ml-auto text-xs text-ink-3">
        {data.lastClickAt
          ? `Último clique ${formatRelativeTime(data.lastClickAt)}`
          : "Nenhum clique ainda"}
      </span>
    </section>
  );
}

/** Posts por dia (barras), cliques (tracejado) e comissão (linha). */
export function DailyPerformanceChart({ series }: { series: DailySeriesPoint[] }) {
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const W = 720;
  const H = 200;
  const top = 16;
  const base = H - 24;
  const len = Math.max(1, series.length);
  const maxPosts = Math.max(1, ...series.map((s) => s.posts));
  const maxCom = Math.max(1, ...series.map((s) => s.commission));
  const maxCli = Math.max(1, ...series.map((s) => s.clicks));
  const step = W / len;

  const hasCommission = series.some((s) => s.commission > 0);
  const hasClicks = series.some((s) => s.clicks > 0);

  const commPoints = series.map(
    (s, i) => [i * step + step / 2, base - (s.commission / maxCom) * (base - top)] as const
  );
  const clickPoints = series.map(
    (s, i) => [i * step + step / 2, base - (s.clicks / maxCli) * (base - top)] as const
  );

  const current = focusIdx !== null ? series[focusIdx] : null;
  const formatDay = (d: string) => (d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d);

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-3">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-line-strong" /> Posts
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-[3px] w-4 rounded-full bg-[var(--sec-tracking-fg)]" /> Comissão
        </span>
        {hasClicks && (
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-2 border-dashed border-ink-2" /> Cliques
          </span>
        )}
        <span className="num ml-auto text-ink-2">
          {current
            ? `${formatDay(current.day)} · ${current.posts} post(s) · ${current.clicks} clique(s) · ${current.sales} venda(s) · ${formatBRL(current.commission)}`
            : "Passe o mouse num dia"}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[200px] w-full"
        preserveAspectRatio="none"
        onMouseLeave={() => setFocusIdx(null)}
        role="img"
        aria-label="Posts e comissão por dia"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={base - f * (base - top)}
            y2={base - f * (base - top)}
            stroke="var(--line)"
            strokeWidth={1}
          />
        ))}

        {series.map((s, i) => {
          const h = (s.posts / maxPosts) * (base - top) * 0.92;
          return (
            <g key={s.day} onMouseEnter={() => setFocusIdx(i)}>
              <rect x={i * step} y={top} width={step} height={base - top} fill="transparent" />
              <rect
                x={i * step + step * 0.18}
                y={base - h}
                width={step * 0.64}
                height={Math.max(h, s.posts ? 2 : 0)}
                rx={Math.min(4, step * 0.2)}
                fill={focusIdx === i ? "var(--ink-3)" : "var(--line-strong)"}
              />
            </g>
          );
        })}

        {hasClicks && (
          <polyline
            points={clickPoints.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="var(--ink-2)"
            strokeWidth={1.75}
            strokeDasharray="5 4"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {hasCommission && (
          <>
            <polyline
              points={commPoints.map(([x, y]) => `${x},${y}`).join(" ")}
              fill="none"
              stroke="var(--sec-tracking-fg)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {commPoints.map(([x, y], i) =>
              series[i]!.commission > 0 || focusIdx === i ? (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={focusIdx === i ? 5 : 3}
                  fill="var(--bg-surface)"
                  stroke="var(--sec-tracking-fg)"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null
            )}
          </>
        )}

        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line-strong)" strokeWidth={1} />
      </svg>

      <div className="num mt-1 flex justify-between text-[10px] text-ink-3">
        <span>{series[0] ? formatDay(series[0].day) : ""}</span>
        <span>{series.length > 2 ? formatDay(series[Math.floor(series.length / 2)]!.day) : ""}</span>
        <span>{series.length > 0 ? formatDay(series[series.length - 1]!.day) : ""}</span>
      </div>

      {!hasCommission && (
        <p className="pointer-events-none absolute inset-x-0 top-[45%] text-center text-xs text-ink-3">
          A linha da comissão aparece quando as lojas devolverem as vendas.
        </p>
      )}
    </div>
  );
}

/** Mapa de calor: dia da semana x hora. Mostra o horário campeão. */
export function BestTimeHeatmap({ heatmap }: { heatmap: HeatmapData }) {
  const defaultMetric = heatmap.sales.flat().some(Boolean)
    ? "sales"
    : heatmap.clicks.flat().some(Boolean)
      ? "clicks"
      : "posts";
  const [metric, setMetric] = useState<"sales" | "clicks" | "posts">(defaultMetric);

  const grid = heatmap[metric];
  const max = Math.max(1, ...grid.flat());
  let best: [number, number, number] = [0, 0, 0];
  grid.forEach((row, d) =>
    row.forEach((n, h) => {
      if (n > best[2]) best = [d, h, n];
    })
  );

  const metricLabel = metric === "sales" ? "vendas" : metric === "clicks" ? "cliques" : "posts";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">
          {best[2] > 0 ? (
            <>
              Mais {metricLabel}:{" "}
              <strong className="text-ink">{`${WEEKDAYS[best[0]]} às ${String(best[1]).padStart(2, "0")}h`}</strong>
            </>
          ) : (
            "Ainda sem dados nesse período."
          )}
        </p>
        <SegmentedControl
          label="O que o mapa mostra"
          value={metric}
          onChange={setMetric}
          options={[
            { id: "sales", label: "Vendas" },
            { id: "clicks", label: "Cliques" },
            { id: "posts", label: "Posts" },
          ]}
        />
      </div>

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[460px] sm:min-w-0">
          {grid.map((row, d) => (
            <div key={d} className="flex items-center gap-[3px] py-[1.5px]">
              <span className="w-9 shrink-0 text-[11px] text-ink-3">{WEEKDAYS[d]}</span>
              {row.map((n, h) => (
                <span
                  key={h}
                  title={`${WEEKDAYS[d]} ${String(h).padStart(2, "0")}h: ${n} ${metricLabel}`}
                  className={`h-5 min-w-0 flex-1 rounded-[4px] transition-transform hover:scale-125 ${
                    d === best[0] && h === best[1] && n > 0 ? "ring-2 ring-ink" : ""
                  }`}
                  style={{
                    background: n ? "var(--sec-tracking-fg)" : "var(--bg-subtle)",
                    opacity: n ? 0.18 + 0.82 * (n / max) : 1,
                  }}
                />
              ))}
            </div>
          ))}
          <div className="num flex gap-[3px] pl-9 pt-1 text-[10px] text-ink-3">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="flex-1 text-center">
                {h % 3 === 0 ? `${h}h` : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
