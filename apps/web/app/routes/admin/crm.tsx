import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { Bell, Check, Plus, Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CrmCreateDrawer } from "~/components/crm/crm-create-drawer";
import {
  CrmEmptyState,
  CrmLeadCard,
  type CrmCardItem,
  type CrmOfferMatch,
} from "~/components/crm/crm-lead-card";
import { Badge } from "~/components/ui/badge";
import { PageHeader } from "~/components/ui/page-header";

export function meta() {
  return [{ title: "Pedidos VIP & CRM · Admin" }];
}

type CrmFilter = "all" | "with_match" | "telegram" | "web" | "notified" | "converted";

export default function AdminCrmPage() {
  const leads = useQuery(api.crm.listLeads, {});
  const subscribers = useQuery(api.monitors.listSubscribers);
  const deliveries = useQuery(api.monitors.listAlertDeliveries);

  const createLead = useMutation(api.crm.createLead);
  const updateLead = useMutation(api.crm.updateLead);
  const removeLead = useMutation(api.crm.removeLead);
  const notifyCrmLead = useAction(api.dispatcher.notifyCrmLead);

  const [filter, setFilter] = useState<CrmFilter>("all");
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.ok ? 5000 : 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const deliveriesBySubscriber = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of deliveries ?? []) {
      map.set(d.subscriberId, (map.get(d.subscriberId) ?? 0) + 1);
    }
    return map;
  }, [deliveries]);

  const cards: CrmCardItem[] = useMemo(() => {
    const vipCards: CrmCardItem[] = (leads ?? []).map((lead) => {
      const topMatch = lead.matchedOffers[0];
      return {
        id: lead._id,
        source: "vip",
        name: lead.name,
        kindLabel: "VIP",
        contactLabel: lead.telegramChatId
          ? `TG ${lead.telegramChatId}`
          : lead.phone || "Sem contato",
        telegramChatId: lead.telegramChatId,
        phone: lead.phone,
        desiredProduct: lead.desiredProduct,
        maxPrice: lead.maxPrice,
        tags: lead.tags,
        notes: lead.notes,
        status: lead.status,
        matchedOffer: topMatch
          ? {
              id: topMatch._id,
              title: topMatch.title,
              price: topMatch.price,
              coupon: topMatch.coupon,
              urlAffiliate: topMatch.urlAffiliate,
              imageUrl: topMatch.imageUrl,
            }
          : null,
      };
    });

    const subCards: CrmCardItem[] = (subscribers ?? []).map((s) => {
      const subMonitors = s.monitors ?? [];
      const hitMonitor = subMonitors.find((m) => m.status === "target_hit");
      const firstOfferMatch = s.matchedOffers?.[0];
      const hasDelivered = (deliveriesBySubscriber.get(s._id) ?? 0) > 0;

      const desiredSummary =
        subMonitors.length > 0
          ? subMonitors.map((m) => m.title).slice(0, 2).join(" · ")
          : (s.categories ?? []).length > 0
            ? (s.categories ?? [])
                .map((c) => c.keyword || c.nicheId || "Categoria")
                .slice(0, 3)
                .join(", ")
            : "Sem produto específico ainda";

      const matchedOffer: CrmOfferMatch | null = hitMonitor
        ? {
            id: hitMonitor._id,
            title: hitMonitor.title,
            price: hitMonitor.currentPrice,
            urlAffiliate: hitMonitor.url,
            imageUrl: hitMonitor.imageUrl,
          }
        : firstOfferMatch
          ? {
              id: firstOfferMatch._id,
              title: firstOfferMatch.title,
              price: firstOfferMatch.price,
              coupon: firstOfferMatch.coupon,
              urlAffiliate: firstOfferMatch.urlAffiliate,
              imageUrl: firstOfferMatch.imageUrl,
            }
          : null;

      return {
        id: s._id,
        source: "subscriber",
        name: s.name,
        kindLabel: s.kind === "telegram" ? "Telegram" : "Web",
        contactLabel:
          s.email || (s.telegramUsername ? `@${s.telegramUsername}` : s.telegramChatId || ""),
        telegramUsername: s.telegramUsername,
        telegramChatId: s.telegramChatId,
        email: s.email,
        desiredProduct: desiredSummary,
        maxPrice: hitMonitor?.targetPrice ?? subMonitors[0]?.targetPrice ?? 0,
        tags: s.tags.filter((t) => !t.startsWith("awaiting_target:")),
        notes: s.notes,
        status: hasDelivered ? "notified" : "active",
        monitorsCount: s.monitorsCount,
        categoriesCount: s.categoriesCount,
        matchedOffer,
      };
    });

    return [...vipCards, ...subCards];
  }, [leads, subscribers, deliveriesBySubscriber]);

  const totalMatches = useMemo(() => cards.filter((c) => Boolean(c.matchedOffer)).length, [cards]);
  const totalTelegram = useMemo(
    () => cards.filter((c) => c.kindLabel === "Telegram").length,
    [cards]
  );
  const totalWeb = useMemo(() => cards.filter((c) => c.kindLabel === "Web").length, [cards]);

  const visibleCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === "with_match" && !c.matchedOffer) return false;
      if (filter === "telegram" && c.kindLabel !== "Telegram") return false;
      if (filter === "web" && c.kindLabel !== "Web") return false;
      if (filter === "notified" && c.status !== "notified") return false;
      if (filter === "converted" && c.status !== "converted") return false;
      if (q) {
        const hay = [c.name, c.contactLabel, c.desiredProduct, ...c.tags].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cards, filter, search]);

  async function handleNotifyTelegram(item: CrmCardItem, offer: CrmOfferMatch) {
    const key = `${item.id}-${offer.id}`;
    setSendingKey(key);
    setNotice(null);
    try {
      const res = await notifyCrmLead({
        leadId: item.id as Id<"crmLeads">,
        offerId: offer.id as Id<"offers">,
      });
      setNotice({
        ok: res.ok,
        text: res.simulated
          ? `Modo teste: o alerta para ${item.name} foi simulado e marcado como avisado.`
          : res.ok
            ? `Alerta enviado no Telegram de ${item.name}!`
            : res.detail || "Não foi possível enviar no Telegram agora.",
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao enviar alerta.",
      });
    } finally {
      setSendingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subtitle="Pedidos VIP e assinantes Web/Telegram. Quando alguém pede um produto ou cria um alerta, ele entra aqui e acende em verde assim que a oferta aparecer no preço."
        actions={
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-action px-4 text-sm font-semibold text-action-text transition hover:bg-action-strong"
          >
            <Plus className="size-4" />
            <span>Novo pedido VIP</span>
          </button>
        }
      />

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

      {/* Filtros rápidos + busca */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `Todos (${cards.length})` },
              { id: "with_match", label: `Com oferta pronta (${totalMatches})` },
              { id: "telegram", label: `Telegram (${totalTelegram})` },
              { id: "web", label: `Web (${totalWeb})` },
              { id: "notified", label: "Já avisados" },
              { id: "converted", label: "Comprou" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`h-9 rounded-full px-4 text-xs font-semibold transition ${
                filter === f.id
                  ? "bg-action text-action-text"
                  : "border border-line bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome, @usuario ou produto..."
            className="field-input !min-h-9 !pl-9 !py-1.5 text-xs"
          />
        </label>
      </div>

      {leads === undefined || subscribers === undefined ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy>
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-[18px] bg-subtle" />
          ))}
        </div>
      ) : visibleCards.length === 0 ? (
        <CrmEmptyState onOpenCreate={() => setDrawerOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleCards.map((item) => (
            <CrmLeadCard
              key={item.id}
              item={item}
              sending={
                Boolean(item.matchedOffer) &&
                sendingKey === `${item.id}-${item.matchedOffer?.id}`
              }
              onNotifyTelegram={handleNotifyTelegram}
              onMarkNotified={
                item.source === "vip"
                  ? (it) =>
                      void updateLead({ id: it.id as Id<"crmLeads">, status: "notified" })
                  : undefined
              }
              onMarkConverted={
                item.source === "vip"
                  ? async (it) => {
                      await updateLead({ id: it.id as Id<"crmLeads">, status: "converted" });
                      setNotice({ ok: true, text: `${it.name} marcado como convertido.` });
                    }
                  : undefined
              }
              onRemove={
                item.source === "vip"
                  ? (it) => void removeLead({ id: it.id as Id<"crmLeads"> })
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Histórico de alertas disparados */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[15px] font-bold text-ink">
              <Bell className="size-4 text-brand" />
              Últimos alertas disparados
            </h2>
            <p className="text-xs text-ink-3">
              Entregas automáticas via Telegram Bot e pendências Web/E-mail.
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-ink-3">
            <Users className="size-3.5" />
            <span>{subscribers?.length ?? 0} assinante(s)</span>
          </span>
        </div>

        <div className="divide-y divide-line">
          {!deliveries || deliveries.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-3">Nenhum alerta disparado ainda.</p>
          ) : (
            deliveries.map((d) => (
              <div
                key={d._id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">
                    {d.subscriberName} · {d.detail}
                  </p>
                  <p className="text-ink-3">
                    {new Date(d.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge variant="outline">{d.channel}</Badge>
                  <Badge variant={d.status === "error" ? "destructive" : "secondary"}>
                    {d.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <CrmCreateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreate={async (payload) => {
          await createLead({
            name: payload.name,
            phone: payload.phone,
            telegramChatId: payload.telegramChatId,
            desiredProduct: payload.desiredProduct,
            maxPrice: payload.maxPrice,
            tags: payload.tags,
            notes: payload.notes,
          });
          setNotice({ ok: true, text: `Pedido VIP de ${payload.name} salvo!` });
        }}
      />
    </div>
  );
}
