import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";
import { v } from "convex/values";
import type { DataModel } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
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

    return {
      userId: authUser._id,
      email: authUser.email,
      name: authUser.name,
      role: profile?.role ?? "user",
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
