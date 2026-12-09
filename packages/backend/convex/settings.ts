import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { DEFAULT_SOCIAL_RULES, validateSocialRules } from "./lib/socialRules";
import { DEFAULT_STORY_TEMPLATE, validateStoryTemplate } from "./lib/storyTemplate";
import { requireAdmin } from "./users";

export interface OperationalSettings {
  testMode: boolean;
  dailyLimit: number;
  intervalSeconds: number;
  dedupWindowHours: number;
  expireOffersHours: number;
  scheduleStart: string;
  scheduleEnd: string;
  vitrineName: string;
  vitrineSubtitle: string;
  brandHandle: string;
  logoUrl: string;
}

export const DEFAULT_OPERATIONAL_SETTINGS: OperationalSettings = {
  testMode: false,
  dailyLimit: 80,
  intervalSeconds: 45,
  dedupWindowHours: 24,
  expireOffersHours: 24,
  scheduleStart: "08:00",
  scheduleEnd: "23:00",
  vitrineName: "Promos Monster",
  vitrineSubtitle: "Achados verificados do dia com cupom e link direto.",
  brandHandle: "@promosmonster",
  logoUrl: "",
};

const PUBLIC_VITRINE_KEYS = ["vitrineName", "vitrineSubtitle", "brandHandle", "logoUrl"] as const;

export const getPublicVitrineConfig = query({
  args: {},
  handler: async (ctx) => {
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    return {
      vitrineName: String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName),
      vitrineSubtitle: String(map.get("vitrineSubtitle") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineSubtitle),
      brandHandle: String(map.get("brandHandle") ?? DEFAULT_OPERATIONAL_SETTINGS.brandHandle),
      logoUrl: String(map.get("logoUrl") ?? DEFAULT_OPERATIONAL_SETTINGS.logoUrl),
    };
  },
});

export const getBioConfig = query({
  args: {},
  handler: async (ctx) => {
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const parsedStory = map.has("storyTemplate") ? validateStoryTemplate(map.get("storyTemplate")) : null;
    const story = parsedStory && "template" in parsedStory ? parsedStory.template : DEFAULT_STORY_TEMPLATE;
    const brandName = String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName);
    const handle = story.handle || String(map.get("brandHandle") ?? DEFAULT_OPERATIONAL_SETTINGS.brandHandle);
    return {
      brandName,
      handle,
      color: story.color,
      logo: story.logo || String(map.get("logoUrl") ?? ""),
    };
  },
});

export const getSocialAndStoryConfig = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const parsedSocial = map.has("socialRules") ? validateSocialRules(map.get("socialRules")) : null;
    const socialRules = parsedSocial && "rules" in parsedSocial ? parsedSocial.rules : DEFAULT_SOCIAL_RULES;
    const parsedStory = map.has("storyTemplate") ? validateStoryTemplate(map.get("storyTemplate")) : null;
    const storyTemplate =
      parsedStory && "template" in parsedStory ? parsedStory.template : DEFAULT_STORY_TEMPLATE;
    const shortRaw = (map.get("customShortLinkConfig") ?? {}) as {
      enabled?: boolean;
      baseUrl?: string;
      stores?: string[];
    };
    return {
      socialRules,
      storyTemplate,
      customShortLink: {
        enabled: Boolean(shortRaw.enabled),
        baseUrl: String(shortRaw.baseUrl ?? ""),
        stores: Array.isArray(shortRaw.stores) ? shortRaw.stores : ["shopee", "aliexpress"],
      },
    };
  },
});

export const getOperational = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    return {
      testMode: Boolean(map.get("testMode") ?? DEFAULT_OPERATIONAL_SETTINGS.testMode),
      dailyLimit: Number(map.get("dailyLimit") ?? DEFAULT_OPERATIONAL_SETTINGS.dailyLimit),
      intervalSeconds: Number(map.get("intervalSeconds") ?? DEFAULT_OPERATIONAL_SETTINGS.intervalSeconds),
      dedupWindowHours: Number(map.get("dedupWindowHours") ?? DEFAULT_OPERATIONAL_SETTINGS.dedupWindowHours),
      expireOffersHours: Number(map.get("expireOffersHours") ?? DEFAULT_OPERATIONAL_SETTINGS.expireOffersHours),
      scheduleStart: String(map.get("scheduleStart") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleStart),
      scheduleEnd: String(map.get("scheduleEnd") ?? DEFAULT_OPERATIONAL_SETTINGS.scheduleEnd),
      vitrineName: String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName),
      vitrineSubtitle: String(map.get("vitrineSubtitle") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineSubtitle),
      brandHandle: String(map.get("brandHandle") ?? DEFAULT_OPERATIONAL_SETTINGS.brandHandle),
      logoUrl: String(map.get("logoUrl") ?? DEFAULT_OPERATIONAL_SETTINGS.logoUrl),
      hasAwinToken: Boolean(map.get("awinApiToken")),
      hasShopeeApi: Boolean(map.get("shopeeAppId") && map.get("shopeeSecret")),
    };
  },
});

export const setSetting = mutation({
  args: {
    key: v.string(),
    value: v.any(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const allowed = new Set<string>([
      ...Object.keys(DEFAULT_OPERATIONAL_SETTINGS),
      ...PUBLIC_VITRINE_KEYS,
      "awinApiToken",
      "shopeeAppId",
      "shopeeSecret",
      "storyTemplate",
      "socialRules",
      "customShortLinkConfig",
      "automationConfig",
    ]);
    if (!allowed.has(args.key)) {
      throw new Error(`Chave de configuração não permitida: ${args.key}`);
    }
    const existing = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { value: args.value, updatedAt: now });
    } else {
      await ctx.db.insert("settings", { key: args.key, value: args.value, updatedAt: now });
    }
    return { ok: true };
  },
});
