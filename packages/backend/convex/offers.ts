import { classifyNiches, evaluateTelegramAutoApproval } from "@rastreia.promo/core";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { AutomationConfig } from "./automation";
import { DEFAULT_AUTOMATION } from "./automation";
import { isMirrorableExternalImageUrl } from "./lib/cdnUrl";
import { requireAdmin } from "./users";

function normalizeTitleForDedup(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const listVitrine = query({
  args: {
    niche: v.optional(v.string()),
    store: v.optional(v.string()),
    search: v.optional(v.string()),
    brandId: v.optional(v.id("brands")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(100, args.limit ?? 60);
    const docs = await ctx.db
      .query("offers")
      .withIndex("by_status_createdAt", (q) => q.eq("status", "sent"))
      .order("desc")
      .take(200);

    const search = args.search?.trim().toLowerCase() || "";
    const filtered = docs.filter((o) => {
      if (args.brandId && o.brandId !== args.brandId) return false;
      if (args.store && o.store !== args.store) return false;
      if (args.niche && !o.niches.includes(args.niche)) return false;
      if (search && !o.title.toLowerCase().includes(search)) return false;
      return true;
    });

    const sliced = filtered.slice(0, limit);
    const withLowest = await Promise.all(
      sliced.map(async (o) => {
        if (o.price <= 0) return { ...o, isLowestPrice: false };
        const hist = await ctx.db
          .query("priceHistory")
          .withIndex("by_hashDedup", (q) => q.eq("hashDedup", o.hashDedup))
          .collect();
        if (hist.length < 2) return { ...o, isLowestPrice: false };
        const minPrice = Math.min(...hist.map((h) => h.price));
        return { ...o, isLowestPrice: o.price <= minPrice };
      })
    );

    return withLowest;
  },
});

export const listBioOffers = query({
  args: {},
  handler: async (ctx) => {
    const since = Date.now() - 7 * 86_400_000;
    const channels = await ctx.db.query("channels").collect();
    const igChannelIds = channels.filter((c) => c.network === "instagram").map((c) => c._id);
    if (igChannelIds.length === 0) return [];

    const latestByOffer = new Map<string, number>();
    for (const chId of igChannelIds) {
      const dispatches = await ctx.db
        .query("dispatches")
        .withIndex("by_channel_createdAt", (q) => q.eq("channelId", chId).gte("createdAt", since))
        .collect();
      for (const d of dispatches) {
        if (d.status !== "sent" && d.status !== "simulated") continue;
        const prev = latestByOffer.get(d.offerId) ?? 0;
        if (d.createdAt > prev) latestByOffer.set(d.offerId, d.createdAt);
      }
    }

    const sortedIds = Array.from(latestByOffer.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40);

    const results = await Promise.all(
      sortedIds.map(async ([offerId]) => {
        const offer = await ctx.db.get(offerId as Id<"offers">);
        if (!offer || !offer.urlAffiliate) return null;
        return offer;
      })
    );

    return results.filter((x): x is NonNullable<typeof x> => x !== null);
  },
});

export const list = query({
  args: {
    status: v.optional(
      v.union(v.literal("new"), v.literal("approved"), v.literal("sent"), v.literal("discarded"))
    ),
    brandId: v.optional(v.id("brands")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(200, args.limit ?? 100);
    const docs = args.status
      ? await ctx.db
          .query("offers")
          .withIndex("by_status_createdAt", (q) => q.eq("status", args.status!))
          .order("desc")
          .take(limit)
      : await ctx.db.query("offers").order("desc").take(limit);

    return args.brandId ? docs.filter((d) => d.brandId === args.brandId) : docs;
  },
});

export const getStatusCounts = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const docs = args.brandId
      ? await ctx.db
          .query("offers")
          .withIndex("by_brand_status", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("offers").collect();
    let newCount = 0;
    let approved = 0;
    let sent = 0;
    let discarded = 0;
    for (const o of docs) {
      if (o.status === "new") newCount++;
      else if (o.status === "approved") approved++;
      else if (o.status === "sent") sent++;
      else if (o.status === "discarded") discarded++;
    }
    return { new: newCount, approved, sent, discarded, total: docs.length };
  },
});

export const update = mutation({
  args: {
    id: v.id("offers"),
    title: v.optional(v.string()),
    price: v.optional(v.number()),
    oldPrice: v.optional(v.number()),
    discountPct: v.optional(v.number()),
    coupon: v.optional(v.string()),
    status: v.optional(
      v.union(v.literal("new"), v.literal("approved"), v.literal("sent"), v.literal("discarded"))
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Oferta não encontrada.");

    const patch: Record<string, unknown> = {};
    if (args.title !== undefined && args.title.trim()) {
      patch.title = args.title.trim().slice(0, 140);
    }
    if (args.price !== undefined) {
      if (!Number.isFinite(args.price) || args.price < 0) throw new Error("Preço inválido.");
      patch.price = args.price;
    }
    if (args.oldPrice !== undefined) {
      patch.oldPrice = args.oldPrice > 0 ? args.oldPrice : undefined;
    }
    if (args.discountPct !== undefined) {
      patch.discountPct = args.discountPct > 0 ? Math.min(99, Math.round(args.discountPct)) : undefined;
    }
    if (args.coupon !== undefined) {
      patch.coupon = args.coupon.trim().toUpperCase();
    }
    if (args.status !== undefined) {
      patch.status = args.status;
      if (args.status === "sent" && !existing.sentAt) {
        patch.sentAt = Date.now();
      }
    }

    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("offers"),
    status: v.union(
      v.literal("new"),
      v.literal("approved"),
      v.literal("sent"),
      v.literal("discarded")
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Oferta não encontrada.");
    await ctx.db.patch(args.id, {
      status: args.status,
      ...(args.status === "sent" && !existing.sentAt ? { sentAt: Date.now() } : {}),
    });
    return await ctx.db.get(args.id);
  },
});

export const remove = mutation({
  args: { id: v.id("offers") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const queueItems = await ctx.db
      .query("channelQueue")
      .withIndex("by_offer", (q) => q.eq("offerId", args.id))
      .collect();
    for (const q of queueItems) await ctx.db.delete(q._id);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const getByIdInternal = internalQuery({
  args: { id: v.id("offers") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const ingestOfferInternal = internalMutation({
  args: {
    brandId: v.id("brands"),
    sourceId: v.optional(v.id("sources")),
    sourceNiche: v.optional(v.string()),
    title: v.string(),
    store: v.string(),
    price: v.number(),
    oldPrice: v.optional(v.number()),
    discountPct: v.optional(v.number()),
    coupon: v.string(),
    urlOriginal: v.string(),
    urlAffiliate: v.string(),
    imageUrl: v.string(),
    hashDedup: v.string(),
    originLabel: v.string(),
    originalText: v.string(),
    status: v.optional(v.union(v.literal("new"), v.literal("approved"))),
    autoApproved: v.optional(v.boolean()),
    autoApproveReason: v.optional(v.string()),
    createdAt: v.optional(v.number()),
    dedupWindowHours: v.optional(v.number()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{ inserted: boolean; duplicate: boolean; offerId: Id<"offers"> }> => {
    const byHash = await ctx.db
      .query("offers")
      .withIndex("by_hashDedup", (q) => q.eq("hashDedup", args.hashDedup))
      .first();
    if (byHash) return { inserted: false as const, duplicate: true as const, offerId: byHash._id };

    if (
      args.urlOriginal &&
      args.urlOriginal.length > 15 &&
      args.urlOriginal !== "https://www.promobit.com.br/"
    ) {
      const byUrl = await ctx.db
        .query("offers")
        .withIndex("by_urlOriginal", (q) => q.eq("urlOriginal", args.urlOriginal))
        .first();
      if (byUrl) return { inserted: false as const, duplicate: true as const, offerId: byUrl._id };
    }

    const norm = normalizeTitleForDedup(args.title);
    if (norm.length >= 12) {
      const windowHours = Math.max(24, args.dedupWindowHours ?? 24);
      const since = Date.now() - windowHours * 3_600_000;
      const recent = await ctx.db
        .query("offers")
        .order("desc")
        .take(150);
      const dupTitle = recent.find(
        (o) => o.createdAt >= since && normalizeTitleForDedup(o.title) === norm
      );
      if (dupTitle) {
        return { inserted: false as const, duplicate: true as const, offerId: dupTitle._id };
      }
    }

    const niches = new Set(classifyNiches(args.title));
    if (args.sourceNiche) niches.add(args.sourceNiche);

    const createdAt = args.createdAt ?? Date.now();
    const offerId = await ctx.db.insert("offers", {
      brandId: args.brandId,
      sourceId: args.sourceId,
      title: args.title.slice(0, 140),
      store: args.store,
      price: args.price,
      oldPrice: args.oldPrice,
      discountPct: args.discountPct,
      coupon: args.coupon.trim().toUpperCase(),
      urlOriginal: args.urlOriginal,
      urlAffiliate: args.urlAffiliate,
      imageUrl: args.imageUrl,
      hashDedup: args.hashDedup,
      niches: Array.from(niches),
      status: args.status ?? "new",
      ...(args.autoApproved !== undefined ? { autoApproved: args.autoApproved } : {}),
      ...(args.autoApproveReason !== undefined
        ? { autoApproveReason: args.autoApproveReason }
        : {}),
      clicks: 0,
      originLabel: args.originLabel,
      originalText: args.originalText.slice(0, 2000),
      createdAt,
    });

    if (args.price > 0) {
      await ctx.db.insert("priceHistory", {
        hashDedup: args.hashDedup,
        price: args.price,
        createdAt,
      });
    }

    const cleanCoupon = args.coupon.trim().toUpperCase();
    if (cleanCoupon.length >= 4) {
      const existingCup = await ctx.db
        .query("coupons")
        .withIndex("by_code_store", (q) => q.eq("code", cleanCoupon).eq("store", args.store || "outra"))
        .first();
      if (existingCup) {
        await ctx.db.patch(existingCup._id, { status: "active", expiredReports: 0 });
      } else {
        await ctx.db.insert("coupons", {
          brandId: args.brandId,
          code: cleanCoupon,
          store: args.store || "outra",
          description: args.title.slice(0, 120),
          minValue: 0,
          status: "active",
          expiredReports: 0,
          validity: "",
          createdAt,
        });
      }
    }

    await ctx.scheduler.runAfter(0, internal.monitorWorker.notifyCategorySubscribersForOfferInternal, {
      offerId,
    });

    if (isMirrorableExternalImageUrl(args.imageUrl)) {
      await ctx.scheduler.runAfter(0, internal.imageStorage.mirrorOfferImageInternal, {
        offerId,
      });
    }

    return { inserted: true as const, duplicate: false as const, offerId };
  },
});

export const autoApproveEligibleInternal = internalMutation({
  args: {},
  handler: async (ctx): Promise<{ approved: number }> => {
    const [autoRow, shopeeIdRow, shopeeSecretRow, brands] = await Promise.all([
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "automationConfig")).first(),
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "shopeeAppId")).first(),
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "shopeeSecret")).first(),
      ctx.db.query("brands").collect(),
    ]);

    const autoCfg: AutomationConfig = {
      ...DEFAULT_AUTOMATION,
      ...((autoRow?.value ?? {}) as Partial<AutomationConfig>),
    };
    if (!autoCfg.telegramAutoApprove) return { approved: 0 };

    const shopeeApiActive = Boolean(shopeeIdRow?.value && shopeeSecretRow?.value);
    const brandMap = new Map(brands.map((b) => [b._id, b]));
    const newOffers = await ctx.db
      .query("offers")
      .withIndex("by_status_createdAt", (q) => q.eq("status", "new"))
      .order("desc")
      .take(150);

    let approved = 0;
    for (const offer of newOffers) {
      const brand = brandMap.get(offer.brandId);
      const evalRes = evaluateTelegramAutoApproval(
        {
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          urlOriginal: offer.urlOriginal,
          urlAffiliate: offer.urlAffiliate,
        },
        brand
          ? {
              amazonTag: brand.amazonTag,
              shopeeId: brand.shopeeId,
              mercadolivreTag: brand.mercadolivreTag,
              aliexpressId: brand.aliexpressId,
              awinId: brand.awinId,
            }
          : null,
        {
          enabled: autoCfg.telegramAutoApprove,
          requireOwnTag: autoCfg.telegramRequireOwnTag,
          minDiscountPct: autoCfg.telegramMinDiscountPct,
        },
        { shopeeApiActive }
      );

      if (evalRes.approved) {
        await ctx.db.patch(offer._id, {
          status: "approved",
          autoApproved: true,
          autoApproveReason: evalRes.reason,
        });
        approved++;
      }
    }

    return { approved };
  },
});

export const markSentInternal = internalMutation({
  args: { id: v.id("offers") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await ctx.db.patch(args.id, { status: "sent", sentAt: Date.now() });
  },
});

export const updateLinkInternal = internalMutation({
  args: {
    id: v.id("offers"),
    urlOriginal: v.string(),
    urlAffiliate: v.string(),
    store: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      urlOriginal: args.urlOriginal,
      urlAffiliate: args.urlAffiliate,
      store: args.store,
    });
  },
});

export const expireOldInternal = internalMutation({
  args: { expireHours: v.number() },
  handler: async (ctx, args) => {
    if (args.expireHours <= 0) return { expired: 0 };
    const cutoff = Date.now() - args.expireHours * 3_600_000;
    let expired = 0;

    for (const status of ["new", "approved"] as const) {
      const old = await ctx.db
        .query("offers")
        .withIndex("by_status_createdAt", (q) => q.eq("status", status).lt("createdAt", cutoff))
        .take(200);
      for (const o of old) {
        await ctx.db.patch(o._id, { status: "discarded" });
        expired++;
      }
    }

    const sevenDaysAgo = Date.now() - 7 * 86_400_000;
    const oldDiscarded = await ctx.db
      .query("offers")
      .withIndex("by_status_createdAt", (q) =>
        q.eq("status", "discarded").lt("createdAt", sevenDaysAgo)
      )
      .take(100);
    for (const o of oldDiscarded) {
      const queues = await ctx.db
        .query("channelQueue")
        .withIndex("by_offer", (q) => q.eq("offerId", o._id))
        .collect();
      for (const q of queues) await ctx.db.delete(q._id);
      await ctx.db.delete(o._id);
    }

    return { expired };
  },
});

export const listCandidatesForRelinkInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const since = Date.now() - 3 * 86_400_000;
    const channels = await ctx.db.query("channels").collect();
    const seenOffers = new Set<string>();
    const results: Array<{
      offer: {
        _id: any;
        brandId: any;
        urlOriginal: string;
        urlAffiliate: string;
        originalText: string;
      };
    }> = [];

    for (const ch of channels) {
      const discarded = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", ch._id).eq("status", "discarded"))
        .order("desc")
        .take(40);
      for (const item of discarded) {
        if (item.manual) continue;
        if (item.reason !== "Sem link oficial de loja" && item.reason !== "Link sem a sua tag de afiliado") {
          continue;
        }
        if (seenOffers.has(item.offerId)) continue;
        const offer = await ctx.db.get(item.offerId);
        if (!offer || offer.status === "discarded" || offer.createdAt < since) continue;
        seenOffers.add(item.offerId);
        results.push({
          offer: {
            _id: offer._id,
            brandId: offer.brandId,
            urlOriginal: offer.urlOriginal,
            urlAffiliate: offer.urlAffiliate,
            originalText: offer.originalText,
          },
        });
        if (results.length >= 15) return results;
      }
    }
    return results;
  },
});

export const patchImageUrlInternal = internalMutation({
  args: {
    id: v.id("offers"),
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

export const listExternalImageOffersInternal = internalQuery({
  args: {
    cdnPrefix: v.string(),
    limit: v.number(),
  },
  handler: async (ctx, args) => {
    const scanLimit = Math.max(args.limit * 5, 500);
    const docs = await ctx.db.query("offers").order("desc").take(scanLimit);
    const out: Array<{
      _id: Id<"offers">;
      imageUrl: string;
      imageSourceUrl?: string;
    }> = [];
    for (const o of docs) {
      const url = o.imageUrl.trim();
      if (!/^https?:\/\//i.test(url)) continue;
      if (url.startsWith(args.cdnPrefix)) continue;
      out.push({
        _id: o._id,
        imageUrl: url,
        imageSourceUrl: o.imageSourceUrl,
      });
      if (out.length >= args.limit) break;
    }
    return out;
  },
});
