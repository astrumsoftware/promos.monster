import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { NICHES, STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  Bell,
  ExternalLink,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { SITE_NAME, SITE_URL, buildMeta, serializeJsonLd } from "~/lib/seo";

const TRACK_DESCRIPTION =
  "Monitore preços por link direto de produto ou receba alertas automáticos por categoria e palavra-chave quando o valor cair.";

const TRACK_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: `Rastrear Preços · ${SITE_NAME}`,
  url: `${SITE_URL}/rastrear`,
  applicationCategory: "ShoppingApplication",
  operatingSystem: "All",
  inLanguage: "pt-BR",
  description: TRACK_DESCRIPTION,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "BRL",
  },
};

export function meta() {
  return buildMeta({
    title: `Rastrear Preços e Categorias · ${SITE_NAME}`,
    description: TRACK_DESCRIPTION,
    path: "/rastrear",
    imageAlt: `${SITE_NAME} — Alertas e monitoramento de preços`,
  });
}

export default function TrackPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(TRACK_SCHEMA) }}
      />
      <TrackPageContent />
    </>
  );
}

function TrackPageContent() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.viewer, isAuthenticated ? {} : "skip");
  const ensureProfile = useMutation(api.users.ensureProfile);
  const updatePrefs = useMutation(api.users.updateNotificationPrefs);

  const myMonitors = useQuery(api.monitors.listMyMonitors, isAuthenticated && viewer ? {} : "skip");
  const myCategories = useQuery(api.monitors.listMyCategories, isAuthenticated && viewer ? {} : "skip");
  const myAlerts = useQuery(api.monitors.listMyAlerts, isAuthenticated && viewer ? {} : "skip");

  const addWebMonitor = useAction(api.monitorWorker.addWebMonitor);
  const checkMonitorNow = useAction(api.monitorWorker.checkMonitorNow);
  const removeMyMonitor = useMutation(api.monitors.removeMyMonitor);
  const toggleMyCategory = useMutation(api.monitors.toggleMyCategory);
  const addMyKeywordAlert = useMutation(api.monitors.addMyKeywordAlert);
  const removeMyCategory = useMutation(api.monitors.removeMyCategory);

  const [productUrl, setProductUrl] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [notifyOnDrop, setNotifyOnDrop] = useState(true);
  const [addingMonitor, setAddingMonitor] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [monitorError, setMonitorError] = useState<string | null>(null);

  const [keyword, setKeyword] = useState("");
  const [keywordMaxPrice, setKeywordMaxPrice] = useState("");

  useEffect(() => {
    if (viewer && !viewer.profile) {
      void ensureProfile();
    }
  }, [viewer, ensureProfile]);

  if (authLoading || (isAuthenticated && viewer === undefined)) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Carregando seus alertas...
      </div>
    );
  }

  if (!isAuthenticated || !viewer) {
    return (
      <div className="mx-auto max-w-md py-12">
        <Card>
          <CardHeader>
            <CardTitle>Entre para rastrear ofertas</CardTitle>
            <CardDescription>
              É necessário estar autenticado para salvar links monitorados e alertas de categoria.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link to="/entrar">Entrar ou criar conta</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const notifyBrowser = viewer.profile?.notifyBrowser ?? false;
  const notifyEmail = viewer.profile?.notifyEmail ?? false;

  const activeNicheIds = new Set(
    (myCategories || []).map((c) => c.nicheId || "").filter(Boolean)
  );
  const keywordAlerts = (myCategories || []).filter((c) => Boolean(c.keyword));

  async function handleAddMonitor(e: React.FormEvent) {
    e.preventDefault();
    if (!productUrl.trim()) return;
    setAddingMonitor(true);
    setMonitorError(null);
    try {
      await addWebMonitor({
        url: productUrl.trim(),
        targetPrice: targetPrice ? Number(targetPrice) : 0,
        notifyOnDrop,
      });
      setProductUrl("");
      setTargetPrice("");
    } catch (err) {
      setMonitorError(err instanceof Error ? err.message : "Erro ao adicionar monitoramento.");
    } finally {
      setAddingMonitor(false);
    }
  }

  async function handleCheckNow(monitorId: Id<"priceMonitors">) {
    setCheckingId(monitorId);
    try {
      await checkMonitorNow({ monitorId });
    } finally {
      setCheckingId(null);
    }
  }

  async function handleAddKeyword(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim()) return;
    await addMyKeywordAlert({
      keyword: keyword.trim(),
      maxPrice: keywordMaxPrice ? Number(keywordMaxPrice) : 0,
    });
    setKeyword("");
    setKeywordMaxPrice("");
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">ALERTAS DE PREÇO E CATEGORIAS</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Monitor de Preços<span className="text-brand">.</span>
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-2">
            Cole um link de produto ou assine categorias para ser avisado quando o preço cair.
          </p>
        </div>
        <Badge variant="outline">Conectado como {viewer.email}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Canais de notificação (Web)</CardTitle>
          <CardDescription>
            Quedas e ofertas ficam no histórico desta página. O aviso no navegador e por e-mail ainda não sai daqui — a escolha fica salva para quando o envio ligar.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-3">
              <Bell className="size-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Notificação no navegador</p>
                <p className="text-xs text-muted-foreground">Preferência salva. Envio ainda inativo.</p>
              </div>
            </div>
            <Switch
              checked={notifyBrowser}
              onCheckedChange={(checked) => {
                void updatePrefs({ notifyBrowser: checked, notifyEmail });
              }}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-3">
              <Mail className="size-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Notificação por e-mail</p>
                <p className="text-xs text-muted-foreground">
                  Preferência salva para {viewer.email}. Envio ainda inativo.
                </p>
              </div>
            </div>
            <Switch
              checked={notifyEmail}
              onCheckedChange={(checked) => {
                void updatePrefs({ notifyBrowser, notifyEmail: checked });
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="link" className="space-y-4">
        <TabsList className="h-auto w-full justify-start overflow-x-auto">
          <TabsTrigger value="link">Monitorar produto</TabsTrigger>
          <TabsTrigger value="categories">Categorias</TabsTrigger>
          <TabsTrigger value="history">
            Histórico ({myAlerts?.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="link" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Link2 className="size-4 text-primary" />
                Colar link do produto
              </CardTitle>
              <CardDescription>
                Suporta Amazon, Mercado Livre, Shopee e AliExpress. Verificação automática a cada 15 minutos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddMonitor} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="product-url">URL do produto</Label>
                    <Input
                      id="product-url"
                      type="url"
                      required
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://www.amazon.com.br/dp/..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="target-price">Preço alvo (opcional)</Label>
                    <Input
                      id="target-price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(e.target.value)}
                      placeholder="Qualquer queda"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={notifyOnDrop} onCheckedChange={setNotifyOnDrop} />
                    Avisar em qualquer queda de preço
                  </label>
                  <Button type="submit" disabled={addingMonitor || !productUrl.trim()}>
                    {addingMonitor ? "Lendo produto…" : "Monitorar produto"}
                  </Button>
                </div>
                {monitorError && (
                  <p className="text-sm text-destructive" role="alert">
                    {monitorError}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {myMonitors && myMonitors.length === 0 && (
              <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhum produto monitorado. Cole um link acima para acompanhar o preço.
              </p>
            )}
            {myMonitors?.map((m) => (
              <Card key={m._id} className="py-4">
                <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    {m.imageUrl && (
                      <img
                        src={m.imageUrl}
                        alt={m.title}
                        className="size-14 shrink-0 rounded-md border bg-white object-contain p-1"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {STORE_NAMES[(m.store as DetectedStore) || "outra"] || m.store}
                        </Badge>
                        <Badge variant={m.status === "target_hit" ? "default" : "secondary"}>
                          {m.status === "target_hit" ? "Alvo atingido" : "Monitorando"}
                        </Badge>
                      </div>
                      <p className="truncate font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Atual: {m.currentPrice > 0 ? formatBRL(m.currentPrice) : "—"} · Menor:{" "}
                        {m.lowestPrice > 0 ? formatBRL(m.lowestPrice) : "—"} · Alvo:{" "}
                        {m.targetPrice > 0 ? formatBRL(m.targetPrice) : "Qualquer queda"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={checkingId === m._id}
                      onClick={() => void handleCheckNow(m._id)}
                    >
                      <RefreshCw
                        className={`size-3.5 ${checkingId === m._id ? "animate-spin" : ""}`}
                      />
                      Checar
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover monitoramento de ${m.title}`}
                      onClick={() => void removeMyMonitor({ id: m._id })}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="categories" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Categorias predefinidas</CardTitle>
              <CardDescription>
                Clique nas categorias para ativar/desativar alertas automáticos de promoções.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {NICHES.map((niche) => {
                  const active = activeNicheIds.has(niche.id);
                  return (
                    <Button
                      key={niche.id}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() => void toggleMyCategory({ nicheId: niche.id })}
                    >
                      {niche.name}
                    </Button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {activeNicheIds.size} categoria(s) ativa(s).
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Alertas por palavra-chave</CardTitle>
              <CardDescription>
                Receba alerta quando surgir uma oferta contendo o produto desejado (ex.: &ldquo;airfryer&rdquo;, &ldquo;rtx 4060&rdquo;).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddKeyword} className="flex flex-col gap-2 sm:flex-row">
                <Input
                  aria-label="Palavra-chave do alerta"
                  placeholder="Nome do produto ou palavra-chave"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                />
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  className="sm:w-44"
                  aria-label="Preço máximo opcional"
                  placeholder="Preço máx. (opcional)"
                  value={keywordMaxPrice}
                  onChange={(e) => setKeywordMaxPrice(e.target.value)}
                />
                <Button type="submit">
                  <Plus className="size-4" /> Adicionar
                </Button>
              </form>

              <div className="space-y-2">
                {myCategories && keywordAlerts.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma palavra-chave. Ex.: airfryer, rtx 4060.
                  </p>
                )}
                {keywordAlerts.map((k) => (
                  <div
                    key={k._id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium">{k.keyword}</span>
                      {k.maxPrice > 0 && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          até {formatBRL(k.maxPrice)}
                        </span>
                      )}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover alerta ${k.keyword}`}
                      onClick={() => void removeMyCategory({ id: k._id })}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Alertas disparados</CardTitle>
              <CardDescription>
                Ofertas e quedas de preço que corresponderam aos seus monitoramentos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!myAlerts || myAlerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum alerta disparado ainda.</p>
              ) : (
                <div className="space-y-2">
                  {myAlerts.map((a) => (
                    <div
                      key={a._id}
                      className="flex flex-col justify-between gap-2 rounded-md border px-3 py-2 text-sm sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.detail} · {new Date(a.createdAt).toLocaleString("pt-BR")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {a.price > 0 && <Badge>{formatBRL(a.price)}</Badge>}
                        {a.url && (
                          <Button size="sm" variant="outline" asChild>
                            <a href={a.url} target="_blank" rel="noreferrer sponsored">
                              Abrir <ExternalLink className="size-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
