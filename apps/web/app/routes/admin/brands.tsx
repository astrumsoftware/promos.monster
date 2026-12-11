import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { STORE_NAMES, isValidTag, normalizeMLTag, validateMLTag } from "@rastreia.promo/core";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  Palette,
  Plus,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BrandIdentityCard } from "~/components/brands/brand-identity-card";
import { OfferMessageEditor } from "~/components/brands/offer-message-editor";
import { ShopeeApiCard } from "~/components/brands/shopee-api-card";
import { Drawer } from "~/components/ui/drawer";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Contas de Afiliado · Admin" }];
}

type StoreFocus = "todas" | "amazon" | "mercadolivre" | "shopee" | "aliexpress" | "awin";

const STORE_GUIDES: Record<
  Exclude<StoreFocus, "todas">,
  {
    alert?: string;
    steps: string[];
    portalLabel: string;
    portalUrl: string;
    exampleLink: string;
  }
> = {
  mercadolivre: {
    alert:
      "Não fica no Mercado Pago! A tag fica na Central de Afiliados do Mercado Livre (Link Builder).",
    steps: [
      "Acesse a Central de Afiliados do Mercado Livre (botão abaixo) com sua conta.",
      "Clique em «Gerador de links», cole o link de qualquer produto e gere seu link de afiliado.",
      "Abra esse link gerado no navegador, copie a URL longa da barra de endereço (que tem matt_word=... e matt_tool=...) e cole no campo abaixo. O ML precisa dos dois pra creditar a venda, e nós extraímos sozinhos!",
    ],
    portalLabel: "Abrir Gerador de Links do Mercado Livre",
    portalUrl: "https://www.mercadolivre.com.br/afiliados/linkbuilder",
    exampleLink: "https://www.mercadolivre.com.br/...?matt_word=seuusuario&matt_tool=12345678",
  },
  amazon: {
    steps: [
      "Entre no painel Amazon Associados Brasil (botão abaixo).",
      "No canto superior direito, copie seu «ID da loja» (sempre termina com -20, ex: seucanal-20).",
      "Ou cole abaixo qualquer link longo gerado no SiteStripe (?tag=seucanal-20).",
    ],
    portalLabel: "Abrir Amazon Associados",
    portalUrl: "https://associados.amazon.com.br/",
    exampleLink: "https://www.amazon.com.br/dp/B0...?tag=seucanal-20",
  },
  shopee: {
    steps: [
      "Entre no Portal Shopee Afiliados Brasil (botão abaixo).",
      "No menu Conta / Perfil, copie seu «Affiliate ID» numérico (ex: 18392010293).",
      "Ou cole abaixo uma URL expandida da Shopee com utm_source=an_18392010293.",
    ],
    portalLabel: "Abrir Shopee Afiliados",
    portalUrl: "https://affiliate.shopee.com.br/",
    exampleLink: "https://shopee.com.br/...?utm_source=an_18392010293",
  },
  aliexpress: {
    steps: [
      "Acesse o painel AliExpress Portals (botão abaixo).",
      "Copie a sua aff_short_key (a chave da conta no AliExpress Portals). O sistema monta o deep link oficial s.click.aliexpress.com sozinho.",
      "Ou cole o link gerado abaixo que extraímos o código automaticamente.",
    ],
    portalLabel: "Abrir AliExpress Portals",
    portalUrl: "https://portals.aliexpress.com/",
    exampleLink: "https://s.click.aliexpress.com/e/_Dm9x1A",
  },
  awin: {
    steps: [
      "Entre no painel Awin (botão abaixo) com sua conta de Publisher.",
      "No topo da tela, ao lado do seu nome, copie o número do seu «Publisher ID» (ex: 1459201).",
      "Ou cole um link awin1.com/cread.php?awinaffid=1459201 abaixo.",
    ],
    portalLabel: "Abrir Painel Awin",
    portalUrl: "https://ui.awin.com/",
    exampleLink: "https://www.awin1.com/cread.php?awinaffid=1459201",
  },
};

function slugifyBrand(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function AdminBrandsPage() {
  const brands = useQuery(api.brands.list);
  const settings = useQuery(api.settings.getOperational);
  const createBrand = useMutation(api.brands.create);
  const updateBrand = useMutation(api.brands.update);
  const seedDefault = useMutation(api.brands.seedDefault);
  const setSetting = useMutation(api.settings.setSetting);
  const testAffiliateLink = useAction(api.collector.testAffiliateLink);

  const [selectedId, setSelectedId] = useState<Id<"brands"> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [drawerEdit, setDrawerEdit] = useState(false);
  const [focusedStore, setFocusedStore] = useState<StoreFocus>("todas");
  const [drawerIdentity, setDrawerIdentity] = useState(false);
  const [drawerNew, setDrawerNew] = useState(false);

  // New brand form
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [creating, setCreating] = useState(false);

  // Brand tag draft fields inside drawer
  const [amazonTag, setAmazonTag] = useState("");
  const [shopeeId, setShopeeId] = useState("");
  const [mlTag, setMlTag] = useState("");
  const [aliexpressId, setAliexpressId] = useState("");
  const [awinId, setAwinId] = useState("");
  const [awinApiToken, setAwinApiToken] = useState("");
  const [minPrice, setMinPrice] = useState("20");
  const [maxPrice, setMaxPrice] = useState("10000");
  const [blockedWords, setBlockedWords] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Automatic link tag extractor inside drawer
  const [pastedLink, setPastedLink] = useState("");
  const [extractMsg, setExtractMsg] = useState<{ type: "ok" | "warn"; text: string } | null>(null);

  // Live link tester
  const [testUrl, setTestUrl] = useState("");
  const [testingLink, setTestingLink] = useState(false);
  const [testResult, setTestResult] = useState<{
    urlOriginal: string;
    urlAffiliate: string;
    store: string;
    converted: boolean;
    hasOwnTag: boolean;
  } | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [copiedTestUrl, setCopiedTestUrl] = useState(false);

  const selectedBrand =
    (selectedId ? brands?.find((b) => b._id === selectedId) : null) || brands?.[0] || null;

  useEffect(() => {
    if (!selectedBrand) return;
    setAmazonTag(isValidTag(selectedBrand.amazonTag));
    setShopeeId(isValidTag(selectedBrand.shopeeId));
    setMlTag(isValidTag(selectedBrand.mercadolivreTag));
    setAliexpressId(isValidTag(selectedBrand.aliexpressId));
    setAwinId(isValidTag(selectedBrand.awinId));
    setMinPrice(String(selectedBrand.minPrice));
    setMaxPrice(String(selectedBrand.maxPrice));
    setBlockedWords(selectedBrand.blockedWords.join(", "));
    setSaveError(null);
  }, [selectedBrand]);

  function openEditDrawer(focus: StoreFocus) {
    if (!selectedBrand) return;
    setAmazonTag(isValidTag(selectedBrand.amazonTag));
    setShopeeId(isValidTag(selectedBrand.shopeeId));
    setMlTag(isValidTag(selectedBrand.mercadolivreTag));
    setAliexpressId(isValidTag(selectedBrand.aliexpressId));
    setAwinId(isValidTag(selectedBrand.awinId));
    setMinPrice(String(selectedBrand.minPrice));
    setMaxPrice(String(selectedBrand.maxPrice));
    setBlockedWords(selectedBrand.blockedWords.join(", "));
    setAwinApiToken("");
    setPastedLink("");
    setExtractMsg(null);
    setSaveError(null);
    setFocusedStore(focus);
    setDrawerEdit(true);
  }

  function extractTagFromLink(raw: string) {
    setPastedLink(raw);
    setExtractMsg(null);
    const clean = raw.trim();
    if (!clean) return;

    if (/mercadolivre\.com\/sec\/|amzn\.to\/|shope\.ee\/|s\.shopee\.com\.br\//i.test(clean)) {
      setExtractMsg({
        type: "warn",
        text: "Esse link está encurtado. Abra ele numa aba do navegador, copie a URL longa da barra de endereço e cole aqui!",
      });
      return;
    }

    try {
      const u = new URL(clean.startsWith("http") ? clean : `https://${clean}`);
      const p = u.searchParams;

      const mattWord = (p.get("matt_word") || "").trim();
      const mattTool = (p.get("matt_tool") || "").trim();
      if (mattWord || mattTool) {
        const val = mattWord && mattTool ? `${mattWord}:${mattTool}` : mattWord || mattTool;
        setMlTag(val);
        setExtractMsg(
          mattWord && mattTool
            ? {
                type: "ok",
                text: `Mercado Livre extraído: usuário ${mattWord} + ID ${mattTool}. Agora clique em Salvar!`,
              }
            : {
                type: "warn",
                text: `Achei só o ${mattWord ? "matt_word" : "matt_tool"}. O ML precisa dos dois (matt_word e matt_tool) pra creditar a venda: cole o link longo completo do Gerador de Links.`,
              }
        );
        return;
      }

      const amz = p.get("tag");
      if (amz) {
        setAmazonTag(amz.trim());
        setExtractMsg({
          type: "ok",
          text: `Tag Amazon extraída: ${amz.trim()} — agora clique em Salvar!`,
        });
        return;
      }

      const utmShopee = p.get("utm_source") || p.get("af_siteid");
      if (utmShopee && (/shopee/i.test(u.hostname) || /^an_\d+/i.test(utmShopee))) {
        const numId = utmShopee.replace(/^an_/i, "").trim();
        setShopeeId(numId);
        setExtractMsg({
          type: "ok",
          text: `ID Shopee extraído: ${numId} — agora clique em Salvar!`,
        });
        return;
      }

      const awin = p.get("awinaffid") || p.get("awinmid");
      if (awin && /awin/i.test(u.hostname)) {
        setAwinId(awin.trim());
        setExtractMsg({
          type: "ok",
          text: `Publisher ID Awin extraído: ${awin.trim()} — agora clique em Salvar!`,
        });
        return;
      }

      const aliKey = p.get("aff_short_key") || u.pathname.match(/\/e\/(_[A-Za-z0-9]+)/)?.[1];
      if (aliKey) {
        setAliexpressId(aliKey.trim());
        setExtractMsg({
          type: "ok",
          text: `Código AliExpress extraído: ${aliKey.trim()} — agora clique em Salvar!`,
        });
        return;
      }

      setExtractMsg({
        type: "warn",
        text: "Não encontrei um código de afiliado nessa URL. Confira se ela tem matt_tool=, tag=, utm_source=an_ ou awinaffid=.",
      });
    } catch {
      /* user still typing */
    }
  }

  async function handleSaveTags(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBrand) return;
    const mlError = validateMLTag(mlTag);
    if (mlError) {
      setSaveError(mlError);
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      await updateBrand({
        id: selectedBrand._id,
        amazonTag: amazonTag.trim(),
        shopeeId: shopeeId.trim(),
        mercadolivreTag: normalizeMLTag(mlTag),
        aliexpressId: aliexpressId.trim(),
        awinId: awinId.trim(),
        minPrice: Number(minPrice) || 0,
        maxPrice: Number(maxPrice) || 0,
        blockedWords: blockedWords
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      if (awinApiToken.trim()) {
        await setSetting({ key: "awinApiToken", value: awinApiToken.trim() });
        setAwinApiToken("");
      }
      setDrawerEdit(false);
      setNotice("Contas de afiliado salvas com sucesso.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const slug =
        slugifyBrand(newSlug.trim() || newName) || `marca-${Date.now().toString(36).slice(-4)}`;
      const id = await createBrand({
        name: newName.trim(),
        slug,
        handle: newHandle.trim() || undefined,
        niches: [],
        blockedWords: ["usado", "recondicionado"],
        minPrice: 20,
        maxPrice: 10000,
      });
      setSelectedId(id);
      setNewName("");
      setNewSlug("");
      setNewHandle("");
      setDrawerNew(false);
      setNotice("Nova marca criada.");
    } finally {
      setCreating(false);
    }
  }

  async function handleTestLink(e: React.FormEvent) {
    e.preventDefault();
    if (!testUrl.trim()) return;
    setTestingLink(true);
    setTestError(null);
    try {
      const res = await testAffiliateLink({
        brandId: selectedBrand?._id,
        textOrUrl: testUrl.trim(),
      });
      setTestResult(res);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Erro ao testar link.");
    } finally {
      setTestingLink(false);
    }
  }

  function copyTestedUrl(url: string) {
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedTestUrl(true);
    setTimeout(() => setCopiedTestUrl(false), 2000);
  }

  const stores = selectedBrand
    ? [
        {
          id: "amazon" as const,
          name: "Amazon Associados",
          color: "#131921",
          logo: "/logos/amazon.svg",
          lightPill: true,
          value: isValidTag(selectedBrand.amazonTag),
          hint: "Painel Amazon Associados → ID de rastreamento (ex: seunome-20)",
          portal: "https://associados.amazon.com.br/",
        },
        {
          id: "mercadolivre" as const,
          name: "Mercado Livre Afiliados",
          color: "#FFE600",
          logo: "/logos/mercadolivre-oficial.png",
          lightPill: false,
          value: isValidTag(selectedBrand.mercadolivreTag),
          hint: "Central de Afiliados ML → matt_word + matt_tool do Gerador de Links",
          portal: "https://www.mercadolivre.com.br/afiliados",
        },
        {
          id: "shopee" as const,
          name: "Shopee Afiliados",
          color: "#EE4D2D",
          logo: "/logos/shopee.svg",
          lightPill: true,
          value: isValidTag(selectedBrand.shopeeId),
          hint: "Portal Shopee Afiliados → seu ID numérico de afiliado",
          portal: "https://affiliate.shopee.com.br/",
        },
        {
          id: "aliexpress" as const,
          name: "AliExpress Portals",
          color: "#E62E04",
          logo: "/logos/aliexpress.svg",
          lightPill: true,
          value: isValidTag(selectedBrand.aliexpressId),
          hint: "AliExpress Portals → aff_short_key",
          portal: "https://portals.aliexpress.com/",
        },
        {
          id: "awin" as const,
          name: "Awin (Magalu, KaBuM, Nike)",
          color: "#0086FF",
          logo: "/logos/magalu.png",
          lightPill: false,
          value: isValidTag(selectedBrand.awinId),
          hint: "Painel Awin → Publisher ID",
          portal: "https://ui.awin.com/",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Conecte suas tags da Amazon, Mercado Livre, Shopee, AliExpress e Awin. Enquanto uma loja estiver sem tag, o link vai direto pro produto sem inventar nada."
        actions={
          <>
            {brands && brands.length === 0 && (
              <button
                type="button"
                onClick={() => void seedDefault()}
                className="btn-primary h-10 min-h-0 px-4 text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Criar marca padrão</span>
              </button>
            )}
            {selectedBrand && (
              <button
                type="button"
                onClick={() => setDrawerIdentity(true)}
                className="btn-secondary h-10 min-h-0 px-4 text-sm"
              >
                <Palette className="h-4 w-4" />
                <span>Logo e @</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerNew(true)}
              className="btn-secondary h-10 min-h-0 px-4 text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Nova marca</span>
            </button>
            {selectedBrand && (
              <button
                type="button"
                onClick={() => openEditDrawer("todas")}
                className="btn-primary h-10 min-h-0 px-4 text-sm"
              >
                <Edit3 className="h-4 w-4" />
                <span>Todas as tags</span>
              </button>
            )}
          </>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 rounded-[12px] border border-ok/30 bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {selectedBrand && (
        <div className="surface-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            {selectedBrand.logoUrl ? (
              <img
                src={selectedBrand.logoUrl}
                alt={selectedBrand.name}
                className="h-10 w-10 rounded-[10px] border border-line object-cover"
              />
            ) : (
              <div className="grid h-10 w-10 place-items-center rounded-[10px] bg-subtle text-sm font-bold text-ink-2">
                {selectedBrand.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <p className="font-display text-sm font-bold text-ink">{selectedBrand.name}</p>
                {selectedBrand.handle && (
                  <span className="pill-badge font-mono">{selectedBrand.handle}</span>
                )}
              </div>
              <p className="text-xs text-ink-3">
                Shopee Open API:{" "}
                <strong className="text-ink-2">
                  {settings?.hasShopeeApi ? "ligada" : "desligada"}
                </strong>{" "}
                · Awin API:{" "}
                <strong className="text-ink-2">
                  {settings?.hasAwinToken ? "configurada" : "não configurada"}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerIdentity(true)}
            className="text-xs font-semibold text-brand hover:underline"
          >
            Personalizar logo e @ →
          </button>
        </div>
      )}

      {brands && brands.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {brands.map((b) => (
            <button
              key={b._id}
              type="button"
              onClick={() => setSelectedId(b._id)}
              className={`inline-flex items-center gap-2 rounded-[10px] border px-4 py-2 text-sm font-semibold transition ${
                selectedBrand?._id === b._id
                  ? "border-action bg-action text-action-text"
                  : "border-line bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {b.logoUrl && (
                <img src={b.logoUrl} alt="" className="h-4 w-4 rounded object-cover" />
              )}
              <span>{b.name}</span>
            </button>
          ))}
        </div>
      )}

      {selectedBrand ? (
        <>
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => {
              const active = Boolean(store.value);
              return (
                <article
                  key={store.id}
                  className="surface-card surface-card-hover flex flex-col justify-between overflow-hidden"
                >
                  <div
                    className="flex items-center justify-between px-4 py-3"
                    style={{ backgroundColor: store.color }}
                  >
                    <span
                      className={`inline-flex items-center ${
                        store.lightPill ? "rounded-md bg-white px-2.5 py-1" : ""
                      }`}
                    >
                      <img
                        src={store.logo}
                        alt={store.name}
                        className="h-6 w-auto max-w-[125px] object-contain"
                      />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        active
                          ? "bg-white/95 text-[#15803d]"
                          : "bg-white/90 text-[#4B5563]"
                      }`}
                    >
                      {active ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Conectada</span>
                        </>
                      ) : (
                        <>
                          <Circle className="h-3 w-3" />
                          <span>Sem tag</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h2 className="font-display text-sm font-bold text-ink">{store.name}</h2>
                      <div className="mt-3 rounded-[9px] border border-line bg-canvas px-3 py-2.5 font-mono text-xs text-ink">
                        {active ? store.value : "Link sai direto pro produto (sem comissão)"}
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-ink-3">{store.hint}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                      <a
                        href={store.portal}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
                      >
                        <span>Abrir portal</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditDrawer(store.id)}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        {active ? "Alterar tag" : "Conectar agora"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <OfferMessageEditor
            key={selectedBrand._id}
            brandId={selectedBrand._id}
            brandName={selectedBrand.name}
            initialMessageTemplate={selectedBrand.messageTemplate}
            initialTelegramTemplate={selectedBrand.telegramTemplate}
            onSaved={() => {
              setNotice("Modelo de mensagem salvo — já vale para os próximos disparos!");
            }}
          />

          <section className="surface-card p-6">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Testador de link ao vivo
                </h2>
                <p className="text-xs text-ink-3">
                  Cole qualquer link de produto (inclusive encurtados como amzn.to, shope.ee ou mercadolivre.com/sec) para conferir exatamente o link com sua tag que vai sair nos grupos.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleTestLink(e)} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                value={testUrl}
                onChange={(e) => setTestUrl(e.target.value)}
                placeholder="https://www.amazon.com.br/dp/... ou https://amzn.to/..."
                className="field-input flex-1"
              />
              <button
                type="submit"
                disabled={testingLink || !testUrl.trim()}
                className="btn-primary shrink-0"
              >
                <Link2 className="h-4 w-4" />
                <span>{testingLink ? "Convertendo..." : "Testar link"}</span>
              </button>
            </form>

            {testError && (
              <p className="mt-3 rounded-[10px] border border-err/30 bg-err-soft px-3.5 py-2 text-xs font-semibold text-err">
                {testError}
              </p>
            )}

            {testResult && (
              <div className="mt-4 rounded-[12px] border border-line bg-canvas p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    Link final ({STORE_NAMES[testResult.store as keyof typeof STORE_NAMES] || testResult.store})
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`pill-badge ${
                        testResult.hasOwnTag || testResult.converted ? "pill-ok" : "pill-warn"
                      }`}
                    >
                      {testResult.hasOwnTag || testResult.converted
                        ? "Sua tag aplicada"
                        : "Link direto (conecte a tag desta loja)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyTestedUrl(testResult.urlAffiliate)}
                      className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-line-strong bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-subtle"
                    >
                      {copiedTestUrl ? (
                        <Check className="h-3 w-3 text-ok" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedTestUrl ? "Copiado!" : "Copiar"}</span>
                    </button>
                  </div>
                </div>
                <p className="mt-2 break-all font-mono text-[11.5px] text-ink-2">
                  {testResult.urlAffiliate}
                </p>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="surface-card p-10 text-center">
          <p className="text-sm text-ink-2">Nenhuma marca cadastrada ainda.</p>
          <button
            type="button"
            onClick={() => void seedDefault()}
            className="btn-primary mt-4"
          >
            <Plus className="h-4 w-4" />
            <span>Criar marca padrão</span>
          </button>
        </section>
      )}

      {/* Drawer: Edit Store Tags */}
      <Drawer
        open={drawerEdit}
        onClose={() => setDrawerEdit(false)}
        eyebrow="COMISSÕES"
        title={
          focusedStore === "todas"
            ? "Conectar suas tags de afiliado"
            : `Conectar ${stores.find((s) => s.id === focusedStore)?.name || "loja"}`
        }
        subtitle={
          focusedStore === "todas"
            ? "Deixe em branco as lojas que você ainda não usa — o sistema nunca inventa tag."
            : stores.find((s) => s.id === focusedStore)?.hint || "Informe sua tag oficial de afiliado."
        }
      >
        {selectedBrand && (
          <form onSubmit={(e) => void handleSaveTags(e)} className="space-y-4">
            {focusedStore !== "todas" && STORE_GUIDES[focusedStore] && (
              <div className="space-y-3 rounded-[12px] border border-line bg-canvas/80 p-4">
                {STORE_GUIDES[focusedStore].alert && (
                  <p className="rounded-[8px] border border-brand/30 bg-brand-soft px-3 py-2 text-xs font-semibold text-brand">
                    {STORE_GUIDES[focusedStore].alert}
                  </p>
                )}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink">
                    Como pegar seu código em 3 passos
                  </p>
                  <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-2">
                    {STORE_GUIDES[focusedStore].steps.map((step, idx) => (
                      <li key={idx}>
                        <strong className="text-ink">{idx + 1}.</strong> {step}
                      </li>
                    ))}
                  </ol>
                </div>
                <a
                  href={STORE_GUIDES[focusedStore].portalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  <span>{STORE_GUIDES[focusedStore].portalLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <div className="border-t border-line pt-3">
                  <label className="mb-1 block text-xs font-semibold text-ink">
                    Não sabe o código? Cole aqui um link que você gerou lá:
                  </label>
                  <input
                    value={pastedLink}
                    onChange={(e) => extractTagFromLink(e.target.value)}
                    placeholder={STORE_GUIDES[focusedStore].exampleLink}
                    className="field-input min-h-0 py-2 font-mono text-xs"
                  />
                  {extractMsg && (
                    <p
                      className={`mt-1.5 text-xs font-medium ${
                        extractMsg.type === "ok" ? "text-ok" : "text-brand"
                      }`}
                    >
                      {extractMsg.text}
                    </p>
                  )}
                </div>
              </div>
            )}

            {(focusedStore === "todas" || focusedStore === "amazon") && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Amazon (tag de associado)
                </label>
                <input
                  value={amazonTag}
                  onChange={(e) => setAmazonTag(e.target.value)}
                  placeholder="ex: meucanal-20"
                  className="field-input font-mono text-sm"
                />
              </div>
            )}

            {(focusedStore === "todas" || focusedStore === "mercadolivre") && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Mercado Livre (matt_word:matt_tool)
                </label>
                <input
                  value={mlTag}
                  onChange={(e) => setMlTag(e.target.value)}
                  placeholder="seuusuario:12345678 (ou cole o link do ML)"
                  className="field-input font-mono text-sm"
                />
              </div>
            )}

            {(focusedStore === "todas" || focusedStore === "shopee") && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  Shopee (Affiliate ID)
                </label>
                <input
                  value={shopeeId}
                  onChange={(e) => setShopeeId(e.target.value)}
                  placeholder="ex: 18392010293"
                  className="field-input font-mono text-sm"
                />
                <ShopeeApiCard />
              </div>
            )}

            {(focusedStore === "todas" || focusedStore === "aliexpress") && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-2">
                  AliExpress (aff_short_key)
                </label>
                <input
                  value={aliexpressId}
                  onChange={(e) => setAliexpressId(e.target.value)}
                  placeholder="ex: _Dm9x1A"
                  className="field-input font-mono text-sm"
                />
              </div>
            )}

            {(focusedStore === "todas" || focusedStore === "awin") && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">
                    Awin (Publisher ID)
                  </label>
                  <input
                    value={awinId}
                    onChange={(e) => setAwinId(e.target.value)}
                    placeholder="ex: 1459201"
                    className="field-input font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">
                    Awin API Token (opcional — sincronização de vendas)
                  </label>
                  <input
                    type="password"
                    value={awinApiToken}
                    onChange={(e) => setAwinApiToken(e.target.value)}
                    placeholder={
                      settings?.hasAwinToken ? "Token salvo (deixe vazio para manter)" : "Cole o token Awin"
                    }
                    className="field-input font-mono text-sm"
                  />
                </div>
              </div>
            )}

            {focusedStore === "todas" && (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-2">
                      Preço mínimo (R$)
                    </label>
                    <input
                      type="number"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      className="field-input font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-2">
                      Preço máximo (R$)
                    </label>
                    <input
                      type="number"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      className="field-input font-mono text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">
                    Palavras bloqueadas (separadas por vírgula)
                  </label>
                  <input
                    value={blockedWords}
                    onChange={(e) => setBlockedWords(e.target.value)}
                    placeholder="usado, recondicionado, peca de reposicao"
                    className="field-input text-sm"
                  />
                </div>
              </div>
            )}

            {saveError && (
              <p className="rounded-[10px] border border-err/30 bg-err-soft px-3 py-2 text-xs font-semibold text-err">
                {saveError}
              </p>
            )}

            <button type="submit" disabled={saving} className="btn-primary w-full">
              <Save className="h-4 w-4" />
              <span>{saving ? "Salvando..." : "Salvar"}</span>
            </button>
          </form>
        )}
      </Drawer>

      {/* Drawer: Logo & Handle */}
      <Drawer
        open={drawerIdentity}
        onClose={() => setDrawerIdentity(false)}
        eyebrow="IDENTIDADE"
        title="Sua Logo e @"
        subtitle="Aparece na vitrine pública, no menu lateral, cards 9:16 e artes de cupom."
      >
        {selectedBrand && (
          <BrandIdentityCard
            brandId={selectedBrand._id}
            brandName={selectedBrand.name}
            initialHandle={selectedBrand.handle || settings?.brandHandle || "@rastreiapromo"}
            initialLogoUrl={selectedBrand.logoUrl || settings?.logoUrl || ""}
            onSaved={() => {
              setNotice("Identidade visual (logo e @) salva!");
            }}
          />
        )}
      </Drawer>

      {/* Drawer: New Brand */}
      <Drawer
        open={drawerNew}
        onClose={() => setDrawerNew(false)}
        eyebrow="NOVA OPERAÇÃO"
        title="Nova marca"
        subtitle="Crie outra operação com tags, logo, @ e template separados."
      >
        <form onSubmit={(e) => void handleCreateBrand(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">Nome da marca</label>
            <input
              required
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (!newSlug) {
                  /* keep auto slug derived on submit unless user overrides */
                }
              }}
              placeholder="Ex: Achados Casa"
              className="field-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">Slug (opcional)</label>
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder={slugifyBrand(newName) || "achados-casa"}
              className="field-input font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">@ da marca (opcional)</label>
            <input
              value={newHandle}
              onChange={(e) => setNewHandle(e.target.value)}
              placeholder="@achadoscasa"
              className="field-input font-mono text-sm"
            />
          </div>
          <button type="submit" disabled={creating} className="btn-primary w-full">
            <Plus className="h-4 w-4" />
            <span>{creating ? "Criando..." : "Criar marca"}</span>
          </button>
        </form>
      </Drawer>
    </div>
  );
}
