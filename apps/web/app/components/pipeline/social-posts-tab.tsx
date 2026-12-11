import { formatBRL } from "@rastreia.promo/core";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  NetworkBadge,
  SegmentedFilter,
  SOCIAL_NETWORKS,
  formatRelativeShort,
} from "./network-badges";

export interface BufferDispatchItem {
  _id: string;
  channelId?: string;
  channelName?: string;
  network?: string;
  destination: string;
  status: "sent" | "simulated" | "error" | "blocked";
  detail: string;
  createdAt: number;
  offerTitle: string;
  offerImageUrl: string;
  offerPrice: number;
}

type PostStatusFilter = "all" | "sent" | "simulated" | "error";

const STATUS_BADGE: Record<
  BufferDispatchItem["status"],
  { label: string; className: string }
> = {
  sent: { label: "Publicado", className: "pill-ok" },
  simulated: { label: "Simulado", className: "pill-warn" },
  error: { label: "Erro", className: "pill-err" },
  blocked: { label: "Bloqueado", className: "" },
};

export function SocialPostsTab({
  posts,
  channels,
  loading,
}: {
  posts: BufferDispatchItem[];
  channels: Array<{ _id: string; name: string; network: string }>;
  loading: boolean;
}) {
  const [status, setStatus] = useState<PostStatusFilter>("all");
  const [channelId, setChannelId] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    const map = { all: 0, sent: 0, simulated: 0, error: 0 };
    for (const p of posts) {
      map.all++;
      if (p.status === "sent") map.sent++;
      else if (p.status === "simulated") map.simulated++;
      else if (p.status === "error") map.error++;
    }
    return map;
  }, [posts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (status !== "all" && p.status !== status) return false;
      if (channelId !== "all" && p.channelId !== channelId) return false;
      if (q && !`${p.offerTitle} ${p.detail} ${p.channelName || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [posts, status, channelId, search]);

  const PER_PAGE = 20;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <span className="sr-only">Buscar post</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar pela oferta"
              className="field-input !min-h-[38px] !py-1.5 !pl-9 text-sm"
            />
          </label>
          <select
            aria-label="Filtrar por canal"
            value={channelId}
            onChange={(e) => {
              setChannelId(e.target.value);
              setPage(1);
            }}
            className="field-input !min-h-[38px] !w-auto !py-1.5 text-xs font-semibold"
          >
            <option value="all">Todos os canais</option>
            {channels.map((ch) => (
              <option key={ch._id} value={ch._id}>
                {ch.name}
              </option>
            ))}
          </select>
        </div>

        <SegmentedFilter
          label="Status dos posts"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { id: "all", name: "Todos", count: counts.all },
            { id: "sent", name: "Publicados", count: counts.sent },
            { id: "simulated", name: "Simulados", count: counts.simulated },
            { id: "error", name: "Erros", count: counts.error },
          ]}
        />
      </div>

      <div className="surface-card overflow-hidden">
        {loading ? (
          <p className="px-5 py-10 text-center text-sm text-ink-3">Carregando posts...</p>
        ) : visible.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="text-base font-bold text-ink">
              {counts.all === 0 ? "Nenhum post ainda" : "Nada com esses filtros"}
            </h3>
            <p className="mt-1 text-sm text-ink-3">
              {counts.all === 0
                ? "Quando a Esteira mandar a primeira oferta para uma rede, ela aparece aqui."
                : "Limpe a busca ou escolha outro status."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((p) => {
              const badge = STATUS_BADGE[p.status] || STATUS_BADGE.blocked;
              const net = p.network || "instagram";
              return (
                <li key={p._id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="relative shrink-0">
                    {p.offerImageUrl ? (
                      <img
                        src={p.offerImageUrl}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 rounded-[10px] bg-white object-contain p-1 ring-1 ring-line"
                      />
                    ) : (
                      <span className="block h-12 w-12 rounded-[10px] bg-subtle" />
                    )}
                    <span className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-surface">
                      <NetworkBadge network={net} size={20} />
                    </span>
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {p.offerTitle || "Oferta"}
                    </span>
                    <span
                      className={`block truncate text-xs ${
                        p.status === "error" ? "text-err" : "text-ink-3"
                      }`}
                    >
                      {[
                        p.channelName || p.destination,
                        SOCIAL_NETWORKS[net]?.name,
                        p.status === "error" || p.status === "blocked" ? p.detail : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>

                  {p.offerPrice > 0 && (
                    <span className="num hidden shrink-0 text-sm text-ink-2 sm:block">
                      {formatBRL(p.offerPrice)}
                    </span>
                  )}

                  <span
                    className="hidden w-20 shrink-0 text-right text-xs text-ink-3 sm:block"
                    title={new Date(p.createdAt).toLocaleString("pt-BR")}
                  >
                    {formatRelativeShort(p.createdAt)}
                  </span>

                  <span className={`pill-badge w-[86px] justify-center ${badge.className}`}>
                    {badge.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs">
            <span className="num text-ink-3">
              {filtered.length} {filtered.length === 1 ? "post" : "posts"}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((x) => Math.max(1, x - 1))}
                className="btn-secondary !min-h-[32px] !px-3 text-xs"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
                className="btn-secondary !min-h-[32px] !px-3 text-xs"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
