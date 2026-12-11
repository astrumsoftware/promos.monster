import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";
import { v } from "convex/values";
import type { DataModel } from "./_generated/dataModel";
import { internalQuery, mutation, query } from "./_generated/server";
import { authComponent } from "./auth";

type AnyCtx = GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;

export async function requireAuthIdentity(ctx: AnyCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) {
    throw new Error("UNAUTHENTICATED");
  }
  return user;
}

export async function requireUserProfile(ctx: AnyCtx) {
  const authUser = await requireAuthIdentity(ctx);
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", authUser._id))
    .first();
  if (!profile) {
    throw new Error("PROFILE_NOT_FOUND");
  }
  return { authUser, profile };
}

export async function requireAdmin(ctx: AnyCtx) {
  const { authUser, profile } = await requireUserProfile(ctx);
  if (profile.role !== "admin") {
    throw new Error("FORBIDDEN");
  }
  return { authUser, profile };
}

/**
 * Ensures the authenticated user has a `userProfiles` and `subscribers` record.
 * The first user ever created (or matching ADMIN_EMAIL) receives the "admin" role.
 */
export const ensureProfile = mutation({
  args: {},
  handler: async (ctx) => {
    const authUser = await requireAuthIdentity(ctx);
    const existing = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", authUser._id))
      .first();

    if (existing) {
      return existing;
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const anyProfile = await ctx.db.query("userProfiles").first();
    const isAdmin =
      !anyProfile || (Boolean(adminEmail) && authUser.email.toLowerCase() === adminEmail);

    const now = Date.now();
    const profileId = await ctx.db.insert("userProfiles", {
      userId: authUser._id,
      email: authUser.email,
      name: authUser.name || authUser.email.split("@")[0] || "Usuário",
      role: isAdmin ? "admin" : "user",
      notifyBrowser: false,
      notifyEmail: false,
      createdAt: now,
    });

    const existingSub = await ctx.db
      .query("subscribers")
      .withIndex("by_userId", (q) => q.eq("userId", authUser._id))
      .first();

    if (!existingSub) {
      await ctx.db.insert("subscribers", {
        kind: "web",
        userId: authUser._id,
        name: authUser.name || authUser.email.split("@")[0] || "Usuário",
        email: authUser.email,
        tags: ["web"],
        notes: "",
        notifyBrowser: false,
        notifyEmail: false,
        notifyTelegram: false,
        createdAt: now,
      });
    }

    return await ctx.db.get(profileId);
  },
});

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await authComponent.safeGetAuthUser(ctx);
    if (!authUser) return null;

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", authUser._id))
      .first();

    const vitrineRow = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "vitrineName"))
      .first();

    return {
      userId: authUser._id,
      email: authUser.email,
      name: profile?.name ?? authUser.name,
      role: profile?.role ?? "user",
      vitrineName: String(vitrineRow?.value ?? "Rastreia Promo"),
      profile,
    };
  },
});

export const updateNotificationPrefs = mutation({
  args: {
    notifyBrowser: v.boolean(),
    notifyEmail: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { profile } = await requireUserProfile(ctx);
    await ctx.db.patch(profile._id, {
      notifyBrowser: args.notifyBrowser,
      notifyEmail: args.notifyEmail,
    });

    const sub = await ctx.db
      .query("subscribers")
      .withIndex("by_userId", (q) => q.eq("userId", profile.userId))
      .first();

    if (sub) {
      await ctx.db.patch(sub._id, {
        notifyBrowser: args.notifyBrowser,
        notifyEmail: args.notifyEmail,
      });
    }
    return { ok: true };
  },
});

export const updateProfile = mutation({
  args: {
    name: v.optional(v.string()),
    vitrineName: v.optional(v.string()),
    telegramUsername: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { profile } = await requireUserProfile(ctx);
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined && args.name.trim()) {
      patch.name = args.name.trim().slice(0, 120);
    }
    if (args.telegramUsername !== undefined) {
      patch.telegramUsername = args.telegramUsername.trim().replace(/^@/, "").slice(0, 60);
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(profile._id, patch);
      const sub = await ctx.db
        .query("subscribers")
        .withIndex("by_userId", (q) => q.eq("userId", profile.userId))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, {
          ...(patch.name ? { name: patch.name as string } : {}),
          ...(patch.telegramUsername !== undefined
            ? { telegramUsername: patch.telegramUsername as string }
            : {}),
        });
      }
    }

    if (args.vitrineName !== undefined && profile.role === "admin") {
      const cleanVitrine = args.vitrineName.trim().slice(0, 120) || "Rastreia Promo";
      const existing = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", "vitrineName"))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, { value: cleanVitrine, updatedAt: Date.now() });
      } else {
        await ctx.db.insert("settings", {
          key: "vitrineName",
          value: cleanVitrine,
          updatedAt: Date.now(),
        });
      }
    }

    return await ctx.db.get(profile._id);
  },
});

export const clearOffersAndQueue = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    let deletedOffers = 0;
    let deletedQueue = 0;
    let deletedDispatches = 0;
    let deletedLogs = 0;

    for (const q of await ctx.db.query("channelQueue").collect()) {
      await ctx.db.delete(q._id);
      deletedQueue++;
    }
    for (const d of await ctx.db.query("dispatches").collect()) {
      await ctx.db.delete(d._id);
      deletedDispatches++;
    }
    for (const s of await ctx.db.query("shortLinks").collect()) {
      await ctx.db.delete(s._id);
    }
    for (const p of await ctx.db.query("priceHistory").collect()) {
      await ctx.db.delete(p._id);
    }
    for (const o of await ctx.db.query("offers").collect()) {
      await ctx.db.delete(o._id);
      deletedOffers++;
    }
    for (const l of await ctx.db.query("automationLogs").collect()) {
      await ctx.db.delete(l._id);
      deletedLogs++;
    }

    return { ok: true, deletedOffers, deletedQueue, deletedDispatches, deletedLogs };
  },
});

export const resetWorkspace = mutation({
  args: { confirm: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (args.confirm !== "RESET") {
      throw new Error('Confirme digitando "RESET".');
    }
    for (const table of [
      "channelQueue",
      "dispatches",
      "shortLinks",
      "priceHistory",
      "offers",
      "automationLogs",
      "coupons",
      "crmLeads",
    ] as const) {
      for (const row of await ctx.db.query(table).collect()) {
        await ctx.db.delete(row._id);
      }
    }
    return { ok: true };
  },
});

export const getAdminTelegramIdentitiesInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const profiles = await ctx.db.query("userProfiles").collect();
    return profiles
      .filter((p) => p.role === "admin")
      .map((p) => ({
        telegramChatId: p.telegramChatId,
        telegramUsername: p.telegramUsername,
      }));
  },
});
