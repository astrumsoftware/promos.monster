import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  Check,
  Copy,
  CopyPlus,
  ExternalLink,
  LayoutTemplate,
  MousePointerClick,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import {
  LandingPageDrawer,
  type LandingPageRecord,
  type TelegramChannelOption,
} from "~/components/landing-pages/landing-page-drawer";
import { PageHeader } from "~/components/ui/page-header";
import { Switch } from "~/components/ui/switch";

export function meta() {
  return [{ title: "Páginas Telegram · Admin" }];
}

export default function AdminLandingPagesRoute() {
  const pages = useQuery(api.telegramLandingPages.list) as LandingPageRecord[] | undefined;
  const allChannels = useQuery(api.channels.list, {});
  const updatePage = useMutation(api.telegramLandingPages.update);
  const duplicatePage = useMutation(api.telegramLandingPages.duplicate);
  const removePage = useMutation(api.telegramLandingPages.remove);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<LandingPageRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const telegramChannels: TelegramChannelOption[] = (allChannels ?? [])
    .filter((ch) => ch.provider === "telegram")
    .map((ch) => ({
      _id: ch._id,
      name: ch.name,
      destinationId: ch.destinationId,
      active: ch.active,
    }));

  const publishedCount = (pages ?? []).filter((p) => p.published).length;
  const totalClicks = (pages ?? []).reduce((sum, p) => sum + (p.ctaClicks ?? 0), 0);

  function openCreate() {
    setEditing(null);
    setDrawerOpen(true);
  }

  function openEdit(page: LandingPageRecord) {
    setEditing(page);
    setDrawerOpen(true);
  }

  function copyPublicUrl(page: LandingPageRecord) {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://rastreia.promo";
    const url = `${origin}/tg/${page.slug}`;
    void navigator.clipboard?.writeText(url);
    setCopiedId(page._id);
    setTimeout(() => setCopiedId((cur) => (cur === page._id ? null : cur)), 1800);
  }

  async function handleTogglePublished(page: LandingPageRecord, published: boolean) {
    setBusyId(page._id);
    setNotice(null);
    try {
      await updatePage({ id: page._id, published });
      setNotice(published ? `"${page.internalName}" publicada.` : `"${page.internalName}" movida para rascunho.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erro ao atualizar status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDuplicate(page: LandingPageRecord) {
    setBusyId(page._id);
    setNotice(null);
    try {
      const res = await duplicatePage({ id: page._id });
      setNotice(`Cópia criada como rascunho em /tg/${res.slug}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erro ao duplicar landing page.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(page: LandingPageRecord) {
    const confirmed = window.confirm(
      `Excluir a landing page "${page.internalName}" (/tg/${page.slug})? Essa ação não pode ser desfeita.`
    );
    if (!confirmed) return;
    setBusyId(page._id);
    setNotice(null);
    try {
      await removePage({ id: page._id as Id<"telegramLandingPages"> });
      setNotice(`Landing page "${page.internalName}" excluída.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erro ao excluir landing page.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Crie, edite, duplique e publique landing pages dedicadas para divulgar canais e grupos do Telegram com rastreamento pronto para Cloudflare Zaraz."
        actions={
          <button
            type="button"
            onClick={openCreate}
            disabled={telegramChannels.length === 0}
            className="btn-primary h-10 min-h-0 px-4 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Nova página</span>
          </button>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="surface-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            Páginas criadas
          </p>
          <p className="num mt-1 font-display text-2xl font-extrabold text-ink">
            {pages ? pages.length : "—"}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            Publicadas
          </p>
          <p className="num mt-1 font-display text-2xl font-extrabold text-ok">
            {pages ? publishedCount : "—"}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            Cliques no CTA
          </p>
          <p className="num mt-1 font-display text-2xl font-extrabold text-ink">
            {pages ? totalClicks : "—"}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            Canais Telegram
          </p>
          <p className="num mt-1 font-display text-2xl font-extrabold text-ink">
            {allChannels ? telegramChannels.length : "—"}
          </p>
        </div>
      </section>

      {/* Main list or empty states */}
      {allChannels !== undefined && telegramChannels.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-4 px-6 py-14 text-center">
          <div className="grid size-12 place-items-center rounded-2xl bg-subtle text-brand">
            <Send className="size-6" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              Nenhum canal ou grupo do Telegram conectado
            </h2>
            <p className="text-sm text-ink-2">
              Adicione primeiro um canal ou grupo em Conexões. As landing pages nunca são criadas automaticamente ao conectar um canal.
            </p>
          </div>
          <Link to="/admin/connections" className="btn-primary">
            <Plus className="size-4" />
            <span>Conectar canal Telegram</span>
          </Link>
        </div>
      ) : pages === undefined ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="surface-card h-52 animate-pulse bg-subtle/40" />
          ))}
        </div>
      ) : pages.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-4 px-6 py-14 text-center">
          <div className="grid size-12 place-items-center rounded-2xl bg-subtle text-brand">
            <LayoutTemplate className="size-6" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              Nenhuma landing page criada ainda
            </h2>
            <p className="text-sm text-ink-2">
              Criar um canal ou grupo do Telegram não gera página pública automaticamente. Crie uma página sob demanda para suas campanhas de tráfego e bio.
            </p>
          </div>
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="size-4" />
            <span>Criar primeira página</span>
          </button>
        </div>
      ) : (
        <section className="grid gap-4 lg:grid-cols-2">
          {pages.map((page) => {
            const copied = copiedId === page._id;
            const busy = busyId === page._id;
            const previewHref = page.published ? `/tg/${page.slug}` : `/tg/${page.slug}?preview=1`;

            return (
              <article key={page._id} className="surface-card flex flex-col justify-between p-5">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`pill-badge ${page.published ? "pill-ok" : "pill-warn"}`}
                        >
                          {page.published ? "Publicada" : "Rascunho"}
                        </span>
                        <span className="pill-badge">
                          {page.channelKind === "group" ? "Grupo" : "Canal"}
                        </span>
                        <span
                          className={`pill-badge ${page.zaraz.enabled ? "pill-info" : ""}`}
                        >
                          <Activity className="size-3" />
                          <span>
                            {page.zaraz.enabled
                              ? `Zaraz: ${page.zaraz.adConversionEvent || page.zaraz.ctaEvent}`
                              : "Zaraz pausado"}
                          </span>
                        </span>
                      </div>

                      <h2 className="mt-2.5 truncate font-display text-lg font-bold text-ink">
                        {page.internalName}
                      </h2>
                      <p className="mt-0.5 truncate text-xs text-ink-2">
                        Canal vinculado: <strong>{page.channelName}</strong>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Switch
                        checked={page.published}
                        disabled={busy}
                        onCheckedChange={(val) => void handleTogglePublished(page, val)}
                        aria-label={`Alternar publicação de ${page.internalName}`}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-canvas/70 px-3.5 py-2.5">
                    <p className="line-clamp-2 text-xs font-medium text-ink-2">
                      {page.headline}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
                      <span className="truncate font-mono text-ink-3">/tg/{page.slug}</span>
                      <div className="flex items-center gap-3">
                        <span className="num inline-flex items-center gap-1 font-semibold text-ink-2">
                          <MousePointerClick className="size-3.5 text-brand" />
                          {page.ctaClicks} cliques
                        </span>
                        {page.zaraz.campaignTag && (
                          <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] text-ink-2">
                            {page.zaraz.campaignTag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyPublicUrl(page)}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink-2 transition hover:border-line-strong hover:text-ink"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3.5 text-ok" />
                          <span className="text-ok">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>Copiar link</span>
                        </>
                      )}
                    </button>

                    <a
                      href={previewHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink-2 transition hover:border-line-strong hover:text-ink"
                    >
                      <span>{page.published ? "Abrir" : "Prévia"}</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEdit(page)}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-subtle px-2.5 text-xs font-semibold text-ink transition hover:bg-line"
                    >
                      <Pencil className="size-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDuplicate(page)}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-subtle px-2.5 text-xs font-semibold text-ink transition hover:bg-line"
                    >
                      <CopyPlus className="size-3.5" />
                      <span>Duplicar</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(page)}
                      aria-label={`Excluir ${page.internalName}`}
                      className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg text-ink-3 transition hover:bg-err-soft hover:text-err"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <LandingPageDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        editing={editing}
        channels={telegramChannels}
        onSaved={(msg) => setNotice(msg)}
      />
    </div>
  );
}
