import { api } from "@promos.monster/backend/api";
import { STORE_NAMES, type DetectedStore } from "@promos.monster/core";
import { useMutation, useQuery } from "convex/react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";

export function meta() {
  return [{ title: "Cupons · Admin" }];
}

export default function AdminCuponsPage() {
  const coupons = useQuery(api.coupons.list);
  const createCoupon = useMutation(api.coupons.create);
  const updateStatus = useMutation(api.coupons.updateStatus);
  const removeCoupon = useMutation(api.coupons.remove);
  const captureFromText = useMutation(api.coupons.captureFromText);

  const [code, setCode] = useState("");
  const [store, setStore] = useState("amazon");
  const [description, setDescription] = useState("");
  const [rawCapture, setRawCapture] = useState("");
  const [captureMsg, setCaptureMsg] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    await createCoupon({ code, store, description });
    setCode("");
    setDescription("");
  }

  async function handleCapture() {
    if (!rawCapture.trim()) return;
    const res = await captureFromText({ text: rawCapture });
    setCaptureMsg(
      res.captured
        ? `Cupom ${res.code} (${res.store}) capturado!`
        : res.reason || "Nenhum cupom encontrado."
    );
    if (res.captured) setRawCapture("");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Radar de Cupons</h1>
        <p className="text-sm text-muted-foreground">
          Cupons capturados automaticamente das fontes ou cadastrados manualmente.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Novo cupom manual</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Código</Label>
                  <Input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="MELI20"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Loja</Label>
                  <select
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    value={store}
                    onChange={(e) => setStore(e.target.value)}
                  >
                    <option value="amazon">Amazon</option>
                    <option value="mercadolivre">Mercado Livre</option>
                    <option value="shopee">Shopee</option>
                    <option value="aliexpress">AliExpress</option>
                    <option value="awin">Awin</option>
                    <option value="outra">Outra</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Descrição / Regra</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="R$ 20 off acima de R$ 150"
                />
              </div>
              <Button type="submit" size="sm">
                <Plus className="size-4" /> Adicionar cupom
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4 text-primary" />
              Capturar de texto
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={3}
              value={rawCapture}
              onChange={(e) => setRawCapture(e.target.value)}
              placeholder="Cole a mensagem de um grupo/canal com código de cupom..."
            />
            {captureMsg && <p className="text-xs text-muted-foreground">{captureMsg}</p>}
            <Button type="button" size="sm" variant="outline" onClick={() => void handleCapture()}>
              Extrair cupom
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-2">
        {coupons?.map((c) => (
          <Card key={c._id} className="py-3">
            <CardContent className="flex flex-col justify-between gap-3 px-4 sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold">{c.code}</span>
                  <Badge variant="outline">
                    {STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store}
                  </Badge>
                  {c.expiredReports > 0 && (
                    <Badge variant="secondary">{c.expiredReports} reporte(s)</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{c.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                  value={c.status}
                  onChange={(e) =>
                    void updateStatus({
                      id: c._id,
                      status: e.target.value as "active" | "ending" | "expired",
                    })
                  }
                >
                  <option value="active">Ativo</option>
                  <option value="ending">Acabando</option>
                  <option value="expired">Expirado</option>
                </select>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => void removeCoupon({ id: c._id })}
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
