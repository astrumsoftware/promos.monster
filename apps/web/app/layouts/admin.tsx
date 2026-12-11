import { api } from "@rastreia.promo/backend/api";
import { isValidTag } from "@rastreia.promo/core";
import { useConvexAuth, useQuery } from "convex/react";
import { Link, Outlet, useNavigate } from "react-router";
import { Sidebar } from "~/components/layout/sidebar";
import { TopBar } from "~/components/layout/top-bar";
import { AvatarLogo } from "~/components/ui/avatar-logo";
import { useAuthClient } from "~/lib/auth-client";

export function meta() {
  return [{ name: "robots", content: "noindex, nofollow" }];
}

function AdminShell({
  adminEmail,
  onSignOut,
}: {
  adminEmail: string;
  onSignOut: () => void;
}) {
  const offers = useQuery(api.offers.list, { limit: 100 });
  const channels = useQuery(api.channels.list, {});
  const sources = useQuery(api.sources.list, {});
  const settings = useQuery(api.settings.getOperational);
  const monitors = useQuery(api.monitors.listAllMonitors);
  const brands = useQuery(api.brands.list);

  const pendingOffers = (offers ?? []).filter((o) => o.status === "new" || o.status === "approved").length;
  const monitorsHit = (monitors ?? []).filter((m) => m.status === "target_hit").length;

  const firstBrand = brands?.[0];
  const hasRealTag = Boolean(
    firstBrand &&
      (isValidTag(firstBrand.amazonTag) ||
        isValidTag(firstBrand.shopeeId) ||
        isValidTag(firstBrand.mercadolivreTag) ||
        isValidTag(firstBrand.aliexpressId) ||
        isValidTag(firstBrand.awinId))
  );

  const health = {
    telegram: (channels ?? []).some((c) => c.provider === "telegram" && c.active),
    social: (channels ?? []).some((c) => c.provider === "buffer" && c.active),
    sources: (sources ?? []).some((s) => s.active),
    vitrine: (offers ?? []).some((o) => o.status === "approved" || o.status === "sent"),
  };

  return (
    <div className="min-h-[100svh]">
      <Sidebar
        pendingOffers={pendingOffers}
        health={health}
        testMode={Boolean(settings?.testMode)}
        hasRealTag={hasRealTag}
        operationName={settings?.vitrineName || "Rastreia Promo"}
        monitorsHit={monitorsHit}
        brandHandle={settings?.brandHandle || "@rastreiapromo"}
        logoUrl={settings?.logoUrl || ""}
        adminEmail={adminEmail}
        onSignOut={onSignOut}
      />
      <div className="admin-content">
        <main className="page-enter mx-auto w-full max-w-[1200px] px-4 pb-20 pt-5 sm:px-10 sm:pt-7">
          <TopBar pendingOffers={pendingOffers} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.viewer, isAuthenticated ? {} : "skip");
  const authClient = useAuthClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await authClient.signOut();
    navigate("/entrar");
  }

  if (authLoading || (isAuthenticated && viewer === undefined)) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="surface-card flex items-center gap-3 px-6 py-4">
          <AvatarLogo size={30} mood="working" />
          <p className="text-sm font-medium text-ink-2" role="status">
            Carregando painel…
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !viewer) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-4">
        <div className="surface-card w-full p-7">
          <p className="eyebrow mb-3">Acesso restrito</p>
          <h1 className="font-display text-2xl font-bold text-ink">Entrar no painel</h1>
          <p className="mt-2 text-sm text-ink-2">
            Entre com uma conta de administrador para operar marcas, fontes e a esteira.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link to="/entrar" className="btn-primary flex-1">
              Entrar
            </Link>
            <Link to="/" className="btn-secondary flex-1">
              Voltar à Vitrine
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (viewer.role !== "admin") {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-4">
        <div className="surface-card w-full p-7">
          <p className="eyebrow mb-3">Permissão insuficiente</p>
          <h1 className="font-display text-2xl font-bold text-ink">Conta sem acesso admin</h1>
          <p className="mt-2 text-sm text-ink-2">
            A conta <span className="font-semibold text-ink">{viewer.email}</span> não opera o painel. Seus alertas de preço ficam em Rastrear.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link to="/rastrear" className="btn-primary flex-1">
              Meus alertas
            </Link>
            <Link to="/" className="btn-secondary flex-1">
              Vitrine
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <AdminShell adminEmail={viewer.email} onSignOut={() => void handleSignOut()} />;
}
