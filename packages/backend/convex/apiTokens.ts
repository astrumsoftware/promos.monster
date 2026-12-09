import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const DEFAULT_SCOPES = "ofertas,cupons,disparar,canais";

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateRawToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `pm_live_${hex}`;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("apiTokens").collect();
    return docs
      .filter((d) => d.active !== false)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((d) => ({
        _id: d._id,
        name: d.name,
        prefix: d.prefix,
        tokenPreview: d.prefix,
        scopes: d.scopes ?? DEFAULT_SCOPES,
        lastUsedAt: d.lastUsedAt ?? null,
        createdAt: d.createdAt,
      }));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    scopes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const cleanName = args.name.trim().slice(0, 80) || "Token API";
    const scopes = args.scopes?.trim() || DEFAULT_SCOPES;
    const token = generateRawToken();
    const prefix = `${token.slice(0, 14)}...${token.slice(-4)}`;
    const tokenHash = await sha256Hex(token);
    const createdAt = Date.now();

    const id = await ctx.db.insert("apiTokens", {
      name: cleanName,
      tokenHash,
      prefix,
      scopes,
      active: true,
      createdAt,
    });

    return {
      _id: id,
      name: cleanName,
      token,
      prefix,
      tokenPreview: prefix,
      scopes,
      createdAt,
    };
  },
});

export const revoke = mutation({
  args: { id: v.id("apiTokens") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Token não encontrado.");
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const verifyTokenInternal = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const candidate = args.token.trim();
    if (!candidate) return { valid: false };
    const tokenHash = await sha256Hex(candidate);
    const doc = await ctx.db
      .query("apiTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .first();
    if (!doc || doc.active === false) {
      return { valid: false };
    }
    await ctx.db.patch(doc._id, { lastUsedAt: Date.now() });
    return {
      valid: true,
      name: doc.name,
      scopes: doc.scopes ?? DEFAULT_SCOPES,
    };
  },
});

export const getV1StatusInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const [offers, channels, coupons] = await Promise.all([
      ctx.db.query("offers").collect(),
      ctx.db.query("channels").collect(),
      ctx.db.query("coupons").collect(),
    ]);
    return {
      ok: true,
      service: "promos.monster",
      offers: offers.length,
      channels: channels.length,
      activeChannels: channels.filter((c) => c.active).length,
      coupons: coupons.length,
    };
  },
});

export const listV1ChannelsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const channels = await ctx.db.query("channels").collect();
    return channels.map(({ botToken: _tok, ...rest }) => rest);
  },
});

export const listV1OffersInternal = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("offers")
      .order("desc")
      .take(Math.min(100, args.limit ?? 50));
  },
});

export const listV1CouponsInternal = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("coupons")
      .order("desc")
      .take(Math.min(100, args.limit ?? 50));
  },
});
