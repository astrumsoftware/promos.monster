import {
  cleanSubId,
  isValidAmazonTag,
  mlLabelFromLink,
  subIdFromDestination,
} from "@promos.monster/core";
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const SHORT_CODE_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(): string {
  let out = "";
  for (let i = 0; i < 7; i++) {
    out += SHORT_CODE_CHARS[Math.floor(Math.random() * SHORT_CODE_CHARS.length)];
  }
  return out;
}

export const getChannelTracking = query({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channel = await ctx.db.get(args.channelId);
    if (!channel) throw new Error("Canal não encontrado.");
    const row = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .first();
    const autoSubId = subIdFromDestination(channel.destinationId, channel.name, channel.provider);
    return {
      channelId: args.channelId,
      amazonTag: row?.amazonTag ?? "",
      mlWord: row?.mlWord ?? "",
      mlTool: row?.mlTool ?? "",
      subId: row?.subId || autoSubId,
      isAutoSubId: !row?.subId,
    };
  },
});

export const saveChannelTracking = mutation({
  args: {
    channelId: v.id("channels"),
    amazonTag: v.optional(v.string()),
    mlLink: v.optional(v.string()),
    clearMl: v.optional(v.boolean()),
    subId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const current = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .first();

    const amazonTag =
      args.amazonTag !== undefined ? args.amazonTag.trim() : (current?.amazonTag ?? "");
    if (amazonTag && !isValidAmazonTag(amazonTag)) {
      throw new Error("Tag da Amazon inválida. Ela termina em -20 (ex.: seunome-ig-20).");
    }

    let ml = { word: current?.mlWord ?? "", tool: current?.mlTool ?? "" };
    if (args.clearMl) {
      ml = { word: "", tool: "" };
    } else if (args.mlLink?.trim()) {
      const parsed = mlLabelFromLink(args.mlLink);
      if (!parsed) {
        throw new Error(
          "Cole o link longo gerado no ML com a etiqueta do canal (com matt_word= e matt_tool=)."
        );
      }
      ml = parsed;
    }

    const subId = args.subId !== undefined ? cleanSubId(args.subId) : (current?.subId ?? "");
    const now = Date.now();
    if (current) {
      await ctx.db.patch(current._id, {
        amazonTag,
        mlWord: ml.word,
        mlTool: ml.tool,
        subId,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("channelTracking", {
        channelId: args.channelId,
        amazonTag,
        mlWord: ml.word,
        mlTool: ml.tool,
        subId,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

export const getOrCreateShortLinkInternal = internalMutation({
  args: {
    offerId: v.id("offers"),
    channelKey: v.string(),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("shortLinks")
      .withIndex("by_offer_channel", (q) =>
        q.eq("offerId", args.offerId).eq("channelKey", args.channelKey)
      )
      .first();
    if (existing) {
      if (existing.url !== args.url) {
        await ctx.db.patch(existing._id, { url: args.url });
      }
      return existing.code;
    }

    for (let i = 0; i < 6; i++) {
      const code = generateShortCode();
      const collision = await ctx.db
        .query("shortLinks")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first();
      if (!collision) {
        await ctx.db.insert("shortLinks", {
          code,
          offerId: args.offerId,
          channelKey: args.channelKey,
          url: args.url,
          createdAt: Date.now(),
        });
        return code;
      }
    }
    throw new Error("Não deu para criar o link curto.");
  },
});

export const resolveShortLink = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query("shortLinks")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .first();
    return link?.url ?? null;
  },
});

export const recordClick = mutation({
  args: {
    code: v.string(),
    visitorHash: v.string(),
    device: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const recent = await ctx.db
      .query("clicks")
      .withIndex("by_code_visitor", (q) =>
        q.eq("code", args.code).eq("visitorHash", args.visitorHash).gte("createdAt", now - 30_000)
      )
      .first();
    if (recent) return { counted: false };

    const dayAgo = await ctx.db
      .query("clicks")
      .withIndex("by_code_visitor", (q) =>
        q
          .eq("code", args.code)
          .eq("visitorHash", args.visitorHash)
          .gte("createdAt", now - 24 * 3_600_000)
      )
      .first();

    await ctx.db.insert("clicks", {
      code: args.code,
      visitorHash: args.visitorHash,
      device: args.device,
      isUnique: !dayAgo,
      createdAt: now,
    });
    return { counted: true };
  },
});

export const incrementOfferClick = mutation({
  args: { id: v.id("offers") },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.id);
    if (!offer) return null;
    await ctx.db.patch(args.id, { clicks: offer.clicks + 1 });
    return offer.urlAffiliate || offer.urlOriginal || null;
  },
});

export const upsertSaleInternal = internalMutation({
  args: {
    externalId: v.string(),
    store: v.string(),
    subId: v.string(),
    product: v.string(),
    amount: v.number(),
    commission: v.number(),
    status: v.string(),
    purchasedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("sales")
      .withIndex("by_externalId", (q) => q.eq("externalId", args.externalId))
      .first();
    const syncedAt = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        subId: args.subId,
        product: args.product.slice(0, 200),
        amount: args.amount,
        commission: args.commission,
        status: args.status,
        syncedAt,
      });
    } else {
      await ctx.db.insert("sales", {
        externalId: args.externalId,
        store: args.store,
        subId: args.subId,
        product: args.product.slice(0, 200),
        amount: args.amount,
        commission: args.commission,
        status: args.status,
        purchasedAt: args.purchasedAt,
        syncedAt,
      });
    }
  },
});

export const listSales = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const since = Date.now() - Math.max(1, args.days ?? 30) * 86_400_000;
    return await ctx.db
      .query("sales")
      .withIndex("by_purchasedAt", (q) => q.gte("purchasedAt", since))
      .order("desc")
      .take(500);
  },
});

export const getClickStats = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const since = Date.now() - Math.max(1, args.days ?? 30) * 86_400_000;
    const clicks = await ctx.db
      .query("clicks")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
      .order("desc")
      .take(10_000);
    return {
      total: clicks.length,
      unique: clicks.filter((c) => c.isUnique).length,
      mobile: clicks.filter((c) => c.device === "mobile").length,
      desktop: clicks.filter((c) => c.device === "desktop").length,
    };
  },
});
