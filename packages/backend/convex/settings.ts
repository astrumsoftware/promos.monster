import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { applyRulesToProviderChannels } from "./channels";
import {
  DEFAULT_COUPON_PATTERN,
  normalizeCouponPattern,
  resolveCouponStoreLinks,
} from "./lib/couponPattern";
import {
  DEFAULT_SOCIAL_RULES,
  DEFAULT_TELEGRAM_RULES,
  validateSocialRules,
  validateTelegramRules,
} from "./lib/socialRules";
import { DEFAULT_STORY_TEMPLATE, validateStoryTemplate } from "./lib/storyTemplate";
import { parseAdminIdentifiers } from "./lib/telegramAdmin";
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
  vitrineName: "Rastreia Promo",
  vitrineSubtitle: "Achados verificados do dia com cupom e link direto.",
  brandHandle: "@rastreiapromo",
  logoUrl: "",
};

const PUBLIC_VITRINE_KEYS = ["vitrineName", "vitrineSubtitle", "brandHandle", "logoUrl"] as const;

async function upsertSettingKey(ctx: MutationCtx, key: string, value: unknown) {
  const existing = await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", key))
    .first();
  const now = Date.now();
  if (existing) {
    await ctx.db.patch(existing._id, { value, updatedAt: now });
  } else {
    await ctx.db.insert("settings", { key, value, updatedAt: now });
  }
}

export const getPublicVitrineConfig = query({
  args: {},
  handler: async (ctx) => {
    const [docs, brands] = await Promise.all([
      ctx.db.query("settings").collect(),
      ctx.db.query("brands").collect(),
    ]);
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const primaryBrand = brands.find((b) => b.active) ?? brands[0];
    const storageLogo = primaryBrand?.logoStorageId
      ? await ctx.storage.getUrl(primaryBrand.logoStorageId)
      : null;
    const brandLogo = storageLogo || primaryBrand?.logoUrl || "";

    return {
      vitrineName: String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName),
      vitrineSubtitle: String(
        map.get("vitrineSubtitle") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineSubtitle
      ),
      brandHandle: String(
        map.get("brandHandle") ||
          primaryBrand?.handle ||
          DEFAULT_OPERATIONAL_SETTINGS.brandHandle
      ),
      logoUrl: String(map.get("logoUrl") || brandLogo || DEFAULT_OPERATIONAL_SETTINGS.logoUrl),
    };
  },
});

export const getBioConfig = query({
  args: {},
  handler: async (ctx) => {
    const [docs, brands] = await Promise.all([
      ctx.db.query("settings").collect(),
      ctx.db.query("brands").collect(),
    ]);
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const primaryBrand = brands.find((b) => b.active) ?? brands[0];
    const storageLogo = primaryBrand?.logoStorageId
      ? await ctx.storage.getUrl(primaryBrand.logoStorageId)
      : null;
    const parsedStory = map.has("storyTemplate")
      ? validateStoryTemplate(map.get("storyTemplate"))
      : null;
    const story =
      parsedStory && "template" in parsedStory ? parsedStory.template : DEFAULT_STORY_TEMPLATE;
    const brandName = String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName);
    const handle =
      story.handle ||
      String(
        map.get("brandHandle") ||
          primaryBrand?.handle ||
          DEFAULT_OPERATIONAL_SETTINGS.brandHandle
      );
    return {
      brandName,
      handle,
      color: story.color,
      logo: story.logo || String(map.get("logoUrl") || storageLogo || primaryBrand?.logoUrl || ""),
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
    const socialRules =
      parsedSocial && "rules" in parsedSocial ? parsedSocial.rules : DEFAULT_SOCIAL_RULES;
    const parsedTelegram = map.has("telegramRules")
      ? validateTelegramRules(map.get("telegramRules"))
      : null;
    const telegramRules =
      parsedTelegram && "rules" in parsedTelegram ? parsedTelegram.rules : DEFAULT_TELEGRAM_RULES;
    const parsedStory = map.has("storyTemplate")
      ? validateStoryTemplate(map.get("storyTemplate"))
      : null;
    const storyTemplate =
      parsedStory && "template" in parsedStory ? parsedStory.template : DEFAULT_STORY_TEMPLATE;
    const couponPattern = map.has("couponPattern")
      ? normalizeCouponPattern(map.get("couponPattern"))
      : DEFAULT_COUPON_PATTERN;
    const shortRaw = (map.get("customShortLinkConfig") ?? {}) as {
      enabled?: boolean;
      baseUrl?: string;
      stores?: string[];
    };
    return {
      socialRules,
      telegramRules,
      storyTemplate,
      couponPattern,
      customShortLink: {
        enabled: Boolean(shortRaw.enabled),
        baseUrl: String(shortRaw.baseUrl ?? ""),
        stores: Array.isArray(shortRaw.stores) ? shortRaw.stores : ["shopee", "aliexpress"],
      },
    };
  },
});

export const getChannelRules = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [docs, channels] = await Promise.all([
      ctx.db.query("settings").collect(),
      ctx.db.query("channels").collect(),
    ]);
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const parsedSocial = map.has("socialRules") ? validateSocialRules(map.get("socialRules")) : null;
    const socialRules =
      parsedSocial && "rules" in parsedSocial ? parsedSocial.rules : DEFAULT_SOCIAL_RULES;
    const parsedTelegram = map.has("telegramRules")
      ? validateTelegramRules(map.get("telegramRules"))
      : null;
    const telegramRules =
      parsedTelegram && "rules" in parsedTelegram ? parsedTelegram.rules : DEFAULT_TELEGRAM_RULES;

    return {
      socialRules,
      telegramRules,
      socialChannelsCount: channels.filter((c) => c.provider === "buffer").length,
      telegramChannelsCount: channels.filter((c) => c.provider === "telegram").length,
    };
  },
});

export const saveSocialRules = mutation({
  args: {
    rules: v.any(),
    applyToChannels: v.optional(v.boolean()),
    syncMode: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const parsed = validateSocialRules(args.rules);
    if ("error" in parsed) throw new Error(parsed.error);
    await upsertSettingKey(ctx, "socialRules", parsed.rules);

    let appliedCount = 0;
    if (args.applyToChannels !== false) {
      appliedCount = await applyRulesToProviderChannels(
        ctx,
        "buffer",
        {
          niches: parsed.rules.niches,
          stores: parsed.rules.stores,
          minDiscount: parsed.rules.minDiscount,
          minPrice: parsed.rules.minPrice,
          maxPrice: parsed.rules.maxPrice,
          intervalMinutes: parsed.rules.intervalMinutes,
          autoSend: parsed.rules.autoSend,
        },
        Boolean(args.syncMode)
      );
    }

    return { ok: true, rules: parsed.rules, appliedCount };
  },
});

export const saveTelegramRules = mutation({
  args: {
    rules: v.any(),
    applyToChannels: v.optional(v.boolean()),
    syncMode: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const parsed = validateTelegramRules(args.rules);
    if ("error" in parsed) throw new Error(parsed.error);
    await upsertSettingKey(ctx, "telegramRules", parsed.rules);

    const autoRow = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "automationConfig"))
      .first();
    const curAuto = (autoRow?.value ?? {}) as Record<string, unknown>;
    await upsertSettingKey(ctx, "automationConfig", {
      active: Boolean(curAuto.active),
      intervalMinutes: Number(curAuto.intervalMinutes ?? 5) || 5,
      collectSources: curAuto.collectSources !== false,
      checkMonitors: curAuto.checkMonitors !== false,
      lastCycleAt: Number(curAuto.lastCycleAt ?? 0) || 0,
      ...curAuto,
      telegramAutoApprove: parsed.rules.autoApprove,
      telegramRequireOwnTag: parsed.rules.requireAffiliateTag,
      telegramMinDiscountPct: parsed.rules.minDiscountPct,
      telegramAutoDispatch: parsed.rules.autoSend,
    });

    let appliedCount = 0;
    if (args.applyToChannels !== false) {
      appliedCount = await applyRulesToProviderChannels(
        ctx,
        "telegram",
        {
          niches: parsed.rules.niches,
          stores: parsed.rules.stores,
          minDiscount: parsed.rules.minDiscountPct,
          minPrice: parsed.rules.minPrice,
          maxPrice: parsed.rules.maxPrice,
          intervalMinutes: parsed.rules.intervalMinutes,
          autoSend: parsed.rules.autoSend,
        },
        Boolean(args.syncMode)
      );
    }

    return { ok: true, rules: parsed.rules, appliedCount };
  },
});

export const getShopeeStatus = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [appIdRow, secretRow] = await Promise.all([
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "shopeeAppId")).first(),
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "shopeeSecret")).first(),
    ]);
    const appId = String(appIdRow?.value ?? "");
    const hasSecret = Boolean(String(secretRow?.value ?? ""));
    return {
      configured: Boolean(appId && hasSecret),
      appId,
    };
  },
});

export const setShopeeCredsInternal = internalMutation({
  args: {
    appId: v.string(),
    secret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cleanId = args.appId.trim();
    const cleanSecret = args.secret?.trim();
    if (!cleanId) {
      await upsertSettingKey(ctx, "shopeeAppId", "");
      await upsertSettingKey(ctx, "shopeeSecret", "");
      return { configured: false, appId: "", secret: "" };
    }
    await upsertSettingKey(ctx, "shopeeAppId", cleanId);
    if (cleanSecret) {
      await upsertSettingKey(ctx, "shopeeSecret", cleanSecret);
    }
    const secretRow = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "shopeeSecret"))
      .first();
    const finalSecret = String(secretRow?.value ?? "");
    return {
      configured: Boolean(cleanId && finalSecret),
      appId: cleanId,
      secret: finalSecret,
    };
  },
});

export const getTelegramBotConfigInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));

    const panelToken = String(map.get("telegramBotToken") ?? "").trim();
    const envToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const token = panelToken || envToken;
    const tokenSource: "panel" | "env" | "none" = panelToken
      ? "panel"
      : envToken
        ? "env"
        : "none";

    const panelSecret = String(map.get("telegramWebhookSecret") ?? "").trim();
    const envSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
    const webhookSecret = panelSecret || envSecret;
    const secretSource: "panel" | "env" | "none" = panelSecret
      ? "panel"
      : envSecret
        ? "env"
        : "none";

    const rawPanelAdmins = map.get("telegramBotAdminIds");
    const panelAdminIds = parseAdminIdentifiers(
      Array.isArray(rawPanelAdmins)
        ? rawPanelAdmins.map(String)
        : typeof rawPanelAdmins === "string"
          ? rawPanelAdmins
          : undefined
    );
    const envAdminIds = parseAdminIdentifiers(process.env.TELEGRAM_BOT_ADMIN_IDS);
    const adminIds = parseAdminIdentifiers([...panelAdminIds, ...envAdminIds]);

    return {
      token,
      webhookSecret,
      tokenSource,
      secretSource,
      botUsername: String(map.get("telegramBotUsername") ?? ""),
      botName: String(map.get("telegramBotName") ?? ""),
      webhookUrl: String(map.get("telegramWebhookUrl") ?? ""),
      commandsSyncedAt: Number(map.get("telegramCommandsSyncedAt") ?? 0) || 0,
      adminIds,
      panelAdminIds,
      hasEnvAdminIds: envAdminIds.length > 0,
    };
  },
});

export const getTelegramBotStatus = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("settings").collect();
    const map = new Map(docs.map((d) => [d.key, d.value]));

    const panelToken = String(map.get("telegramBotToken") ?? "").trim();
    const envToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const tokenSource: "panel" | "env" | "none" = panelToken
      ? "panel"
      : envToken
        ? "env"
        : "none";

    const panelSecret = String(map.get("telegramWebhookSecret") ?? "").trim();
    const envSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
    const secretSource: "panel" | "env" | "none" = panelSecret
      ? "panel"
      : envSecret
        ? "env"
        : "none";

    const rawPanelAdmins = map.get("telegramBotAdminIds");
    const panelAdminIds = parseAdminIdentifiers(
      Array.isArray(rawPanelAdmins)
        ? rawPanelAdmins.map(String)
        : typeof rawPanelAdmins === "string"
          ? rawPanelAdmins
          : undefined
    );
    const envAdminIds = parseAdminIdentifiers(process.env.TELEGRAM_BOT_ADMIN_IDS);

    const defaultWebhookUrl = process.env.CONVEX_SITE_URL
      ? `${process.env.CONVEX_SITE_URL.replace(/\/$/, "")}/telegram/webhook`
      : "";

    return {
      configured: Boolean(panelToken || envToken),
      hasPanelToken: Boolean(panelToken),
      hasEnvToken: Boolean(envToken),
      tokenSource,
      hasWebhookSecret: Boolean(panelSecret || envSecret),
      secretSource,
      botUsername: String(map.get("telegramBotUsername") ?? ""),
      botName: String(map.get("telegramBotName") ?? ""),
      webhookUrl: String(map.get("telegramWebhookUrl") ?? ""),
      defaultWebhookUrl,
      commandsSyncedAt: Number(map.get("telegramCommandsSyncedAt") ?? 0) || 0,
      adminIds: panelAdminIds,
      hasEnvAdminIds: envAdminIds.length > 0,
      hasFirecrawlKey: Boolean((process.env.FIRECRAWL_API_KEY || "").trim()),
    };
  },
});

export const setTelegramBotConfigInternal = internalMutation({
  args: {
    token: v.optional(v.string()),
    webhookSecret: v.optional(v.string()),
    botUsername: v.optional(v.string()),
    botName: v.optional(v.string()),
    webhookUrl: v.optional(v.string()),
    commandsSyncedAt: v.optional(v.number()),
    adminIds: v.optional(v.array(v.string())),
    clearPanelConfig: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (args.clearPanelConfig) {
      await Promise.all([
        upsertSettingKey(ctx, "telegramBotToken", ""),
        upsertSettingKey(ctx, "telegramWebhookSecret", ""),
        upsertSettingKey(ctx, "telegramBotUsername", ""),
        upsertSettingKey(ctx, "telegramBotName", ""),
        upsertSettingKey(ctx, "telegramWebhookUrl", ""),
        upsertSettingKey(ctx, "telegramCommandsSyncedAt", 0),
        upsertSettingKey(ctx, "telegramBotAdminIds", []),
      ]);
      return { ok: true };
    }

    if (args.token !== undefined) {
      await upsertSettingKey(ctx, "telegramBotToken", args.token.trim());
    }
    if (args.webhookSecret !== undefined) {
      await upsertSettingKey(ctx, "telegramWebhookSecret", args.webhookSecret.trim());
    }
    if (args.botUsername !== undefined) {
      await upsertSettingKey(ctx, "telegramBotUsername", args.botUsername.trim());
    }
    if (args.botName !== undefined) {
      await upsertSettingKey(ctx, "telegramBotName", args.botName.trim());
    }
    if (args.webhookUrl !== undefined) {
      await upsertSettingKey(ctx, "telegramWebhookUrl", args.webhookUrl.trim());
    }
    if (args.commandsSyncedAt !== undefined) {
      await upsertSettingKey(ctx, "telegramCommandsSyncedAt", args.commandsSyncedAt);
    }
    if (args.adminIds !== undefined) {
      await upsertSettingKey(ctx, "telegramBotAdminIds", parseAdminIdentifiers(args.adminIds));
    }
    return { ok: true };
  },
});

export const getTelegramAdminStateInternal = internalQuery({
  args: { key: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    return row?.value ?? null;
  },
});

export const setTelegramAdminStateInternal = internalMutation({
  args: { key: v.string(), value: v.any() },
  handler: async (ctx, args) => {
    if (!args.key.startsWith("tgAdmin")) {
      throw new Error("Invalid Telegram admin state key");
    }
    await upsertSettingKey(ctx, args.key, args.value);
    return { ok: true };
  },
});

export const setLastSalesSyncInternal = internalMutation({
  args: { timestamp: v.number() },
  handler: async (ctx, args) => {
    await upsertSettingKey(ctx, "lastSalesSyncAt", args.timestamp);
  },
});

export const getCouponConfig = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [row, brands] = await Promise.all([
      ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "couponPattern")).first(),
      ctx.db.query("brands").collect(),
    ]);
    const pattern = row ? normalizeCouponPattern(row.value) : DEFAULT_COUPON_PATTERN;
    const primaryBrand = brands.find((b) => b.active) ?? brands[0];
    const resolvedLinks = resolveCouponStoreLinks(
      pattern,
      primaryBrand
        ? {
            amazonTag: primaryBrand.amazonTag,
            shopeeId: primaryBrand.shopeeId,
            mercadolivreTag: primaryBrand.mercadolivreTag,
            aliexpressId: primaryBrand.aliexpressId,
            awinId: primaryBrand.awinId,
          }
        : null
    );
    return { pattern, resolvedLinks };
  },
});

export const saveCouponPattern = mutation({
  args: { pattern: v.any() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const normalized = normalizeCouponPattern(args.pattern);
    await upsertSettingKey(ctx, "couponPattern", normalized);
    const brands = await ctx.db.query("brands").collect();
    const primaryBrand = brands.find((b) => b.active) ?? brands[0];
    const resolvedLinks = resolveCouponStoreLinks(
      normalized,
      primaryBrand
        ? {
            amazonTag: primaryBrand.amazonTag,
            shopeeId: primaryBrand.shopeeId,
            mercadolivreTag: primaryBrand.mercadolivreTag,
            aliexpressId: primaryBrand.aliexpressId,
            awinId: primaryBrand.awinId,
          }
        : null
    );
    return { ok: true, pattern: normalized, resolvedLinks };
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
      vitrineName: String(map.get("vitrineName") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineName),
      vitrineSubtitle: String(
        map.get("vitrineSubtitle") ?? DEFAULT_OPERATIONAL_SETTINGS.vitrineSubtitle
      ),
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
      "telegramRules",
      "couponPattern",
      "customShortLinkConfig",
      "automationConfig",
      "lastSalesSyncAt",
    ]);
    if (!allowed.has(args.key)) {
      throw new Error(`Chave de configuração não permitida: ${args.key}`);
    }

    let valueToStore = args.value;
    if (args.key === "socialRules") {
      const parsed = validateSocialRules(args.value);
      if ("error" in parsed) throw new Error(parsed.error);
      valueToStore = parsed.rules;
    } else if (args.key === "telegramRules") {
      const parsed = validateTelegramRules(args.value);
      if ("error" in parsed) throw new Error(parsed.error);
      valueToStore = parsed.rules;
    } else if (args.key === "couponPattern") {
      valueToStore = normalizeCouponPattern(args.value);
    }

    await upsertSettingKey(ctx, args.key, valueToStore);
    return { ok: true };
  },
});
