import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { Check, Eye, Plus, Radio, Sparkles, Ticket } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  DEFAULT_COUPON_PATTERN,
  resolveStoreCouponLinks,
  type CouponPatternConfig,
} from "~/components/coupons/coupon-art";
import { CouponCard, type CouponItem } from "~/components/coupons/coupon-card";
import { CouponCreateDrawer } from "~/components/coupons/coupon-create-drawer";
import { CouponDispatchDrawer } from "~/components/coupons/coupon-dispatch-drawer";
import { CouponShowcase } from "~/components/coupons/coupon-showcase";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Radar de Cupons · Admin" }];
}

export default function AdminCouponsPage() {
  const coupons = useQuery(api.coupons.list);
  const sources = useQuery(api.sources.list, {});
  const channels = useQuery(api.channels.list, {});
  const brands = useQuery(api.brands.list);
  const operational = useQuery(api.settings.getOperational);
  const couponConfig = useQuery(api.settings.getCouponConfig);

  const createCoupon = useMutation(api.coupons.create);
  const updateStatus = useMutation(api.coupons.updateStatus);
  const removeCoupon = useMutation(api.coupons.remove);
  const captureFromText = useMutation(api.coupons.captureFromText);
  const reportExpired = useMutation(api.coupons.reportExpired);
  const saveCouponPattern = useMutation(api.settings.saveCouponPattern);
  const dispatchCouponToChannels = useAction(api.dispatcher.dispatchCouponToChannels);

  const [createOpen, setCreateOpen] = useState(false);
  const [dispatchCoupon, setDispatchCoupon] = useState<CouponItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [showCapture, setShowCapture] = useState(false);
  const [rawCapture, setRawCapture] = useState("");
  const [capturing, setCapturing] = useState(false);

  const [showShowcase, setShowShowcase] = useState(false);

  const [pattern, setPattern] = useState<CouponPatternConfig>(DEFAULT_COUPON_PATTERN);
  const [patternLoaded, setPatternLoaded] = useState(false);

  useEffect(() => {
    if (!couponConfig?.pattern || patternLoaded) return;
    setPattern(couponConfig.pattern);
    setPatternLoaded(true);
  }, [couponConfig, patternLoaded]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.ok ? 5000 : 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const activeSourcesCount = useMemo(
    () => (sources ?? []).filter((s) => s.active).length,
    [sources]
  );

  const primaryBrand = useMemo(
    () => (brands ?? []).find((b) => b.active) ?? brands?.[0] ?? null,
    [brands]
  );

  const resolvedLinks = useMemo(
    () => couponConfig?.resolvedLinks ?? resolveStoreCouponLinks(pattern, primaryBrand),
    [couponConfig, pattern, primaryBrand]
  );

  const handle = primaryBrand?.handle || operational?.brandHandle || "@rastreiapromo";
  const projectLogoUrl = primaryBrand?.logoUrl || operational?.logoUrl || "";

  async function handleCapture() {
    if (!rawCapture.trim() || capturing) return;
    setCapturing(true);
    try {
      const res = await captureFromText({ text: rawCapture });
      setNotice({
        ok: res.captured,
        text: res.captured
          ? `Cupom ${res.code} (${res.store}) capturado no Radar!`
          : res.reason || "Nenhum cupom encontrado no texto.",
      });
      if (res.captured) {
        setRawCapture("");
        setShowCapture(false);
      }
    } finally {
      setCapturing(false);
    }
  }

  async function handleSavePattern(next: CouponPatternConfig) {
    const res = await saveCouponPattern({ pattern: next });
    if (res.pattern) setPattern(res.pattern);
  }

  async function handleDispatch(payload: {
    couponId: string;
    channelIds: string[];
    message: string;
    imageBase64: string;
    link: string;
  }) {
    const res = await dispatchCouponToChannels({
      couponId: payload.couponId as Id<"coupons">,
      channelIds: payload.channelIds as Id<"channels">[],
      customMessage: payload.message,
      imageBase64: payload.imageBase64,
      linkCupom: payload.link,
    });
    const code = dispatchCoupon?.code ?? "";
    const detail = res.simulated
      ? `Modo teste: cupom ${code} só simulado, nada saiu nos canais.`
      : res.ok
        ? `Cupom ${code} enviado com arte para ${res.sent}/${res.total} canal(is)!`
        : res.results.find((r) => !r.ok)?.detail || "Falha ao disparar cupom.";
    setNotice({ ok: res.ok, text: detail });
    return { ok: res.ok, detail };
  }

  function handleCopy(c: CouponItem) {
    void navigator.clipboard?.writeText(c.code);
    setCopiedId(c._id);
    setTimeout(() => setCopiedId((cur) => (cur === c._id ? null : cur)), 1500);
  }

  const couponList: CouponItem[] = (coupons ?? []).map((c) => ({
    _id: c._id,
    code: c.code,
    store: c.store,
    description: c.description,
    minValue: c.minValue,
    status: c.status,
    expiredReports: c.expiredReports,
    validity: c.validity,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Cupons capturados automaticamente das fontes ou cadastrados manualmente, prontos para disparar com logo da loja, seu link e seu padrão de arte."
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowCapture((v) => !v)}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <Sparkles className="size-3.5 text-brand" />
              <span>Capturar de texto</span>
            </button>
            <button
              type="button"
              onClick={() => setShowShowcase((v) => !v)}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <Eye className="size-3.5" />
              <span>{showShowcase ? "Ocultar vitrine" : "Prévia vitrine"}</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-action px-4 text-sm font-semibold text-action-text transition hover:bg-action-strong"
            >
              <Plus className="size-4" />
              <span>Novo cupom</span>
            </button>
          </>
        }
      />

      {/* Barra de status da captura automática */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2.5">
          <Radio className={`size-4 ${activeSourcesCount > 0 ? "text-ok" : "text-ink-3"}`} />
          <span className="text-ink-2">
            {activeSourcesCount > 0 ? (
              <>
                Captura automática ativa em{" "}
                <strong className="text-ink">{activeSourcesCount} fonte(s)</strong>. Clique em{" "}
                <strong className="text-ink">Disparar com arte</strong> para personalizar seu
                padrão e enviar nos canais.
              </>
            ) : (
              <>
                Nenhuma fonte ativa ainda. Ligue uma fonte em{" "}
                <Link to="/admin/sources" className="font-semibold text-brand underline">
                  Fontes & Espelho
                </Link>{" "}
                para capturar cupons automaticamente.
              </>
            )}
          </span>
        </div>
        <span className="num text-xs font-semibold text-ink-3">
          {couponList.length} cupom(ns)
        </span>
      </div>

      {/* Extração rápida de texto */}
      {showCapture && (
        <div className="surface-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
              <Sparkles className="size-4 text-brand" />
              Capturar cupom de mensagem
            </h2>
            <button
              type="button"
              onClick={() => setShowCapture(false)}
              className="text-xs text-ink-3 hover:text-ink"
            >
              Fechar
            </button>
          </div>
          <textarea
            rows={3}
            value={rawCapture}
            onChange={(e) => setRawCapture(e.target.value)}
            placeholder="Cole a mensagem de um grupo/canal com código de cupom (ex: Use o cupom MELI20 no Mercado Livre)..."
            className="field-input text-xs"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={capturing || !rawCapture.trim()}
              onClick={() => void handleCapture()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-action px-4 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
            >
              <Sparkles className="size-3.5" />
              <span>{capturing ? "Extraindo..." : "Extrair cupom"}</span>
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role={notice.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${
            notice.ok
              ? "border-ok/30 bg-ok-soft text-ok"
              : "border-err/30 bg-err-soft text-err"
          }`}
        >
          <Check className="size-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {showShowcase && couponList.length > 0 && (
        <CouponShowcase
          coupons={couponList}
          onReportExpired={async (id) => {
            await reportExpired({ id: id as Id<"coupons"> });
          }}
        />
      )}

      {coupons === undefined ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3" aria-busy>
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-[18px] bg-subtle" />
          ))}
        </div>
      ) : couponList.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center p-12 text-center">
          <Ticket className="size-8 text-ink-3" />
          <p className="mt-3 text-sm font-semibold text-ink">Nenhum cupom no radar</p>
          <p className="mt-1 max-w-md text-xs text-ink-3">
            Assim que cair um cupom em uma fonte ativa — ou quando você cadastrar manualmente — ele
            aparece aqui pronto para baixar ou disparar com a logo da loja.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {couponList.map((c) => (
            <CouponCard
              key={c._id}
              coupon={c}
              copied={copiedId === c._id}
              onCopy={handleCopy}
              onDispatch={(item) => setDispatchCoupon(item)}
              onStatusChange={(id, status) =>
                void updateStatus({ id: id as Id<"coupons">, status })
              }
              onRemove={(id) => void removeCoupon({ id: id as Id<"coupons"> })}
            />
          ))}
        </div>
      )}

      <CouponCreateDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async (payload) => {
          await createCoupon({
            brandId: primaryBrand?._id,
            code: payload.code,
            store: payload.store,
            description: payload.description,
            minValue: payload.minValue,
            validity: payload.validity,
          });
          setNotice({ ok: true, text: `Cupom ${payload.code} adicionado ao Radar.` });
        }}
      />

      <CouponDispatchDrawer
        coupon={dispatchCoupon}
        pattern={pattern}
        resolvedLinks={resolvedLinks}
        handle={handle}
        projectLogoUrl={projectLogoUrl}
        channels={(channels ?? []).map((c) => ({
          _id: c._id,
          name: c.name,
          provider: c.provider,
          active: c.active,
          mode: c.mode,
        }))}
        canDispatchToBackend={true}
        onChangePattern={setPattern}
        onSavePattern={handleSavePattern}
        onDispatch={handleDispatch}
        onClose={() => setDispatchCoupon(null)}
      />
    </div>
  );
}
