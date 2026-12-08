import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2, Sparkles, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Label } from "~/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";

export function meta() {
  return [{ title: "Ofertas & Cola Rápida · Admin" }];
}

type OfferStatus = "new" | "approved" | "sent" | "discarded";

export default function AdminOfertasPage() {
  const brands = useQuery(api.brands.list);
  const [statusTab, setStatusTab] = useState<OfferStatus>("new");
  const offers = useQuery(api.offers.list, { status: statusTab, limit: 100 });

  const parseQuickPaste = useAction(api.collector.parseQuickPaste);
  const updateStatus = useMutation(api.offers.updateStatus);
  const removeOffer = useMutation(api.offers.remove);

  const [brandId, setBrandId] = useState("");
  const [rawText, setRawText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<Awaited<ReturnType<typeof parseQuickPaste>> | null>(
    null
  );

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;

  async function handleParse(save: boolean) {
    if (!activeBrandId || !rawText.trim()) return;
    setParsing(true);
    try {
      const res = await parseQuickPaste({ text: rawText, brandId: activeBrandId, save });
      setParsedPreview(res);
      if (save) setRawText("");
    } finally {
      setParsing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ofertas &amp; Cola Rápida</h1>
        <p className="text-sm text-muted-foreground">
          Cole uma mensagem ou link para desencurtar, aplicar sua tag de afiliado e enviar para a esteira.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" />
            Cola Rápida
          </CardTitle>
          <CardDescription>
            Extrai título, preço, cupom, foto e converte o link com a tag da marca selecionada.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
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
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Texto ou link da oferta</Label>
              <Textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Cole o texto da promoção com preço, cupom e link..."
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={parsing || !activeBrandId || !rawText.trim()}
              onClick={() => void handleParse(false)}
            >
              Analisar prévia
            </Button>
            <Button
              type="button"
              disabled={parsing || !activeBrandId || !rawText.trim()}
              onClick={() => void handleParse(true)}
            >
              {parsing ? "Processando..." : "Analisar e salvar na esteira"}
            </Button>
          </div>

          {parsedPreview && (
            <div className="rounded-lg border bg-muted/30 p-4 text-sm space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{STORE_NAMES[parsedPreview.store] || parsedPreview.store}</Badge>
                {parsedPreview.converted ? (
                  <Badge variant="secondary">Link convertido com sua tag</Badge>
                ) : (
                  <Badge variant="destructive">Sem conversão de tag</Badge>
                )}
                {parsedPreview.savedOfferId && <Badge>Salva na esteira</Badge>}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">
                {parsedPreview.previewMessage}
              </pre>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as OfferStatus)}>
          <TabsList>
            <TabsTrigger value="new">Novas</TabsTrigger>
            <TabsTrigger value="approved">Aprovadas</TabsTrigger>
            <TabsTrigger value="sent">Enviadas</TabsTrigger>
            <TabsTrigger value="discarded">Descartadas</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="space-y-3">
          {offers?.map((o) => (
            <Card key={o._id} className="py-4">
              <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store}
                    </Badge>
                    {o.price > 0 && <span className="font-semibold">{formatBRL(o.price)}</span>}
                    {o.discountPct ? <Badge>-{o.discountPct}%</Badge> : null}
                    {o.coupon && <Badge variant="secondary">{o.coupon}</Badge>}
                  </div>
                  <p className="truncate font-medium">{o.title}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{o.urlAffiliate}</p>
                </div>

                <div className="flex items-center gap-2">
                  {o.status !== "approved" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void updateStatus({ id: o._id, status: "approved" })}
                    >
                      <CheckCircle2 className="size-3.5" /> Aprovar
                    </Button>
                  )}
                  {o.status !== "discarded" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void updateStatus({ id: o._id, status: "discarded" })}
                    >
                      <XCircle className="size-3.5" /> Descartar
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => void removeOffer({ id: o._id })}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
