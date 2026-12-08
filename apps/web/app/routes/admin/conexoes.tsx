import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { Bot, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Conexões Telegram · Admin" }];
}

export default function AdminConexoesPage() {
  const brands = useQuery(api.brands.list);
  const allChannels = useQuery(api.channels.list, {});
  const createTelegram = useMutation(api.channels.createTelegram);
  const updateChannel = useMutation(api.channels.update);
  const removeChannel = useMutation(api.channels.remove);
  const testTelegram = useAction(api.dispatcher.testTelegramChannel);

  const [brandId, setBrandId] = useState("");
  const [name, setName] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [botToken, setBotToken] = useState("");
  const [mode, setMode] = useState<"manual" | "auto">("manual");
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const activeBrandId = (brandId || brands?.[0]?._id || "") as Id<"brands">;
  const tgChannels = allChannels?.filter((c) => c.provider === "telegram") ?? [];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrandId || !destinationId.trim() || !botToken.trim()) return;
    await createTelegram({
      brandId: activeBrandId,
      name: name.trim() || `Telegram ${destinationId.trim()}`,
      destinationId: destinationId.trim(),
      botToken: botToken.trim(),
      mode,
    });
    setName("");
    setDestinationId("");
    setBotToken("");
  }

  async function handleTest(channelId: Id<"channels">) {
    setTestingId(channelId);
    setTestFeedback(null);
    try {
      const r = await testTelegram({ channelId });
      setTestFeedback(r.ok ? `Teste OK: ${r.detail}` : `Falha: ${r.detail}`);
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Conexões Telegram</h1>
        <p className="text-sm text-muted-foreground">
          Canais e grupos do Telegram via Bot API oficial (sem dependência de WhatsApp).
        </p>
      </div>

      {testFeedback && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="py-3 text-sm">{testFeedback}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bot className="size-4 text-primary" />
            Adicionar canal ou grupo do Telegram
          </CardTitle>
          <CardDescription>
            Adicione o seu bot como administrador do canal/grupo e informe o Chat ID (ex.: @canal ou -100123456789).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
              <Label>Nome do canal</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Promos Tech TG"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Chat ID</Label>
              <Input
                required
                value={destinationId}
                onChange={(e) => setDestinationId(e.target.value)}
                placeholder="@promosmonster ou -100..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Bot Token</Label>
              <Input
                required
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="123456:ABC..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Modo</Label>
              <div className="flex gap-2">
                <select
                  className="border-input bg-background h-9 flex-1 rounded-md border px-3 text-sm"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "manual" | "auto")}
                >
                  <option value="manual">Manual</option>
                  <option value="auto">Automático</option>
                </select>
                <Button type="submit" disabled={!activeBrandId}>
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {tgChannels.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhum canal do Telegram cadastrado ainda.
            </CardContent>
          </Card>
        ) : (
          tgChannels.map((ch) => (
            <Card key={ch._id} className="py-4">
              <CardContent className="flex flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{ch.name}</span>
                    <Badge variant="outline">{ch.destinationId}</Badge>
                    <Badge variant={ch.mode === "auto" ? "default" : "secondary"}>
                      {ch.mode === "auto" ? "Automático" : "Manual"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Último status: {ch.lastStatus}
                    {ch.lastSentAt
                      ? ` · Último envio: ${new Date(ch.lastSentAt).toLocaleString("pt-BR")}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Switch
                    checked={ch.active}
                    onCheckedChange={(checked) => {
                      void updateChannel({ id: ch._id, active: checked });
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={testingId === ch._id}
                    onClick={() => void handleTest(ch._id)}
                  >
                    <Send className="size-3.5" />
                    {testingId === ch._id ? "Testando..." : "Testar"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => void removeChannel({ id: ch._id })}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
