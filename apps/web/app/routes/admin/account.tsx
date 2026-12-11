import { api } from "@rastreia.promo/backend/api";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  Check,
  Link2,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { GoogleIcon } from "~/components/auth/auth-shell";
import { PageHeader } from "~/components/ui/page-header";
import { useAuthClient } from "~/lib/auth-client";

export function meta() {
  return [{ title: "Sua Conta · Admin" }];
}

export default function AdminAccountPage() {
  const navigate = useNavigate();
  const authClient = useAuthClient();
  const viewer = useQuery(api.users.viewer, {});
  const updateProfile = useMutation(api.users.updateProfile);
  const clearOffersAndQueue = useMutation(api.users.clearOffersAndQueue);
  const resetWorkspace = useMutation(api.users.resetWorkspace);

  const [vitrineName, setVitrineName] = useState("");
  const [name, setName] = useState("");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [email, setEmail] = useState("");

  const [connectedProviders, setConnectedProviders] = useState<string[] | null>(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [confirmClearOffers, setConfirmClearOffers] = useState(false);
  const [confirmResetWorkspace, setConfirmResetWorkspace] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [runningAction, setRunningAction] = useState<string | null>(null);

  useEffect(() => {
    if (!viewer) return;
    setVitrineName(viewer.vitrineName || "Rastreia Promo");
    setName(viewer.name || "");
    setTelegramUsername(viewer.profile?.telegramUsername || "");
    setEmail(viewer.email || "");
  }, [viewer]);

  useEffect(() => {
    if (!viewer) return;
    let cancelled = false;
    void authClient
      .listAccounts()
      .then((res) => {
        if (cancelled) return;
        const providers = (res?.data ?? [])
          .map((item) => item.providerId)
          .filter((id): id is string => Boolean(id) && id !== "credential");
        setConnectedProviders(providers.length > 0 ? providers : ["google"]);
      })
      .catch(() => {
        if (!cancelled) setConnectedProviders(["google"]);
      });
    return () => {
      cancelled = true;
    };
  }, [authClient, viewer]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingProfile(true);
    try {
      await updateProfile({
        name: name.trim(),
        vitrineName: vitrineName.trim() || "Rastreia Promo",
        telegramUsername: telegramUsername.trim(),
      });
      setFeedback({ type: "ok", text: "Dados da conta atualizados." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Não foi possível salvar os dados.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSignOut() {
    setRunningAction("signout");
    try {
      await authClient.signOut();
      navigate("/entrar");
    } finally {
      setRunningAction(null);
    }
  }

  async function handleClearOffers() {
    if (!confirmClearOffers) {
      setConfirmClearOffers(true);
      return;
    }
    setRunningAction("clear");
    setFeedback(null);
    try {
      const res = await clearOffersAndQueue({});
      setConfirmClearOffers(false);
      setFeedback({
        type: "ok",
        text: `Ofertas (${res.deletedOffers}), fila (${res.deletedQueue}) e disparos (${res.deletedDispatches}) limpos. Suas fontes, tags e canais foram mantidos.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao limpar ofertas e fila.",
      });
    } finally {
      setRunningAction(null);
    }
  }

  async function handleResetWorkspace() {
    if (!confirmResetWorkspace) {
      setConfirmResetWorkspace(true);
      return;
    }
    if (resetConfirmText.trim().toUpperCase() !== "RESET") {
      setFeedback({
        type: "error",
        text: 'Digite "RESET" no campo de confirmação para resetar o workspace.',
      });
      return;
    }
    setRunningAction("reset");
    setFeedback(null);
    try {
      await resetWorkspace({ confirm: "RESET" });
      setConfirmResetWorkspace(false);
      setResetConfirmText("");
      setFeedback({
        type: "ok",
        text: "Workspace resetado! Todas as ofertas, canais, fontes, marcas e cupons foram removidos.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Não foi possível resetar o workspace.",
      });
    } finally {
      setRunningAction(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Edite o nome da operação, atualize seus dados de perfil, confira suas conexões sociais ou limpe os dados da operação quando precisar."
        actions={
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={runningAction === "signout"}
            className="btn-secondary h-10 min-h-0 px-4 text-sm"
          >
            <LogOut className="h-4 w-4" />
            <span>{runningAction === "signout" ? "Saindo..." : "Sair da conta"}</span>
          </button>
        }
      />

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-[14px] border px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-ok/30 bg-ok-soft text-ok"
              : "border-err/30 bg-err-soft text-err"
          }`}
        >
          {feedback.type === "ok" ? (
            <Check className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {viewer === undefined ? (
        <div className="surface-card p-6 text-sm text-ink-3">
          Carregando dados da conta...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Account & operation profile */}
          <form onSubmit={(e) => void handleSaveProfile(e)} className="surface-card space-y-4 p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-subtle text-ink">
                <UserCheck className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Dados da conta</h2>
                <p className="text-xs text-ink-3">
                  Sincronizados na nuvem com o seu painel e vitrine.
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">Nome da operação / vitrine</span>
                <input
                  value={vitrineName}
                  onChange={(e) => setVitrineName(e.target.value)}
                  placeholder="Ex.: Rastreia Promo"
                  required
                  className="field-input"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">Seu nome</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Matheus"
                  className="field-input"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">
                  Usuário do Telegram (opcional)
                </span>
                <input
                  value={telegramUsername}
                  onChange={(e) => setTelegramUsername(e.target.value)}
                  placeholder="@seuusuario"
                  className="field-input font-mono text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">E-mail de acesso</span>
                <input
                  type="email"
                  value={email}
                  readOnly
                  className="field-input cursor-not-allowed opacity-70"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={savingProfile} className="btn-primary">
                <Save className="h-4 w-4" />
                <span>{savingProfile ? "Salvando..." : "Salvar alterações"}</span>
              </button>
            </div>
          </form>

          {/* Social connections */}
          <section className="surface-card flex flex-col justify-between gap-4 p-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-subtle text-ink">
                  <Link2 className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">Conexões sociais</h2>
                  <p className="text-xs text-ink-3">
                    Provedores vinculados para acessar o painel sem senha.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                {(() => {
                  const providers = connectedProviders ?? ["google"];
                  const googleConnected = providers.includes("google");
                  return (
                    <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-canvas p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-line bg-surface">
                          <GoogleIcon className="h-[18px] w-[18px]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink">Google</p>
                          <p className="truncate text-xs text-ink-3">
                            {email || "Conta Google vinculada"}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          googleConnected ? "bg-ok-soft text-ok" : "bg-subtle text-ink-3"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{connectedProviders === null ? "Verificando…" : "Conectado"}</span>
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-[12px] border border-line bg-canvas/70 px-3.5 py-3 text-xs leading-relaxed text-ink-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <p>
                O acesso ao painel é feito exclusivamente via login social — nenhuma senha fica
                armazenada na sua conta.
              </p>
            </div>
          </section>
        </div>
      )}

      {/* Reset / Cleanup */}
      <section className="surface-card p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-err-soft text-err">
            <RotateCcw className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Resetar e começar de novo</h2>
            <p className="text-xs text-ink-3">
              Ações para limpar o catálogo ou recomeçar a operação do zero.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-line bg-canvas p-4">
            <div>
              <p className="text-sm font-bold text-ink">Limpar ofertas e fila</p>
              <p className="mt-0.5 text-xs text-ink-3">
                Apaga todas as ofertas coletadas, histórico de disparos e a fila dos canais. Mantém suas fontes, tags de afiliado e canais conectados.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleClearOffers()}
                disabled={runningAction === "clear"}
                className={`btn-secondary h-9 min-h-0 px-3.5 text-xs ${
                  confirmClearOffers ? "!border-err !text-err" : ""
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {confirmClearOffers ? "Clique de novo para confirmar" : "Limpar ofertas e fila"}
                </span>
              </button>
              {confirmClearOffers && (
                <button
                  type="button"
                  onClick={() => setConfirmClearOffers(false)}
                  className="text-xs font-semibold text-ink-3 hover:text-ink"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-line bg-canvas p-4">
            <div>
              <p className="text-sm font-bold text-ink">Resetar operação e começar do zero</p>
              <p className="mt-0.5 text-xs text-ink-3">
                Remove marcas, fontes, canais, ofertas e cupons do workspace mantendo seu usuário de acesso.
              </p>
            </div>
            {confirmResetWorkspace && (
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder='Digite "RESET" para confirmar'
                className="field-input min-h-0 py-2 font-mono text-xs"
              />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResetWorkspace()}
                disabled={runningAction === "reset"}
                className={`btn-secondary h-9 min-h-0 px-3.5 text-xs ${
                  confirmResetWorkspace ? "!border-err !bg-err !text-white" : "!text-err"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {confirmResetWorkspace ? "Confirmar reset" : "Começar de novo"}
                </span>
              </button>
              {confirmResetWorkspace && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetWorkspace(false);
                    setResetConfirmText("");
                  }}
                  className="text-xs font-semibold text-ink-3 hover:text-ink"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
