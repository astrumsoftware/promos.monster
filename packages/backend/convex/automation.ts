import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { DEFAULT_COUPON_PATTERN, normalizeCouponPattern } from "./lib/couponPattern";
import {
  DEFAULT_SOCIAL_RULES,
  DEFAULT_TELEGRAM_RULES,
  validateSocialRules,
  validateTelegramRules,
} from "./lib/socialRules";
import { DEFAULT_STORY_TEMPLATE, validateStoryTemplate } from "./lib/storyTemplate";
import { DEFAULT_OPERATIONAL_SETTINGS } from "./settings";
import { requireAdmin } from "./users";

export interface AutomationConfig {
  active: boolean;
  intervalMinutes: number;
  collectSources: boolean;
  checkMonitors: boolean;
  telegramAutoApprove: boolean;
  telegramRequireOwnTag: boolean;
  telegramMinDiscountPct: number;
  telegramAutoDispatch: boolean;
  lastCycleAt: number;
}

export const DEFAULT_AUTOMATION: AutomationConfig = {
  active: false,
  intervalMinutes: 5,
  collectSources: true,
  checkMonitors: true,
  telegramAutoApprove: false,
  telegramRequireOwnTag: true,
  telegramMinDiscountPct: 0,
  telegramAutoDispatch: true,
  lastCycleAt: 0,
};

export const getLogs = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("automationLogs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(Math.min(100, args.limit ?? 30));
  },
});

export const getAutomationConfig = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const row = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "automationConfig"))
      .first();
    const raw = (row?.value ?? {}) as Partial<AutomationConfig>;
    return { ...DEFAULT_AUTOMATION, ...raw };
  },
});

export const saveAutomationConfig = mutation({
  args: {
    active: v.optional(v.boolean()),
    intervalMinutes: v.optional(v.number()),
    collectSources: v.optional(v.boolean()),
    checkMonitors: v.optional(v.boolean()),
    telegramAutoApprove: v.optional(v.boolean()),
    telegramRequireOwnTag: v.optional(v.boolean()),
    telegramMinDiscountPct: v.optional(v.number()),
    telegramAutoDispatch: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const row = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "automationConfig"))
      .first();
    const cur = { ...DEFAULT_AUTOMATION, ...((row?.value ?? {}) as Partial<AutomationConfig>) };
    const next: AutomationConfig = {
      active: args.active ?? cur.active,
      intervalMinutes:
        args.intervalMinutes !== undefined
          ? Math.max(1, Math.min(240, Math.round(args.intervalMinutes)))
          : cur.intervalMinutes,
      collectSources: args.collectSources ?? cur.collectSources,
      checkMonitors: args.checkMonitors ?? cur.checkMonitors,
      telegramAutoApprove: args.telegramAutoApprove ?? cur.telegramAutoApprove,
      telegramRequireOwnTag: args.telegramRequireOwnTag ?? cur.telegramRequireOwnTag,
      telegramMinDiscountPct:
        args.telegramMinDiscountPct !== undefined
          ? Math.max(0, Math.min(95, Math.round(args.telegramMinDiscountPct)))
          : cur.telegramMinDiscountPct,
      telegramAutoDispatch: args.telegramAutoDispatch ?? cur.telegramAutoDispatch,
      lastCycleAt: cur.lastCycleAt,
    };
    const now = Date.now();
    if (row) {
      await ctx.db.patch(row._id, { value: next, updatedAt: now });
    } else {
      await ctx.db.insert("settings", {
        key: "automationConfig",
        value: next,
        updatedAt: now,
      });
    }

    // Keep telegramRules in sync when telegram auto-approval settings change
    if (
      args.telegramAutoApprove !== undefined ||
      args.telegramRequireOwnTag !== undefined ||
      args.telegramMinDiscountPct !== undefined ||
      args.telegramAutoDispatch !== undefined
    ) {
      const tgRow = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", "telegramRules"))
        .first();
      const parsedTg = tgRow ? validateTelegramRules(tgRow.value) : null;
      const curTg =
        parsedTg && "rules" in parsedTg ? parsedTg.rules : { ...DEFAULT_TELEGRAM_RULES };
      const nextTg = {
        ...curTg,
        autoApprove: next.telegramAutoApprove,
        requireAffiliateTag: next.telegramRequireOwnTag,
        minDiscountPct: next.telegramMinDiscountPct,
        ...(args.telegramAutoDispatch !== undefined
          ? { autoSend: args.telegramAutoDispatch }
          : {}),
      };
      if (tgRow) {
        await ctx.db.patch(tgRow._id, { value: nextTg, updatedAt: now });
      } else {
        await ctx.db.insert("settings", { key: "telegramRules", value: nextTg, updatedAt: now });
      }
    }

    return next;
  },
});

export const runCycleNow = action({
  args: { force: v.optional(v.boolean()) },
  handler: async (
    ctx,
    args
  ): Promise<{
    ok: boolean;
    collected: number;
    autoApproved: number;
    monitorsChecked: number;
    alertsTriggered: number;
    dispatchesSent: number;
    detail: string;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const settings = await ctx.runQuery(internal.automation.getSettingsInternal, {});
    const force = args.force !== false;

    const collectRes =
      force || settings.automation.collectSources
        ? await ctx.runAction(internal.collector.collectAllActiveInternal, { force })
        : { collected: 0, results: [] };

    const approveRes = settings.automation.telegramAutoApprove
      ? await ctx.runMutation(internal.offers.autoApproveEligibleInternal, {})
      : { approved: 0 };

    await ctx.runMutation(internal.channels.triageAllInternal, {});

    const monitorRes =
      force || settings.automation.checkMonitors
        ? await ctx.runAction(internal.monitorWorker.checkDueMonitorsInternal, {})
        : { checked: 0, alerts: 0 };

    const dispatchRes = await ctx.runAction(internal.dispatcher.runDispatchRoundInternal, {});

    const parts = [
      `Coleta: +${collectRes.collected}`,
      approveRes.approved > 0 ? `Auto-aprovadas: ${approveRes.approved}` : null,
      monitorRes.checked > 0
        ? `Monitores: ${monitorRes.checked} (${monitorRes.alerts} alertas)`
        : null,
      `Envios: ${dispatchRes.sent}`,
    ].filter(Boolean);
    const detail = parts.join(" | ") || "Ciclo concluído.";

    await ctx.runMutation(internal.automation.recordLogInternal, {
      offersCollected: collectRes.collected,
      monitorsChecked: monitorRes.checked,
      alertsTriggered: monitorRes.alerts,
      dispatchesSent: dispatchRes.sent,
      detail,
    });

    return {
      ok: true,
      collected: collectRes.collected,
      autoApproved: approveRes.approved,
      monitorsChecked: monitorRes.checked,
      alertsTriggered: monitorRes.alerts,
      dispatchesSent: dispatchRes.sent,
      detail,
    };
  },
});

export const recordLogInternal = internalMutation({
  args: {
    offersCollected: v.number(),
    monitorsChecked: v.number(),
    alertsTriggered: v.number(),
    dispatchesSent: v.number(),
    detail: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("automationLogs", {
      ...args,
      createdAt: now,
    });
    const row = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "automationConfig"))
      .first();
    const cur = { ...DEFAULT_AUTOMATION, ...((row?.value ?? {}) as Partial<AutomationConfig>) };
    const next = { ...cur, lastCycleAt: now };
    if (row) {
      await ctx.db.patch(row._id, { value: next, updatedAt: now });
    } else {
      await ctx.db.insert("settings", { key: "automationConfig", value: next, updatedAt: now });
    }
  },
});

export const getSettingsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const storyParsed = map.has("storyTemplate")
      ? validateStoryTemplate(map.get("storyTemplate"))
      : null;
    const storyTemplate =
      storyParsed && "template" in storyParsed ? storyParsed.template : DEFAULT_STORY_TEMPLATE;
    const socialParsed = map.has("socialRules") ? validateSocialRules(map.get("socialRules")) : null;
    const socialRules =
      socialParsed && "rules" in socialParsed ? socialParsed.rules : DEFAULT_SOCIAL_RULES;
    const tgParsed = map.has("telegramRules")
      ? validateTelegramRules(map.get("telegramRules"))
      : null;
    const telegramRules =
      tgParsed && "rules" in tgParsed ? tgParsed.rules : DEFAULT_TELEGRAM_RULES;
    const couponPattern = map.has("couponPattern")
      ? normalizeCouponPattern(map.get("couponPattern"))
      : DEFAULT_COUPON_PATTERN;

    const autoRaw = (map.get("automationConfig") ?? {}) as Partial<AutomationConfig>;
    const shortRaw = (map.get("customShortLinkConfig") ?? {}) as {
      enabled?: boolean;
      baseUrl?: string;
      stores?: string[];
    };

    return {
      operational: {
        testMode: Boolean(map.get("testMode") ?? DEFAULT_OPERATIONAL_SETTINGS.testMode),
        dailyLimit: Number(map.get("dailyLimit") ?? DEFAULT_OPERATIONAL_SETTINGS.dailyLimit),
        intervalSeconds: Number(
          map.get("intervalSeconds") ?? DEFAULT_OPERATIONAL_SETTINGS.intervalSeconds
        ),
        dedupWindowHours: Number(
          map.get("dedupWindowHours") ?? DEFAULT_OPERATIONAL_SETTINGS.dedupWindowHours
        ),
        expireOffersHours: Number(
          map.get("expireOffersHours") ?? DEFAULT_OPERATIONAL_SETTINGS.expireOffersHours
        ),
        scheduleStart: String(
          map.get("scheduleStart") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleStart
        ),
        scheduleEnd: String(map.get("scheduleEnd") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleEnd),
        brandHandle: String(map.get("brandHandle") ?? DEFAULT_OPERATIONAL_SETTINGS.brandHandle),
      },
      awinApiToken: String(map.get("awinApiToken") ?? process.env.AWIN_API_TOKEN ?? "").trim(),
      shopeeCreds:
        map.get("shopeeAppId") && map.get("shopeeSecret")
          ? { appId: String(map.get("shopeeAppId")), secret: String(map.get("shopeeSecret")) }
          : null,
      storyTemplate,
      socialRules,
      telegramRules,
      couponPattern,
      automation: { ...DEFAULT_AUTOMATION, ...autoRaw },
      customShortLink: {
        enabled: Boolean(shortRaw.enabled && shortRaw.baseUrl),
        baseUrl: String(shortRaw.baseUrl ?? ""),
        stores: Array.isArray(shortRaw.stores) ? shortRaw.stores : ["shopee", "aliexpress"],
      },
    };
  },
});

export const listBrandsInternal = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("brands").collect(),
});

export const getBrandInternal = internalQuery({
  args: { id: v.id("brands") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});
