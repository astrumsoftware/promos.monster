import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { Download, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Fontes · Admin" }];
}

export default function AdminFontesPage() {
  const brands = useQuery(api.brands.list);
  const sources = useQuery(api.sources.list, {});

  const createSource = useMutation(api.sources.create);
  const updateSource = useMutation(api.sources.update);
  const removeSource = useMutation(api.sources.remove);
  const seedDefaults = useMutation(api.sources.seedDefaults);
  const collectSource = useAction(api.collector.collectSource);

  const [brandId, setBrandId] = useState<string>("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"rss" | "telegram_public">("rss");
  const [url, setUrl] = useState("");
  const [intervalMin, setIntervalMin] = useState("15");
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrandId || !url.trim()) return;
    await createSource({
      brandId: activeBrandId,
      name: name.trim() || url.trim(),
      type,
      url: url.trim(),
      intervalMin: Number(intervalMin) || 15,
    });
    setName("");
    setUrl("");
  }

  async function handleCollect(sourceId: Id<"sources">) {
    setCollectingId(sourceId);
    setLastResult(null);
    try {
      const res = await collectSource({ sourceId });
      setLastResult(
        `${res.sourceName}: ${res.added} nova(s), ${res.duplicates} duplicada(s), ${res.coupons} cupom(ns)${
          res.error ? ` — Aviso: ${res.error}` : ""
        }`
      );
    } finally {
      setCollectingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fontes de Coleta</h1>
          <p className="text-sm text-muted-foreground">
            Promobit, Pechinchou, Awin, feeds RSS e canais públicos do Telegram (t.me/s/).
          </p>
        </div>
        {activeBrandId && (
          <Button variant="outline" onClick={() => void seedDefaults({ brandId: activeBrandId })}>
            <Download className="size-4" /> Carregar fontes padrão
          </Button>
        )}
      </div>

      {lastResult && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="py-3 text-sm">{lastResult}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Adicionar nova fonte</CardTitle>
          <CardDescription>
            Informe a URL do feed/agregador ou o @canal público do Telegram.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-5">
            <div className="space-y-1.5">
              <Label>Marca</Label>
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
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <select
                className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                value={type}
                onChange={(e) => setType(e.target.value as "rss" | "telegram_public")}
              >
                <option value="rss">Site / RSS / Promobit</option>
                <option value="telegram_public">Canal Público Telegram</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Ofertas Tech"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>URL ou @canal</Label>
              <div className="flex gap-2">
                <Input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={type === "telegram_public" ? "https://t.me/canal" : "https://..."}
                  required
                />
                <Input
                  type="number"
                  min={1}
                  className="w-20"
                  value={intervalMin}
                  onChange={(e) => setIntervalMin(e.target.value)}
                  title="Intervalo (min)"
                />
                <Button type="submit" disabled={!activeBrandId}>
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {sources?.map((s) => (
          <Card key={s._id} className="py-4">
            <CardContent className="flex flex-col justify-between gap-3 px-4 sm:flex-row sm:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.name}</span>
                  <Badge variant="outline">{s.type}</Badge>
                  {s.niche && <Badge variant="secondary">{s.niche}</Badge>}
                </div>
                <p className="truncate font-mono text-xs text-muted-foreground">{s.url || "Manual"}</p>
                <p className="text-xs text-muted-foreground">
                  Coletadas: {s.totalCollected} · Intervalo: {s.intervalMin} min
                  {s.lastCollectedAt
                    ? ` · Última: ${new Date(s.lastCollectedAt).toLocaleString("pt-BR")}`
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Switch
                  checked={s.active}
                  onCheckedChange={(checked) => {
                    void updateSource({ id: s._id, active: checked });
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={collectingId === s._id}
                  onClick={() => void handleCollect(s._id)}
                >
                  <RefreshCw className={`size-3.5 ${collectingId === s._id ? "animate-spin" : ""}`} />
                  Coletar
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => void removeSource({ id: s._id })}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
