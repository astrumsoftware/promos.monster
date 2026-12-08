import { api } from "@promos.monster/backend/api";
import { useQuery } from "convex/react";
import { Bell, Users } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";

export function meta() {
  return [{ title: "CRM & Alertas · Admin" }];
}

export default function AdminCrmPage() {
  const subscribers = useQuery(api.monitors.listSubscribers);
  const deliveries = useQuery(api.monitors.listAlertDeliveries);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">CRM &amp; Alertas de Usuários</h1>
        <p className="text-sm text-muted-foreground">
          Assinantes Web e Telegram Bot com monitoramentos de preço e categorias assinadas.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-primary" />
              Assinantes ({subscribers?.length ?? 0})
            </CardTitle>
            <CardDescription>
              Usuários cadastrados via Web (/rastrear) ou Bot do Telegram.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {!subscribers || subscribers.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum assinante ainda.</p>
            ) : (
              subscribers.map((s) => (
                <div
                  key={s._id}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{s.name}</span>
                      <Badge variant="outline">{s.kind}</Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.email || (s.telegramUsername ? `@${s.telegramUsername}` : s.telegramChatId)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5 text-xs">
                    <Badge variant="secondary">{s.monitorsCount} links</Badge>
                    <Badge variant="secondary">{s.categoriesCount} categ.</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="size-4 text-primary" />
              Últimos alertas disparados
            </CardTitle>
            <CardDescription>
              Entregas via Telegram Bot e pendências Web/E-mail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {!deliveries || deliveries.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum alerta disparado ainda.</p>
            ) : (
              deliveries.map((d) => (
                <div
                  key={d._id}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {d.subscriberName} · {d.detail}
                    </p>
                    <p className="text-muted-foreground">
                      {new Date(d.createdAt).toLocaleString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant="outline">{d.channel}</Badge>
                    <Badge variant={d.status === "error" ? "destructive" : "secondary"}>
                      {d.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
