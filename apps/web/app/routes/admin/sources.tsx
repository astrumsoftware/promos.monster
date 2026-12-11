import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { GENERAL_SOURCES, NICHES } from "@rastreia.promo/core";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Check,
  ExternalLink,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  TrendingDown,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Drawer } from "~/components/ui/drawer";
import { PageHeader } from "~/components/ui/page-header";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Fontes & Biblioteca · Admin" }];
}

const NICHE_COLORS: Record<string, string> = {
  tech: "#1E293B",
  celulares: "#0284C7",
  games: "#4F46E5",
  casa: "#B45309",
  beleza: "#DB2777",
  moda: "#7C3AED",
  fitness: "#15803D",
  bebes: "#0EA5E9",
  brinquedos: "#D97706",
  pet: "#A16207",
  mercado: "#DC2626",
  ferramentas: "#475569",
  auto: "#334155",
  livros: "#9333EA",
  viagem: "#0F766E",
};

interface CatalogSourceItem {
  sigla: string;
  color: string;
  name: string;
  url: string;
  category: string;
  niche: string;
  description: string;
}

const FREE_CATALOG_BR: CatalogSourceItem[] = [
  {
    sigla: "PB",
    color: "#007AFF",
    name: "Promobit · Ofertas do Dia",
    url: "https://www.promobit.com.br/",
    category: "Ofertas gerais",
    niche: "geral",
    description:
      "Ofertas quentes do dia com foto, preço antigo e desconto. Entra só o que tem link oficial da loja, com a sua tag.",
  },
  {
    sigla: "%",
    color: "#B45309",
    name: "Promobit · Central de Cupons",
    url: "https://www.promobit.com.br/cupons/",
    category: "Radar de Cupons",
    niche: "geral",
    description:
      "Alimenta o Radar de Cupons com códigos ativos do dia prontos pra gerar arte com a logo oficial.",
  },
  ...GENERAL_SOURCES.map((f) => ({
    sigla: "PC",
    color: "#E11D48",
    name: f.name,
    url: f.url,
    category: "Ofertas gerais",
    niche: "geral",
    description:
      "Ofertas de todos os nichos com link direto da loja (Amazon, Shopee, AliExpress), trocado pela sua tag.",
  })),
  ...NICHES.flatMap((n) =>
    n.sources.map((f) => ({
      sigla: n.name.slice(0, 2).toUpperCase(),
      color: NICHE_COLORS[n.id] || "#334155",
      name: f.name,
      url: f.url,
      category: n.name,
      niche: n.id,
      description: `Ofertas de ${f.name.replace("Promobit · ", "")} com link oficial da loja e a sua tag de afiliado.`,
    }))
  ),
];

function normalizeUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

const CATALOG_URLS = new Set(FREE_CATALOG_BR.map((f) => normalizeUrl(f.url)));

function PortalsIllustration() {
  return (
    <svg viewBox="0 0 96 96" className="h-16 w-16 shrink-0" fill="none" aria-hidden="true">
      <rect x="14" y="18" width="68" height="60" rx="16" fill="#0284C7" opacity="0.14" />
      <circle cx="34" cy="62" r="7" fill="#0284C7" />
      <path d="M27 44C40 44 52 56 52 69" stroke="#0284C7" strokeWidth="5" strokeLinecap="round" />
      <path d="M27 29C49 29 67 47 67 69" stroke="#181614" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function OfficialApisIllustration() {
  return (
    <svg viewBox="0 0 96 96" className="h-16 w-16 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M48 12L78 24V48C78 66 64 79 48 85C32 79 18 66 18 48V24L48 12Z"
        fill="#16A34A"
        opacity="0.16"
        stroke="#16A34A"
        strokeWidth="3.5"
      />
      <path d="M36 42C36 33 41 28 48 28C55 28 60 33 60 42V55L48 63L36 55V42Z" fill="#181B22" />
      <path d="M48 20V34" stroke="#16A34A" strokeWidth="4" strokeLinecap="round" />
      <path d="M39 45H57" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 45V56" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export default function AdminSourcesPage() {
  const brands = useQuery(api.brands.list);
  const sources = useQuery(api.sources.list, {});
  const settings = useQuery(api.settings.getOperational);

  const createSource = useMutation(api.sources.create);
  const updateSource = useMutation(api.sources.update);
  const removeSource = useMutation(api.sources.remove);
  const seedDefaults = useMutation(api.sources.seedDefaults);
  const setSetting = useMutation(api.settings.setSetting);
  const collectSource = useAction(api.collector.collectSource);

  const [brandId, setBrandId] = useState<string>("");
  const [captureMode, setCaptureMode] = useState<"portais" | "oficial">("portais");
  const [libraryTab, setLibraryTab] = useState<"gratuitas" | "apis" | "configuradas">("gratuitas");
  const [nicheFilter, setNicheFilter] = useState<string>("todos");
  const [sourceSearch, setSourceSearch] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [seedingAll, setSeedingAll] = useState(false);

  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [newType, setNewType] = useState<"rss" | "telegram_public">("rss");
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newNiche, setNewNiche] = useState("");
  const [newInterval, setNewInterval] = useState("15");
  const [addingSource, setAddingSource] = useState(false);

  const [awinDrawerOpen, setAwinDrawerOpen] = useState(false);
  const [awinPublisherId, setAwinPublisherId] = useState("");
  const [awinToken, setAwinToken] = useState("");
  const [savingAwin, setSavingAwin] = useState(false);

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;
  const awinConnected = Boolean(settings?.hasAwinToken);

  const sourceByNormUrl = useMemo(() => {
    const map = new Map<string, NonNullable<typeof sources>[number]>();
    for (const s of sources ?? []) {
      map.set(normalizeUrl(s.url), s);
    }
    return map;
  }, [sources]);

  const officialApis = [
    {
      id: "awin",
      name: "Awin Promotions API",
      logo: "/logos/magalu.png",
      stores: "Magalu, KaBuM, Nike, Netshoes, Casas Bahia",
      status: awinConnected ? "Conectada" : "Configura aqui",
      connected: awinConnected,
      endpoint: "https://api.awin.com/publisher/{publisherId}/promotions",
      docUrl: "https://wiki.awin.com/index.php/API_get_promotions",
      docLabel: "Documentação Awin API",
      description:
        "Puxa cupons e promoções oficiais direto da Awin com OAuth2 Bearer Token. Salva direto no painel sem editar .env.",
      action: "awin" as const,
    },
    {
      id: "shopee",
      name: "Shopee Affiliate Open API",
      logo: "/logos/shopee.svg",
      stores: "Shopee Brasil (Ofertas + Comissões Extra)",
      status: settings?.hasShopeeApi ? "Conectada" : "Documentação oficial",
      connected: Boolean(settings?.hasShopeeApi),
      endpoint: "https://open-api.affiliate.shopee.com.br/graphql",
      docUrl: "https://affiliate.shopee.com.br/",
      docLabel: "Portal Shopee Open API",
      description:
        "GraphQL oficial (productOfferV2 e shopeeOfferV2) com AppID e Secret. Configure em Conexões ou Contas de Afiliado.",
      action: "connections" as const,
    },
    {
      id: "amazon",
      name: "Amazon PA-API 5.0 (Associados)",
      logo: "/logos/amazon.svg",
      stores: "Amazon Brasil (Preços, Ofertas e ASINs)",
      status: "Documentação oficial",
      connected: false,
      endpoint: "https://webservices.amazon.com.br/paapi5/searchitems",
      docUrl: "https://webservices.amazon.com/paapi5/documentation/",
      docLabel: "Documentação PA-API 5.0",
      description:
        "API oficial da Amazon para buscar ofertas, preços em tempo real e imagens após completar 3 vendas qualificadas.",
      action: "brands" as const,
    },
    {
      id: "mercadolivre",
      name: "Mercado Livre Afiliados & API",
      logo: "/logos/mercadolivre-oficial.png",
      stores: "Mercado Livre Brasil (Busca & Catálogo)",
      status: "Documentação oficial",
      connected: false,
      endpoint: "https://api.mercadolibre.com/sites/MLB/search",
      docUrl: "https://developers.mercadolivre.com.br/pt_br/api-docs-pt-br",
      docLabel: "Docs Mercado Livre Developers",
      description:
        "Consulte catálogo e ofertas do MLB combinando com sua tag matt_tool da Central de Afiliados do Mercado Livre.",
      action: "brands" as const,
    },
    {
      id: "lomadee",
      name: "Lomadee / Rakuten Advertising",
      logo: "/logos/aliexpress.svg",
      stores: "Centauro, Nike, Casas Bahia, AliExpress",
      status: "Documentação oficial",
      connected: false,
      endpoint: "https://api.lomadee.com/v3/{appToken}/offer/_all",
      docUrl: "https://developer.lomadee.com/",
      docLabel: "Docs Lomadee API",
      description:
        "Redes de afiliados consolidadas no Brasil com endpoints oficiais de ofertas e cupons prontos para integração.",
      action: "brands" as const,
    },
  ];

  const customOrTelegramSources = useMemo(
    () =>
      (sources ?? []).filter(
        (s) => s.type === "telegram_public" || !CATALOG_URLS.has(normalizeUrl(s.url))
      ),
    [sources]
  );

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return (sources ?? []).filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q) ||
        s.niche.toLowerCase().includes(q)
    );
  }, [sources, sourceSearch]);

  function formatSourceUrl(raw: string, type: "rss" | "telegram_public"): string {
    const v = raw.trim();
    if (type === "telegram_public" || /^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(v)) {
      const clean = v.replace(/^@/, "").replace(/^https?:\/\/(t\.me|telegram\.me)\/(s\/)?/i, "");
      return `https://t.me/${clean.split("/")[0]}`;
    }
    return /^https?:\/\//i.test(v) ? v : `https://${v}`;
  }

  async function handleActivateCatalogItem(item: CatalogSourceItem) {
    if (!activeBrandId) return;
    const existing = sourceByNormUrl.get(normalizeUrl(item.url));
    try {
      if (existing) {
        if (!existing.active) {
          await updateSource({ id: existing._id, active: true });
          setFeedback({ ok: true, text: `Fonte "${item.name}" reativada na captação.` });
        } else {
          await handleCollect(existing._id);
        }
        return;
      }
      await createSource({
        brandId: activeBrandId,
        name: item.name,
        type: "rss",
        url: item.url,
        niche: item.niche === "geral" ? "" : item.niche,
        intervalMin: 10,
      });
      setFeedback({
        ok: true,
        text: `Fonte "${item.name}" ativada! As ofertas entram na Esteira automaticamente.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao ativar fonte.",
      });
    }
  }

  async function handleActivateAllFree() {
    if (!activeBrandId) return;
    setSeedingAll(true);
    setFeedback(null);
    try {
      const res = await seedDefaults({ brandId: activeBrandId });
      setFeedback({
        ok: true,
        text:
          res.created > 0
            ? `${res.created} fonte(s) gratuita(s) ativada(s)! As ofertas começam a chegar em instantes.`
            : "Todas as fontes gratuitas do catálogo já estão ativas.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Não foi possível ativar as fontes.",
      });
    } finally {
      setSeedingAll(false);
    }
  }

  async function handleCollect(sourceId: Id<"sources">) {
    setCollectingId(sourceId);
    setFeedback(null);
    try {
      const res = await collectSource({ sourceId });
      setFeedback({
        ok: !res.error,
        text: `${res.sourceName}: ${res.added} nova(s), ${res.duplicates} duplicada(s), ${res.coupons} cupom(ns)${
          res.error ? ` — Aviso: ${res.error}` : ""
        }`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao coletar fonte.",
      });
    } finally {
      setCollectingId(null);
    }
  }

  async function handleAddCustomSource(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrandId || !newUrl.trim()) return;
    setAddingSource(true);
    setFeedback(null);
    try {
      const url = formatSourceUrl(newUrl, newType);
      await createSource({
        brandId: activeBrandId,
        name: newName.trim() || url,
        type: newType,
        url,
        niche: newNiche,
        intervalMin: Math.max(1, Number(newInterval) || 15),
      });
      setNewName("");
      setNewUrl("");
      setNewNiche("");
      setAddDrawerOpen(false);
      setLibraryTab("configuradas");
      setFeedback({ ok: true, text: "Fonte adicionada à sua biblioteca e pronta para coleta." });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao adicionar fonte.",
      });
    } finally {
      setAddingSource(false);
    }
  }

  async function handleSaveAwin(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrandId || !awinPublisherId.trim() || !awinToken.trim()) return;
    setSavingAwin(true);
    setFeedback(null);
    try {
      await setSetting({ key: "awinApiToken", value: awinToken.trim() });
      const awinUrl = `https://api.awin.com/publisher/${awinPublisherId.trim()}/promotions`;
      const existing = (sources ?? []).find((s) => /api\.awin\.com\/publisher\//i.test(s.url));
      if (!existing) {
        await createSource({
          brandId: activeBrandId,
          name: "Awin · Promoções & Cupons Oficiais",
          type: "rss",
          url: awinUrl,
          defaultStore: "awin",
          intervalMin: 15,
        });
      }
      setAwinDrawerOpen(false);
      setAwinToken("");
      setFeedback({
        ok: true,
        text: "Awin API conectada direto no painel! Clique em Coletar na aba Suas Fontes.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao conectar Awin API.",
      });
    } finally {
      setSavingAwin(false);
    }
  }

  const activeSourcesCount = (sources ?? []).filter((s) => s.active).length;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        subtitle="Captação automática de portais de ofertas, feeds RSS, canais públicos do Telegram (t.me/s/) e APIs oficiais de afiliados."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {brands && brands.length > 1 && (
              <select
                aria-label="Marca padrão"
                value={activeBrandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="field-input !min-h-[40px] !w-auto !py-1.5 text-xs font-semibold"
              >
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <Link to="/admin/offers" className="btn-primary !min-h-[40px]">
              <Tag className="h-4 w-4" />
              <span>Ver ofertas</span>
            </Link>
          </div>
        }
      />

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-ok/30 bg-ok-soft text-ok"
              : "border-err/30 bg-err-soft text-err"
          }`}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* COMO AS GRANDES OPERAÇÕES FAZEM */}
      <section className="surface-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-brand">
              COMO AS GRANDES OPERAÇÕES FAZEM
            </p>
            <h2 className="display mt-0.5 text-lg font-extrabold text-ink">
              Escolha seu estilo de captação (você pode usar os dois juntos)
            </h2>
          </div>
          <span className="pill-badge pill-ok">Tudo entra ao vivo na Esteira</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setCaptureMode("portais");
              setLibraryTab("gratuitas");
            }}
            className={`group flex items-start gap-4 rounded-[18px] p-5 text-left transition ${
              captureMode === "portais"
                ? "border-[2.5px] border-brand bg-brand/[0.06] shadow-[var(--shadow-card)]"
                : "border border-line bg-canvas/55 hover:border-line-strong"
            }`}
          >
            <PortalsIllustration />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="display text-base font-extrabold text-ink">
                  Portais &amp; Canais Públicos
                </span>
                <span className="pill-badge pill-info">RSS &amp; Telegram</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                Capta ofertas de <strong>agregadores</strong> (Promobit, Pechinchou),{" "}
                <strong>feeds RSS</strong> e <strong>canais públicos do Telegram</strong>. O sistema
                remove o link de terceiros e injeta a <strong>sua tag de afiliado</strong>.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-ink">
                <span>• {activeSourcesCount} fonte(s) ativa(s)</span>
                <span>• Detecta cupons &amp; preços</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCaptureMode("oficial");
              setLibraryTab("apis");
            }}
            className={`group flex items-start gap-4 rounded-[18px] p-5 text-left transition ${
              captureMode === "oficial"
                ? "border-[2.5px] border-brand bg-brand/[0.06] shadow-[var(--shadow-card)]"
                : "border border-line bg-canvas/55 hover:border-line-strong"
            }`}
          >
            <OfficialApisIllustration />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="display text-base font-extrabold text-ink">Modo Oficial</span>
                <span className="pill-badge pill-ok">APIs &amp; Lojas</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                Captação limpa direto de <strong>APIs oficiais de afiliados</strong> (Awin
                Promotions, Shopee Open API, Amazon, Mercado Livre). Escalável pra dezenas de
                nichos com zero .env.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-ink">
                <span>• {awinConnected ? "Awin API conectada" : "Awin pronta p/ conectar"}</span>
                <span>• Zero .env — configura aqui</span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* BIBLIOTECA DE FONTES & APIS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="display text-base font-extrabold text-ink">
              Biblioteca de Fontes &amp; APIs
            </h2>
            <p className="text-xs text-ink-3">
              {FREE_CATALOG_BR.length} fontes gratuitas testadas do Brasil + {officialApis.length}{" "}
              APIs oficiais de afiliados com documentação.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {libraryTab === "gratuitas" && (
              <button
                type="button"
                disabled={seedingAll || !activeBrandId}
                onClick={() => void handleActivateAllFree()}
                className="btn-primary !min-h-[38px] !px-3.5 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{seedingAll ? "Ativando..." : "Ativar todas gratuitas"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddDrawerOpen(true)}
              className="btn-secondary !min-h-[38px] !px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar RSS / Telegram</span>
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex flex-wrap gap-2 border-b border-line pb-3">
          <button
            type="button"
            onClick={() => setLibraryTab("gratuitas")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              libraryTab === "gratuitas"
                ? "bg-action text-action-text"
                : "border border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            Gratuitas BR ({FREE_CATALOG_BR.length})
          </button>
          <button
            type="button"
            onClick={() => setLibraryTab("apis")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              libraryTab === "apis"
                ? "bg-action text-action-text"
                : "border border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            APIs Oficiais com Docs ({officialApis.length})
          </button>
          <button
            type="button"
            onClick={() => setLibraryTab("configuradas")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              libraryTab === "configuradas"
                ? "bg-action text-action-text"
                : "border border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            Suas Fontes &amp; Ferramentas ({sources?.length ?? 0})
          </button>
        </div>

        {/* ABA 1: GRATUITAS BR */}
        {libraryTab === "gratuitas" && (
          <>
            <div
              role="group"
              aria-label="Filtrar fontes por nicho"
              className="scroll-chips -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
            >
              {[{ id: "todos", name: "Todos" }, { id: "geral", name: "Gerais" }, ...NICHES].map(
                (n) => {
                  const active = nicheFilter === n.id;
                  const count =
                    n.id === "todos"
                      ? FREE_CATALOG_BR.length
                      : FREE_CATALOG_BR.filter((f) => f.niche === n.id).length;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setNicheFilter(n.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-action text-action-text"
                          : "border border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                      }`}
                    >
                      {n.name} <span className="num opacity-70">{count}</span>
                    </button>
                  );
                }
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {FREE_CATALOG_BR.filter(
                (f) => nicheFilter === "todos" || f.niche === nicheFilter
              ).map((item) => {
                const existing = sourceByNormUrl.get(normalizeUrl(item.url));
                const isActive = Boolean(existing?.active);
                const isBusy = Boolean(existing && collectingId === existing._id);
                return (
                  <article key={item.url} className="surface-card flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="display inline-flex min-w-0 items-center gap-2 text-sm font-extrabold text-ink">
                          <span
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-xs font-black text-white"
                            style={{ backgroundColor: item.color }}
                          >
                            {item.sigla}
                          </span>
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className={`pill-badge shrink-0 ${isActive ? "pill-ok" : ""}`}>
                          {isActive ? "Ativa ✓" : existing ? "Pausada" : "Grátis"}
                        </span>
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-ink-2">{item.description}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                      <span className="text-[11px] font-medium text-ink-3">{item.category}</span>
                      <button
                        type="button"
                        disabled={isBusy || !activeBrandId}
                        onClick={() => void handleActivateCatalogItem(item)}
                        className={`text-xs font-semibold hover:underline disabled:opacity-50 ${
                          isActive ? "text-ok" : "text-brand"
                        }`}
                      >
                        {isBusy
                          ? "Coletando..."
                          : isActive
                            ? "Coletar agora"
                            : existing
                              ? "Reativar"
                              : "Ativar em 1 clique"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* ABA 2: APIS OFICIAIS */}
        {libraryTab === "apis" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {officialApis.map((apiItem) => (
              <article key={apiItem.id} className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="display inline-flex min-w-0 items-center gap-2 text-sm font-extrabold text-ink">
                      <img
                        src={apiItem.logo}
                        alt={apiItem.name}
                        className="h-6 w-auto max-w-[84px] rounded-[5px] object-contain"
                      />
                      <span className="truncate">{apiItem.name}</span>
                    </span>
                    <span
                      className={`pill-badge shrink-0 ${
                        apiItem.connected ? "pill-ok" : "pill-warn"
                      }`}
                    >
                      {apiItem.status}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-semibold text-ink-3">{apiItem.stores}</p>
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">{apiItem.description}</p>
                  <div className="mt-3 break-all rounded-[8px] border border-line bg-canvas px-2.5 py-1.5 font-mono text-[10px] text-ink-3">
                    {apiItem.endpoint}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <a
                    href={apiItem.docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
                  >
                    <span>{apiItem.docLabel}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  {apiItem.action === "awin" ? (
                    <button
                      type="button"
                      onClick={() => setAwinDrawerOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>{apiItem.connected ? "Editar chave" : "Conectar chave"}</span>
                    </button>
                  ) : (
                    <Link
                      to={apiItem.action === "connections" ? "/admin/connections" : "/admin/brands"}
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      {apiItem.action === "connections" ? "Configurar API" : "Configurar tag"}
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {/* ABA 3: SUAS FONTES & FERRAMENTAS */}
        {libraryTab === "configuradas" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <article className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="display inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                      <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-brand-soft text-brand">
                        <Radio className="h-4 w-4" />
                      </span>
                      <span>Canais Públicos Telegram</span>
                    </span>
                    <span className="pill-badge">
                      {(sources ?? []).filter((s) => s.type === "telegram_public").length} ativo(s)
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-2">
                    Lê prévias públicas da web (<code className="font-mono">t.me/s/</code>) sem
                    precisar de login ou número. Troca o link pela sua tag.
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[11px] text-ink-3">Sem login</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewType("telegram_public");
                      setAddDrawerOpen(true);
                    }}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    + Adicionar canal
                  </button>
                </div>
              </article>

              <article className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="display inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                      <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-ok-soft text-ok">
                        <TrendingDown className="h-4 w-4" />
                      </span>
                      <span>Monitor de Preço</span>
                    </span>
                    <span className="pill-badge">Automático</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-2">
                    Cadastre produtos campeões + preço-alvo. Quando o preço cair na loja, o robô
                    cria a oferta sozinho e avisa você.
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[11px] text-ink-3">Vigia 24h</span>
                  <Link
                    to="/admin/monitor"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                  >
                    <span>Abrir Monitor</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </article>

              <article className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="display inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                      <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-subtle text-ink">
                        <Rss className="h-4 w-4" />
                      </span>
                      <span>Feeds RSS Custom</span>
                    </span>
                    <span className="pill-badge">{customOrTelegramSources.length} custom</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-2">
                    Adicione qualquer blog de achados, portal de hardware ou feed XML. O coletor lê
                    automaticamente no ciclo do Piloto.
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[11px] text-ink-3">XML / Atom / JSON</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewType("rss");
                      setAddDrawerOpen(true);
                    }}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    + Adicionar feed
                  </button>
                </div>
              </article>
            </div>

            <div className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <h3 className="display text-sm font-extrabold text-ink">
                    Todas as fontes configuradas ({filteredSources.length})
                  </h3>
                  <p className="text-xs text-ink-3">
                    Ligue/desligue, ajuste a coleta imediata ou remova fontes que não quer mais.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                  <input
                    type="search"
                    value={sourceSearch}
                    onChange={(e) => setSourceSearch(e.target.value)}
                    placeholder="Buscar fonte por nome ou URL..."
                    className="field-input !min-h-[36px] !py-1.5 !pl-8 text-xs"
                  />
                </div>
              </div>

              {filteredSources.length === 0 ? (
                <div className="p-10 text-center text-sm text-ink-3">
                  Nenhuma fonte cadastrada neste filtro. Ative fontes na aba Gratuitas BR ou
                  adicione uma fonte custom.
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {filteredSources.map((s) => (
                    <li
                      key={s._id}
                      className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-subtle/30 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-ink">{s.name}</span>
                          <span className="pill-badge">
                            {s.type === "telegram_public" ? "Telegram público" : s.type}
                          </span>
                          {s.niche && <span className="pill-badge pill-info">{s.niche}</span>}
                        </div>
                        <p className="truncate font-mono text-[11px] text-ink-3">
                          {s.url || "Manual"}
                        </p>
                        <p className="text-xs text-ink-3">
                          Coletadas: <strong className="num text-ink">{s.totalCollected}</strong> ·
                          Intervalo: <span className="num">{s.intervalMin} min</span>
                          {s.lastCollectedAt
                            ? ` · Última: ${new Date(s.lastCollectedAt).toLocaleString("pt-BR")}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <Switch
                          checked={s.active}
                          aria-label={`Alternar ${s.name}`}
                          onCheckedChange={(checked) => {
                            void updateSource({ id: s._id, active: checked });
                          }}
                        />
                        <button
                          type="button"
                          disabled={collectingId === s._id}
                          onClick={() => void handleCollect(s._id)}
                          className="btn-secondary !min-h-[36px] !px-3 text-xs"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${collectingId === s._id ? "animate-spin" : ""}`}
                          />
                          <span>{collectingId === s._id ? "Coletando..." : "Coletar"}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remover ${s.name}`}
                          onClick={() => void removeSource({ id: s._id })}
                          className="grid h-9 w-9 place-items-center rounded-[10px] border border-line text-ink-3 transition hover:border-err hover:text-err"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* GAVETA: ADICIONAR FONTE RSS / TELEGRAM */}
      <Drawer
        open={addDrawerOpen}
        onClose={() => setAddDrawerOpen(false)}
        eyebrow="NOVA FONTE"
        title="Adicionar fonte RSS, Site ou Telegram"
        subtitle="Cole a URL do feed XML/Atom ou o link/@ de um canal público do Telegram (t.me/nome)."
      >
        <form onSubmit={(e) => void handleAddCustomSource(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">Marca</label>
            <select
              className="field-input"
              value={activeBrandId}
              onChange={(e) => setBrandId(e.target.value)}
            >
              {brands?.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">Tipo de fonte</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewType("rss")}
                className={`h-10 rounded-[10px] border text-xs font-semibold transition ${
                  newType === "rss"
                    ? "border-action bg-action text-action-text"
                    : "border-line bg-surface text-ink-2"
                }`}
              >
                Site / RSS / Promobit
              </button>
              <button
                type="button"
                onClick={() => setNewType("telegram_public")}
                className={`h-10 rounded-[10px] border text-xs font-semibold transition ${
                  newType === "telegram_public"
                    ? "border-action bg-action text-action-text"
                    : "border-line bg-surface text-ink-2"
                }`}
              >
                Canal Público Telegram
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">Nome da fonte</label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                newType === "telegram_public" ? "Ex.: Achados Tech Telegram" : "Ex.: Adrenaline"
              }
              className="field-input"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">
              {newType === "telegram_public" ? "URL ou @ do canal" : "URL do feed ou portal"}
            </label>
            <input
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder={
                newType === "telegram_public" ? "@canal ou https://t.me/canal" : "https://..."
              }
              className="field-input font-mono text-xs"
            />
            {newType === "telegram_public" && (
              <p className="text-[11px] leading-relaxed text-ink-3">
                Telegram: só canal público, lido pela prévia da web, sem login e sem número.
                Grupos e canais privados não funcionam.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-2">Nicho (opcional)</label>
              <select
                value={newNiche}
                onChange={(e) => setNewNiche(e.target.value)}
                className="field-input text-xs"
              >
                <option value="">Classificar pelo título</option>
                {NICHES.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-2">Intervalo (min)</label>
              <input
                type="number"
                min={1}
                max={240}
                value={newInterval}
                onChange={(e) => setNewInterval(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={addingSource || !activeBrandId}
            className="btn-primary w-full"
          >
            <Sparkles className="h-4 w-4" />
            <span>{addingSource ? "Salvando..." : "Salvar fonte"}</span>
          </button>
        </form>
      </Drawer>

      {/* GAVETA: CONECTAR AWIN API */}
      <Drawer
        open={awinDrawerOpen}
        onClose={() => setAwinDrawerOpen(false)}
        eyebrow="API OFICIAL"
        title="Conectar Awin API Oficial"
        subtitle="Salva seu Publisher ID e Token direto no painel — sem precisar editar .env."
      >
        <form onSubmit={(e) => void handleSaveAwin(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">Awin Publisher ID</label>
            <input
              required
              value={awinPublisherId}
              onChange={(e) => setAwinPublisherId(e.target.value)}
              placeholder="Ex: 1459201"
              className="field-input font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-2">Awin OAuth2 API Token</label>
            <input
              required
              type="password"
              value={awinToken}
              onChange={(e) => setAwinToken(e.target.value)}
              placeholder="Cole seu token do painel Awin"
              className="field-input font-mono"
            />
            <p className="text-[11px] text-ink-3">
              Pegue em <strong>ui.awin.com → API Credentials</strong>.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingAwin || !activeBrandId}
            className="btn-primary w-full"
          >
            <Shield className="h-4 w-4" />
            <span>{savingAwin ? "Salvando..." : "Salvar e ativar Awin"}</span>
          </button>
        </form>
      </Drawer>
    </div>
  );
}
