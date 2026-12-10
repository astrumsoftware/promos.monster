import {
  NICHES_BY_ID,
  STORE_NAMES,
  detectStore,
  formatOfferMessage,
  isOfficialStore,
  isOfficialStoreLink,
  scoreOffer,
} from "@promos.monster/core";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import {
  DEFAULT_SOCIAL_RULES,
  DEFAULT_TELEGRAM_RULES,
  validateSocialRules,
  validateTelegramRules,
  type SocialRules,
  type TelegramRules,
} from "./lib/socialRules";
import type { MutationCtx } from "./_generated/server";
import { requireAdmin } from "./users";

function maskBufferKey(key: string): string {
  return key ? `••••${key.slice(-4)}` : "";
}

export const MOTIVO_SEM_TAG = "Link sem a sua tag de afiliado";

const networkValidator = v.union(
  v.literal("telegram"),
  v.literal("instagram"),
  v.literal("twitter"),
  v.literal("threads"),
  v.literal("bluesky"),
  v.literal("facebook"),
  v.literal("linkedin"),
  v.literal("webhook")
);

function startOfDaySaoPauloMs(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const val = (t: string) => Number(parts.find((p) => p.type === t)?.value) || 0;
    const now = Date.now();
    const elapsed = ((val("hour") % 24) * 3600 + val("minute") * 60 + val("second")) * 1000 + (now % 1000);
    return now - elapsed;
  } catch {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
}

export function isWithinScheduleWindow(start: string, end: string): boolean {
  const toMins = (hhmm: string, def: number) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
    if (!m?.[1] || !m[2]) return def;
    return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
  };
  let curMins = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value) || 0;
    const m = Number(parts.find((p) => p.type === "minute")?.value) || 0;
    curMins = (h % 24) * 60 + m;
  } catch {
    const d = new Date();
    curMins = d.getHours() * 60 + d.getMinutes();
  }
  const s = toMins(start, 0);
  const e = toMins(end, 23 * 60 + 59);
  if (s === e) return true;
  return s < e ? curMins >= s && curMins < e : curMins >= s || curMins < e;
}

export function discardReasonForChannel(
  channel: Pick<
    Doc<"channels">,
    "provider" | "stores" | "niches" | "minDiscount" | "minPrice" | "maxPrice"
  >,
  offer: Pick<
    Doc<"offers">,
    "title" | "store" | "price" | "oldPrice" | "discountPct" | "coupon" | "urlAffiliate" | "niches"
  >,
  socialRules?: SocialRules,
  telegramRules?: TelegramRules
): string | null {
  const store = detectStore(offer.urlAffiliate || "");
  if (!isOfficialStoreLink(offer.urlAffiliate)) return "Sem link oficial de loja";
  if (channel.stores.length > 0 && !channel.stores.includes(store)) {
    return `${STORE_NAMES[store] || store} desmarcada no canal`;
  }
  if (channel.niches.length > 0) {
    if (!offer.niches.some((n) => channel.niches.includes(n))) return "Fora do nicho do canal";
  }
  if (!(offer.price > 0) && !offer.coupon) return "Sem preço";
  const computedDiscount =
    Number(offer.discountPct) ||
    (offer.oldPrice && offer.price > 0 && offer.oldPrice > offer.price
      ? Math.round(((offer.oldPrice - offer.price) / offer.oldPrice) * 100)
      : 0);
  const minDiscount =
    channel.provider === "telegram"
      ? Math.max(channel.minDiscount, telegramRules?.minDiscountPct ?? 0)
      : channel.minDiscount;
  if (minDiscount > 0 && computedDiscount < minDiscount) {
    return `Desconto ${computedDiscount}% (mínimo ${minDiscount}%)`;
  }
  if (channel.minPrice > 0 && offer.price < channel.minPrice) {
    return `Abaixo de R$ ${channel.minPrice}`;
  }
  if (channel.maxPrice > 0 && offer.price > channel.maxPrice) {
    return `Acima de R$ ${channel.maxPrice}`;
  }
  if (socialRules && socialRules.minScore > 0) {
    const { score } = scoreOffer({
      title: offer.title,
      store: offer.store,
      price: offer.price,
      oldPrice: offer.oldPrice ?? null,
      discountPct: offer.discountPct ?? null,
      coupon: offer.coupon,
      imageUrl: (offer as Partial<Doc<"offers">>).imageUrl || "",
    });
    if (score < socialRules.minScore) {
      return `Nota ${score} (mínimo ${socialRules.minScore})`;
    }
  }
  return null;
}

export const listBufferAccounts = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("bufferAccounts").collect();
    return docs.map((d) => ({
      _id: d._id,
      name: d.name,
      organizationId: d.organizationId,
      maskedKey: maskBufferKey(d.apiKey),
      createdAt: d.createdAt,
    }));
  },
});

export const removeBufferAccount = mutation({
  args: { id: v.id("bufferAccounts") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const linkedChannels = await ctx.db
      .query("channels")
      .collect();
    for (const ch of linkedChannels) {
      if (ch.bufferAccountId === args.id) {
        const items = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_offer", (q) => q.eq("channelId", ch._id))
          .collect();
        for (const item of items) await ctx.db.delete(item._id);
        await ctx.db.delete(ch._id);
      }
    }
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const renameBufferAccount = mutation({
  args: { id: v.id("bufferAccounts"), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Conta do Buffer não encontrada.");
    const name = args.name.trim().slice(0, 80);
    if (!name) throw new Error("Informe o nome da conta.");
    await ctx.db.patch(args.id, { name });
    return { ok: true, id: args.id, name };
  },
});

export const upsertBufferAccountInternal = internalMutation({
  args: {
    id: v.optional(v.id("bufferAccounts")),
    name: v.string(),
    apiKey: v.string(),
    organizationId: v.string(),
  },
  handler: async (ctx, args) => {
    const accounts = await ctx.db.query("bufferAccounts").collect();
    const dup = accounts.find((a) => a.organizationId === args.organizationId && a._id !== args.id);
    if (dup) throw new Error(`Essa chave é da mesma conta que "${dup.name}".`);

    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) throw new Error("Conta do Buffer não encontrada.");
      await ctx.db.patch(args.id, {
        name: args.name.trim() || existing.name,
        apiKey: args.apiKey.trim(),
        organizationId: args.organizationId,
      });
      return args.id;
    }

    const num = accounts.length + 1;
    return await ctx.db.insert("bufferAccounts", {
      name: args.name.trim() || `Conta ${num}`,
      apiKey: args.apiKey.trim(),
      organizationId: args.organizationId,
      createdAt: Date.now(),
    });
  },
});

export const listBufferAccountsCredsInternal = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("bufferAccounts").collect(),
});

export const list = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const docs = args.brandId
      ? await ctx.db
          .query("channels")
          .withIndex("by_brand", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("channels").collect();
    return docs.map(({ botToken, ...rest }) => ({
      ...rest,
      hasBotToken: Boolean(botToken),
    }));
  },
});

export const createTelegram = mutation({
  args: {
    brandId: v.id("brands"),
    name: v.string(),
    destinationId: v.string(),
    botToken: v.string(),
    mode: v.optional(v.union(v.literal("manual"), v.literal("auto"))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const dest = args.destinationId.trim();
    const token = args.botToken.trim();
    if (!dest || !token) throw new Error("Informe o Bot Token e o Chat ID do Telegram.");

    return await ctx.db.insert("channels", {
      brandId: args.brandId,
      provider: "telegram",
      network: "telegram",
      name: args.name.trim() || `Telegram (${dest})`,
      destinationId: dest,
      botToken: token,
      niches: [],
      stores: [],
      mode: args.mode ?? "manual",
      minDiscount: 0,
      minPrice: 0,
      maxPrice: 0,
      perCycle: 1,
      intervalMin: 5,
      active: true,
      lastStatus: "nao_testada",
      createdAt: Date.now(),
    });
  },
});

export const createWebhook = mutation({
  args: {
    brandId: v.id("brands"),
    name: v.string(),
    endpoint: v.string(),
    destinationId: v.optional(v.string()),
    token: v.optional(v.string()),
    mode: v.optional(v.union(v.literal("manual"), v.literal("auto"))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const endpoint = args.endpoint.trim();
    if (!/^https?:\/\//i.test(endpoint)) {
      throw new Error("Informe uma URL válida (http:// ou https://) para o Webhook.");
    }
    return await ctx.db.insert("channels", {
      brandId: args.brandId,
      provider: "webhook",
      network: "webhook",
      name: args.name.trim() || "Webhook",
      destinationId: args.destinationId?.trim() || endpoint,
      endpoint,
      botToken: args.token?.trim() || undefined,
      niches: [],
      stores: [],
      mode: args.mode ?? "manual",
      minDiscount: 0,
      minPrice: 0,
      maxPrice: 0,
      perCycle: 1,
      intervalMin: 5,
      active: true,
      lastStatus: "nao_testada",
      createdAt: Date.now(),
    });
  },
});

export const upsertBufferChannel = mutation({
  args: {
    brandId: v.id("brands"),
    bufferAccountId: v.id("bufferAccounts"),
    destinationId: v.string(),
    network: networkValidator,
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("channels")
      .withIndex("by_provider_destination", (q) =>
        q.eq("provider", "buffer").eq("destinationId", args.destinationId)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        brandId: args.brandId,
        bufferAccountId: args.bufferAccountId,
        network: args.network,
        name: args.name,
        active: true,
      });
      return existing._id;
    }

    return await ctx.db.insert("channels", {
      brandId: args.brandId,
      provider: "buffer",
      network: args.network,
      name: args.name,
      destinationId: args.destinationId,
      bufferAccountId: args.bufferAccountId,
      niches: [],
      stores: [],
      mode: "manual",
      minDiscount: 0,
      minPrice: 0,
      maxPrice: 0,
      perCycle: 1,
      intervalMin: 15,
      active: true,
      lastStatus: "conectada",
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("channels"),
    name: v.optional(v.string()),
    destinationId: v.optional(v.string()),
    botToken: v.optional(v.string()),
    niches: v.optional(v.array(v.string())),
    stores: v.optional(v.array(v.string())),
    mode: v.optional(v.union(v.literal("manual"), v.literal("auto"))),
    minDiscount: v.optional(v.number()),
    minPrice: v.optional(v.number()),
    maxPrice: v.optional(v.number()),
    perCycle: v.optional(v.number()),
    intervalMin: v.optional(v.number()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const current = await ctx.db.get(args.id);
    if (!current) throw new Error("Canal não encontrado.");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name.trim().slice(0, 120);
    if (args.destinationId !== undefined) patch.destinationId = args.destinationId.trim();
    if (args.botToken !== undefined && args.botToken.trim()) patch.botToken = args.botToken.trim();
    if (args.niches !== undefined) patch.niches = args.niches.filter((n) => NICHES_BY_ID.has(n));
    if (args.stores !== undefined) patch.stores = args.stores.filter((s) => isOfficialStore(s));
    if (args.mode !== undefined) patch.mode = args.mode;
    if (args.minDiscount !== undefined) patch.minDiscount = Math.max(0, Math.round(args.minDiscount));
    if (args.minPrice !== undefined) patch.minPrice = Math.max(0, args.minPrice);
    if (args.maxPrice !== undefined) patch.maxPrice = Math.max(0, args.maxPrice);
    if (args.perCycle !== undefined) patch.perCycle = Math.max(1, Math.round(args.perCycle));
    if (args.intervalMin !== undefined) patch.intervalMin = Math.max(1, Math.round(args.intervalMin));
    if (args.active !== undefined) patch.active = args.active;

    await ctx.db.patch(args.id, patch);

    const filterChanged = ["niches", "minDiscount", "stores", "minPrice", "maxPrice"].some(
      (k) => (args as Record<string, unknown>)[k] !== undefined
    );
    if (filterChanged) {
      for (const status of ["queued", "discarded"] as const) {
        const rows = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) => q.eq("channelId", args.id).eq("status", status))
          .collect();
        for (const r of rows) {
          if (!r.manual) await ctx.db.delete(r._id);
        }
      }
    }

    return await ctx.db.get(args.id);
  },
});

export const remove = mutation({
  args: { id: v.id("channels") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    for (const status of ["queued", "sent", "discarded"] as const) {
      const rows = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", args.id).eq("status", status))
        .collect();
      for (const r of rows) await ctx.db.delete(r._id);
    }
    const tracking = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.id))
      .first();
    if (tracking) await ctx.db.delete(tracking._id);
    const landingPages = await ctx.db
      .query("telegramLandingPages")
      .withIndex("by_channel", (q) => q.eq("channelId", args.id))
      .collect();
    for (const lp of landingPages) await ctx.db.delete(lp._id);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const moveQueueItem = mutation({
  args: {
    channelId: v.id("channels"),
    offerId: v.id("offers"),
    status: v.union(v.literal("queued"), v.literal("discarded")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_offer", (q) => q.eq("channelId", args.channelId).eq("offerId", args.offerId))
      .first();
    const now = Date.now();
    const reason = args.status === "discarded" ? "Descartada por você" : "";
    if (existing) {
      await ctx.db.patch(existing._id, { status: args.status, reason, manual: true, updatedAt: now });
    } else {
      await ctx.db.insert("channelQueue", {
        channelId: args.channelId,
        offerId: args.offerId,
        status: args.status,
        reason,
        manual: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

export const getQueue = query({
  args: { channelId: v.id("channels"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channel = await ctx.db.get(args.channelId);
    if (!channel) throw new Error("Canal não encontrado.");
    const brand = await ctx.db.get(channel.brandId);
    const limit = Math.min(200, args.limit ?? 100);

    const loadBucket = async (status: "queued" | "sent" | "discarded") => {
      const items = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", args.channelId).eq("status", status))
        .order("desc")
        .take(limit);

      const enriched = await Promise.all(
        items.map(async (item) => {
          const offer = await ctx.db.get(item.offerId);
          if (!offer) return null;
          if (status === "queued" && offer.status === "discarded") return null;
          let message = "";
          if (status === "sent") {
            const disp = await ctx.db
              .query("dispatches")
              .withIndex("by_offer_channel", (q) => q.eq("offerId", offer._id).eq("channelId", args.channelId))
              .order("desc")
              .first();
            message = disp?.message || "";
          }
          if (!message) {
            message = formatOfferMessage(
              {
                title: offer.title,
                store: offer.store,
                price: offer.price,
                oldPrice: offer.oldPrice ?? null,
                discountPct: offer.discountPct ?? null,
                coupon: offer.coupon,
                urlAffiliate: offer.urlAffiliate,
              },
              brand?.messageTemplate || "*{{titulo}}*\n\n{{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}"
            );
          }
          return {
            queueId: item._id,
            offerId: offer._id,
            status: item.status,
            reason: item.reason,
            manual: item.manual,
            updatedAt: item.updatedAt,
            title: offer.title,
            store: offer.store,
            price: offer.price,
            oldPrice: offer.oldPrice ?? null,
            discountPct: offer.discountPct ?? null,
            coupon: offer.coupon,
            imageUrl: offer.imageUrl,
            urlAffiliate: offer.urlAffiliate,
            niches: offer.niches,
            createdAt: offer.createdAt,
            message,
          };
        })
      );
      return enriched.filter((x): x is NonNullable<typeof x> => x !== null);
    };

    const [queued, sent, discarded] = await Promise.all([
      loadBucket("queued"),
      loadBucket("sent"),
      loadBucket("discarded"),
    ]);
    return {
      queued,
      sent,
      discarded,
      totals: { queued: queued.length, sent: sent.length, discarded: discarded.length },
    };
  },
});

export const getSummary = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channels = args.brandId
      ? await ctx.db
          .query("channels")
          .withIndex("by_brand", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("channels").collect();
    const todayStart = startOfDaySaoPauloMs();

    return await Promise.all(
      channels.map(async (ch) => {
        const dispatchesToday = await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) =>
            q.eq("channelId", ch._id).gte("createdAt", todayStart)
          )
          .collect();
        const sentToday = dispatchesToday.filter(
          (d) => d.status === "sent" || d.status === "simulated"
        ).length;
        const queued = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) => q.eq("channelId", ch._id).eq("status", "queued"))
          .collect();
        const discarded = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) =>
            q.eq("channelId", ch._id).eq("status", "discarded")
          )
          .collect();
        return {
          channelId: ch._id,
          sentToday,
          queuedCount: queued.length,
          discardedCount: discarded.length,
        };
      })
    );
  },
});

export const listDispatches = query({
  args: {
    provider: v.optional(v.union(v.literal("telegram"), v.literal("buffer"), v.literal("webhook"))),
    channelId: v.optional(v.id("channels")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(200, args.limit ?? 80);
    const docs = args.channelId
      ? await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) => q.eq("channelId", args.channelId!))
          .order("desc")
          .take(limit)
      : await ctx.db
          .query("dispatches")
          .withIndex("by_createdAt")
          .order("desc")
          .take(limit * 2);

    const filtered = args.provider
      ? docs.filter((d) => d.provider === args.provider).slice(0, limit)
      : docs.slice(0, limit);

    return await Promise.all(
      filtered.map(async (d) => {
        const [offer, channel] = await Promise.all([
          ctx.db.get(d.offerId),
          d.channelId ? ctx.db.get(d.channelId) : Promise.resolve(null),
        ]);
        return {
          ...d,
          offerTitle: offer?.title ?? "Oferta removida",
          offerStore: offer?.store ?? "",
          offerPrice: offer?.price ?? 0,
          offerImageUrl: offer?.imageUrl ?? "",
          offerUrl: offer?.urlAffiliate ?? "",
          channelName: channel?.name ?? d.destination,
          channelNetwork: channel?.network ?? d.provider,
        };
      })
    );
  },
});

export const listBufferDispatches = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(200, args.limit ?? 80);
    const docs = await ctx.db
      .query("dispatches")
      .withIndex("by_createdAt")
      .order("desc")
      .take(limit * 3);
    const filtered = docs.filter((d) => d.provider === "buffer").slice(0, limit);
    return await Promise.all(
      filtered.map(async (d) => {
        const [offer, channel] = await Promise.all([
          ctx.db.get(d.offerId),
          d.channelId ? ctx.db.get(d.channelId) : Promise.resolve(null),
        ]);
        return {
          ...d,
          offerTitle: offer?.title ?? "Oferta removida",
          offerStore: offer?.store ?? "",
          offerPrice: offer?.price ?? 0,
          offerImageUrl: offer?.imageUrl ?? "",
          offerUrl: offer?.urlAffiliate ?? "",
          channelName: channel?.name ?? d.destination,
          channelNetwork: channel?.network ?? "buffer",
        };
      })
    );
  },
});

export const getUnifiedPipeline = query({
  args: {
    channelId: v.optional(v.id("channels")),
    brandId: v.optional(v.id("brands")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(200, args.limit ?? 100);
    const allChannels = await ctx.db.query("channels").collect();
    const channels = allChannels.filter((c) => {
      if (args.brandId && c.brandId !== args.brandId) return false;
      if (args.channelId && c._id !== args.channelId) return false;
      return true;
    });
    const channelMap = new Map(allChannels.map((c) => [c._id, c]));

    const recentOffers = await ctx.db.query("offers").order("desc").take(limit);
    const validOffers = recentOffers.filter(
      (o) => o.status !== "discarded" && (!args.brandId || o.brandId === args.brandId)
    );

    const queueByOffer = new Map<
      string,
      Array<{ channelId: Doc<"channels">["_id"]; channelName: string; status: "queued" | "sent" | "discarded" }>
    >();
    const queuedItems: Array<{
      queueId: Doc<"channelQueue">["_id"];
      offerId: Doc<"offers">["_id"];
      channelId: Doc<"channels">["_id"];
      channelName: string;
      channelProvider: Doc<"channels">["provider"];
      channelNetwork: Doc<"channels">["network"];
      status: "queued" | "sent" | "discarded";
      reason: string;
      updatedAt: number;
      title: string;
      store: string;
      price: number;
      discountPct: number | null;
      coupon: string;
      imageUrl: string;
      urlAffiliate: string;
      createdAt: number;
    }> = [];
    const sentItems: typeof queuedItems = [];
    const discardedItems: typeof queuedItems = [];

    for (const ch of channels) {
      for (const bucket of ["queued", "sent", "discarded"] as const) {
        const rows = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) => q.eq("channelId", ch._id).eq("status", bucket))
          .order("desc")
          .take(limit);

        for (const r of rows) {
          const offer = await ctx.db.get(r.offerId);
          if (!offer) continue;
          if (bucket === "queued" && offer.status === "discarded") continue;

          const destList = queueByOffer.get(offer._id) ?? [];
          destList.push({ channelId: ch._id, channelName: ch.name, status: bucket });
          queueByOffer.set(offer._id, destList);

          const card = {
            queueId: r._id,
            offerId: offer._id,
            channelId: ch._id,
            channelName: ch.name,
            channelProvider: ch.provider,
            channelNetwork: ch.network,
            status: bucket,
            reason: r.reason,
            updatedAt: r.updatedAt,
            title: offer.title,
            store: offer.store,
            price: offer.price,
            discountPct: offer.discountPct ?? null,
            coupon: offer.coupon,
            imageUrl: offer.imageUrl,
            urlAffiliate: offer.urlAffiliate,
            createdAt: offer.createdAt,
          };
          if (bucket === "queued") queuedItems.push(card);
          else if (bucket === "sent") sentItems.push(card);
          else discardedItems.push(card);
        }
      }
    }

    queuedItems.sort((a, b) => b.createdAt - a.createdAt);
    sentItems.sort((a, b) => b.updatedAt - a.updatedAt);
    discardedItems.sort((a, b) => b.updatedAt - a.updatedAt);

    const arrived = validOffers.map((o) => ({
      offerId: o._id,
      title: o.title,
      store: o.store,
      price: o.price,
      discountPct: o.discountPct ?? null,
      coupon: o.coupon,
      imageUrl: o.imageUrl,
      urlAffiliate: o.urlAffiliate,
      status: o.status,
      autoApproved: Boolean(o.autoApproved),
      createdAt: o.createdAt,
      destinations: queueByOffer.get(o._id) ?? [],
      channelName: channelMap.get(channels[0]?._id as never)?.name ?? "",
    }));

    return {
      arrived: arrived.slice(0, limit),
      queued: queuedItems.slice(0, limit),
      sent: sentItems.slice(0, limit),
      discarded: discardedItems.slice(0, limit),
      totals: {
        arrived: arrived.length,
        queued: queuedItems.length,
        sent: sentItems.length,
        discarded: discardedItems.length,
      },
    };
  },
});

export const previewRules = query({
  args: {
    provider: v.union(v.literal("buffer"), v.literal("telegram")),
    rules: v.any(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const since = Date.now() - 3 * 86_400_000;
    const recent = await ctx.db.query("offers").order("desc").take(600);
    const offers = recent.filter((o) => o.status !== "discarded" && o.createdAt >= since);

    let socialRules: SocialRules | undefined;
    let telegramRules: TelegramRules | undefined;
    let pseudoChannel: Pick<
      Doc<"channels">,
      "provider" | "stores" | "niches" | "minDiscount" | "minPrice" | "maxPrice"
    >;

    if (args.provider === "buffer") {
      const parsed = validateSocialRules(args.rules);
      if ("error" in parsed) throw new Error(parsed.error);
      socialRules = parsed.rules;
      pseudoChannel = {
        provider: "buffer",
        stores: parsed.rules.stores,
        niches: parsed.rules.niches,
        minDiscount: parsed.rules.minDiscount,
        minPrice: parsed.rules.minPrice,
        maxPrice: parsed.rules.maxPrice,
      };
    } else {
      const parsed = validateTelegramRules(args.rules);
      if ("error" in parsed) throw new Error(parsed.error);
      telegramRules = parsed.rules;
      pseudoChannel = {
        provider: "telegram",
        stores: parsed.rules.stores,
        niches: parsed.rules.niches,
        minDiscount: parsed.rules.minDiscountPct,
        minPrice: parsed.rules.minPrice,
        maxPrice: parsed.rules.maxPrice,
      };
    }

    const reasonsMap = new Map<string, number>();
    const bestOffers: Array<{
      id: Doc<"offers">["_id"];
      title: string;
      store: string;
      price: number;
      imageUrl: string;
      score: number;
      discountPct: number;
    }> = [];
    const buckets = Array.from({ length: 10 }, () => 0);

    for (const o of offers) {
      const { score } = scoreOffer({
        title: o.title,
        store: o.store,
        price: o.price,
        oldPrice: o.oldPrice ?? null,
        discountPct: o.discountPct ?? null,
        coupon: o.coupon,
        imageUrl: o.imageUrl,
      });
      buckets[Math.min(9, Math.floor(score / 10))]!++;
      const reason = discardReasonForChannel(pseudoChannel, o, socialRules, telegramRules);
      if (reason) {
        const key = reason
          .replace(/^Nota \d+ .*/, "Nota abaixo do mínimo")
          .replace(/^Desconto \d+% .*/, "Desconto abaixo do mínimo")
          .replace("Fora do nicho do canal", "Fora dos nichos escolhidos")
          .replace(/ desmarcada no canal$/, " desmarcada");
        reasonsMap.set(key, (reasonsMap.get(key) || 0) + 1);
      } else {
        bestOffers.push({
          id: o._id,
          title: o.title,
          store: o.store,
          price: o.price,
          imageUrl: o.imageUrl,
          score,
          discountPct: Number(o.discountPct) || 0,
        });
      }
    }

    bestOffers.sort((a, b) => b.score - a.score);
    return {
      analyzed: offers.length,
      wouldPass: bestOffers.length,
      perDay: Math.round(bestOffers.length / 3),
      reasons: Array.from(reasonsMap, ([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
      bestOffers: bestOffers.slice(0, 8),
      buckets,
    };
  },
});

export const getChannelWithCredsInternal = internalQuery({
  args: { id: v.id("channels") },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.id);
    if (!channel) return null;
    const brand = await ctx.db.get(channel.brandId);
    const bufferAccount = channel.bufferAccountId ? await ctx.db.get(channel.bufferAccountId) : null;
    const tracking = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", channel._id))
      .first();
    return { channel, brand, bufferAccount, tracking };
  },
});

export const listActiveAutoInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("channels").collect();
    return all.filter((c) => c.active && c.mode === "auto");
  },
});

export async function triageAll(ctx: MutationCtx) {
  const channels = await ctx.db.query("channels").collect();
  const [socialRow, telegramRow] = await Promise.all([
    ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "socialRules")).first(),
    ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "telegramRules")).first(),
  ]);
  const parsedSocial = socialRow ? validateSocialRules(socialRow.value) : null;
  const socialRules: SocialRules =
    parsedSocial && "rules" in parsedSocial ? parsedSocial.rules : DEFAULT_SOCIAL_RULES;

  const parsedTelegram = telegramRow ? validateTelegramRules(telegramRow.value) : null;
  const telegramRules: TelegramRules =
    parsedTelegram && "rules" in parsedTelegram ? parsedTelegram.rules : DEFAULT_TELEGRAM_RULES;

  const recentOffers = await ctx.db.query("offers").order("desc").take(150);
  const activeOffers = recentOffers.filter((o) => o.status !== "discarded");

  let queued = 0;
  let discarded = 0;
  const now = Date.now();

  for (const ch of channels) {
    if (!ch.active) continue;
    const sRules = ch.provider === "buffer" ? socialRules : undefined;
    const tRules = ch.provider === "telegram" ? telegramRules : undefined;
    const noRepeatDays = sRules?.noRepeatDays ?? tRules?.noRepeatDays ?? 0;
    const repeatSince = noRepeatDays > 0 ? now - noRepeatDays * 86_400_000 : 0;

    const recentDispatches = repeatSince
      ? await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) =>
            q.eq("channelId", ch._id).gte("createdAt", repeatSince)
          )
          .collect()
      : [];
    const recentSentOfferIds = new Set(
      recentDispatches
        .filter((d) => d.status === "sent" || d.status === "simulated")
        .map((d) => d.offerId)
    );

    for (const offer of activeOffers) {
      if (offer.brandId !== ch.brandId) continue;
      const exists = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_offer", (q) => q.eq("channelId", ch._id).eq("offerId", offer._id))
        .first();
      if (exists) continue;

      let reason = discardReasonForChannel(ch, offer, sRules, tRules);
      if (!reason && repeatSince && recentSentOfferIds.size > 0) {
        for (const prevId of recentSentOfferIds) {
          if (prevId === offer._id) continue;
          const prevOffer = await ctx.db.get(prevId);
          if (prevOffer && prevOffer.title === offer.title) {
            reason = `Já saiu neste canal nos últimos ${noRepeatDays} dias`;
            break;
          }
        }
      }

      await ctx.db.insert("channelQueue", {
        channelId: ch._id,
        offerId: offer._id,
        status: reason ? "discarded" : "queued",
        reason: reason || "",
        manual: false,
        createdAt: now,
        updatedAt: now,
      });
      if (reason) discarded++;
      else queued++;
    }
  }

  return { queued, discarded };
}

export async function applyRulesToProviderChannels(
  ctx: MutationCtx,
  provider: "buffer" | "telegram",
  rules: {
    niches: string[];
    stores: string[];
    minDiscount: number;
    minPrice: number;
    maxPrice: number;
    intervalMinutes: number;
    autoSend?: boolean;
  },
  syncMode = false
): Promise<number> {
  const channels = await ctx.db.query("channels").collect();
  const matching = channels.filter((c) => c.provider === provider);
  for (const ch of matching) {
    await ctx.db.patch(ch._id, {
      niches: rules.niches,
      stores: rules.stores,
      minDiscount: rules.minDiscount,
      minPrice: rules.minPrice,
      maxPrice: rules.maxPrice,
      intervalMin: Math.max(1, rules.intervalMinutes),
      ...(syncMode && rules.autoSend !== undefined
        ? { mode: rules.autoSend ? "auto" : "manual" }
        : {}),
    });
    for (const status of ["queued", "discarded"] as const) {
      const rows = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", ch._id).eq("status", status))
        .collect();
      for (const r of rows) {
        if (!r.manual) await ctx.db.delete(r._id);
      }
    }
  }
  await triageAll(ctx);
  return matching.length;
}

export const triageAllInternal = internalMutation({
  args: {},
  handler: async (ctx) => await triageAll(ctx),
});

export const getNextBatchForChannelInternal = internalQuery({
  args: { channelId: v.id("channels"), expireHours: v.number() },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (!channel) return [];
    const cutoff = args.expireHours > 0 ? Date.now() - args.expireHours * 3_600_000 : 0;
    const rows = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_status", (q) => q.eq("channelId", args.channelId).eq("status", "queued"))
      .order("desc")
      .take(100);

    const offers: Doc<"offers">[] = [];
    for (const row of rows) {
      const offer = await ctx.db.get(row.offerId);
      if (!offer || offer.status === "discarded" || offer.createdAt < cutoff) continue;
      offers.push(offer);
    }

    if (channel.provider === "buffer") {
      offers.sort((a, b) => {
        const sa = scoreOffer({
          title: a.title,
          store: a.store,
          price: a.price,
          oldPrice: a.oldPrice ?? null,
          discountPct: a.discountPct ?? null,
          coupon: a.coupon,
          imageUrl: a.imageUrl,
        }).score;
        const sb = scoreOffer({
          title: b.title,
          store: b.store,
          price: b.price,
          oldPrice: b.oldPrice ?? null,
          discountPct: b.discountPct ?? null,
          coupon: b.coupon,
          imageUrl: b.imageUrl,
        }).score;
        return sb - sa || b.createdAt - a.createdAt;
      });
    }

    return offers.slice(0, Math.max(1, channel.perCycle));
  },
});

export const checkGuardrailsInternal = internalQuery({
  args: {
    channelId: v.id("channels"),
    dailyLimit: v.number(),
    intervalSeconds: v.number(),
    scheduleStart: v.string(),
    scheduleEnd: v.string(),
  },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (!channel) return { allowed: false, reason: "Canal não encontrado." };

    if (channel.provider === "buffer") {
      const socialRow = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", "socialRules"))
        .first();
      const parsed = socialRow ? validateSocialRules(socialRow.value) : null;
      const rules = parsed && "rules" in parsed ? parsed.rules : DEFAULT_SOCIAL_RULES;
      if (!isWithinScheduleWindow(rules.scheduleStart, rules.scheduleEnd)) {
        return {
          allowed: false,
          reason: `Fora da janela das redes (${rules.scheduleStart}–${rules.scheduleEnd}).`,
        };
      }
      if (rules.dailyLimit > 0) {
        const todayStart = startOfDaySaoPauloMs();
        const chDispatches = await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) =>
            q.eq("channelId", args.channelId).gte("createdAt", todayStart)
          )
          .collect();
        const sent = chDispatches.filter((d) => d.status === "sent" || d.status === "simulated");
        if (sent.length >= rules.dailyLimit) {
          return {
            allowed: false,
            reason: `Limite diário do canal nas redes (${rules.dailyLimit}) atingido.`,
          };
        }
        if (rules.intervalMinutes > 0 && sent.length > 0) {
          const latest = Math.max(...sent.map((d) => d.createdAt));
          const remaining = Math.ceil((rules.intervalMinutes * 60_000 - (Date.now() - latest)) / 1000);
          if (remaining > 0) {
            return {
              allowed: false,
              waitingInterval: true,
              reason: `Intervalo de ${rules.intervalMinutes} min nas redes: faltam ${remaining}s.`,
            };
          }
        }
      }
      return { allowed: true };
    }

    if (channel.provider === "telegram") {
      const tgRow = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", "telegramRules"))
        .first();
      const parsedTg = tgRow ? validateTelegramRules(tgRow.value) : null;
      const tgRules = parsedTg && "rules" in parsedTg ? parsedTg.rules : null;
      const scheduleStart = tgRules?.scheduleStart ?? args.scheduleStart;
      const scheduleEnd = tgRules?.scheduleEnd ?? args.scheduleEnd;
      const dailyLimit = tgRules ? tgRules.dailyLimit : args.dailyLimit;
      const intervalSeconds = tgRules ? tgRules.intervalSeconds : args.intervalSeconds;

      if (!isWithinScheduleWindow(scheduleStart, scheduleEnd)) {
        return {
          allowed: false,
          reason: `Fora da janela do Telegram (${scheduleStart}–${scheduleEnd}).`,
        };
      }

      const todayStart = startOfDaySaoPauloMs();
      const todayDispatches = await ctx.db
        .query("dispatches")
        .withIndex("by_createdAt", (q) => q.gte("createdAt", todayStart))
        .collect();
      const sentTelegramToday = todayDispatches.filter(
        (d) =>
          d.provider === "telegram" && (d.status === "sent" || d.status === "simulated")
      );
      if (dailyLimit > 0 && sentTelegramToday.length >= dailyLimit) {
        return { allowed: false, reason: `Limite diário do Telegram (${dailyLimit}) atingido.` };
      }
      if (intervalSeconds > 0 && sentTelegramToday.length > 0) {
        const latest = Math.max(...sentTelegramToday.map((d) => d.createdAt));
        const remaining = Math.ceil((intervalSeconds * 1000 - (Date.now() - latest)) / 1000);
        if (remaining > 0) {
          return {
            allowed: false,
            waitingInterval: true,
            reason: `Intervalo de ${intervalSeconds}s entre envios no Telegram: faltam ${remaining}s.`,
          };
        }
      }
      return { allowed: true };
    }

    if (!isWithinScheduleWindow(args.scheduleStart, args.scheduleEnd)) {
      return {
        allowed: false,
        reason: `Fora da janela de envio (${args.scheduleStart}–${args.scheduleEnd}).`,
      };
    }

    const todayStart = startOfDaySaoPauloMs();
    const todayDispatches = await ctx.db
      .query("dispatches")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", todayStart))
      .collect();
    const sentToday = todayDispatches.filter(
      (d) => d.status === "sent" || d.status === "simulated"
    );
    if (args.dailyLimit > 0 && sentToday.length >= args.dailyLimit) {
      return { allowed: false, reason: `Limite diário de ${args.dailyLimit} envios atingido.` };
    }

    if (args.intervalSeconds > 0 && sentToday.length > 0) {
      const latest = Math.max(...sentToday.map((d) => d.createdAt));
      const remaining = Math.ceil((args.intervalSeconds * 1000 - (Date.now() - latest)) / 1000);
      if (remaining > 0) {
        return {
          allowed: false,
          waitingInterval: true,
          reason: `Intervalo de ${args.intervalSeconds}s entre envios: faltam ${remaining}s.`,
        };
      }
    }

    return { allowed: true };
  },
});

export const markQueueItemInternal = internalMutation({
  args: {
    channelId: v.id("channels"),
    offerId: v.id("offers"),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("discarded")),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_offer", (q) => q.eq("channelId", args.channelId).eq("offerId", args.offerId))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        reason: args.reason ?? "",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("channelQueue", {
        channelId: args.channelId,
        offerId: args.offerId,
        status: args.status,
        reason: args.reason ?? "",
        manual: false,
        createdAt: now,
        updatedAt: now,
      });
    }
  },
});

export const releaseRelinkedOfferInternal = internalMutation({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("channelQueue")
      .withIndex("by_offer", (q) => q.eq("offerId", args.offerId))
      .collect();
    for (const r of rows) {
      if (
        !r.manual &&
        (r.reason === "Sem link oficial de loja" || r.reason === MOTIVO_SEM_TAG)
      ) {
        await ctx.db.delete(r._id);
      }
    }
  },
});

export const recordDispatchInternal = internalMutation({
  args: {
    offerId: v.id("offers"),
    channelId: v.optional(v.id("channels")),
    provider: v.string(),
    destination: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("simulated"),
      v.literal("error"),
      v.literal("blocked")
    ),
    detail: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("dispatches", {
      offerId: args.offerId,
      channelId: args.channelId,
      provider: args.provider,
      destination: args.destination,
      status: args.status,
      detail: args.detail,
      message: args.message,
      createdAt: now,
    });
    if (args.channelId && (args.status === "sent" || args.status === "simulated")) {
      await ctx.db.patch(args.channelId, {
        lastSentAt: now,
        lastStatus: args.status === "simulated" ? "simulado" : "ok",
      });
    }
  },
});

export const touchChannelRoundInternal = internalMutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.channelId, { lastSentAt: Date.now() });
  },
});
