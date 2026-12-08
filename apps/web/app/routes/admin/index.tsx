import { api } from "@promos.monster/backend/api";
import { useMutation, useQuery } from "convex/react";
import { Activity, Bot, Layers, Play, Pause, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Painel Admin · Promos Monster" }];
}

export default function AdminDashboardPage() {
  const brands = useQuery(api.brands.list);
  const channels = useQuery(api.channels.list, {});
  const summary = useQuery(api.channels.getSummary, {});
  const settings = useQuery(api.settings.getOperational);
  const autoConfig = useQuery(api.automation.getAutomationConfig);
  const logs = useQuery(api.automation.getLogs, { limit: 15 });

  const seedDefaultBrand = useMutation(api.brands.seedDefault);
  const saveAuto = useMutation(api.automation.saveAutomationConfig);
  const setSetting = useMutation(api.settings.setSetting);

  const [dailyLimit, setDailyLimit] = useState("80");
  const [intervalSeconds, setIntervalSeconds] = useState("45");
  const [scheduleStart, setScheduleStart] = useState("08:00");
  const [scheduleEnd, setScheduleEnd] = useState("23:00");
  const [expireHours, setExpireHours] = useState("24");
  const [savingGuardrails, setSavingGuardrails] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDailyLimit(String(settings.dailyLimit));
    setIntervalSeconds(String(settings.intervalSeconds));
    setScheduleStart(settings.scheduleStart);
    setScheduleEnd(settings.scheduleEnd);
    setExpireHours(String(settings.expireOffersHours));
  }, [settings]);

  const totalQueued = summary?.reduce((acc, s) => acc + s.queuedCount, 0) ?? 0;
  const totalSentToday = summary?.reduce((acc, s) => acc + s.sentToday, 0) ?? 0;

  async function handleSaveGuardrails(e: React.FormEvent) {
    e.preventDefault();
    setSavingGuardrails(true);
    try {
      await Promise.all([
        setSetting({ key: "dailyLimit", value: Number(dailyLimit) || 80 }),
        setSetting({ key: "intervalSeconds", value: Number(intervalSeconds) || 45 }),
        setSetting({ key: "scheduleStart", value: scheduleStart }),
        setSetting({ key: "scheduleEnd", value: scheduleEnd }),
        setSetting({ key: "expireOffersHours", value: Number(expireHours) || 24 }),
      ]);
    } finally {
      setSavingGuardrails(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Visão Geral</h1>
          <p className="text-sm text-muted-foreground">
            Motor multi-marca em Convex · disparos via Telegram e Buffer (sem WhatsApp).
          </p>
        </div>
        {brands && brands.length === 0 && (
          <Button
            onClick={() => {
              void seedDefaultBrand();
            }}
          >
            Criar marca inicial
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Layers className="size-3.5" /> Marcas ativas
            </CardDescription>
            <CardTitle className="text-3xl">{brands ? brands.length : "—"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Operação multi-marca habilitada
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Bot className="size-3.5" /> Canais conectados
            </CardDescription>
            <CardTitle className="text-3xl">{channels ? channels.length : "—"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Telegram &amp; Buffer
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Activity className="size-3.5" /> Na fila da esteira
            </CardDescription>
            <CardTitle className="text-3xl">{totalQueued}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Prontas para disparo
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Send className="size-3.5" /> Enviadas hoje
            </CardDescription>
            <CardTitle className="text-3xl">{totalSentToday}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {settings?.testMode ? (
              <Badge variant="secondary">Modo Teste</Badge>
            ) : (
              <Badge>Produção</Badge>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Piloto Automático</CardTitle>
            <CardDescription>
              Controla a coleta automática nas fontes ativas e a checagem periódica de monitores.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">
                  {autoConfig?.active ? "Piloto ligado" : "Piloto desligado"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Coleta a cada 5 min · envio da esteira a cada 1 min
                </p>
              </div>
              <Button
                variant={autoConfig?.active ? "outline" : "default"}
                size="sm"
                onClick={() => {
                  void saveAuto({ active: !autoConfig?.active });
                }}
              >
                {autoConfig?.active ? (
                  <>
                    <Pause className="size-4" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="size-4" /> Ligar piloto
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Modo Teste (simulação)</p>
                <p className="text-xs text-muted-foreground">
                  Registra disparos sem enviar de verdade para os canais.
                </p>
              </div>
              <Switch
                checked={Boolean(settings?.testMode)}
                onCheckedChange={(checked) => {
                  void setSetting({ key: "testMode", value: checked });
                }}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Coletar fontes automaticamente</p>
                <p className="text-xs text-muted-foreground">
                  Promobit, Pechinchou, Awin, RSS e canais públicos do Telegram.
                </p>
              </div>
              <Switch
                checked={Boolean(autoConfig?.collectSources)}
                onCheckedChange={(checked) => {
                  void saveAuto({ collectSources: checked });
                }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Travas de Segurança &amp; Horário</CardTitle>
            <CardDescription>
              Limites aplicados no fuso de Brasília (America/Sao_Paulo).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveGuardrails} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="daily-limit">Limite diário</Label>
                <Input
                  id="daily-limit"
                  type="number"
                  min={0}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="interval-sec">Intervalo mínimo (seg)</Label>
                <Input
                  id="interval-sec"
                  type="number"
                  min={0}
                  value={intervalSeconds}
                  onChange={(e) => setIntervalSeconds(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-start">Início da janela</Label>
                <Input
                  id="sched-start"
                  value={scheduleStart}
                  onChange={(e) => setScheduleStart(e.target.value)}
                  placeholder="08:00"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-end">Fim da janela</Label>
                <Input
                  id="sched-end"
                  value={scheduleEnd}
                  onChange={(e) => setScheduleEnd(e.target.value)}
                  placeholder="23:00"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="expire-hours">Expirar ofertas após (horas)</Label>
                <Input
                  id="expire-hours"
                  type="number"
                  min={0}
                  value={expireHours}
                  onChange={(e) => setExpireHours(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={savingGuardrails}>
                  {savingGuardrails ? "Salvando..." : "Salvar travas"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Logs recentes da automação</CardTitle>
        </CardHeader>
        <CardContent>
          {!logs || logs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum ciclo registrado ainda.</p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-col justify-between gap-1 rounded-md border px-3 py-2 text-xs sm:flex-row sm:items-center"
                >
                  <span className="font-medium">{log.detail}</span>
                  <span className="font-mono text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString("pt-BR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
