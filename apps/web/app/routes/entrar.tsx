import { api } from "@promos.monster/backend/api";
import { useConvexAuth, useMutation } from "convex/react";
import { AlertCircle, Eye, EyeOff, Loader2, WifiOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import "~/auth.css";
import { AuthShell } from "~/components/auth/auth-shell";
import { useAuthClient } from "~/lib/auth-client";
import { SITE_NAME, buildMeta } from "~/lib/seo";

export function meta() {
  return buildMeta({
    title: `Entrar · ${SITE_NAME}`,
    description:
      "Entre ou crie sua conta gratuita para salvar alertas de queda de preço e acompanhar suas categorias favoritas.",
    path: "/entrar",
    noindex: true,
  });
}

type AuthErrorKind =
  | "network"
  | "credentials"
  | "exists"
  | "validation"
  | "rate_limit"
  | "oauth"
  | "generic";

type AuthErrorFeedback = {
  kind: AuthErrorKind;
  title: string;
  detail: string;
  suggestedTab?: "signin" | "signup";
};

function buildAuthError(
  input: { message?: string; code?: string },
  context: "signin" | "signup" | "google" | "profile"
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
    raw.includes("invalid_email_or_password") ||
    raw.includes("invalid email or password") ||
    raw.includes("invalid credentials") ||
    raw.includes("invalid password")
  ) {
    return {
      kind: "credentials",
      title: "E-mail ou senha incorretos",
      detail: "Confira seus dados e tente novamente, ou continue com o Google.",
    };
  }

  if (raw.includes("user_not_found") || raw.includes("user not found")) {
    return {
      kind: "credentials",
      title: "Conta não encontrada",
      detail: "Não encontramos cadastro com este e-mail. Que tal criar sua conta agora?",
      suggestedTab: "signup",
    };
  }

  if (
    raw.includes("user_already_exists") ||
    raw.includes("user already exists") ||
    raw.includes("already exists") ||
    raw.includes("email already")
  ) {
    return {
      kind: "exists",
      title: "Este e-mail já tem cadastro",
      detail: "Você já possui uma conta por aqui. Entre com sua senha ou use o Google.",
      suggestedTab: "signin",
    };
  }

  if (
    raw.includes("password_too_short") ||
    raw.includes("password too short") ||
    raw.includes("at least 8")
  ) {
    return {
      kind: "validation",
      title: "Senha muito curta",
      detail: "Escolha uma senha com pelo menos 8 caracteres.",
    };
  }

  if (raw.includes("invalid_email") || raw.includes("invalid email")) {
    return {
      kind: "validation",
      title: "E-mail inválido",
      detail: "Confira se o endereço está completo (ex.: voce@exemplo.com).",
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

  if (context === "google") {
    return {
      kind: "oauth",
      title: "Não foi possível entrar com o Google",
      detail: "Tente novamente ou acesse usando seu e-mail e senha abaixo.",
    };
  }

  return {
    kind: "generic",
    title: "Não foi possível concluir o acesso",
    detail: "Ocorreu um problema inesperado. Tente novamente em instantes.",
  };
}

function GoogleIcon() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.14 3.58-8.85Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l3.99 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authClient = useAuthClient();
  const { isAuthenticated } = useConvexAuth();
  const ensureProfile = useMutation(api.users.ensureProfile);

  const initialTab =
    searchParams.get("modo") === "cadastro" || searchParams.get("tab") === "signup"
      ? "signup"
      : "signin";

  const [tab, setTab] = useState<"signin" | "signup">(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [awaitingAuth, setAwaitingAuth] = useState(false);
  const [error, setError] = useState<AuthErrorFeedback | null>(null);
  const ensuringRef = useRef(false);

  const busy = submitting || googleLoading || awaitingAuth;

  useEffect(() => {
    if (!isAuthenticated || ensuringRef.current) return;
    ensuringRef.current = true;
    setSubmitting(true);
    let cancelled = false;

    void ensureProfile()
      .then((profile) => {
        if (cancelled) return;
        navigate(profile?.role === "admin" ? "/admin" : "/rastrear", { replace: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        ensuringRef.current = false;
        setAwaitingAuth(false);
        setSubmitting(false);
        setGoogleLoading(false);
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

  useEffect(() => {
    if (!awaitingAuth || isAuthenticated) return;
    const timer = window.setTimeout(() => {
      setAwaitingAuth(false);
      setSubmitting(false);
      setError({
        kind: "network",
        title: "A conexão demorou para responder",
        detail: "Seu acesso foi validado, mas a sessão não sincronizou a tempo. Tente novamente.",
      });
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [awaitingAuth, isAuthenticated]);

  function switchTab(nextTab: "signin" | "signup") {
    if (tab === nextTab) return;
    setTab(nextTab);
    setError(null);
    setShowPassword(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        tab === "signin"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ name, email, password });

      if (res.error) {
        const errCode =
          "code" in res.error && typeof res.error.code === "string"
            ? res.error.code
            : undefined;
        setError(buildAuthError({ message: res.error.message, code: errCode }, tab));
        setSubmitting(false);
        return;
      }

      authClient.updateSession();
      setAwaitingAuth(true);
    } catch (err) {
      setError(
        buildAuthError(
          { message: err instanceof Error ? err.message : undefined },
          tab
        )
      );
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/rastrear",
      });
    } catch (err) {
      setError(
        buildAuthError(
          { message: err instanceof Error ? err.message : undefined },
          "google"
        )
      );
      setGoogleLoading(false);
    }
  }

  const emailInvalid =
    error?.kind === "credentials" ||
    error?.kind === "exists" ||
    (error?.kind === "validation" && error.title === "E-mail inválido");

  const passwordInvalid =
    error?.kind === "credentials" ||
    (error?.kind === "validation" && error.title === "Senha muito curta");

  return (
    <AuthShell
      title={tab === "signin" ? "Bem-vindo de volta" : "Crie sua conta grátis"}
      subtitle={
        tab === "signin"
          ? "Acesse seus produtos monitorados e alertas de queda de preço."
          : "Leva menos de um minuto para começar a receber alertas quando o preço cair."
      }
      mascotMood={busy ? "working" : tab === "signup" ? "happy" : "idle"}
    >
      <div
        role="tablist"
        aria-label="Modo de acesso"
        className="mb-5 grid grid-cols-2 gap-1 rounded-[12px] border border-[color:var(--auth-line)] bg-[color:var(--auth-tab-track)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "signin"}
          onClick={() => switchTab("signin")}
          className={`h-9 rounded-[9px] text-sm font-semibold transition ${
            tab === "signin"
              ? "bg-[color:var(--auth-tab-active)] text-[color:var(--auth-ink)] shadow-xs"
              : "text-[color:var(--auth-ink-2)] hover:text-[color:var(--auth-ink)]"
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "signup"}
          onClick={() => switchTab("signup")}
          className={`h-9 rounded-[9px] text-sm font-semibold transition ${
            tab === "signup"
              ? "bg-[color:var(--auth-tab-active)] text-[color:var(--auth-ink)] shadow-xs"
              : "text-[color:var(--auth-ink-2)] hover:text-[color:var(--auth-ink)]"
          }`}
        >
          Criar conta
        </button>
      </div>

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
            {error.suggestedTab ? (
              <button
                type="button"
                onClick={() => switchTab(error.suggestedTab!)}
                className="auth-alert-action"
              >
                {error.suggestedTab === "signin" ? "Ir para Entrar" : "Criar conta grátis"}
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="auth-alert-dismiss"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleGoogleSignIn()}
        className="auth-oauth-btn"
      >
        {googleLoading ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
        ) : (
          <GoogleIcon />
        )}
        <span>{googleLoading ? "Conectando com Google..." : "Continuar com Google"}</span>
      </button>

      <div className="relative my-4 flex items-center">
        <span className="h-px flex-1 bg-[color:var(--auth-line)]" />
        <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--auth-ink-3)]">
          ou use seu e-mail
        </span>
        <span className="h-px flex-1 bg-[color:var(--auth-line)]" />
      </div>

      <form onSubmit={handleSubmit} className="auth-form">
        {tab === "signup" && (
          <label className="auth-field">
            <span className="auth-label">Nome</span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="auth-input"
              autoComplete="name"
              placeholder="Como quer ser chamado"
              required
              autoFocus
            />
          </label>
        )}

        <label className="auth-field">
          <span className="auth-label">E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            className="auth-input"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            aria-invalid={emailInvalid ? true : undefined}
            required
            autoFocus={tab === "signin"}
          />
        </label>

        <div className="auth-field">
          <label htmlFor="auth-password" className="auth-label">
            Senha
          </label>
          <div className="auth-input-wrap">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              className="auth-input auth-input--password"
              autoComplete={tab === "signin" ? "current-password" : "new-password"}
              placeholder={tab === "signin" ? "Sua senha" : "Crie uma senha"}
              aria-invalid={passwordInvalid ? true : undefined}
              minLength={tab === "signup" ? 8 : undefined}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="auth-password-toggle"
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {tab === "signup" && <span className="auth-hint">Mínimo de 8 caracteres.</span>}
        </div>

        <button type="submit" disabled={busy} className="auth-submit">
          {(submitting || awaitingAuth) && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>
            {submitting || awaitingAuth
              ? tab === "signin"
                ? "Entrando..."
                : "Criando conta..."
              : tab === "signin"
                ? "Entrar"
                : "Criar conta grátis"}
          </span>
        </button>
      </form>
    </AuthShell>
  );
}
