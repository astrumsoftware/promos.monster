import { api } from "@promos.monster/backend/api";
import { useQuery } from "convex/react";
import {
  Activity,
  BarChart3,
  Bot,
  Building2,
  Flame,
  Layers,
  ListChecks,
  Rss,
  Share2,
  Tag,
  TicketPercent,
  Users,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";

const NAV_ITEMS = [
  { to: "/admin", label: "Visão Geral", icon: LayoutIconFallback, end: true },
  { to: "/admin/fila", label: "Esteira / Fila", icon: ListChecks },
  { to: "/admin/ofertas", label: "Ofertas", icon: Tag },
  { to: "/admin/fontes", label: "Fontes", icon: Rss },
  { to: "/admin/conexoes", label: "Conexões Telegram", icon: Bot },
  { to: "/admin/redes", label: "Redes (Buffer)", icon: Share2 },
  { to: "/admin/cupons", label: "Cupons", icon: TicketPercent },
  { to: "/admin/monitor", label: "Monitor de Preços", icon: Activity },
  { to: "/admin/crm", label: "CRM & Alertas", icon: Users },
  { to: "/admin/marcas", label: "Marcas & Afiliados", icon: Building2 },
  { to: "/admin/rastreamento", label: "Rastreamento", icon: BarChart3 },
];

function LayoutIconFallback({ className }: { className?: string }) {
  return <Layers className={className} />;
}

export default function AdminLayout() {
  const viewer = useQuery(api.users.viewer);

  if (viewer === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Carregando painel administrativo...
      </div>
    );
  }

  if (!viewer) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>
              Entre com uma conta de administrador para acessar o painel.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild>
              <Link to="/entrar">Entrar</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/">Voltar à Vitrine</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (viewer.role !== "admin") {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Permissão insuficiente</CardTitle>
            <CardDescription>
              Sua conta ({viewer.email}) não possui perfil de administrador.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/rastrear">Ir para Meus Alertas</Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/">Vitrine</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-muted/20 text-foreground">
      <aside className="hidden w-64 shrink-0 border-r bg-background md:flex md:flex-col">
        <div className="flex h-16 items-center justify-between border-b px-4">
          <Link to="/admin" className="flex items-center gap-2 font-bold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Flame className="size-4" />
            </span>
            <span>Promos Admin</span>
          </Link>
          <Badge variant="secondary">Sem WhatsApp</Badge>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`
                }
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-3">
          <Button variant="outline" size="sm" className="w-full" asChild>
            <Link to="/">Ver Vitrine Pública</Link>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b bg-background px-6">
          <div className="text-sm text-muted-foreground">
            Operação multi-marca · Telegram &amp; Buffer
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{viewer.email}</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
