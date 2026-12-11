import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { NICHES, STORE_NAMES, formatBRL, type DetectedStore } from "@rastreia.promo/core";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  OfferDispatchDrawer,
  OfferMessageEditor,
  type DispatchOfferTarget,
} from "~/components/offers/offer-message-editor";
import { StoryCardModal, type StoryCardOffer } from "~/components/offers/story-card-modal";
import { Drawer } from "~/components/ui/drawer";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Ofertas & Cola Rápida · Admin" }];
}

type OfferStatusFilter = "all" | "new" | "approved" | "sent" | "discarded";
type PeriodFilter = "today" | "older" | "all";
type ViewMode = "cards" | "list";

const STATUS_LABELS: Record<OfferStatusFilter, string> = {
  all: "Todas",
  new: "Novas",
  approved: "Aprovadas",
  sent: "Enviadas",
  discarded: "Descartadas",
};

const DEFAULT_FALLBACK_STYLE = { bg: "#181614", logo: "", lightPill: false };

const STORE_FALLBACK_STYLE: Record<string, { bg: string; logo: string; lightPill: boolean }> = {
  mercadolivre: { bg: "#FFE600", logo: "/logos/mercadolivre-oficial.png", lightPill: false },
  amazon: { bg: "#131921", logo: "/logos/amazon.svg", lightPill: true },
  shopee: { bg: "#EE4D2D", logo: "/logos/shopee.svg", lightPill: true },
  aliexpress: { bg: "#E62E04", logo: "/logos/aliexpress.svg", lightPill: true },
  awin: { bg: "#0086FF", logo: "/logos/magalu.png", lightPill: false },
  outra: DEFAULT_FALLBACK_STYLE,
};

function formatRelativeTime(ms: number): string {
  if (!ms) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `há ${diffD}d`;
}

export default function AdminOffersPage() {
  const brands = useQuery(api.brands.list);
  const channels = useQuery(api.channels.list, {});
  const settings = useQuery(api.settings.getOperational);
  const offers = useQuery(api.offers.list, { limit: 200 });
  const statusCounts = useQuery(api.offers.getStatusCounts, {});

  const parseQuickPaste = useAction(api.collector.parseQuickPaste);
  const collectAllActive = useAction(api.collector.collectAllActive);
  const updateStatus = useMutation(api.offers.updateStatus);
  const removeOffer = useMutation(api.offers.remove);

  const [brandId, setBrandId] = useState("");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [statusFilter, setStatusFilter] = useState<OfferStatusFilter>("all");
  const [nicheFilter, setNicheFilter] = useState("todos");
  const [storeFilter, setStoreFilter] = useState("todas");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [page, setPage] = useState(1);

  const [pasteDrawerOpen, setPasteDrawerOpen] = useState(false);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [rawText, setRawText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<
    Awaited<ReturnType<typeof parseQuickPaste>> | null
  >(null);

  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedCouponId, setCopiedCouponId] = useState<string | null>(null);
  const [storyOffer, setStoryOffer] = useState<StoryCardOffer | null>(null);
  const [dispatchOffer, setDispatchOffer] = useState<DispatchOfferTarget | null>(null);

  const activeBrand = brands?.find((b) => b._id === brandId) || brands?.[0] || null;
  const activeBrandId = (activeBrand?._id || "") as Id<"brands">;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const colar = params.get("colar");
    if (colar) {
      setRawText(colar.slice(0, 4000));
      setPasteDrawerOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const counts = useMemo<Record<OfferStatusFilter, number>>(() => {
    if (statusCounts) {
      return {
        all: statusCounts.total,
        new: statusCounts.new,
        approved: statusCounts.approved,
        sent: statusCounts.sent,
        discarded: statusCounts.discarded,
      };
    }
    const map: Record<OfferStatusFilter, number> = {
      all: 0,
      new: 0,
      approved: 0,
      sent: 0,
      discarded: 0,
    };
    for (const o of offers ?? []) {
      map.all++;
      map[o.status]++;
    }
    return map;
  }, [statusCounts, offers]);

  const filteredOffers = useMemo(() => {
    const todayStr = new Date().toLocaleDateString("pt-BR");
    const q = search.trim().toLowerCase();
    return (offers ?? []).filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (storeFilter !== "todas" && o.store !== storeFilter) return false;
      if (nicheFilter !== "todos" && !o.niches.includes(nicheFilter)) return false;
      if (periodFilter !== "all") {
        const isToday = new Date(o.createdAt).toLocaleDateString("pt-BR") === todayStr;
        if (periodFilter === "today" && !isToday) return false;
        if (periodFilter === "older" && isToday) return false;
      }
      if (q) {
        const hay = `${o.title} ${o.coupon} ${o.originLabel} ${o.store}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [offers, statusFilter, storeFilter, nicheFilter, periodFilter, search]);

  const PER_PAGE = viewMode === "cards" ? 12 : 20;
  const totalPages = Math.max(1, Math.ceil(filteredOffers.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paginatedOffers = filteredOffers.slice(
    (currentPage - 1) * PER_PAGE,
    currentPage * PER_PAGE
  );

  async function handleParse(save: boolean) {
    if (!activeBrandId || !rawText.trim()) return;
    setParsing(true);
    setFeedback(null);
    try {
      const res = await parseQuickPaste({ text: rawText, brandId: activeBrandId, save });
      setParsedPreview(res);
      if (save) {
        setRawText("");
        setPasteDrawerOpen(false);
        setFeedback("Oferta salva com foto, tag aplicada e cupom registrado no Radar.");
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao processar oferta.");
    } finally {
      setParsing(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await collectAllActive({ force: true });
      const duplicates = res.results.reduce((acc, r) => acc + r.duplicates, 0);
      setFeedback(
        res.results.length === 0
          ? "Nenhuma fonte ativa. Ative fontes em Fontes & Biblioteca."
          : res.collected > 0
            ? `Sincronizado: +${res.collected} oferta(s) nova(s)${
                duplicates ? `, ${duplicates} repetida(s) barrada(s)` : ""
              }.`
            : "Tudo em dia: nenhuma oferta nova nas fontes sincronizadas."
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao sincronizar fontes.");
    } finally {
      setSyncing(false);
    }
  }

  function copyCoupon(id: string, coupon: string) {
    void navigator.clipboard.writeText(coupon);
    setCopiedCouponId(id);
    setTimeout(() => setCopiedCouponId(null), 1800);
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        subtitle="Cada oferta mostra de onde veio. Apenas ofertas enviadas aparecem na sua Vitrine Pública. Cada card puxa foto, injeta sua tag, registra o cupom no Radar e gera Story 9:16."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplateEditor((v) => !v)}
              className="btn-secondary !min-h-[40px] !px-3.5 text-xs"
            >
              <MessageSquareText className="h-4 w-4 text-brand" />
              <span>{showTemplateEditor ? "Ocultar modelo" : "Modelo da mensagem"}</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
              title="Puxa agora ofertas das fontes ativas"
              className="btn-secondary !min-h-[40px] !px-3.5 text-xs"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Sincronizando..." : "Sincronizar agora"}</span>
            </button>
            <button
              type="button"
              onClick={() => setPasteDrawerOpen(true)}
              className="btn-primary brand-glow !min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              <span>Colar oferta</span>
            </button>
          </div>
        }
      />

      {feedback && (
        <div className="surface-card flex items-center gap-2 px-4 py-3 text-sm font-medium text-ink">
          <Check className="h-4 w-4 shrink-0 text-ok" />
          <span>{feedback}</span>
        </div>
      )}

      {showTemplateEditor && activeBrand && (
        <OfferMessageEditor
          brandId={activeBrand._id}
          brandName={activeBrand.name}
          initialTemplate={activeBrand.messageTemplate}
          onSaved={() => setFeedback("Modelo de mensagem salvo para a marca.")}
        />
      )}

      {/* BARRA DE FILTROS */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Período:
            </span>
            <div className="inline-flex rounded-[10px] bg-subtle/80 p-0.5">
              {(
                [
                  { id: "today", label: "Hoje" },
                  { id: "older", label: "Anteriores" },
                  { id: "all", label: "Todas" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPeriodFilter(p.id);
                    setPage(1);
                  }}
                  className={`h-8 rounded-[8px] px-3 text-xs font-semibold transition ${
                    periodFilter === p.id
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Status:
            </span>
            <div className="inline-flex flex-wrap rounded-[10px] bg-subtle/80 p-0.5">
              {(["all", "new", "approved", "sent", "discarded"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`h-8 rounded-[8px] px-2.5 text-xs font-semibold transition ${
                    statusFilter === st
                      ? "bg-brand text-white shadow-xs"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {STATUS_LABELS[st]}
                  <span className="num ml-1 opacity-75">{counts[st]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={nicheFilter}
            onChange={(e) => {
              setNicheFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por nicho"
            className="field-input !min-h-[36px] !h-9 !w-auto !py-1 text-xs"
          >
            <option value="todos">Todos os nichos</option>
            {NICHES.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>

          <select
            value={storeFilter}
            onChange={(e) => {
              setStoreFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por loja"
            className="field-input !min-h-[36px] !h-9 !w-auto !py-1 text-xs"
          >
            <option value="todas">Todas as lojas</option>
            <option value="amazon">Amazon</option>
            <option value="mercadolivre">Mercado Livre</option>
            <option value="shopee">Shopee</option>
            <option value="aliexpress">AliExpress</option>
            <option value="awin">Awin</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar produto ou cupom..."
              className="field-input !min-h-[36px] !h-9 !w-48 !py-1 !pl-8 text-xs"
            />
          </div>

          <div className="inline-flex rounded-[10px] bg-subtle/80 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-label="Visualizar em grade"
              className={`grid h-8 w-8 place-items-center rounded-[8px] transition ${
                viewMode === "cards" ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Visualizar em lista"
              className={`grid h-8 w-8 place-items-center rounded-[8px] transition ${
                viewMode === "list" ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* CONTEÚDO */}
      {filteredOffers.length === 0 ? (
        <div className="surface-card hatch-bg p-12 text-center">
          <Flame className="mx-auto h-8 w-8 text-brand" />
          <p className="mt-3 text-[15px] font-semibold text-ink">Nenhuma oferta neste filtro.</p>
          <p className="mt-1 text-sm text-ink-3">
            Alterne entre os filtros acima, clique em &ldquo;Sincronizar agora&rdquo; ou cole uma
            oferta no botão &ldquo;Colar oferta&rdquo;.
          </p>
        </div>
      ) : (
        <>
          <p className="text-xs font-semibold text-ink-3">
            <span className="num text-ink">{filteredOffers.length}</span>{" "}
            {filteredOffers.length === 1 ? "oferta" : "ofertas"} neste filtro
          </p>

          {viewMode === "cards" ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {paginatedOffers.map((o) => {
                const storeKey = (o.store as DetectedStore) || "outra";
                const storeName = STORE_NAMES[storeKey] || o.store || "Loja";
                const fallback = STORE_FALLBACK_STYLE[o.store] ?? DEFAULT_FALLBACK_STYLE;
                let host = o.store;
                try {
                  host = new URL(o.urlAffiliate || o.urlOriginal).hostname.replace(/^www\./, "");
                } catch {
                  /* fallback */
                }

                return (
                  <article
                    key={o._id}
                    className="surface-card surface-card-hover flex flex-col overflow-hidden"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-line bg-subtle">
                      {o.imageUrl ? (
                        <img
                          src={o.imageUrl}
                          alt={o.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="grid h-full w-full place-items-center p-6"
                          style={{ backgroundColor: fallback.bg }}
                        >
                          {fallback.logo ? (
                            <span
                              className={`inline-flex items-center ${
                                fallback.lightPill ? "rounded-xl bg-white px-3.5 py-2" : ""
                              }`}
                            >
                              <img
                                src={fallback.logo}
                                alt={storeName}
                                className="max-h-10 w-auto object-contain"
                              />
                            </span>
                          ) : (
                            <Flame className="h-8 w-8 text-white/40" />
                          )}
                        </div>
                      )}

                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                          {storeName}
                        </span>
                        {o.discountPct ? (
                          <span className="num rounded-full bg-brand px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                            -{o.discountPct}%
                          </span>
                        ) : null}
                      </div>

                      <span className="num absolute right-3 top-3 rounded-full bg-surface/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink backdrop-blur-xs">
                        {o.clicks} cliques
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-ink-3">
                            {o.originLabel || "Catálogo"} · {formatRelativeTime(o.createdAt)}
                          </span>
                          <span className="truncate font-mono text-[10px] text-ink-3">{host}</span>
                        </div>
                        <h3 className="line-clamp-2 min-h-[44px] text-[15px] font-semibold leading-snug text-ink">
                          {o.title}
                        </h3>

                        <div className="mt-3 flex items-baseline justify-between gap-2">
                          <div>
                            {o.oldPrice && o.oldPrice > o.price ? (
                              <span className="num block font-mono text-xs text-ink-3 line-through">
                                {formatBRL(o.oldPrice)}
                              </span>
                            ) : null}
                            <span className="display num text-2xl font-bold text-ink">
                              {o.price > 0 ? formatBRL(o.price) : "Ver loja"}
                            </span>
                          </div>

                          {o.coupon && (
                            <button
                              type="button"
                              onClick={() => copyCoupon(o._id, o.coupon)}
                              className="inline-flex items-center gap-1 rounded-[8px] border border-dashed border-line-strong bg-subtle px-2.5 py-1 font-mono text-xs font-semibold text-ink hover:border-brand"
                              title="Copiar cupom"
                            >
                              <span>
                                {copiedCouponId === o._id ? "Copiado!" : o.coupon}
                              </span>
                              <Copy className="h-3 w-3 text-ink-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3.5">
                        {o.status !== "approved" && o.status !== "sent" && (
                          <button
                            type="button"
                            onClick={() => void updateStatus({ id: o._id, status: "approved" })}
                            className="inline-flex h-9 items-center gap-1 rounded-[9px] border border-line-strong px-2.5 text-xs font-semibold text-ink hover:border-ok hover:text-ok"
                            title="Aprovar para a esteira"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Aprovar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setDispatchOffer({
                              _id: o._id,
                              brandId: o.brandId,
                              title: o.title,
                              store: o.store,
                              price: o.price,
                              oldPrice: o.oldPrice,
                              discountPct: o.discountPct,
                              coupon: o.coupon,
                              urlAffiliate: o.urlAffiliate,
                              imageUrl: o.imageUrl,
                            })
                          }
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-action px-3 text-xs font-semibold text-action-text transition hover:bg-action-strong"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Disparar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setStoryOffer({
                              id: o._id,
                              title: o.title,
                              store: o.store,
                              price: o.price,
                              oldPrice: o.oldPrice,
                              discountPct: o.discountPct,
                              coupon: o.coupon,
                            })
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-[9px] border border-line-strong px-2.5 text-xs font-semibold text-ink hover:border-brand"
                          title="Gerar Card 9:16"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-brand" />
                          <span>Story</span>
                        </button>

                        <a
                          href={o.urlAffiliate}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Abrir link"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border border-line-strong text-ink-3 hover:text-ink"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>

                        {o.status !== "discarded" && (
                          <button
                            type="button"
                            onClick={() => void updateStatus({ id: o._id, status: "discarded" })}
                            aria-label="Descartar"
                            title="Descartar oferta"
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border border-line-strong text-ink-3 hover:border-warn hover:text-warn"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void removeOffer({ id: o._id })}
                          aria-label="Excluir"
                          title="Excluir oferta"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border border-line-strong text-ink-3 hover:border-err hover:text-err"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* MODO LISTA COMPACTA (visao-geral-ofertas.tsx) */
            <div className="surface-card overflow-hidden">
              <div className="divide-y divide-line">
                {paginatedOffers.map((o) => {
                  const storeName =
                    STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store || "Loja";
                  const fallback = STORE_FALLBACK_STYLE[o.store] ?? DEFAULT_FALLBACK_STYLE;
                  const statusLabel =
                    o.status === "sent"
                      ? "Enviada"
                      : o.status === "approved"
                        ? "Na fila"
                        : o.status === "discarded"
                          ? "Descartada"
                          : "Nova";
                  const statusColor =
                    o.status === "sent"
                      ? "text-ok"
                      : o.status === "approved"
                        ? "text-brand"
                        : o.status === "discarded"
                          ? "text-err"
                          : "text-ink-3";

                  return (
                    <div
                      key={o._id}
                      className="group flex flex-col gap-3 px-5 py-4 transition hover:bg-subtle/25 sm:flex-row sm:items-center sm:justify-between sm:gap-5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        {o.imageUrl ? (
                          <img
                            src={o.imageUrl}
                            alt={o.title}
                            loading="lazy"
                            className="h-14 w-14 shrink-0 rounded-[10px] border border-line bg-surface object-cover"
                          />
                        ) : fallback.logo ? (
                          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] border border-line bg-surface p-2">
                            <img
                              src={fallback.logo}
                              alt={storeName}
                              className="max-h-8 w-auto object-contain"
                            />
                          </div>
                        ) : (
                          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle px-1 text-center text-[10px] font-semibold text-ink-2">
                            {storeName}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-ink">
                            {o.title}
                          </p>
                          <p className="mt-1 truncate text-xs text-ink-3">
                            <span className="font-medium text-ink-2">{storeName}</span>
                            {o.originLabel ? ` · ${o.originLabel}` : ""}
                            {` · ${formatRelativeTime(o.createdAt)}`}
                            {o.coupon ? ` · Cupom: ${o.coupon}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                        <div className="flex items-center gap-1.5">
                          {o.status === "new" && (
                            <button
                              type="button"
                              onClick={() => void updateStatus({ id: o._id, status: "approved" })}
                              className="rounded-[8px] bg-brand px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
                            >
                              Mandar pra fila
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDispatchOffer({
                                _id: o._id,
                                brandId: o.brandId,
                                title: o.title,
                                store: o.store,
                                price: o.price,
                                oldPrice: o.oldPrice,
                                discountPct: o.discountPct,
                                coupon: o.coupon,
                                urlAffiliate: o.urlAffiliate,
                                imageUrl: o.imageUrl,
                              })
                            }
                            className="rounded-[8px] border border-line-strong px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                          >
                            Disparar
                          </button>
                          {o.status !== "discarded" && (
                            <button
                              type="button"
                              onClick={() => void updateStatus({ id: o._id, status: "discarded" })}
                              className="rounded-[8px] px-2 py-1.5 text-xs font-medium text-ink-3 hover:bg-subtle hover:text-err"
                            >
                              Descartar
                            </button>
                          )}
                        </div>

                        <div className="min-w-[92px] text-right">
                          <div className="flex items-baseline justify-end gap-1.5">
                            {o.oldPrice && o.oldPrice > o.price ? (
                              <span className="num text-xs text-ink-3 line-through">
                                {formatBRL(o.oldPrice)}
                              </span>
                            ) : null}
                            {o.price > 0 && (
                              <span className="num text-[15px] font-bold text-ink">
                                {formatBRL(o.price)}
                              </span>
                            )}
                            {o.discountPct ? (
                              <span className="num text-xs font-semibold text-ok">
                                -{o.discountPct}%
                              </span>
                            ) : null}
                          </div>
                          <p className={`mt-0.5 text-[11px] font-semibold ${statusColor}`}>
                            {statusLabel}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {totalPages > 1 && (
            <div className="surface-card flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-ink-3">
                Mostrando <strong className="num text-ink">{paginatedOffers.length}</strong> de{" "}
                <strong className="num text-ink">{filteredOffers.length}</strong> ofertas · Página{" "}
                <strong className="num text-ink">
                  {currentPage}/{totalPages}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary !min-h-[34px] !px-3 text-xs"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-secondary !min-h-[34px] !px-3 text-xs"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* GAVETA: COLA RÁPIDA */}
      <Drawer
        open={pasteDrawerOpen}
        onClose={() => setPasteDrawerOpen(false)}
        eyebrow="PARSER INTELIGENTE"
        title="Colar oferta ou link"
        subtitle="Desencurta o link, puxa a foto automaticamente, aplica sua tag e salva o cupom no Radar."
      >
        <div className="space-y-4">
          {brands && brands.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                Marca / Tags
              </label>
              <select
                className="field-input"
                value={activeBrandId}
                onChange={(e) => setBrandId(e.target.value)}
              >
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-3">
              Texto ou link da promoção
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Cole aqui qualquer mensagem ou link da Amazon, Mercado Livre, Shopee ou AliExpress..."
              className="field-input resize-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleParse(false)}
              disabled={parsing || !activeBrandId || !rawText.trim()}
              className="btn-secondary !min-h-[40px] flex-1 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-brand" />
              <span>Testar e puxar foto</span>
            </button>
            <button
              type="button"
              onClick={() => void handleParse(true)}
              disabled={parsing || !activeBrandId || !rawText.trim()}
              className="btn-primary !min-h-[40px] flex-1 text-xs"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{parsing ? "Salvando..." : "Salvar na esteira"}</span>
            </button>
          </div>

          {parsedPreview && (
            <div className="rounded-[14px] border border-line bg-subtle/50 p-4">
              {parsedPreview.imageUrl && (
                <img
                  src={parsedPreview.imageUrl}
                  alt={parsedPreview.title}
                  className="mb-3 aspect-[16/10] w-full rounded-[10px] border border-line bg-white object-contain"
                />
              )}
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink">
                {parsedPreview.previewMessage}
              </pre>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="pill-badge pill-info">
                  {STORE_NAMES[parsedPreview.store] || parsedPreview.store}
                </span>
                <span className={`pill-badge ${parsedPreview.converted ? "pill-ok" : "pill-warn"}`}>
                  {parsedPreview.converted ? "Tag aplicada" : "Sem tag nesta loja"}
                </span>
                {parsedPreview.imageUrl && <span className="pill-badge pill-ok">Foto capturada</span>}
              </div>
            </div>
          )}
        </div>
      </Drawer>

      {storyOffer && (
        <StoryCardModal
          offer={storyOffer}
          initialHandle={settings?.brandHandle || "@rastreiapromo"}
          initialLogo={settings?.logoUrl || ""}
          onClose={() => setStoryOffer(null)}
        />
      )}

      <OfferDispatchDrawer
        offer={dispatchOffer}
        brandName={activeBrand?.name || "Rastreia Promo"}
        brandTemplate={activeBrand?.messageTemplate || ""}
        channels={channels ?? []}
        onClose={() => setDispatchOffer(null)}
        onDispatched={(msg) => setFeedback(msg)}
      />
    </div>
  );
}
