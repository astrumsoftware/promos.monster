import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const DEFAULT_TEMPLATE = [
  "*{{titulo}}*",
  "",
  "{{bloco_preco}}",
  "{{bloco_cupom}}",
  "Loja: {{loja}}",
  "Pegar oferta: {{link}}",
].join("\n");

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("brands").collect();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    niches: v.array(v.string()),
    blockedWords: v.array(v.string()),
    minPrice: v.number(),
    maxPrice: v.number(),
    amazonTag: v.optional(v.string()),
    shopeeId: v.optional(v.string()),
    mercadolivreTag: v.optional(v.string()),
    aliexpressId: v.optional(v.string()),
    awinId: v.optional(v.string()),
    messageTemplate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const slug = args.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!slug) throw new Error("Slug inválido");

    const dup = await ctx.db
      .query("brands")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (dup) throw new Error("Já existe uma marca com este slug");

    return await ctx.db.insert("brands", {
      name: args.name.trim(),
      slug,
      niches: args.niches,
      blockedWords: args.blockedWords,
      minPrice: args.minPrice,
      maxPrice: args.maxPrice,
      amazonTag: args.amazonTag?.trim() ?? "",
      shopeeId: args.shopeeId?.trim() ?? "",
      mercadolivreTag: args.mercadolivreTag?.trim() ?? "",
      aliexpressId: args.aliexpressId?.trim() ?? "",
      awinId: args.awinId?.trim() ?? "",
      messageTemplate: args.messageTemplate?.trim() || DEFAULT_TEMPLATE,
      active: true,
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("brands"),
    name: v.optional(v.string()),
    niches: v.optional(v.array(v.string())),
    blockedWords: v.optional(v.array(v.string())),
    minPrice: v.optional(v.number()),
    maxPrice: v.optional(v.number()),
    amazonTag: v.optional(v.string()),
    shopeeId: v.optional(v.string()),
    mercadolivreTag: v.optional(v.string()),
    aliexpressId: v.optional(v.string()),
    awinId: v.optional(v.string()),
    messageTemplate: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { id, ...fields } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Marca não encontrada");

    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields)) {
      if (val !== undefined) patch[k] = typeof val === "string" ? val.trim() : val;
    }
    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});

export const seedDefault = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("brands").first();
    if (existing) return existing._id;

    return await ctx.db.insert("brands", {
      name: "Promos Monster",
      slug: "promos-monster",
      niches: ["tech", "celulares", "games", "casa"],
      blockedWords: ["usado", "recondicionado", "peca de reposicao"],
      minPrice: 20,
      maxPrice: 10000,
      amazonTag: "",
      shopeeId: "",
      mercadolivreTag: "",
      aliexpressId: "",
      awinId: "",
      messageTemplate: DEFAULT_TEMPLATE,
      active: true,
      createdAt: Date.now(),
    });
  },
});
