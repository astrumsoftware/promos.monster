import { NICHES_BY_ID } from "@rastreia.promo/core";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { isCdnImageUrl, isMirrorableExternalImageUrl } from "./lib/cdnUrl";
import { requireAdmin, requireUserProfile } from "./users";

async function findWebSubscriber(ctx: QueryCtx, userId: string) {
  return await ctx.db
    .query("subscribers")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .first();
}

async function getOrCreateWebSubscriber(
  ctx: MutationCtx,
  profile: Doc<"userProfiles">
): Promise<Doc<"subscribers">> {
  const existing = await findWebSubscriber(ctx, profile.userId);
  if (existing) return existing;

  const id = await ctx.db.insert("subscribers", {
    kind: "web",
    userId: profile.userId,
    name: profile.name,
    email: profile.email,
    tags: ["web"],
    notes: "",
    notifyBrowser: profile.notifyBrowser,
    notifyEmail: profile.notifyEmail,
    notifyTelegram: false,
    createdAt: Date.now(),
  });
  return (await ctx.db.get(id))!;
}

export const listMyMonitors = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    if (!sub) return [];
    const rows = await ctx.db
      .query("priceMonitors")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", sub._id))
      .collect();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const updateMyMonitor = mutation({
  args: {
    id: v.id("priceMonitors"),
    targetPrice: v.optional(v.number()),
    notifyOnDrop: v.optional(v.boolean()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    const monitor = await ctx.db.get(args.id);
    if (!monitor || !sub || monitor.subscriberId !== sub._id) {
      throw new Error("Monitor não encontrado.");
    }
    const patch: Record<string, unknown> = {};
    if (args.targetPrice !== undefined) {
      patch.targetPrice = Math.max(0, args.targetPrice);
      const nextTarget = Math.max(0, args.targetPrice);
      patch.status =
        monitor.currentPrice > 0 && nextTarget > 0 && monitor.currentPrice <= nextTarget
          ? "target_hit"
          : "monitoring";
    }
    if (args.notifyOnDrop !== undefined) patch.notifyOnDrop = args.notifyOnDrop;
    if (args.active !== undefined) patch.active = args.active;

    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const removeMyMonitor = mutation({
  args: { id: v.id("priceMonitors") },
  handler: async (ctx, args) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    const monitor = await ctx.db.get(args.id);
    if (!monitor || !sub || monitor.subscriberId !== sub._id) {
      throw new Error("Monitor não encontrado.");
    }
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listMyCategories = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    if (!sub) return [];
    return await ctx.db
      .query("categorySubscriptions")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", sub._id))
      .collect();
  },
});

export const toggleMyCategory = mutation({
  args: {
    nicheId: v.string(),
    maxPrice: v.optional(v.number()),
    minDiscount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!NICHES_BY_ID.has(args.nicheId)) {
      throw new Error("Categoria inválida.");
    }
    const { profile } = await requireUserProfile(ctx);
    const sub = await getOrCreateWebSubscriber(ctx, profile);
    const existing = await ctx.db
      .query("categorySubscriptions")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", sub._id))
      .collect();
    const match = existing.find((c) => c.nicheId === args.nicheId);
    if (match) {
      await ctx.db.delete(match._id);
      return { active: false };
    }
    await ctx.db.insert("categorySubscriptions", {
      subscriberId: sub._id,
      nicheId: args.nicheId,
      maxPrice: Math.max(0, args.maxPrice ?? 0),
      minDiscount: Math.max(0, Math.round(args.minDiscount ?? 0)),
      active: true,
      createdAt: Date.now(),
    });
    return { active: true };
  },
});

export const addMyKeywordAlert = mutation({
  args: {
    keyword: v.string(),
    maxPrice: v.optional(v.number()),
    minDiscount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const keyword = args.keyword.trim();
    if (keyword.length < 2) throw new Error("Informe uma palavra-chave com pelo menos 2 letras.");
    const { profile } = await requireUserProfile(ctx);
    const sub = await getOrCreateWebSubscriber(ctx, profile);
    return await ctx.db.insert("categorySubscriptions", {
      subscriberId: sub._id,
      keyword: keyword.slice(0, 80),
      maxPrice: Math.max(0, args.maxPrice ?? 0),
      minDiscount: Math.max(0, Math.round(args.minDiscount ?? 0)),
      active: true,
      createdAt: Date.now(),
    });
  },
});

export const removeMyCategory = mutation({
  args: { id: v.id("categorySubscriptions") },
  handler: async (ctx, args) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    const doc = await ctx.db.get(args.id);
    if (!doc || !sub || doc.subscriberId !== sub._id) {
      throw new Error("Alerta não encontrado.");
    }
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listMyAlerts = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireUserProfile(ctx);
    const sub = await findWebSubscriber(ctx, profile.userId);
    if (!sub) return [];
    const deliveries = await ctx.db
      .query("alertDeliveries")
      .withIndex("by_subscriber_offer", (q) => q.eq("subscriberId", sub._id))
      .order("desc")
      .take(30);

    return await Promise.all(
      deliveries.map(async (d) => {
        const offer = d.offerId ? await ctx.db.get(d.offerId) : null;
        const monitor = d.monitorId ? await ctx.db.get(d.monitorId) : null;
        return {
          ...d,
          title: offer?.title || monitor?.title || "Alerta",
          price: offer?.price ?? monitor?.currentPrice ?? 0,
          url: offer?.urlAffiliate || monitor?.url || "",
        };
      })
    );
  },
});

export const listAllMonitors = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const all = await ctx.db.query("priceMonitors").collect();
    const sorted = all.sort((a, b) => {
      if (a.status === "target_hit" && b.status !== "target_hit") return -1;
      if (b.status === "target_hit" && a.status !== "target_hit") return 1;
      return b.createdAt - a.createdAt;
    });

    return await Promise.all(
      sorted.map(async (m) => {
        const sub = m.subscriberId ? await ctx.db.get(m.subscriberId) : null;
        return {
          ...m,
          ownerLabel: sub ? `${sub.name} (${sub.kind})` : "Admin global",
          ownerKind: sub?.kind ?? "admin",
        };
      })
    );
  },
});

export const removeMonitorAdmin = mutation({
  args: { id: v.id("priceMonitors") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listSubscribers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [subs, recentOffers] = await Promise.all([
      ctx.db.query("subscribers").order("desc").take(200),
      ctx.db.query("offers").order("desc").take(100),
    ]);
    const activeOffers = recentOffers.filter((o) => o.status !== "discarded");

    return await Promise.all(
      subs.map(async (s) => {
        const monitors = await ctx.db
          .query("priceMonitors")
          .withIndex("by_subscriber", (q) => q.eq("subscriberId", s._id))
          .collect();
        const categories = await ctx.db
          .query("categorySubscriptions")
          .withIndex("by_subscriber", (q) => q.eq("subscriberId", s._id))
          .collect();

        const matchedOffers = activeOffers
          .filter((o) =>
            categories.some((c) => {
              if (!c.active) return false;
              if (c.maxPrice > 0 && (o.price <= 0 || o.price > c.maxPrice)) return false;
              if (c.minDiscount > 0 && (o.discountPct ?? 0) < c.minDiscount) return false;
              if (c.nicheId && o.niches.includes(c.nicheId)) return true;
              if (c.keyword && o.title.toLowerCase().includes(c.keyword.toLowerCase())) return true;
              return false;
            })
          )
          .slice(0, 3);

        return {
          ...s,
          monitors,
          categories,
          matchedOffers,
          monitorsCount: monitors.length,
          categoriesCount: categories.length,
        };
      })
    );
  },
});

export const listAlertDeliveries = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const list = await ctx.db.query("alertDeliveries").order("desc").take(50);
    return await Promise.all(
      list.map(async (d) => {
        const sub = await ctx.db.get(d.subscriberId);
        return {
          ...d,
          subscriberName: sub?.name || "Assinante",
          subscriberKind: sub?.kind || "web",
        };
      })
    );
  },
});

// ---------- Internal APIs for Actions, Crons & Telegram Bot ----------

export const getSubscriberByUserIdInternal = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("subscribers")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();
  },
});

export const getSubscriberByIdInternal = internalQuery({
  args: { id: v.id("subscribers") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const ensureWebSubscriberInternal = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const existing = await findWebSubscriber(ctx, args.userId);
    if (existing) return existing;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();
    if (!profile) throw new Error("Perfil não encontrado.");
    return await getOrCreateWebSubscriber(ctx, profile);
  },
});

export const upsertTelegramSubscriberInternal = internalMutation({
  args: {
    telegramChatId: v.string(),
    telegramUsername: v.optional(v.string()),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("subscribers")
      .withIndex("by_telegramChatId", (q) => q.eq("telegramChatId", args.telegramChatId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name || existing.name,
        telegramUsername: args.telegramUsername ?? existing.telegramUsername,
        notifyTelegram: true,
      });
      return (await ctx.db.get(existing._id))!;
    }
    const id = await ctx.db.insert("subscribers", {
      kind: "telegram",
      telegramChatId: args.telegramChatId,
      telegramUsername: args.telegramUsername,
      name: args.name || "Telegram User",
      tags: ["telegram"],
      notes: "",
      notifyBrowser: false,
      notifyEmail: false,
      notifyTelegram: true,
      createdAt: Date.now(),
    });
    return (await ctx.db.get(id))!;
  },
});

export const setSubscriberAwaitingTargetInternal = internalMutation({
  args: {
    subscriberId: v.id("subscribers"),
    monitorId: v.optional(v.id("priceMonitors")),
  },
  handler: async (ctx, args) => {
    const sub = await ctx.db.get(args.subscriberId);
    if (!sub) return;
    const cleaned = sub.tags.filter((t) => !t.startsWith("awaiting_target:"));
    if (args.monitorId) cleaned.push(`awaiting_target:${args.monitorId}`);
    await ctx.db.patch(sub._id, { tags: cleaned });
  },
});

export const createMonitorInternal = internalMutation({
  args: {
    subscriberId: v.optional(v.id("subscribers")),
    brandId: v.optional(v.id("brands")),
    title: v.string(),
    url: v.string(),
    store: v.string(),
    imageUrl: v.string(),
    hashDedup: v.string(),
    currentPrice: v.number(),
    targetPrice: v.number(),
    notifyOnDrop: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const targetHit =
      args.currentPrice > 0 && args.targetPrice > 0 && args.currentPrice <= args.targetPrice;
    const id = await ctx.db.insert("priceMonitors", {
      subscriberId: args.subscriberId,
      brandId: args.brandId,
      title: args.title.slice(0, 140),
      url: args.url,
      store: args.store,
      imageUrl: args.imageUrl,
      hashDedup: args.hashDedup,
      currentPrice: args.currentPrice,
      targetPrice: args.targetPrice,
      lowestPrice: args.currentPrice,
      notifyOnDrop: args.notifyOnDrop,
      active: true,
      status: targetHit ? "target_hit" : "monitoring",
      lastCheckedAt: now,
      createdAt: now,
    });
    if (args.currentPrice > 0) {
      await ctx.db.insert("priceHistory", {
        hashDedup: args.hashDedup,
        price: args.currentPrice,
        createdAt: now,
      });
    }
    if (isMirrorableExternalImageUrl(args.imageUrl)) {
      await ctx.scheduler.runAfter(0, internal.imageStorage.mirrorMonitorImageInternal, {
        monitorId: id,
      });
    }
    return (await ctx.db.get(id))!;
  },
});

export const updateMonitorTargetInternal = internalMutation({
  args: {
    monitorId: v.id("priceMonitors"),
    subscriberId: v.id("subscribers"),
    targetPrice: v.number(),
    notifyOnDrop: v.boolean(),
  },
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.monitorId);
    if (!m || m.subscriberId !== args.subscriberId) return null;
    const targetPrice = Math.max(0, args.targetPrice);
    const status =
      m.currentPrice > 0 && targetPrice > 0 && m.currentPrice <= targetPrice
        ? "target_hit"
        : "monitoring";
    await ctx.db.patch(m._id, { targetPrice, notifyOnDrop: args.notifyOnDrop, status });
    return await ctx.db.get(m._id);
  },
});

export const removeMonitorInternal = internalMutation({
  args: {
    monitorId: v.id("priceMonitors"),
    subscriberId: v.id("subscribers"),
  },
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.monitorId);
    if (!m || m.subscriberId !== args.subscriberId) return false;
    await ctx.db.delete(m._id);
    return true;
  },
});

export const listSubscriberMonitorsInternal = internalQuery({
  args: { subscriberId: v.id("subscribers") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("priceMonitors")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", args.subscriberId))
      .collect();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const toggleSubscriberCategoryInternal = internalMutation({
  args: {
    subscriberId: v.id("subscribers"),
    nicheId: v.string(),
  },
  handler: async (ctx, args) => {
    if (!NICHES_BY_ID.has(args.nicheId)) return { active: false };
    const rows = await ctx.db
      .query("categorySubscriptions")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", args.subscriberId))
      .collect();
    const match = rows.find((r) => r.nicheId === args.nicheId);
    if (match) {
      await ctx.db.delete(match._id);
      return { active: false };
    }
    await ctx.db.insert("categorySubscriptions", {
      subscriberId: args.subscriberId,
      nicheId: args.nicheId,
      maxPrice: 0,
      minDiscount: 0,
      active: true,
      createdAt: Date.now(),
    });
    return { active: true };
  },
});

export const listSubscriberCategoriesInternal = internalQuery({
  args: { subscriberId: v.id("subscribers") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("categorySubscriptions")
      .withIndex("by_subscriber", (q) => q.eq("subscriberId", args.subscriberId))
      .collect();
  },
});

export const listDueMonitorsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const activeMonitoring = await ctx.db
      .query("priceMonitors")
      .withIndex("by_active_status", (q) => q.eq("active", true).eq("status", "monitoring"))
      .collect();
    const activeHit = await ctx.db
      .query("priceMonitors")
      .withIndex("by_active_status", (q) => q.eq("active", true).eq("status", "target_hit"))
      .collect();
    return [...activeMonitoring, ...activeHit]
      .sort((a, b) => a.lastCheckedAt - b.lastCheckedAt)
      .slice(0, 15);
  },
});

export const getMonitorByIdInternal = internalQuery({
  args: { id: v.id("priceMonitors") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const recordMonitorCheckInternal = internalMutation({
  args: {
    monitorId: v.id("priceMonitors"),
    title: v.string(),
    imageUrl: v.string(),
    detectedPrice: v.number(),
  },
  handler: async (ctx, args) => {
    const monitor = await ctx.db.get(args.monitorId);
    if (!monitor) return null;

    const now = Date.now();
    const previousPrice = monitor.currentPrice;
    const currentPrice = args.detectedPrice > 0 ? args.detectedPrice : monitor.currentPrice;
    const lowestPrice =
      currentPrice > 0
        ? monitor.lowestPrice > 0
          ? Math.min(monitor.lowestPrice, currentPrice)
          : currentPrice
        : monitor.lowestPrice;

    const targetHit =
      currentPrice > 0 && monitor.targetPrice > 0 && currentPrice <= monitor.targetPrice;
    const priceDropped = previousPrice > 0 && currentPrice > 0 && currentPrice < previousPrice;
    const status = targetHit ? "target_hit" : "monitoring";

    const incomingImage = args.imageUrl.trim();
    const alreadyMirroredSameSource =
      isCdnImageUrl(monitor.imageUrl) &&
      (!incomingImage || incomingImage === monitor.imageSourceUrl || incomingImage === monitor.imageUrl);
    const nextImageUrl = alreadyMirroredSameSource
      ? monitor.imageUrl
      : incomingImage || monitor.imageUrl;

    await ctx.db.patch(monitor._id, {
      title: monitor.title || args.title || "Produto monitorado",
      imageUrl: nextImageUrl,
      currentPrice,
      lowestPrice,
      status,
      lastCheckedAt: now,
    });

    if (!alreadyMirroredSameSource && isMirrorableExternalImageUrl(nextImageUrl)) {
      await ctx.scheduler.runAfter(0, internal.imageStorage.mirrorMonitorImageInternal, {
        monitorId: monitor._id,
      });
    }

    if (currentPrice > 0) {
      await ctx.db.insert("priceHistory", {
        hashDedup: monitor.hashDedup,
        price: currentPrice,
        createdAt: now,
      });
    }

    const shouldNotify =
      targetHit || (monitor.notifyOnDrop && priceDropped && monitor.targetPrice <= 0);

    return {
      previousPrice,
      currentPrice,
      imageUrl: nextImageUrl,
      targetHit,
      priceDropped,
      shouldNotify,
    };
  },
});

export const findMatchingCategorySubscribersInternal = internalQuery({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer || offer.status === "discarded") return null;

    const candidates = new Map<string, Doc<"categorySubscriptions">>();
    for (const nicheId of offer.niches) {
      const subs = await ctx.db
        .query("categorySubscriptions")
        .withIndex("by_niche_active", (q) => q.eq("nicheId", nicheId).eq("active", true))
        .collect();
      for (const s of subs) candidates.set(s._id, s);
    }

    // Also evaluate active keyword subscriptions
    const allKeywordSubs = await ctx.db.query("categorySubscriptions").collect();
    const titleLower = offer.title.toLowerCase();
    for (const s of allKeywordSubs) {
      if (!s.active || !s.keyword) continue;
      if (titleLower.includes(s.keyword.toLowerCase())) {
        candidates.set(s._id, s);
      }
    }

    const matched: Array<{
      subscription: Doc<"categorySubscriptions">;
      subscriber: Doc<"subscribers">;
    }> = [];
    const seenSubscribers = new Set<string>();

    for (const sub of candidates.values()) {
      if (seenSubscribers.has(sub.subscriberId)) continue;
      if (sub.maxPrice > 0 && (offer.price <= 0 || offer.price > sub.maxPrice)) continue;
      if (sub.minDiscount > 0 && (offer.discountPct ?? 0) < sub.minDiscount) continue;

      const alreadySent = await ctx.db
        .query("alertDeliveries")
        .withIndex("by_subscriber_offer", (q) =>
          q.eq("subscriberId", sub.subscriberId).eq("offerId", offer._id)
        )
        .first();
      if (alreadySent) continue;

      const subscriber = await ctx.db.get(sub.subscriberId);
      if (!subscriber) continue;
      seenSubscribers.add(subscriber._id);
      matched.push({ subscription: sub, subscriber });
    }

    return { offer, matched };
  },
});

export const recordAlertDeliveryInternal = internalMutation({
  args: {
    subscriberId: v.id("subscribers"),
    offerId: v.optional(v.id("offers")),
    monitorId: v.optional(v.id("priceMonitors")),
    channel: v.union(
      v.literal("telegram"),
      v.literal("web_pending"),
      v.literal("email_pending")
    ),
    status: v.union(v.literal("sent"), v.literal("pending"), v.literal("error")),
    detail: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("alertDeliveries", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const patchImageUrlInternal = internalMutation({
  args: {
    id: v.id("priceMonitors"),
    imageUrl: v.string(),
    imageSourceUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await ctx.db.patch(args.id, {
      imageUrl: args.imageUrl,
      ...(args.imageSourceUrl !== undefined ? { imageSourceUrl: args.imageSourceUrl } : {}),
    });
  },
});

export const listExternalImageMonitorsInternal = internalQuery({
  args: {
    cdnPrefix: v.string(),
    limit: v.number(),
  },
  handler: async (ctx, args) => {
    const scanLimit = Math.max(args.limit * 5, 500);
    const docs = await ctx.db.query("priceMonitors").order("desc").take(scanLimit);
    const out: Array<{
      _id: Id<"priceMonitors">;
      imageUrl: string;
      imageSourceUrl?: string;
    }> = [];
    for (const m of docs) {
      const url = m.imageUrl.trim();
      if (!/^https?:\/\//i.test(url)) continue;
      if (url.startsWith(args.cdnPrefix)) continue;
      out.push({
        _id: m._id,
        imageUrl: url,
        imageSourceUrl: m.imageSourceUrl,
      });
      if (out.length >= args.limit) break;
    }
    return out;
  },
});

export const listAdminMonitorsInternal = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("priceMonitors").collect();
    return all
      .filter((m) => !m.subscriberId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, Math.min(50, args.limit ?? 15));
  },
});

export const updateAdminMonitorTargetInternal = internalMutation({
  args: {
    monitorId: v.id("priceMonitors"),
    targetPrice: v.number(),
    notifyOnDrop: v.boolean(),
  },
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.monitorId);
    if (!m || m.subscriberId) return null;
    const targetPrice = Math.max(0, args.targetPrice);
    const status =
      m.currentPrice > 0 && targetPrice > 0 && m.currentPrice <= targetPrice
        ? "target_hit"
        : "monitoring";
    await ctx.db.patch(m._id, { targetPrice, notifyOnDrop: args.notifyOnDrop, status });
    return await ctx.db.get(m._id);
  },
});

export const removeAdminMonitorInternal = internalMutation({
  args: { monitorId: v.id("priceMonitors") },
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.monitorId);
    if (!m || m.subscriberId) return false;
    await ctx.db.delete(m._id);
    return true;
  },
});
