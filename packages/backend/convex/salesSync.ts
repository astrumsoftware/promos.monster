"use node";

import { cleanSubId, subIdFromDestination } from "@rastreia.promo/core";
import { api, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { queryShopeeGraphQL, type ShopeeCredentials } from "./lib/shopee";

type SyncOutcome = { ok: boolean; sales: number; error?: string; skipped?: string };

async function syncAwinSales(
  ctx: ActionCtx,
  token: string,
  publisherId: string
): Promise<SyncOutcome> {
  if (!token || !publisherId) {
    return { ok: false, sales: 0, skipped: "Sem token ou ID de publisher da Awin." };
  }
  const formatDate = (d: Date) => d.toISOString().slice(0, 19);
  const end = new Date();
  const start = new Date(end.getTime() - 30 * 86_400_000);

  try {
    const res = await fetch(
      `https://api.awin.com/publishers/${publisherId}/transactions/?startDate=${formatDate(start)}&endDate=${formatDate(end)}&timezone=UTC`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) }
    );
    if (res.status === 401 || res.status === 403) {
      return { ok: false, sales: 0, error: "A Awin recusou o token." };
    }
    if (!res.ok) return { ok: false, sales: 0, error: `Awin respondeu ${res.status}.` };

    const list = (await res.json()) as Array<{
      id: number;
      transactionDate: string;
      commissionStatus?: string;
      advertiserId?: number;
      commissionAmount?: { amount?: number };
      saleAmount?: { amount?: number };
      clickRefs?: { clickRef?: string };
    }>;

    for (const t of list) {
      await ctx.runMutation(internal.tracking.upsertSaleInternal, {
        externalId: `awin:${t.id}`,
        store: "awin",
        subId: cleanSubId(t.clickRefs?.clickRef || ""),
        product: t.advertiserId ? `Anunciante ${t.advertiserId}` : "Awin",
        amount: Number(t.saleAmount?.amount) || 0,
        commission: Number(t.commissionAmount?.amount) || 0,
        status: t.commissionStatus || "",
        purchasedAt: Date.parse(t.transactionDate) || Date.now(),
      });
    }
    return { ok: true, sales: list.length };
  } catch (e) {
    return { ok: false, sales: 0, error: e instanceof Error ? e.message : "Falha na Awin." };
  }
}

type ShopeeNode = {
  conversionId?: string | number;
  purchaseTime?: number;
  totalCommission?: string | number;
  utmContent?: string;
  orders?: Array<{
    orderId?: string;
    orderStatus?: string;
    items?: Array<{ itemName?: string; itemPrice?: string | number; qty?: number }>;
  }>;
};

async function syncShopeeSales(
  ctx: ActionCtx,
  creds: ShopeeCredentials | null,
  knownSubIds: Set<string>
): Promise<SyncOutcome> {
  if (!creds) return { ok: false, sales: 0, skipped: "Sem AppID e Secret da Shopee." };
  const end = Math.floor(Date.now() / 1000);
  const start = end - 30 * 86_400;
  let scroll = "";
  let total = 0;

  for (let page = 0; page < 20; page++) {
    const r = await queryShopeeGraphQL<{
      conversionReport: { nodes: ShopeeNode[]; pageInfo: { hasNextPage: boolean; scrollId?: string } };
    }>(
      `{conversionReport(purchaseTimeStart:${start},purchaseTimeEnd:${end},limit:500${scroll ? `,scrollId:${JSON.stringify(scroll)}` : ""}){nodes{conversionId purchaseTime totalCommission utmContent orders{orderId orderStatus items{itemName itemPrice qty}}} pageInfo{hasNextPage scrollId}}}`,
      creds
    );
    if (!r.ok) return { ok: false, sales: total, error: `Relatório da Shopee: ${r.error}` };
    const { nodes, pageInfo } = r.data.conversionReport;

    for (const n of nodes) {
      const parts = String(n.utmContent || "")
        .split(/[-,|]/)
        .map(cleanSubId)
        .filter(Boolean);
      const subId =
        parts.find((p) => knownSubIds.has(p)) ||
        parts.find((p) => p !== "rastreiapromo" && p !== "promosmonster") ||
        "";
      const items = (n.orders || []).flatMap((o) => o.items || []);

      await ctx.runMutation(internal.tracking.upsertSaleInternal, {
        externalId: `shopee:${n.conversionId}`,
        store: "shopee",
        subId,
        product: items[0]?.itemName || "Pedido Shopee",
        amount: items.reduce((t, i) => t + (Number(i.itemPrice) || 0) * (Number(i.qty) || 1), 0),
        commission: Number(n.totalCommission) || 0,
        status: n.orders?.[0]?.orderStatus || "",
        purchasedAt: (Number(n.purchaseTime) || end) * 1000,
      });
      total++;
    }

    if (!pageInfo?.hasNextPage || !pageInfo.scrollId) break;
    scroll = pageInfo.scrollId;
  }

  return { ok: true, sales: total };
}

async function performSalesSync(ctx: ActionCtx): Promise<{ awin: SyncOutcome; shopee: SyncOutcome }> {
  const settings = await ctx.runQuery(internal.automation.getSettingsInternal, {});
  const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
  const autoChannels = await ctx.runQuery(internal.channels.listActiveAutoInternal, {});

  const knownSubIds = new Set<string>(
    autoChannels.map((c: Doc<"channels">) => subIdFromDestination(c.destinationId, c.name, c.provider))
  );
  const publisherId = (brands.find((b: Doc<"brands">) => b.awinId.trim())?.awinId || "").replace(/\D/g, "");

  const [awin, shopee] = await Promise.all([
    syncAwinSales(ctx, settings.awinApiToken, publisherId),
    syncShopeeSales(ctx, settings.shopeeCreds, knownSubIds),
  ]);

  await ctx.runMutation(internal.settings.setLastSalesSyncInternal, { timestamp: Date.now() });
  return { awin, shopee };
}

export const syncSales = action({
  args: {},
  handler: async (ctx): Promise<{ awin: SyncOutcome; shopee: SyncOutcome }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
    return await performSalesSync(ctx);
  },
});

export const syncAllSalesInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ awin: SyncOutcome; shopee: SyncOutcome }> => {
    return await performSalesSync(ctx);
  },
});
