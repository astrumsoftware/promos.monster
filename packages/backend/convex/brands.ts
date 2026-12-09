import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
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

async function resolveBrandLogoUrl(
  ctx: QueryCtx | MutationCtx,
  brand: Doc<"brands">
): Promise<string> {
  if (brand.logoStorageId) {
    const url = await ctx.storage.getUrl(brand.logoStorageId);
    if (url) return url;
  }
  return brand.logoUrl ?? "";
}

async function syncPrimaryBrandIdentity(
  ctx: MutationCtx,
  brand: Doc<"brands">,
  resolvedLogoUrl: string
) {
  const allBrands = await ctx.db.query("brands").collect();
  const primary = allBrands.find((b) => b.active) ?? allBrands[0];
  if (!primary || primary._id !== brand._id) return;

  const now = Date.now();
  const upsertSetting = async (key: string, value: string) => {
    const existing = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", key))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, { value, updatedAt: now });
    } else {
      await ctx.db.insert("settings", { key, value, updatedAt: now });
    }
  };

  if (brand.handle !== undefined) {
    await upsertSetting("brandHandle", brand.handle);
  }
  if (brand.logoUrl !== undefined || brand.logoStorageId !== undefined) {
    await upsertSetting("logoUrl", resolvedLogoUrl);
  }
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("brands").collect();
    return await Promise.all(
      docs.map(async (b) => {
        const logoUrl = await resolveBrandLogoUrl(ctx, b);
        return {
          ...b,
          logoUrl,
          handle: b.handle ?? "",
          telegramTemplate: b.telegramTemplate ?? b.messageTemplate ?? DEFAULT_TEMPLATE,
        };
      })
    );
  },
});

export const generateLogoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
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
    telegramTemplate: v.optional(v.string()),
    handle: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    logoStorageId: v.optional(v.id("_storage")),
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

    const rawHandle = args.handle?.trim() ?? "";
    const handle = rawHandle ? (rawHandle.startsWith("@") ? rawHandle : `@${rawHandle}`) : "";
    const template = args.messageTemplate?.trim() || DEFAULT_TEMPLATE;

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
      messageTemplate: template,
      telegramTemplate: args.telegramTemplate?.trim() || template,
      handle,
      logoUrl: args.logoUrl?.trim() ?? "",
      logoStorageId: args.logoStorageId,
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
    telegramTemplate: v.optional(v.string()),
    handle: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    logoStorageId: v.optional(v.id("_storage")),
    clearLogo: v.optional(v.boolean()),
    syncVitrine: v.optional(v.boolean()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { id, clearLogo, syncVitrine, ...fields } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Marca não encontrada");

    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields)) {
      if (val === undefined) continue;
      if (k === "handle" && typeof val === "string") {
        const clean = val.trim();
        patch.handle = clean ? (clean.startsWith("@") ? clean : `@${clean}`) : "";
      } else {
        patch[k] = typeof val === "string" ? val.trim() : val;
      }
    }
    if (args.logoUrl !== undefined && args.logoStorageId === undefined) {
      patch.logoStorageId = undefined;
    }
    if (clearLogo) {
      patch.logoUrl = "";
      patch.logoStorageId = undefined;
    }

    await ctx.db.patch(id, patch);
    const updated = (await ctx.db.get(id))!;
    const resolvedLogoUrl = await resolveBrandLogoUrl(ctx, updated);

    if (syncVitrine !== false) {
      await syncPrimaryBrandIdentity(ctx, updated, resolvedLogoUrl);
    }

    return {
      ...updated,
      logoUrl: resolvedLogoUrl,
      handle: updated.handle ?? "",
      telegramTemplate: updated.telegramTemplate ?? updated.messageTemplate ?? DEFAULT_TEMPLATE,
    };
  },
});

export const updateTemplate = mutation({
  args: {
    id: v.id("brands"),
    messageTemplate: v.string(),
    telegramTemplate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Marca não encontrada");

    const messageTemplate = args.messageTemplate.trim() || DEFAULT_TEMPLATE;
    const telegramTemplate =
      args.telegramTemplate !== undefined
        ? args.telegramTemplate.trim() || messageTemplate
        : existing.telegramTemplate;

    await ctx.db.patch(args.id, {
      messageTemplate,
      ...(telegramTemplate !== undefined ? { telegramTemplate } : {}),
    });
    return await ctx.db.get(args.id);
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
      telegramTemplate: DEFAULT_TEMPLATE,
      handle: "@promosmonster",
      logoUrl: "",
      active: true,
      createdAt: Date.now(),
    });
  },
});
