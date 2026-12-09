import { GENERAL_SOURCES, NICHES, telegramChannelFromUrl } from "@promos.monster/core";
import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const sourceTypeValidator = v.union(
  v.literal("rss"),
  v.literal("manual"),
  v.literal("mirror"),
  v.literal("webhook"),
  v.literal("telegram_public")
);

export function normalizeSourceUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

export const list = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const docs = args.brandId
      ? await ctx.db
          .query("sources")
          .withIndex("by_brand", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("sources").collect();
    return docs.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const create = mutation({
  args: {
    brandId: v.id("brands"),
    name: v.string(),
    type: sourceTypeValidator,
    url: v.string(),
    defaultStore: v.optional(v.string()),
    niche: v.optional(v.string()),
    intervalMin: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const rawUrl = args.url.trim();
    const tgChannel = args.type === "telegram_public" ? telegramChannelFromUrl(rawUrl) : null;
    if (args.type === "telegram_public" && !tgChannel) {
      throw new Error("Canal público do Telegram inválido (use t.me/nome ou @nome).");
    }

    const finalUrl = tgChannel ? `https://t.me/${tgChannel}` : rawUrl;
    if (finalUrl) {
      const norm = normalizeSourceUrl(finalUrl);
      const existing = await ctx.db
        .query("sources")
        .withIndex("by_brand", (q) => q.eq("brandId", args.brandId))
        .collect();
      if (existing.some((s) => normalizeSourceUrl(s.url) === norm)) {
        throw new Error("Esta fonte já está cadastrada para esta marca.");
      }
    }

    return await ctx.db.insert("sources", {
      brandId: args.brandId,
      name: args.name.trim() || (tgChannel ? `Telegram · @${tgChannel}` : "Fonte"),
      type: args.type,
      url: finalUrl,
      defaultStore: args.defaultStore?.trim() || "outra",
      niche: args.niche?.trim() || "",
      active: true,
      intervalMin: Math.max(1, Math.round(args.intervalMin ?? 15)),
      totalCollected: 0,
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("sources"),
    name: v.optional(v.string()),
    url: v.optional(v.string()),
    niche: v.optional(v.string()),
    active: v.optional(v.boolean()),
    intervalMin: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Fonte não encontrada.");
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.url !== undefined) patch.url = args.url.trim();
    if (args.niche !== undefined) patch.niche = args.niche.trim();
    if (args.active !== undefined) patch.active = args.active;
    if (args.intervalMin !== undefined) patch.intervalMin = Math.max(1, Math.round(args.intervalMin));
    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const remove = mutation({
  args: { id: v.id("sources") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const states = await ctx.db
      .query("sourceState")
      .withIndex("by_sourceId", (q) => q.eq("sourceId", args.id))
      .collect();
    for (const s of states) await ctx.db.delete(s._id);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const seedDefaults = mutation({
  args: { brandId: v.id("brands") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("sources")
      .withIndex("by_brand", (q) => q.eq("brandId", args.brandId))
      .collect();
    const seen = new Set(existing.map((s) => normalizeSourceUrl(s.url)));
    const now = Date.now();
    let created = 0;

    const add = async (name: string, url: string, intervalMin: number, niche = "") => {
      const norm = normalizeSourceUrl(url);
      if (norm && seen.has(norm)) return;
      if (norm) seen.add(norm);
      await ctx.db.insert("sources", {
        brandId: args.brandId,
        name,
        type: "rss",
        url,
        defaultStore: "outra",
        niche,
        active: true,
        intervalMin,
        totalCollected: 0,
        createdAt: now,
      });
      created++;
    };

    await add("Promobit · Ofertas & Cupons ao vivo", "https://www.promobit.com.br/", 10);
    await add("Promobit · Central de Cupons", "https://www.promobit.com.br/cupons/", 15);
    for (const g of GENERAL_SOURCES) {
      await add(g.name, g.url, 15);
    }
    for (const n of NICHES) {
      for (const f of n.sources) {
        await add(f.name, f.url, 15, n.id);
      }
    }

    return { created };
  },
});

export const listActiveInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("sources")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();
  },
});

export const getByIdInternal = internalQuery({
  args: { id: v.id("sources") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const getStateInternal = internalQuery({
  args: { key: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("sourceState")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
  },
});

export const setStateInternal = internalMutation({
  args: {
    key: v.string(),
    sourceId: v.optional(v.id("sources")),
    blockedUntil: v.optional(v.number()),
    lastPostId: v.optional(v.number()),
    lastFetchAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("sourceState")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    const patch: Record<string, unknown> = {};
    if (args.sourceId !== undefined) patch.sourceId = args.sourceId;
    if (args.blockedUntil !== undefined) patch.blockedUntil = args.blockedUntil;
    if (args.lastPostId !== undefined) patch.lastPostId = args.lastPostId;
    if (args.lastFetchAt !== undefined) patch.lastFetchAt = args.lastFetchAt;

    if (existing) {
      await ctx.db.patch(existing._id, patch);
    } else {
      await ctx.db.insert("sourceState", {
        key: args.key,
        sourceId: args.sourceId,
        blockedUntil: args.blockedUntil,
        lastPostId: args.lastPostId,
        lastFetchAt: args.lastFetchAt,
      });
    }
  },
});

export const markCollectedInternal = internalMutation({
  args: { id: v.id("sources"), addedCount: v.number() },
  handler: async (ctx, args) => {
    const src = await ctx.db.get(args.id);
    if (!src) return;
    await ctx.db.patch(args.id, {
      lastCollectedAt: Date.now(),
      totalCollected: src.totalCollected + args.addedCount,
    });
  },
});
