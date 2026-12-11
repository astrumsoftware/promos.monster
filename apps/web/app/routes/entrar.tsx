import { api } from "@promos.monster/backend/api";
import { useConvexAuth, useMutation } from "convex/react";
import { AlertCircle, ArrowRight, Loader2, ShieldCheck, WifiOff, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import "~/auth.css";
import { AuthShell, GoogleIcon } from "~/components/auth/auth-shell";
import { useAuthClient } from "~/lib/auth-client";
import { SITE_NAME, buildMeta } from "~/lib/seo";

export function meta() {
  return buildMeta({
    title: `Entrar · ${SITE_NAME}`,
    description:
      "Entre com sua conta Google para salvar alertas de queda de preço e acompanhar suas categorias favoritas.",
    path: "/entrar",
    noindex: true,
  });
}

type SocialProviderId = "google";

type AuthErrorKind =
  | "network"
  | "cancelled"
  | "unavailable"
  | "rate_limit"
  | "oauth"
  | "generic";

type AuthErrorFeedback = {
  kind: AuthErrorKind;
  title: string;
  detail: string;
};

function buildAuthError(
  input: { message?: string; code?: string },
  context: "social" | "profile"
): AuthErrorFeedback {
  const raw = `${input.code ?? ""} ${input.message ?? ""}`.toLowerCase();
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  if (
    offline ||
    raw.includes("failed to fetch") ||
    raw.includes("networkerror") ||
    raw.includes("network error") ||
    raw.includes("load failed") ||
    raw.includes("err_failed") ||
    raw.includes("timeout") ||
    raw.includes("timed out") ||
    raw.includes("econnrefused")
  ) {
    return {
      kind: "network",
      title: "Sem conexão com o servidor",
      detail:
        "Não conseguimos falar com o servidor agora. Verifique sua internet e tente novamente em instantes.",
    };
  }

  if (
    raw.includes("access_denied") ||
    raw.includes("cancelled") ||
    raw.includes("canceled") ||
    raw.includes("user_cancelled")
  ) {
    return {
      kind: "cancelled",
      title: "Login cancelado no Google",
      detail: "Nenhum problema — quando quiser entrar, é só tentar novamente abaixo.",
    };
  }

  if (
    raw.includes("provider_not_found") ||
    raw.includes("provider not found") ||
    raw.includes("provider is not enabled") ||
    raw.includes("social provider") ||
    raw.includes("not configured")
  ) {
    return {
      kind: "unavailable",
      title: "Login com Google indisponível no momento",
      detail: "A conexão com o Google não está respondendo agora. Tente novamente em instantes.",
    };
  }

  if (
    raw.includes("too_many_requests") ||
    raw.includes("too many requests") ||
    raw.includes("rate limit")
  ) {
    return {
      kind: "rate_limit",
      title: "Muitas tentativas seguidas",
      detail: "Por segurança, aguarde alguns instantes antes de tentar novamente.",
    };
  }

  if (context === "social") {
    return {
      kind: "oauth",
      title: "Não foi possível entrar com o Google",
      detail: "Tente novamente em instantes ou confira se os pop-ups/cookies não estão bloqueados.",
    };
  }

  return {
    kind: "generic",
    title: "Não foi possível concluir o acesso",
    detail: "Ocorreu um problema inesperado ao preparar sua conta. Tente novamente em instantes.",
  };
}

type SocialProviderOption = {
  id: SocialProviderId;
  name: string;
  label: string;
  loadingLabel: string;
  icon: () => ReactNode;
};

const SOCIAL_PROVIDERS: readonly SocialProviderOption[] = [
  {
    id: "google",
    name: "Google",
    label: "Continuar com Google",
    loadingLabel: "Conectando com Google...",
    icon: () => <GoogleIcon />,
  },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const authClient = useAuthClient();
  const { isAuthenticated } = useConvexAuth();
  const ensureProfile = useMutation(api.users.ensureProfile);

  const [activeProvider, setActiveProvider] = useState<SocialProviderId | null>(null);
  const [awaitingProfile, setAwaitingProfile] = useState(false);
  const [error, setError] = useState<AuthErrorFeedback | null>(null);
  const ensuringRef = useRef(false);

  const busy = activeProvider !== null || awaitingProfile;

  const urlError = searchParams.get("error");
  const urlErrorDescription = searchParams.get("error_description");

  useEffect(() => {
    if (!urlError && !urlErrorDescription) return;
    setError(
      buildAuthError(
        {
          code: urlError ?? undefined,
          message: urlErrorDescription ?? undefined,
        },
        "social"
      )
    );
  }, [urlError, urlErrorDescription]);

  function clearUrlErrorParams() {
    if (!searchParams.has("error") && !searchParams.has("error_description")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("error");
    next.delete("error_description");
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    if (!isAuthenticated || ensuringRef.current) return;
    ensuringRef.current = true;
    setAwaitingProfile(true);
    let cancelled = false;

    void ensureProfile()
      .then((profile) => {
        if (cancelled) return;
        navigate(profile?.role === "admin" ? "/admin" : "/rastrear", { replace: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        ensuringRef.current = false;
        setAwaitingProfile(false);
        setActiveProvider(null);
        setError(
          buildAuthError(
            { message: err instanceof Error ? err.message : undefined },
            "profile"
          )
        );
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, ensureProfile, navigate]);

  async function handleSocialSignIn(providerId: SocialProviderId) {
    setError(null);
    clearUrlErrorParams();
    setActiveProvider(providerId);

    try {
      const res = await authClient.signIn.social({
        provider: providerId,
        callbackURL: "/entrar",
        errorCallbackURL: "/entrar",
      });

      if (res?.error) {
        const errCode =
          "code" in res.error && typeof res.error.code === "string"
            ? res.error.code
            : undefined;
        setError(buildAuthError({ message: res.error.message, code: errCode }, "social"));
        setActiveProvider(null);
      }
    } catch (err) {
      setError(
        buildAuthError(
          { message: err instanceof Error ? err.message : undefined },
          "social"
        )
      );
      setActiveProvider(null);
    }
  }

  function handleDismissError() {
    setError(null);
    clearUrlErrorParams();
  }

  return (
    <AuthShell
      title="Entre na sua conta"
      subtitle="Acesse seus alertas de queda de preço e categorias favoritas em um clique — sem senha para lembrar."
      mascotMood={busy ? "working" : "idle"}
    >
      {error && (
        <div className="auth-alert auth-alert--error" role="alert" aria-live="assertive">
          <span className="auth-alert-icon" aria-hidden="true">
            {error.kind === "network" ? (
              <WifiOff className="h-[18px] w-[18px]" />
            ) : (
              <AlertCircle className="h-[18px] w-[18px]" />
            )}
          </span>
          <div className="auth-alert-content">
            <strong className="auth-alert-title">{error.title}</strong>
            <p className="auth-alert-detail">{error.detail}</p>
          </div>
          <button
            type="button"
            onClick={handleDismissError}
            className="auth-alert-dismiss"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="auth-social-stack">
        {SOCIAL_PROVIDERS.map((provider) => {
          const isConnecting = activeProvider === provider.id;
          const isSyncing = awaitingProfile && !isConnecting;
          return (
            <button
              key={provider.id}
              type="button"
              disabled={busy}
              onClick={() => void handleSocialSignIn(provider.id)}
              className="auth-oauth-btn"
            >
              <span className="auth-oauth-icon" aria-hidden="true">
                {isConnecting || isSyncing ? (
                  <Loader2 className="h-[19px] w-[19px] animate-spin" />
                ) : (
                  provider.icon()
                )}
              </span>
              <span className="auth-oauth-label">
                {isSyncing
                  ? "Preparando sua conta..."
                  : isConnecting
                    ? provider.loadingLabel
                    : provider.label}
              </span>
              <ArrowRight
                className="auth-oauth-chevron h-4 w-4"
                aria-hidden="true"
              />
            </button>
          );
        })}

        <div className="auth-trust-note">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--auth-accent)]" aria-hidden="true" />
          <p>
            Se for seu primeiro acesso, criamos sua conta automaticamente usando apenas seu nome e
            e-mail — nenhuma senha é armazenada.
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
