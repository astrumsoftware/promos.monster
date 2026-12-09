import { api } from "@promos.monster/backend/api";
import { useConvexAuth, useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import "~/auth.css";
import { AuthShell } from "~/components/auth/auth-shell";
import { useAuthClient } from "~/lib/auth-client";
import { SITE_NAME, buildMeta } from "~/lib/seo";

export function meta() {
  return buildMeta({
    title: `Entrar · ${SITE_NAME}`,
    description: "Acesse sua conta para gerenciar alertas de queda de preço e links monitorados.",
    path: "/entrar",
    noindex: true,
  });
}

export default function LoginPage() {
  const navigate = useNavigate();
  const authClient = useAuthClient();
  const { isAuthenticated } = useConvexAuth();
  const ensureProfile = useMutation(api.users.ensureProfile);

  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [awaitingAuth, setAwaitingAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ensuringRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || ensuringRef.current) return;
    ensuringRef.current = true;
    setLoading(true);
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
        setLoading(false);
        setError(err instanceof Error ? err.message : "Erro ao carregar perfil após login.");
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, ensureProfile, navigate]);

  useEffect(() => {
    if (!awaitingAuth || isAuthenticated) return;
    const timer = window.setTimeout(() => {
      setAwaitingAuth(false);
      setLoading(false);
      setError("Sessão autenticada, mas não foi possível sincronizar com o servidor. Tente novamente.");
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [awaitingAuth, isAuthenticated]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        tab === "signin"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ name, email, password });

      if (res.error) {
        setError(res.error.message || "Falha ao autenticar.");
        setLoading(false);
        return;
      }

      authClient.updateSession();
      setAwaitingAuth(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado ao autenticar.");
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/rastrear",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao conectar com Google.");
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={tab === "signin" ? "Bom te ver de novo" : "Crie sua conta"}
      subtitle={
        tab === "signin"
          ? "Suas fontes e alertas continuam ativos na nuvem enquanto você esteve fora."
          : "Monitore produtos, assine categorias e receba quedas de preço em tempo real."
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-[12px] border border-[color:var(--auth-line)] bg-[color:var(--auth-showcase)] p-1">
        <button
          type="button"
          onClick={() => {
            setTab("signin");
            setError(null);
          }}
          className={`h-9 rounded-[9px] text-sm font-semibold transition ${
            tab === "signin"
              ? "bg-[color:var(--auth-surface)] text-[color:var(--auth-ink)] shadow-xs"
              : "text-[color:var(--auth-ink-2)] hover:text-[color:var(--auth-ink)]"
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("signup");
            setError(null);
          }}
          className={`h-9 rounded-[9px] text-sm font-semibold transition ${
            tab === "signup"
              ? "bg-[color:var(--auth-surface)] text-[color:var(--auth-ink)] shadow-xs"
              : "text-[color:var(--auth-ink-2)] hover:text-[color:var(--auth-ink)]"
          }`}
        >
          Criar conta
        </button>
      </div>

      <form onSubmit={handleSubmit} className="auth-form">
        {error && (
          <p className="auth-alert auth-alert--error" role="alert">
            {error}
          </p>
        )}

        {tab === "signup" && (
          <label className="auth-field">
            <span className="auth-label">Nome</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="auth-input"
              autoComplete="name"
              placeholder="Seu nome"
              required
            />
          </label>
        )}

        <label className="auth-field">
          <span className="auth-label">E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="auth-input"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            required
            autoFocus
          />
        </label>

        <label className="auth-field">
          <span className="auth-label">Senha</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="auth-input"
            autoComplete={tab === "signin" ? "current-password" : "new-password"}
            minLength={tab === "signup" ? 8 : undefined}
            required
          />
          {tab === "signup" && <span className="auth-hint">Mínimo de 8 caracteres.</span>}
        </label>

        <button type="submit" disabled={loading} className="auth-submit">
          {loading
            ? tab === "signin"
              ? "Entrando..."
              : "Criando conta..."
            : tab === "signin"
              ? "Entrar no painel"
              : "Criar minha conta"}
        </button>

        <div className="relative my-1 flex items-center py-1">
          <span className="h-px flex-1 bg-[color:var(--auth-line)]" />
          <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-[color:var(--auth-ink-3)]">
            ou
          </span>
          <span className="h-px flex-1 bg-[color:var(--auth-line)]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleSignIn()}
          className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[12px] border-[1.5px] border-[color:var(--auth-line)] bg-[color:var(--auth-surface)] px-4 text-sm font-semibold text-[color:var(--auth-ink)] transition hover:border-[color:var(--auth-ink-3)] disabled:opacity-60"
        >
          Continuar com Google
        </button>
      </form>
    </AuthShell>
  );
}
