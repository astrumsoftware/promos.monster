import { api } from "@promos.monster/backend/api";
import { useConvexAuth, useQuery } from "convex/react";
import { BellRing, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { ThemePill } from "~/components/layout/theme";
import { AvatarLogo } from "~/components/ui/avatar-logo";
import { useAuthClient } from "~/lib/auth-client";

export default function PublicLayout() {
  const authClient = useAuthClient();
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.viewer, isAuthenticated ? {} : "skip");
  const vitrineConfig = useQuery(api.settings.getPublicVitrineConfig);

  const brandName = vitrineConfig?.vitrineName || "Promos Monster";
  const brandHandle = vitrineConfig?.brandHandle || "@promosmonster";

  return (
    <div className="min-h-screen text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex min-w-0 items-center gap-3">
              {vitrineConfig?.logoUrl ? (
                <img
                  src={vitrineConfig.logoUrl}
                  alt={brandName}
                  className="h-10 w-10 shrink-0 rounded-[11px] border border-line object-cover"
                />
              ) : (
                <AvatarLogo size={38} className="shrink-0" />
              )}
              <div className="min-w-0">
                <span className="font-display block truncate text-[17px] font-extrabold leading-none tracking-[-0.03em] text-ink">
                  {brandName}
                </span>
                <span className="mt-0.5 block truncate font-mono text-[11px] text-ink-3">
                  {brandHandle}
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-1.5 sm:flex" aria-label="Principal">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors ${
                    isActive
                      ? "bg-subtle text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-2 hover:bg-subtle/70 hover:text-ink"
                  }`
                }
              >
                Vitrine
              </NavLink>
              <NavLink
                to="/rastrear"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors ${
                    isActive
                      ? "bg-subtle text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-2 hover:bg-subtle/70 hover:text-ink"
                  }`
                }
              >
                <BellRing className="size-3.5" />
                Rastrear preços
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemePill className="hidden sm:inline-flex" />

            {viewer?.role === "admin" && (
              <Link
                to="/admin"
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
              >
                <ShieldCheck className="size-4" />
                <span className="hidden sm:inline">Painel admin</span>
              </Link>
            )}

            {viewer ? (
              <div className="flex items-center gap-2">
                <span className="hidden max-w-44 truncate text-xs text-ink-3 md:inline">
                  {viewer.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void authClient.signOut();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold text-ink-2 transition hover:bg-subtle hover:text-ink"
                >
                  <LogOut className="size-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            ) : (
              <Link
                to="/entrar"
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-action px-3.5 text-xs font-semibold text-action-text shadow-xs transition hover:bg-action-strong"
              >
                <LogIn className="size-3.5" />
                <span>Entrar</span>
              </Link>
            )}
          </div>
        </div>

        <nav className="flex items-center justify-between border-t border-line px-3 sm:hidden" aria-label="Principal">
          <div className="flex flex-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-1 items-center justify-center py-2.5 text-sm font-semibold ${
                  isActive ? "text-brand" : "text-ink-2"
                }`
              }
            >
              Vitrine
            </NavLink>
            <NavLink
              to="/rastrear"
              className={({ isActive }) =>
                `flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm font-semibold ${
                  isActive ? "text-brand" : "text-ink-2"
                }`
              }
            >
              <BellRing className="size-3.5" />
              Rastrear
            </NavLink>
          </div>
          <ThemePill className="inline-flex scale-90" />
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
