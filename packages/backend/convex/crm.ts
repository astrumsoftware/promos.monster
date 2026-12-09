import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

export const listLeads = query({
  args: {
    status: v.optional(v.union(v.literal("active"), v.literal("notified"), v.literal("converted"))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const leads = args.status
      ? await ctx.db
          .query("crmLeads")
          .withIndex("by_status_createdAt", (q) => q.eq("status", args.status!))
          .order("desc")
          .collect()
      : (await ctx.db.query("crmLeads").collect()).sort((a, b) => b.createdAt - a.createdAt);

    const recentOffers = await ctx.db.query("offers").order("desc").take(150);
    const activeOffers = recentOffers.filter((o) => o.status !== "discarded");

    return leads.map((lead) => {
      const term = lead.desiredProduct.trim().toLowerCase();
      const matchedOffers = term
        ? activeOffers
            .filter((o) => {
              const titleMatches = o.title.toLowerCase().includes(term);
              const priceMatches =
                lead.maxPrice <= 0 || (o.price > 0 && o.price <= lead.maxPrice);
              return titleMatches && priceMatches;
            })
            .slice(0, 3)
        : [];

      return {
        ...lead,
        matchedOffers,
      };
    });
  },
});

export const createLead = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    telegramChatId: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    desiredProduct: v.optional(v.string()),
    maxPrice: v.optional(v.number()),
    status: v.optional(v.union(v.literal("active"), v.literal("notified"), v.literal("converted"))),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const name = args.name.trim().slice(0, 120);
    if (!name) throw new Error("Nome obrigatório.");
    const now = Date.now();
    const id = await ctx.db.insert("crmLeads", {
      name,
      phone: (args.phone ?? "").replace(/\D/g, ""),
      telegramChatId: args.telegramChatId?.trim() || undefined,
      tags: (args.tags ?? []).map((t) => t.trim()).filter(Boolean),
      desiredProduct: (args.desiredProduct ?? "").trim().slice(0, 140),
      maxPrice: Math.max(0, Number(args.maxPrice) || 0),
      status: args.status ?? "active",
      notes: (args.notes ?? "").trim().slice(0, 1000),
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get(id);
  },
});

export const updateLead = mutation({
  args: {
    id: v.id("crmLeads"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    telegramChatId: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    desiredProduct: v.optional(v.string()),
    maxPrice: v.optional(v.number()),
    status: v.optional(v.union(v.literal("active"), v.literal("notified"), v.literal("converted"))),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Contato VIP não encontrado.");

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined && args.name.trim()) patch.name = args.name.trim().slice(0, 120);
    if (args.phone !== undefined) patch.phone = args.phone.replace(/\D/g, "");
    if (args.telegramChatId !== undefined) {
      patch.telegramChatId = args.telegramChatId.trim() || undefined;
    }
    if (args.tags !== undefined) {
      patch.tags = args.tags.map((t) => t.trim()).filter(Boolean);
    }
    if (args.desiredProduct !== undefined) {
      patch.desiredProduct = args.desiredProduct.trim().slice(0, 140);
    }
    if (args.maxPrice !== undefined) patch.maxPrice = Math.max(0, Number(args.maxPrice) || 0);
    if (args.status !== undefined) patch.status = args.status;
    if (args.notes !== undefined) patch.notes = args.notes.trim().slice(0, 1000);

    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const removeLead = mutation({
  args: { id: v.id("crmLeads") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const getLeadByIdInternal = internalQuery({
  args: { id: v.id("crmLeads") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const markLeadNotifiedInternal = internalMutation({
  args: { id: v.id("crmLeads") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await ctx.db.patch(args.id, { status: "notified", updatedAt: Date.now() });
  },
});
