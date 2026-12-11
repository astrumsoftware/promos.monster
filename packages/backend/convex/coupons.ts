import { looksLikeCouponCode } from "@rastreia.promo/core";
import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const IGNORE_CODES = new Set([
  "HTTPS", "HTTP", "WWW", "COM", "BR", "CUPOM", "CODIGO", "DESCONTO", "MERCADO", "LIVRE",
  "AMAZON", "SHOPEE", "ALIEXPRESS", "MAGALU", "KABUM", "OFERTA", "PROMOCAO", "FRETE", "GRATIS",
]);

function detectStoreFromText(text: string): string {
  const t = text.toLowerCase();
  if (t.includes("amazon") || t.includes("amzn")) return "amazon";
  if (t.includes("mercado livre") || t.includes("mercadolivre") || t.includes("meli") || /\bml\b/.test(t)) {
    return "mercadolivre";
  }
  if (t.includes("shopee") || t.includes("shope.ee")) return "shopee";
  if (t.includes("aliexpress") || /\bali\b/.test(t)) return "aliexpress";
  if (t.includes("magalu") || t.includes("magazine") || t.includes("kabum") || t.includes("casas bahia")) {
    return "awin";
  }
  return "outra";
}

function extractCodeFromText(text: string): string | null {
  const noUrls = text.replace(/https?:\/\/\S+/gi, " ");
  const explicit = noUrls.match(
    /(?:cupom|c[oó]digo|use(?:\s+o\s+cupom)?|aplique)[:\s*`"'#-]+([A-Z0-9_-]{3,22})\b/i
  );
  if (explicit?.[1] && !IGNORE_CODES.has(explicit[1].toUpperCase()) && looksLikeCouponCode(explicit[1])) {
    return explicit[1].toUpperCase();
  }
  const alnum = noUrls.match(/\b([A-Z]{2,}[0-9]{1,}[A-Z0-9]*)\b/);
  if (alnum?.[1] && !IGNORE_CODES.has(alnum[1].toUpperCase())) {
    return alnum[1].toUpperCase();
  }
  const highlighted = noUrls.match(/[*`]([A-Z0-9]{4,18})[*`]/);
  if (highlighted?.[1] && !IGNORE_CODES.has(highlighted[1].toUpperCase())) {
    return highlighted[1].toUpperCase();
  }
  return null;
}

export const listPublic = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(30, args.limit ?? 12);
    const active = await ctx.db
      .query("coupons")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(limit);
    const ending = await ctx.db
      .query("coupons")
      .withIndex("by_status", (q) => q.eq("status", "ending"))
      .order("desc")
      .take(limit);
    return [...active, ...ending]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },
});

export const reportExpired = mutation({
  args: { id: v.id("coupons") },
  handler: async (ctx, args) => {
    const coupon = await ctx.db.get(args.id);
    if (!coupon) throw new Error("Cupom não encontrado.");
    const reports = coupon.expiredReports + 1;
    const status = reports >= 5 ? "expired" : reports >= 2 ? "ending" : coupon.status;
    await ctx.db.patch(args.id, { expiredReports: reports, status });
    return { status, expiredReports: reports };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const all = await ctx.db.query("coupons").collect();
    const order = { active: 1, ending: 2, expired: 3 };
    return all.sort((a, b) => order[a.status] - order[b.status] || b.createdAt - a.createdAt);
  },
});

export const create = mutation({
  args: {
    brandId: v.optional(v.id("brands")),
    code: v.string(),
    store: v.string(),
    description: v.optional(v.string()),
    minValue: v.optional(v.number()),
    validity: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const code = args.code.trim().toUpperCase();
    const store = args.store.trim() || "outra";
    if (!code) throw new Error("Código obrigatório.");

    return await ctx.db.insert("coupons", {
      brandId: args.brandId,
      code,
      store,
      description: args.description?.trim() || "",
      minValue: Number(args.minValue) || 0,
      status: "active",
      expiredReports: 0,
      validity: args.validity?.trim() || "Até acabar verba",
      createdAt: Date.now(),
    });
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("coupons"),
    status: v.union(v.literal("active"), v.literal("ending"), v.literal("expired")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Cupom não encontrado.");
    await ctx.db.patch(args.id, {
      status: args.status,
      expiredReports: args.status === "active" ? 0 : existing.expiredReports,
    });
    return await ctx.db.get(args.id);
  },
});

export const remove = mutation({
  args: { id: v.id("coupons") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const captureFromText = mutation({
  args: {
    text: v.string(),
    originLabel: v.optional(v.string()),
    brandId: v.optional(v.id("brands")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const code = extractCodeFromText(args.text);
    if (!code) return { captured: false, reason: "Nenhum código de cupom encontrado." };
    const store = detectStoreFromText(args.text);
    const origin = args.originLabel?.trim() || "Captura manual";
    const summary = args.text.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim().slice(0, 80);

    const existing = await ctx.db
      .query("coupons")
      .withIndex("by_code_store", (q) => q.eq("code", code).eq("store", store))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, { status: "active", expiredReports: 0 });
      return { captured: true, code, store, id: existing._id };
    }

    const id = await ctx.db.insert("coupons", {
      brandId: args.brandId,
      code,
      store,
      description: `[${origin}] ${summary || "Cupom capturado"}`.slice(0, 120),
      minValue: 0,
      status: "active",
      expiredReports: 0,
      validity: "",
      createdAt: Date.now(),
    });
    return { captured: true, code, store, id };
  },
});

export const upsertAutomaticInternal = internalMutation({
  args: {
    code: v.string(),
    store: v.string(),
    description: v.string(),
    brandId: v.optional(v.id("brands")),
    minValue: v.optional(v.number()),
    validity: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const clean = args.code.trim().toUpperCase();
    if (!clean || clean.length < 3) return null;
    const store = args.store || "outra";

    const existing = await ctx.db
      .query("coupons")
      .withIndex("by_code_store", (q) => q.eq("code", clean).eq("store", store))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: "active",
        expiredReports: 0,
        ...(args.description ? { description: args.description.slice(0, 120) } : {}),
        ...(args.minValue !== undefined && args.minValue > 0 ? { minValue: args.minValue } : {}),
        ...(args.validity ? { validity: args.validity.slice(0, 80) } : {}),
      });
      return existing._id;
    }

    return await ctx.db.insert("coupons", {
      brandId: args.brandId,
      code: clean,
      store,
      description: args.description.slice(0, 120),
      minValue: args.minValue !== undefined && args.minValue > 0 ? args.minValue : 0,
      status: "active",
      expiredReports: 0,
      validity: args.validity ? args.validity.slice(0, 80) : "",
      createdAt: Date.now(),
    });
  },
});

export const getByIdInternal = internalQuery({
  args: { id: v.id("coupons") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});
