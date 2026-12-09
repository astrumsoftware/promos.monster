import {
  cleanSubId,
  isValidAmazonTag,
  mlLabelFromLink,
  normalizePublicUrl,
  subIdFromDestination,
} from "@promos.monster/core";
import { v } from "convex/values";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./users";

const SHORT_CODE_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(): string {
  let out = "";
  for (let i = 0; i < 7; i++) {
    out += SHORT_CODE_CHARS[Math.floor(Math.random() * SHORT_CODE_CHARS.length)];
  }
  return out;
}

export const getChannelTracking = query({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channel = await ctx.db.get(args.channelId);
    if (!channel) throw new Error("Canal não encontrado.");
    const row = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .first();
    const autoSubId = subIdFromDestination(channel.destinationId, channel.name, channel.provider);
    return {
      channelId: args.channelId,
      amazonTag: row?.amazonTag ?? "",
      mlWord: row?.mlWord ?? "",
      mlTool: row?.mlTool ?? "",
      subId: row?.subId || autoSubId,
      isAutoSubId: !row?.subId,
    };
  },
});

export const saveChannelTracking = mutation({
  args: {
    channelId: v.id("channels"),
    amazonTag: v.optional(v.string()),
    mlLink: v.optional(v.string()),
    clearMl: v.optional(v.boolean()),
    subId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const current = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .first();

    const amazonTag =
      args.amazonTag !== undefined ? args.amazonTag.trim() : (current?.amazonTag ?? "");
    if (amazonTag && !isValidAmazonTag(amazonTag)) {
      throw new Error("Tag da Amazon inválida. Ela termina em -20 (ex.: seunome-ig-20).");
    }

    let ml = { word: current?.mlWord ?? "", tool: current?.mlTool ?? "" };
    if (args.clearMl) {
      ml = { word: "", tool: "" };
    } else if (args.mlLink?.trim()) {
      const parsed = mlLabelFromLink(args.mlLink);
      if (!parsed) {
        throw new Error(
          "Cole o link longo gerado no ML com a etiqueta do canal (com matt_word= e matt_tool=)."
        );
      }
      ml = parsed;
    }

    const subId = args.subId !== undefined ? cleanSubId(args.subId) : (current?.subId ?? "");
    const now = Date.now();
    if (current) {
      await ctx.db.patch(current._id, {
        amazonTag,
        mlWord: ml.word,
        mlTool: ml.tool,
        subId,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("channelTracking", {
        channelId: args.channelId,
        amazonTag,
        mlWord: ml.word,
        mlTool: ml.tool,
        subId,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

export const getOrCreateShortLinkInternal = internalMutation({
  args: {
    offerId: v.id("offers"),
    channelKey: v.string(),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("shortLinks")
      .withIndex("by_offer_channel", (q) =>
        q.eq("offerId", args.offerId).eq("channelKey", args.channelKey)
      )
      .first();
    if (existing) {
      if (existing.url !== args.url) {
        await ctx.db.patch(existing._id, { url: args.url });
      }
      return existing.code;
    }

    for (let i = 0; i < 6; i++) {
      const code = generateShortCode();
      const collision = await ctx.db
        .query("shortLinks")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first();
      if (!collision) {
        await ctx.db.insert("shortLinks", {
          code,
          offerId: args.offerId,
          channelKey: args.channelKey,
          url: args.url,
          createdAt: Date.now(),
        });
        return code;
      }
    }
    throw new Error("Não deu para criar o link curto.");
  },
});

export const resolveShortLink = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query("shortLinks")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .first();
    return link?.url ?? null;
  },
});

export const recordClick = mutation({
  args: {
    code: v.string(),
    visitorHash: v.string(),
    device: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const recent = await ctx.db
      .query("clicks")
      .withIndex("by_code_visitor", (q) =>
        q.eq("code", args.code).eq("visitorHash", args.visitorHash).gte("createdAt", now - 30_000)
      )
      .first();
    if (recent) return { counted: false };

    const dayAgo = await ctx.db
      .query("clicks")
      .withIndex("by_code_visitor", (q) =>
        q
          .eq("code", args.code)
          .eq("visitorHash", args.visitorHash)
          .gte("createdAt", now - 24 * 3_600_000)
      )
      .first();

    await ctx.db.insert("clicks", {
      code: args.code,
      visitorHash: args.visitorHash,
      device: args.device,
      isUnique: !dayAgo,
      createdAt: now,
    });
    return { counted: true };
  },
});

export const incrementOfferClick = mutation({
  args: { id: v.id("offers") },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.id);
    if (!offer) return null;
    await ctx.db.patch(args.id, { clicks: offer.clicks + 1 });
    return offer.urlAffiliate || offer.urlOriginal || null;
  },
});

export const upsertSaleInternal = internalMutation({
  args: {
    externalId: v.string(),
    store: v.string(),
    subId: v.string(),
    product: v.string(),
    amount: v.number(),
    commission: v.number(),
    status: v.string(),
    purchasedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("sales")
      .withIndex("by_externalId", (q) => q.eq("externalId", args.externalId))
      .first();
    const syncedAt = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        subId: args.subId,
        product: args.product.slice(0, 200),
        amount: args.amount,
        commission: args.commission,
        status: args.status,
        syncedAt,
      });
    } else {
      await ctx.db.insert("sales", {
        externalId: args.externalId,
        store: args.store,
        subId: args.subId,
        product: args.product.slice(0, 200),
        amount: args.amount,
        commission: args.commission,
        status: args.status,
        purchasedAt: args.purchasedAt,
        syncedAt,
      });
    }
  },
});

export const listSales = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const since = Date.now() - Math.max(1, args.days ?? 30) * 86_400_000;
    return await ctx.db
      .query("sales")
      .withIndex("by_purchasedAt", (q) => q.gte("purchasedAt", since))
      .order("desc")
      .take(500);
  },
});

export const getClickStats = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const since = Date.now() - Math.max(1, args.days ?? 30) * 86_400_000;
    const clicks = await ctx.db
      .query("clicks")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
      .order("desc")
      .take(10_000);
    return {
      total: clicks.length,
      unique: clicks.filter((c) => c.isUnique).length,
      mobile: clicks.filter((c) => c.device === "mobile").length,
      desktop: clicks.filter((c) => c.device === "desktop").length,
    };
  },
});

const TZ = "America/Sao_Paulo";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmtHour = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
});
const fmtDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dayAndHour(ms: number): [number, number] {
  const parts = fmtHour.formatToParts(new Date(ms));
  const wd = parts.find((p) => p.type === "weekday")?.value || "Sun";
  const hr = Number(parts.find((p) => p.type === "hour")?.value) || 0;
  return [Math.max(0, WEEKDAYS.indexOf(wd)), hr % 24];
}

export const getDashboard = query({
  args: {
    days: v.optional(v.union(v.literal(7), v.literal(30), v.literal(90))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const days = args.days ?? 30;
    const now = Date.now();
    const since = now - days * 86_400_000;

    const [
      channels,
      trackingRows,
      shortLinks,
      clicks,
      dispatches,
      sales,
      settingsDocs,
      brands,
    ] = await Promise.all([
      ctx.db.query("channels").collect(),
      ctx.db.query("channelTracking").collect(),
      ctx.db.query("shortLinks").collect(),
      ctx.db
        .query("clicks")
        .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
        .order("desc")
        .take(20_000),
      ctx.db
        .query("dispatches")
        .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
        .order("desc")
        .take(20_000),
      ctx.db
        .query("sales")
        .withIndex("by_purchasedAt", (q) => q.gte("purchasedAt", since))
        .order("desc")
        .take(2_000),
      ctx.db.query("settings").collect(),
      ctx.db.query("brands").collect(),
    ]);

    const settingsMap = new Map(settingsDocs.map((d) => [d.key, d.value]));
    const shortMap = new Map(shortLinks.map((s) => [s.code, s]));
    const trackingByChannel = new Map(trackingRows.map((t) => [t.channelId, t]));

    const sentDispatches = dispatches.filter(
      (d) => d.status === "sent" || d.status === "simulated"
    );

    const clicksByChannel = new Map<string, { total: number; unique: number }>();
    const offerClickAgg = new Map<
      Id<"offers">,
      { total: number; unique: number; byChannel: Map<string, number> }
    >();

    let bioVisits = 0;
    let offerClicksCount = 0;
    let uniqueOfferClicks = 0;
    let mobileClicks = 0;
    let desktopClicks = 0;
    const offerClicksList: Array<{ createdAt: number }> = [];

    for (const c of clicks) {
      if (c.code === "bio") {
        bioVisits++;
        continue;
      }
      const sl = shortMap.get(c.code);
      const channelKey = sl?.channelKey || "";
      offerClicksCount++;
      if (c.isUnique) uniqueOfferClicks++;
      if (c.device === "mobile") mobileClicks++;
      else desktopClicks++;
      offerClicksList.push({ createdAt: c.createdAt });

      if (channelKey) {
        const cur = clicksByChannel.get(channelKey) ?? { total: 0, unique: 0 };
        cur.total++;
        if (c.isUnique) cur.unique++;
        clicksByChannel.set(channelKey, cur);
      }

      if (sl?.offerId) {
        const agg = offerClickAgg.get(sl.offerId) ?? {
          total: 0,
          unique: 0,
          byChannel: new Map<string, number>(),
        };
        agg.total++;
        if (c.isUnique) agg.unique++;
        if (channelKey) agg.byChannel.set(channelKey, (agg.byChannel.get(channelKey) ?? 0) + 1);
        offerClickAgg.set(sl.offerId, agg);
      }
    }

    const postsByChannel = new Map<string, number>();
    for (const d of sentDispatches) {
      if (!d.channelId) continue;
      postsByChannel.set(d.channelId, (postsByChannel.get(d.channelId) ?? 0) + 1);
    }

    const channelNameMap = new Map<string, string>(channels.map((c) => [c._id, c.name]));
    channelNameMap.set("bio", "Link na bio");

    const channelRows = channels.map((ch) => {
      const tr = trackingByChannel.get(ch._id);
      const autoSubId = subIdFromDestination(
        ch.destinationId,
        ch.name,
        ch.provider === "buffer" ? "buffer" : "telegram"
      );
      const subId = tr?.subId || autoSubId;
      const mySales = sales.filter((s) => s.subId && s.subId === subId);
      const posts = postsByChannel.get(ch._id) ?? 0;
      const commission = mySales.reduce((t, s) => t + s.commission, 0);
      const chClicks = clicksByChannel.get(ch._id);
      return {
        channelId: ch._id as string,
        name: ch.name,
        provider: ch.provider,
        network: ch.network,
        posts,
        clicks: chClicks?.total ?? 0,
        uniqueClicks: chClicks?.unique ?? 0,
        salesCount: mySales.length,
        commission,
        perPost: posts > 0 ? commission / posts : 0,
        tracking: {
          amazonTag: tr?.amazonTag ?? "",
          mlWord: tr?.mlWord ?? "",
          mlTool: tr?.mlTool ?? "",
          subId,
          isAutoSubId: !tr?.subId,
        },
      };
    });

    const shortRaw = (settingsMap.get("customShortLinkConfig") ?? {}) as {
      enabled?: boolean;
      baseUrl?: string;
      stores?: string[];
    };

    if (shortRaw.enabled || bioVisits > 0 || clicksByChannel.has("bio")) {
      const bioSales = sales.filter((s) => s.subId === "bio");
      const bioCommission = bioSales.reduce((t, s) => t + s.commission, 0);
      channelRows.push({
        channelId: "bio",
        name: "Link na bio",
        provider: "bio" as never,
        network: "bio" as never,
        posts: 0,
        clicks: bioVisits,
        uniqueClicks: bioVisits,
        salesCount: bioSales.length,
        commission: bioCommission,
        perPost: 0,
        tracking: {
          amazonTag: "",
          mlWord: "",
          mlTool: "",
          subId: "bio",
          isAutoSubId: true,
        },
      });
    }

    const knownSubIds = new Set(channelRows.map((c) => c.tracking.subId));
    const unattributedSales = sales.filter((s) => !s.subId || !knownSubIds.has(s.subId)).length;

    const slices12 = Array.from({ length: 12 }, () => 0);
    let totalLastHour = 0;
    for (const c of offerClicksList) {
      const minsAgo = (now - c.createdAt) / 60_000;
      if (minsAgo >= 60 || minsAgo < 0) continue;
      slices12[11 - Math.min(11, Math.floor(minsAgo / 5))]!++;
      totalLastHour++;
    }

    const topOfferEntries = Array.from(offerClickAgg.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 8);
    const topOffers = await Promise.all(
      topOfferEntries.map(async ([offerId, agg]) => {
        const o = await ctx.db.get(offerId);
        const topChannelKey =
          Array.from(agg.byChannel.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
        return {
          offerId,
          title: o?.title ?? "Oferta removida",
          store: o?.store ?? "",
          price: o?.price ?? 0,
          imageUrl: o?.imageUrl ?? "",
          clicks: agg.total,
          uniqueClicks: agg.unique,
          channelName: channelNameMap.get(topChannelKey) ?? "",
        };
      })
    );

    const heatmapPosts = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    const heatmapSales = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    const heatmapClicks = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));

    const seriesMap = new Map<
      string,
      { day: string; posts: number; commission: number; sales: number; clicks: number }
    >();
    for (let i = days - 1; i >= 0; i--) {
      const day = fmtDay.format(new Date(now - i * 86_400_000));
      seriesMap.set(day, { day, posts: 0, commission: 0, sales: 0, clicks: 0 });
    }

    for (const c of clicks) {
      if (c.code === "bio") continue;
      const [wd, hr] = dayAndHour(c.createdAt);
      heatmapClicks[wd]![hr]!++;
      const s = seriesMap.get(fmtDay.format(new Date(c.createdAt)));
      if (s) s.clicks++;
    }
    for (const d of sentDispatches) {
      const [wd, hr] = dayAndHour(d.createdAt);
      heatmapPosts[wd]![hr]!++;
      const s = seriesMap.get(fmtDay.format(new Date(d.createdAt)));
      if (s) s.posts++;
    }
    for (const sale of sales) {
      const [wd, hr] = dayAndHour(sale.purchasedAt);
      heatmapSales[wd]![hr]!++;
      const s = seriesMap.get(fmtDay.format(new Date(sale.purchasedAt)));
      if (s) {
        s.commission += sale.commission;
        s.sales++;
      }
    }

    const channelBySubId = new Map(channelRows.map((c) => [c.tracking.subId, c.name]));
    const recentSales = sales.slice(0, 12).map((s) => ({
      ...s,
      channelName: (s.subId && channelBySubId.get(s.subId)) || "",
    }));

    const hasAwinToken = Boolean(settingsMap.get("awinApiToken"));
    const hasAwinId = brands.some((b) => Boolean(b.awinId?.trim()));
    const hasShopee = Boolean(settingsMap.get("shopeeAppId") && settingsMap.get("shopeeSecret"));
    const lastSyncRaw = settingsMap.get("lastSalesSyncAt");
    const lastSyncAt =
      typeof lastSyncRaw === "number"
        ? lastSyncRaw
        : sales.length > 0
          ? Math.max(...sales.map((s) => s.syncedAt))
          : null;

    return {
      days,
      totals: {
        posts: sentDispatches.length,
        sales: sales.length,
        commission: sales.reduce((t, s) => t + s.commission, 0),
        amount: sales.reduce((t, s) => t + s.amount, 0),
        unattributedSales,
        clicks: offerClicksCount,
        uniqueClicks: uniqueOfferClicks,
        mobileClicks,
        desktopClicks,
        bioVisits,
      },
      live: {
        totalLastHour,
        slices12,
        lastClickAt: offerClicksList[0]?.createdAt ?? null,
      },
      topOffers,
      channels: channelRows.sort((a, b) => b.commission - a.commission || b.posts - a.posts),
      series: Array.from(seriesMap.values()),
      heatmap: {
        posts: heatmapPosts,
        sales: heatmapSales,
        clicks: heatmapClicks,
      },
      recentSales,
      integrations: {
        shopee: hasShopee,
        awin: hasAwinToken && hasAwinId,
      },
      lastSyncAt,
      customShortLink: {
        enabled: Boolean(shortRaw.enabled),
        baseUrl: String(shortRaw.baseUrl ?? ""),
        stores: Array.isArray(shortRaw.stores) ? shortRaw.stores : ["shopee", "aliexpress"],
      },
    };
  },
});

export const testCustomShortLink = action({
  args: { baseUrl: v.string() },
  handler: async (ctx, args): Promise<{ ok: boolean; detail: string; normalizedUrl: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const normalized = normalizePublicUrl(args.baseUrl);
    if (!normalized) {
      return {
        ok: false,
        normalizedUrl: "",
        detail: "URL inválida. Informe um domínio público com https:// (ex.: https://ofertas.seudominio.com.br).",
      };
    }

    try {
      const res = await fetch(`${normalized}/l/teste`, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      return {
        ok: res.status < 500,
        normalizedUrl: normalized,
        detail:
          res.status < 500
            ? `Domínio respondeu (HTTP ${res.status}). Pronto para encurtar links.`
            : `Domínio retornou HTTP ${res.status}.`,
      };
    } catch (e) {
      return {
        ok: false,
        normalizedUrl: normalized,
        detail: e instanceof Error ? e.message : "Não foi possível alcançar este domínio.",
      };
    }
  },
});
