import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { NICHES, OFFICIAL_STORES, STORE_NAMES, formatBRL, type DetectedStore } from "@promos.monster/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { RotateCcw, Send, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export function meta() {
  return [{ title: "Esteira & Fila · Admin" }];
}

export default function AdminFilaPage() {
  const channels = useQuery(api.channels.list, {});
  const summary = useQuery(api.channels.getSummary, {});
  const [selectedId, setSelectedId] = useState<string>("");

  const activeChannel =
    channels?.find((c) => c._id === selectedId) || channels?.[0] || null;

  const queue = useQuery(
    api.channels.getQueue,
    activeChannel ? { channelId: activeChannel._id } : "skip"
  );

  const updateChannel = useMutation(api.channels.update);
  const moveQueueItem = useMutation(api.channels.moveQueueItem);
  const dispatchOffer = useAction(api.dispatcher.dispatchOfferToChannel);

  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const summaryMap = new Map(summary?.map((s) => [s.channelId, s]));

  async function handleDispatch(offerId?: Id<"offers">) {
    if (!activeChannel) return;
    setDispatchingId(offerId || "batch");
    setFeedback(null);
    try {
      const res = await dispatchOffer({ channelId: activeChannel._id, offerId });
      setFeedback(`${res.sent} enviada(s): ${res.detail}`);
    } finally {
      setDispatchingId(null);
    }
  }

  function toggleArrayItem(arr: string[], item: string): string[] {
    return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Esteira &amp; Fila de Envios</h1>
        <p className="text-sm text-muted-foreground">
          Triagem por canal (Telegram &amp; Buffer). Ajuste nichos, lojas e envio automático.
        </p>
      </div>

      {!channels || channels.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum canal conectado. Configure em Conexões Telegram ou Redes (Buffer).
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {channels.map((ch) => {
              const st = summaryMap.get(ch._id);
              const selected = activeChannel?._id === ch._id;
              return (
                <Button
                  key={ch._id}
                  variant={selected ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedId(ch._id)}
                  className="gap-2"
                >
                  <span>{ch.name}</span>
                  <Badge variant={selected ? "secondary" : "outline"}>
                    {st?.queuedCount ?? 0} na fila
                  </Badge>
                </Button>
              );
            })}
          </div>

          {activeChannel && (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">{activeChannel.name}</CardTitle>
                  <CardDescription>
                    Provider: {activeChannel.provider} · Rede: {activeChannel.network} · Hoje:{" "}
                    {summaryMap.get(activeChannel._id)?.sentToday ?? 0}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void updateChannel({
                        id: activeChannel._id,
                        mode: activeChannel.mode === "auto" ? "manual" : "auto",
                      })
                    }
                  >
                    Modo: {activeChannel.mode === "auto" ? "Automático" : "Manual"}
                  </Button>
                  <Button
                    size="sm"
                    disabled={dispatchingId === "batch"}
                    onClick={() => void handleDispatch()}
                  >
                    <Send className="size-3.5" />
                    Enviar próximas ({activeChannel.perCycle})
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Desconto mínimo (%)</Label>
                    <Input
                      type="number"
                      defaultValue={activeChannel.minDiscount}
                      onBlur={(e) =>
                        void updateChannel({
                          id: activeChannel._id,
                          minDiscount: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Intervalo automático (min)</Label>
                    <Input
                      type="number"
                      min={1}
                      defaultValue={activeChannel.intervalMin}
                      onBlur={(e) =>
                        void updateChannel({
                          id: activeChannel._id,
                          intervalMin: Number(e.target.value) || 5,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Ofertas por ciclo</Label>
                    <Input
                      type="number"
                      min={1}
                      defaultValue={activeChannel.perCycle}
                      onBlur={(e) =>
                        void updateChannel({
                          id: activeChannel._id,
                          perCycle: Number(e.target.value) || 1,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">Lojas aceitas (vazio = todas)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {OFFICIAL_STORES.map((st) => (
                      <Button
                        key={st}
                        type="button"
                        size="sm"
                        variant={activeChannel.stores.includes(st) ? "default" : "outline"}
                        onClick={() =>
                          void updateChannel({
                            id: activeChannel._id,
                            stores: toggleArrayItem(activeChannel.stores, st),
                          })
                        }
                      >
                        {STORE_NAMES[st]}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">Nichos do canal (vazio = todos)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {NICHES.map((n) => (
                      <Button
                        key={n.id}
                        type="button"
                        size="sm"
                        variant={activeChannel.niches.includes(n.id) ? "default" : "outline"}
                        onClick={() =>
                          void updateChannel({
                            id: activeChannel._id,
                            niches: toggleArrayItem(activeChannel.niches, n.id),
                          })
                        }
                      >
                        {n.name}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {feedback && (
            <Card className="border-primary/40 bg-primary/5">
              <CardContent className="py-3 text-sm">{feedback}</CardContent>
            </Card>
          )}

          {queue && activeChannel && (
            <Tabs defaultValue="queued" className="space-y-4">
              <TabsList>
                <TabsTrigger value="queued">Na fila ({queue.totals.queued})</TabsTrigger>
                <TabsTrigger value="sent">Enviadas ({queue.totals.sent})</TabsTrigger>
                <TabsTrigger value="discarded">Descartadas ({queue.totals.discarded})</TabsTrigger>
              </TabsList>

              <TabsContent value="queued" className="space-y-3">
                {queue.queued.map((item) => (
                  <Card key={item.queueId} className="py-4">
                    <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">
                            {STORE_NAMES[(item.store as DetectedStore) || "outra"] || item.store}
                          </Badge>
                          {item.price > 0 && (
                            <span className="font-semibold">{formatBRL(item.price)}</span>
                          )}
                          {item.discountPct ? <Badge>-{item.discountPct}%</Badge> : null}
                        </div>
                        <p className="truncate font-medium">{item.title}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={dispatchingId === item.offerId}
                          onClick={() => void handleDispatch(item.offerId)}
                        >
                          <Send className="size-3.5" /> Enviar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void moveQueueItem({
                              channelId: activeChannel._id,
                              offerId: item.offerId,
                              status: "discarded",
                            })
                          }
                        >
                          <XCircle className="size-3.5" /> Descartar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>

              <TabsContent value="sent" className="space-y-3">
                {queue.sent.map((item) => (
                  <Card key={item.queueId} className="py-4">
                    <CardContent className="space-y-2 px-4">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{item.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(item.updatedAt).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap rounded-md bg-muted/40 p-2 font-sans text-xs text-muted-foreground">
                        {item.message}
                      </pre>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>

              <TabsContent value="discarded" className="space-y-3">
                {queue.discarded.map((item) => (
                  <Card key={item.queueId} className="py-4">
                    <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <p className="truncate font-medium">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.reason}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void moveQueueItem({
                            channelId: activeChannel._id,
                            offerId: item.offerId,
                            status: "queued",
                          })
                        }
                      >
                        <RotateCcw className="size-3.5" /> Voltar pra fila
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
    </div>
  );
}
