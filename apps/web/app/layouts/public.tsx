import { api } from "@promos.monster/backend/api";
import { useQuery } from "convex/react";
import { BellRing, Flame, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { Button } from "~/components/ui/button";
import { authClient } from "~/lib/auth-client";

export default function PublicLayout() {
  const viewer = useQuery(api.users.viewer);
  const vitrineConfig = useQuery(api.settings.getPublicVitrineConfig);

  const brandName = vitrineConfig?.vitrineName || "Promos Monster";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Flame className="size-5" />
              </span>
              <span className="text-base font-bold">{brandName}</span>
            </Link>

            <nav className="hidden items-center gap-1 sm:flex">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                Vitrine
              </NavLink>
              <NavLink
                to="/rastrear"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                <BellRing className="size-3.5" />
                Rastrear Preços
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {viewer?.role === "admin" && (
              <Button variant="outline" size="sm" asChild>
                <Link to="/admin">
                  <ShieldCheck className="size-4" />
                  Painel Admin
                </Link>
              </Button>
            )}

            {viewer ? (
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-muted-foreground md:inline">
                  {viewer.email}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void authClient.signOut();
                  }}
                >
                  <LogOut className="size-4" />
                  Sair
                </Button>
              </div>
            ) : (
              <Button size="sm" asChild>
                <Link to="/entrar">
                  <LogIn className="size-4" />
                  Entrar
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
