import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { SHORT_LINK_STORES, formatBRL } from "@promos.monster/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { BarChart3, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Rastreamento & Conversões · Admin" }];
}

export default function AdminRastreamentoPage() {
  const channels = useQuery(api.channels.list, {});
  const clickStats = useQuery(api.tracking.getClickStats, { days: 30 });
  const sales = useQuery(api.tracking.listSales, { days: 30 });
  const config = useQuery(api.settings.getSocialAndStoryConfig);

  const [selectedChannelId, setSelectedChannelId] = useState("");
  const activeChannelId = (selectedChannelId || channels?.[0]?._id || "") as Id<"channels">;
  const chTracking = useQuery(
    api.tracking.getChannelTracking,
    activeChannelId ? { channelId: activeChannelId } : "skip"
  );

  const saveChannelTracking = useMutation(api.tracking.saveChannelTracking);
  const setSetting = useMutation(api.settings.setSetting);
  const syncSales = useAction(api.salesSync.syncSales);

  const [amazonTag, setAmazonTag] = useState("");
  const [mlLink, setMlLink] = useState("");
  const [subId, setSubId] = useState("");
  const [shortEnabled, setShortEnabled] = useState(false);
  const [shortBaseUrl, setShortBaseUrl] = useState("");
  const [shortStores, setShortStores] = useState<string[]>(["shopee", "aliexpress"]);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!chTracking) return;
    setAmazonTag(chTracking.amazonTag);
    setSubId(chTracking.isAutoSubId ? "" : chTracking.subId);
  }, [chTracking]);

  useEffect(() => {
    if (!config) return;
    setShortEnabled(config.customShortLink.enabled);
    setShortBaseUrl(config.customShortLink.baseUrl);
    setShortStores(config.customShortLink.stores);
  }, [config]);

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!activeChannelId) return;
    await saveChannelTracking({
      channelId: activeChannelId,
      amazonTag,
      mlLink: mlLink || undefined,
      subId,
    });
    setMlLink("");
  }

  async function handleSaveShortLink(e: React.FormEvent) {
    e.preventDefault();
    await setSetting({
      key: "customShortLinkConfig",
      value: {
        enabled: shortEnabled,
        baseUrl: shortBaseUrl.trim().replace(/\/+$/, ""),
        stores: shortStores,
      },
    });
  }

  async function handleSyncSales() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const r = await syncSales({});
      setSyncMsg(
        `Awin: ${r.awin.sales} venda(s) ${r.awin.error || r.awin.skipped || ""} · Shopee: ${r.shopee.sales} venda(s) ${r.shopee.error || r.shopee.skipped || ""}`
      );
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Rastreamento &amp; Conversões</h1>
          <p className="text-sm text-muted-foreground">
            Sub-IDs por canal, links curtos (/l/:codigo) no Worker e vendas da Shopee/Awin.
          </p>
        </div>
        <Button onClick={() => void handleSyncSales()} disabled={syncing}>
          <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
          Sincronizar vendas
        </Button>
      </div>

      {syncMsg && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="py-3 text-sm">{syncMsg}</CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Cliques (30d)</CardDescription>
            <CardTitle className="text-2xl">{clickStats?.total ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Únicos (30d)</CardDescription>
            <CardTitle className="text-2xl">{clickStats?.unique ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Celular</CardDescription>
            <CardTitle className="text-2xl">{clickStats?.mobile ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Vendas (30d)</CardDescription>
            <CardTitle className="text-2xl">{sales?.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sub-ID e etiquetas por canal</CardTitle>
          </CardHeader>
          <CardContent>
            {!channels || channels.length === 0 ? (
              <p className="text-sm text-muted-foreground">Cadastre um canal primeiro.</p>
            ) : (
              <form onSubmit={handleSaveTracking} className="space-y-3">
                <div className="space-y-1">
                  <Label>Canal</Label>
                  <select
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    value={activeChannelId}
                    onChange={(e) => setSelectedChannelId(e.target.value)}
                  >
                    {channels.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Tag Amazon do canal</Label>
                  <Input
                    value={amazonTag}
                    onChange={(e) => setAmazonTag(e.target.value)}
                    placeholder="seunome-tg-20"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Link ML com etiqueta do canal</Label>
                  <Input
                    value={mlLink}
                    onChange={(e) => setMlLink(e.target.value)}
                    placeholder="Cole o link com matt_word= e matt_tool="
                  />
                </div>
                <div className="space-y-1">
                  <Label>Sub-ID Shopee / Awin (automático: {chTracking?.subId})</Label>
                  <Input
                    value={subId}
                    onChange={(e) => setSubId(e.target.value)}
                    placeholder="Deixe vazio para usar o automático"
                  />
                </div>
                <Button type="submit" size="sm">
                  Salvar rastreio do canal
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Link curto próprio (/l/:codigo)</CardTitle>
            <CardDescription>
              Amazon nunca usa redirecionamento. Apenas as lojas marcadas abaixo passam pelo link curto.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveShortLink} className="space-y-4">
              <div className="flex items-center justify-between rounded-md border p-3">
                <span className="text-sm font-medium">Ativar link curto no Worker</span>
                <Switch checked={shortEnabled} onCheckedChange={setShortEnabled} />
              </div>
              <div className="space-y-1">
                <Label>Domínio público</Label>
                <Input
                  value={shortBaseUrl}
                  onChange={(e) => setShortBaseUrl(e.target.value)}
                  placeholder="https://promos.monster"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SHORT_LINK_STORES.map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="sm"
                    variant={shortStores.includes(st) ? "default" : "outline"}
                    onClick={() =>
                      setShortStores((prev) =>
                        prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                      )
                    }
                  >
                    {st}
                  </Button>
                ))}
              </div>
              <Button type="submit" size="sm">
                Salvar configuração
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="size-4 text-primary" />
            Vendas sincronizadas
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!sales || sales.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma venda sincronizada ainda.</p>
          ) : (
            <div className="space-y-2">
              {sales.slice(0, 50).map((s) => (
                <div
                  key={s._id}
                  className="flex flex-col justify-between gap-1 rounded-md border px-3 py-2 text-xs sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{s.store}</Badge>
                    {s.subId && <Badge variant="secondary">{s.subId}</Badge>}
                    <span className="font-medium">{s.product}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span>Venda: {formatBRL(s.amount)}</span>
                    <span className="font-semibold text-primary">
                      Comissão: {formatBRL(s.commission)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
