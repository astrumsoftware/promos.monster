import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { DEFAULT_STORY_TEMPLATE, validateStoryTemplate } from "./lib/storyTemplate";
import { DEFAULT_OPERATIONAL_SETTINGS } from "./settings";
import { requireAdmin } from "./users";

export interface AutomationConfig {
  active: boolean;
  intervalMinutes: number;
  collectSources: boolean;
  checkMonitors: boolean;
  lastCycleAt: number;
}

const DEFAULT_AUTOMATION: AutomationConfig = {
  active: false,
  intervalMinutes: 5,
  collectSources: true,
  checkMonitors: true,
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
      lastCycleAt: cur.lastCycleAt,
    };
    if (row) {
      await ctx.db.patch(row._id, { value: next, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("settings", {
        key: "automationConfig",
        value: next,
        updatedAt: Date.now(),
      });
    }
    return next;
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
    const storyParsed = map.has("storyTemplate") ? validateStoryTemplate(map.get("storyTemplate")) : null;
    const storyTemplate =
      storyParsed && "template" in storyParsed ? storyParsed.template : DEFAULT_STORY_TEMPLATE;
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
        scheduleStart: String(map.get("scheduleStart") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleStart),
        scheduleEnd: String(map.get("scheduleEnd") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleEnd),
      },
      awinApiToken: String(map.get("awinApiToken") ?? process.env.AWIN_API_TOKEN ?? "").trim(),
      shopeeCreds:
        map.get("shopeeAppId") && map.get("shopeeSecret")
          ? { appId: String(map.get("shopeeAppId")), secret: String(map.get("shopeeSecret")) }
          : null,
      storyTemplate,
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
