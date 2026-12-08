import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { Activity, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

export function meta() {
  return [{ title: "Monitor de Preços · Admin" }];
}

export default function AdminMonitorPage() {
  const monitors = useQuery(api.monitors.listAllMonitors);
  const addAdminMonitor = useAction(api.monitorWorker.addAdminMonitor);
  const checkMonitorNow = useAction(api.monitorWorker.checkMonitorNow);
  const removeMonitor = useMutation(api.monitors.removeMonitorAdmin);

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [adding, setAdding] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    setAdding(true);
    try {
      await addAdminMonitor({
        url: url.trim(),
        title: title.trim() || undefined,
        targetPrice: targetPrice ? Number(targetPrice) : 0,
      });
      setUrl("");
      setTitle("");
      setTargetPrice("");
    } finally {
      setAdding(false);
    }
  }

  async function handleCheck(monitorId: Id<"priceMonitors">) {
    setCheckingId(monitorId);
    try {
      await checkMonitorNow({ monitorId });
    } finally {
      setCheckingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Monitor de Preços</h1>
        <p className="text-sm text-muted-foreground">
          Produtos monitorados por administradores, usuários Web e usuários do Bot no Telegram.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="size-4 text-primary" />
            Adicionar monitoramento global
          </CardTitle>
          <CardDescription>
            Quando o preço-alvo for atingido, uma oferta aprovada entra na esteira automaticamente.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label>URL do produto</Label>
              <Input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.amazon.com.br/dp/..."
              />
            </div>
            <div className="space-y-1">
              <Label>Título (opcional)</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-detectado"
              />
            </div>
            <div className="space-y-1">
              <Label>Preço alvo (R$)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="0 = queda"
                />
                <Button type="submit" disabled={adding}>
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {monitors?.map((m) => (
          <Card key={m._id} className="py-4">
            <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {STORE_NAMES[(m.store as DetectedStore) || "outra"] || m.store}
                  </Badge>
                  <Badge variant={m.status === "target_hit" ? "default" : "secondary"}>
                    {m.status === "target_hit" ? "Alvo atingido" : "Monitorando"}
                  </Badge>
                  <Badge variant="outline">{m.ownerLabel}</Badge>
                </div>
                <p className="truncate font-medium">{m.title}</p>
                <p className="text-xs text-muted-foreground">
                  Atual: {m.currentPrice > 0 ? formatBRL(m.currentPrice) : "—"} · Menor:{" "}
                  {m.lowestPrice > 0 ? formatBRL(m.lowestPrice) : "—"} · Alvo:{" "}
                  {m.targetPrice > 0 ? formatBRL(m.targetPrice) : "Qualquer queda"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={checkingId === m._id}
                  onClick={() => void handleCheck(m._id)}
                >
                  <RefreshCw className={`size-3.5 ${checkingId === m._id ? "animate-spin" : ""}`} />
                  Checar
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => void removeMonitor({ id: m._id })}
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
