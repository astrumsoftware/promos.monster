import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { Image, Plus, RefreshCw, Share2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export function meta() {
  return [{ title: "Redes (Buffer) & Arte · Admin" }];
}

export default function AdminRedesPage() {
  const brands = useQuery(api.brands.list);
  const accounts = useQuery(api.channels.listBufferAccounts);
  const allChannels = useQuery(api.channels.list, {});
  const config = useQuery(api.settings.getSocialAndStoryConfig);

  const saveBufferAccount = useAction(api.dispatcher.saveBufferAccount);
  const listBufferChannels = useAction(api.dispatcher.listBufferAccountChannels);
  const previewStoryArt = useAction(api.dispatcher.previewStoryArt);
  const removeBufferAccount = useMutation(api.channels.removeBufferAccount);
  const upsertBufferChannel = useMutation(api.channels.upsertBufferChannel);
  const setSetting = useMutation(api.settings.setSetting);

  const [brandId, setBrandId] = useState("");
  const [accountName, setAccountName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<
    Awaited<ReturnType<typeof listBufferChannels>> | null
  >(null);
  const [loadingChannels, setLoadingChannels] = useState(false);

  const [level, setLevel] = useState<"all" | "good" | "hot" | "custom">("good");
  const [minScore, setMinScore] = useState("60");
  const [dailyLimit, setDailyLimit] = useState("8");
  const [scheduleStart, setScheduleStart] = useState("09:00");
  const [scheduleEnd, setScheduleEnd] = useState("22:00");
  const [noRepeatDays, setNoRepeatDays] = useState("7");

  const [storyLayout, setStoryLayout] = useState<"card" | "vitrine" | "tag">("card");
  const [storyTheme, setStoryTheme] = useState<"light" | "dark">("light");
  const [storyColor, setStoryColor] = useState("#b45309");
  const [storyHandle, setStoryHandle] = useState("");
  const [storyCta, setStoryCta] = useState("ENTRE NO NOSSO GRUPO");
  const [storySubCta, setStorySubCta] = useState("link na bio");
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);

  useEffect(() => {
    if (!config) return;
    setLevel(config.socialRules.level);
    setMinScore(String(config.socialRules.minScore));
    setDailyLimit(String(config.socialRules.dailyLimit));
    setScheduleStart(config.socialRules.scheduleStart);
    setScheduleEnd(config.socialRules.scheduleEnd);
    setNoRepeatDays(String(config.socialRules.noRepeatDays));

    setStoryLayout(config.storyTemplate.layout);
    setStoryTheme(config.storyTemplate.theme);
    setStoryColor(config.storyTemplate.color);
    setStoryHandle(config.storyTemplate.handle);
    setStoryCta(config.storyTemplate.cta);
    setStorySubCta(config.storyTemplate.subCta);
  }, [config]);

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;
  const connectedDestIds = new Set(
    (allChannels || []).filter((c) => c.provider === "buffer").map((c) => c.destinationId)
  );

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccountError(null);
    try {
      await saveBufferAccount({ name: accountName, apiKey });
      setAccountName("");
      setApiKey("");
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "Erro ao salvar conta Buffer.");
    }
  }

  async function handleFetchChannels() {
    setLoadingChannels(true);
    try {
      setDiscovered(await listBufferChannels({}));
    } finally {
      setLoadingChannels(false);
    }
  }

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    await setSetting({
      key: "socialRules",
      value: {
        level,
        minScore: Number(minScore) || 60,
        niches: config?.socialRules.niches || [],
        stores: config?.socialRules.stores || [],
        minDiscount: config?.socialRules.minDiscount || 0,
        minPrice: config?.socialRules.minPrice || 0,
        maxPrice: config?.socialRules.maxPrice || 0,
        dailyLimit: Number(dailyLimit) || 8,
        scheduleStart,
        scheduleEnd,
        noRepeatDays: Number(noRepeatDays) || 7,
      },
    });
  }

  function currentTemplate() {
    return {
      layout: storyLayout,
      theme: storyTheme,
      color: storyColor,
      logo: config?.storyTemplate.logo || "",
      logoPosition: config?.storyTemplate.logoPosition || "center",
      logoHeight: config?.storyTemplate.logoHeight || 110,
      handle: storyHandle,
      cta: storyCta,
      subCta: storySubCta,
    };
  }

  async function handleSaveStory(e: React.FormEvent) {
    e.preventDefault();
    await setSetting({ key: "storyTemplate", value: currentTemplate() });
  }

  async function handleGeneratePreview() {
    setGeneratingPreview(true);
    try {
      const res = await previewStoryArt({
        title: "Fone Bluetooth JBL Tune 520BT com Microfone e Bateria 57h",
        store: "amazon",
        price: 179.9,
        oldPrice: 299.9,
        discountPct: 40,
        coupon: "JBL10",
        template: currentTemplate(),
      });
      setPreviewUri(res.dataUri);
    } finally {
      setGeneratingPreview(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Redes Sociais (Buffer) &amp; Arte</h1>
        <p className="text-sm text-muted-foreground">
          Instagram Stories, X, Threads, Bluesky, Mastodon, Facebook e LinkedIn via Buffer API.
        </p>
      </div>

      <Tabs defaultValue="accounts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="accounts">Contas &amp; Canais</TabsTrigger>
          <TabsTrigger value="rules">Regras de Qualidade</TabsTrigger>
          <TabsTrigger value="story">Arte dos Stories</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Share2 className="size-4 text-primary" />
                Conectar conta do Buffer
              </CardTitle>
              <CardDescription>
                Gere sua API Key em Buffer → Settings → API e cole aqui.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSaveAccount} className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Nome (ex.: Conta Principal)"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                />
                <Input
                  required
                  type="password"
                  placeholder="Buffer API Key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <Button type="submit">
                  <Plus className="size-4" /> Conectar conta
                </Button>
              </form>
              {accountError && <p className="text-sm text-destructive">{accountError}</p>}

              <div className="space-y-2">
                {accounts?.map((acc) => (
                  <div
                    key={acc._id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium">{acc.name}</span>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">
                        {acc.maskedKey}
                      </span>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => void removeBufferAccount({ id: acc._id })}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Canais disponíveis no Buffer</CardTitle>
                <CardDescription>
                  Selecione a marca e ligue os canais desejados na esteira.
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={() => void handleFetchChannels()} disabled={loadingChannels}>
                <RefreshCw className={`size-3.5 ${loadingChannels ? "animate-spin" : ""}`} />
                Buscar canais
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="max-w-xs space-y-1">
                <Label>Marca destino</Label>
                <select
                  className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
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

              {discovered?.channels.map((c) => {
                const connected = connectedDestIds.has(c.id);
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{c.network}</Badge>
                      <span className="font-medium">{c.name}</span>
                      {c.reminderOnly && <Badge variant="secondary">Só lembrete</Badge>}
                      {c.locked && <Badge variant="destructive">Bloqueado</Badge>}
                    </div>
                    <Button
                      size="sm"
                      variant={connected ? "secondary" : "default"}
                      disabled={!activeBrandId || !c.supported || c.locked}
                      onClick={() => {
                        void upsertBufferChannel({
                          brandId: activeBrandId,
                          bufferAccountId: c.accountId as Id<"bufferAccounts">,
                          destinationId: c.id,
                          network: c.network as any,
                          name: `${c.network} · ${c.name}`,
                        });
                      }}
                    >
                      {connected ? "Conectado" : "Ligar na esteira"}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rules">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filtro de qualidade das redes</CardTitle>
              <CardDescription>
                Controla nota mínima (0–100), limite diário por canal e janela anti-repetição.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveRules} className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Nível</Label>
                  <select
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    value={level}
                    onChange={(e) => setLevel(e.target.value as any)}
                  >
                    <option value="all">Tudo (0+)</option>
                    <option value="good">Boas (60+)</option>
                    <option value="hot">Bombas (80+)</option>
                    <option value="custom">Personalizado</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Nota mínima</Label>
                  <Input
                    type="number"
                    value={minScore}
                    onChange={(e) => setMinScore(e.target.value)}
                    disabled={level !== "custom"}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Posts/dia por canal</Label>
                  <Input
                    type="number"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Início</Label>
                  <Input value={scheduleStart} onChange={(e) => setScheduleStart(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Fim</Label>
                  <Input value={scheduleEnd} onChange={(e) => setScheduleEnd(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Não repetir produto (dias)</Label>
                  <Input
                    type="number"
                    value={noRepeatDays}
                    onChange={(e) => setNoRepeatDays(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit">Salvar regras</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="story">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Image className="size-4 text-primary" />
                  Modelo da arte (1080×1920)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveStory} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Layout</Label>
                      <select
                        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                        value={storyLayout}
                        onChange={(e) => setStoryLayout(e.target.value as any)}
                      >
                        <option value="card">Cartão</option>
                        <option value="vitrine">Vitrine</option>
                        <option value="tag">Etiqueta</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Tema</Label>
                      <select
                        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                        value={storyTheme}
                        onChange={(e) => setStoryTheme(e.target.value as any)}
                      >
                        <option value="light">Claro</option>
                        <option value="dark">Escuro</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Cor destaque (#rrggbb)</Label>
                      <Input value={storyColor} onChange={(e) => setStoryColor(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>@ do perfil</Label>
                      <Input
                        value={storyHandle}
                        onChange={(e) => setStoryHandle(e.target.value)}
                        placeholder="@promosmonster"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Chamada principal</Label>
                    <Input value={storyCta} onChange={(e) => setStoryCta(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Subchamada</Label>
                    <Input value={storySubCta} onChange={(e) => setStorySubCta(e.target.value)} />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit">Salvar modelo</Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={generatingPreview}
                      onClick={() => void handleGeneratePreview()}
                    >
                      {generatingPreview ? "Gerando JPEG..." : "Gerar prévia"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Prévia em JPEG</CardTitle>
              </CardHeader>
              <CardContent className="flex min-h-80 items-center justify-center">
                {previewUri ? (
                  <img
                    src={previewUri}
                    alt="Prévia do Story"
                    className="max-h-[480px] rounded-xl border shadow-sm"
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Clique em &ldquo;Gerar prévia&rdquo; para renderizar o Story via Convex.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
