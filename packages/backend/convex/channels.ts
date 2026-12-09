import {
  NICHES_BY_ID,
  STORE_NAMES,
  detectStore,
  formatOfferMessage,
  isOfficialStore,
  isOfficialStoreLink,
  scoreOffer,
} from "@promos.monster/core";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { DEFAULT_SOCIAL_RULES, validateSocialRules, type SocialRules } from "./lib/socialRules";
import { requireAdmin } from "./users";

function maskBufferKey(key: string): string {
  return key ? `••••${key.slice(-4)}` : "";
}

export const MOTIVO_SEM_TAG = "Link sem a sua tag de afiliado";

const networkValidator = v.union(
  v.literal("telegram"),
  v.literal("instagram"),
  v.literal("twitter"),
  v.literal("threads"),
  v.literal("bluesky"),
  v.literal("facebook"),
  v.literal("linkedin")
);

function startOfDaySaoPauloMs(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const val = (t: string) => Number(parts.find((p) => p.type === t)?.value) || 0;
    const now = Date.now();
    const elapsed = ((val("hour") % 24) * 3600 + val("minute") * 60 + val("second")) * 1000 + (now % 1000);
    return now - elapsed;
  } catch {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
}

export function isWithinScheduleWindow(start: string, end: string): boolean {
  const toMins = (hhmm: string, def: number) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
    if (!m?.[1] || !m[2]) return def;
    return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
  };
  let curMins = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value) || 0;
    const m = Number(parts.find((p) => p.type === "minute")?.value) || 0;
    curMins = (h % 24) * 60 + m;
  } catch {
    const d = new Date();
    curMins = d.getHours() * 60 + d.getMinutes();
  }
  const s = toMins(start, 0);
  const e = toMins(end, 23 * 60 + 59);
  if (s === e) return true;
  return s < e ? curMins >= s && curMins < e : curMins >= s || curMins < e;
}

export function discardReasonForChannel(
  channel: Doc<"channels">,
  offer: Doc<"offers">,
  socialRules?: SocialRules
): string | null {
  const store = detectStore(offer.urlAffiliate || "");
  if (!isOfficialStoreLink(offer.urlAffiliate)) return "Sem link oficial de loja";
  if (channel.stores.length > 0 && !channel.stores.includes(store)) {
    return `${STORE_NAMES[store] || store} desmarcada no canal`;
  }
  if (channel.niches.length > 0) {
    if (!offer.niches.some((n) => channel.niches.includes(n))) return "Fora do nicho do canal";
  }
  if (!(offer.price > 0) && !offer.coupon) return "Sem preço";
  const discount = Number(offer.discountPct) || 0;
  if (channel.minDiscount > 0 && discount < channel.minDiscount) {
    return `Desconto ${discount}% (mínimo ${channel.minDiscount}%)`;
  }
  if (channel.minPrice > 0 && offer.price < channel.minPrice) {
    return `Abaixo de R$ ${channel.minPrice}`;
  }
  if (channel.maxPrice > 0 && offer.price > channel.maxPrice) {
    return `Acima de R$ ${channel.maxPrice}`;
  }
  if (socialRules && socialRules.minScore > 0) {
    const { score } = scoreOffer({
      title: offer.title,
      store: offer.store,
      price: offer.price,
      oldPrice: offer.oldPrice ?? null,
      discountPct: offer.discountPct ?? null,
      coupon: offer.coupon,
      imageUrl: offer.imageUrl,
    });
    if (score < socialRules.minScore) {
      return `Nota ${score} (mínimo ${socialRules.minScore})`;
    }
  }
  return null;
}

export const listBufferAccounts = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const docs = await ctx.db.query("bufferAccounts").collect();
    return docs.map((d) => ({
      _id: d._id,
      name: d.name,
      organizationId: d.organizationId,
      maskedKey: maskBufferKey(d.apiKey),
      createdAt: d.createdAt,
    }));
  },
});

export const removeBufferAccount = mutation({
  args: { id: v.id("bufferAccounts") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const linkedChannels = await ctx.db
      .query("channels")
      .collect();
    for (const ch of linkedChannels) {
      if (ch.bufferAccountId === args.id) {
        const items = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_offer", (q) => q.eq("channelId", ch._id))
          .collect();
        for (const item of items) await ctx.db.delete(item._id);
        await ctx.db.delete(ch._id);
      }
    }
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const upsertBufferAccountInternal = internalMutation({
  args: {
    id: v.optional(v.id("bufferAccounts")),
    name: v.string(),
    apiKey: v.string(),
    organizationId: v.string(),
  },
  handler: async (ctx, args) => {
    const accounts = await ctx.db.query("bufferAccounts").collect();
    const dup = accounts.find((a) => a.organizationId === args.organizationId && a._id !== args.id);
    if (dup) throw new Error(`Essa chave é da mesma conta que "${dup.name}".`);

    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) throw new Error("Conta do Buffer não encontrada.");
      await ctx.db.patch(args.id, {
        name: args.name.trim() || existing.name,
        apiKey: args.apiKey.trim(),
        organizationId: args.organizationId,
      });
      return args.id;
    }

    const num = accounts.length + 1;
    return await ctx.db.insert("bufferAccounts", {
      name: args.name.trim() || `Conta ${num}`,
      apiKey: args.apiKey.trim(),
      organizationId: args.organizationId,
      createdAt: Date.now(),
    });
  },
});

export const listBufferAccountsCredsInternal = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("bufferAccounts").collect(),
});

export const list = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const docs = args.brandId
      ? await ctx.db
          .query("channels")
          .withIndex("by_brand", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("channels").collect();
    return docs.map(({ botToken, ...rest }) => ({
      ...rest,
      hasBotToken: Boolean(botToken),
    }));
  },
});

export const createTelegram = mutation({
  args: {
    brandId: v.id("brands"),
    name: v.string(),
    destinationId: v.string(),
    botToken: v.string(),
    mode: v.optional(v.union(v.literal("manual"), v.literal("auto"))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const dest = args.destinationId.trim();
    const token = args.botToken.trim();
    if (!dest || !token) throw new Error("Informe o Bot Token e o Chat ID do Telegram.");

    return await ctx.db.insert("channels", {
      brandId: args.brandId,
      provider: "telegram",
      network: "telegram",
      name: args.name.trim() || `Telegram (${dest})`,
      destinationId: dest,
      botToken: token,
      niches: [],
      stores: [],
      mode: args.mode ?? "manual",
      minDiscount: 0,
      minPrice: 0,
      maxPrice: 0,
      perCycle: 1,
      intervalMin: 5,
      active: true,
      lastStatus: "nao_testada",
      createdAt: Date.now(),
    });
  },
});

export const upsertBufferChannel = mutation({
  args: {
    brandId: v.id("brands"),
    bufferAccountId: v.id("bufferAccounts"),
    destinationId: v.string(),
    network: networkValidator,
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("channels")
      .withIndex("by_provider_destination", (q) =>
        q.eq("provider", "buffer").eq("destinationId", args.destinationId)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        brandId: args.brandId,
        bufferAccountId: args.bufferAccountId,
        network: args.network,
        name: args.name,
        active: true,
      });
      return existing._id;
    }

    return await ctx.db.insert("channels", {
      brandId: args.brandId,
      provider: "buffer",
      network: args.network,
      name: args.name,
      destinationId: args.destinationId,
      bufferAccountId: args.bufferAccountId,
      niches: [],
      stores: [],
      mode: "manual",
      minDiscount: 0,
      minPrice: 0,
      maxPrice: 0,
      perCycle: 1,
      intervalMin: 15,
      active: true,
      lastStatus: "conectada",
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("channels"),
    name: v.optional(v.string()),
    destinationId: v.optional(v.string()),
    botToken: v.optional(v.string()),
    niches: v.optional(v.array(v.string())),
    stores: v.optional(v.array(v.string())),
    mode: v.optional(v.union(v.literal("manual"), v.literal("auto"))),
    minDiscount: v.optional(v.number()),
    minPrice: v.optional(v.number()),
    maxPrice: v.optional(v.number()),
    perCycle: v.optional(v.number()),
    intervalMin: v.optional(v.number()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const current = await ctx.db.get(args.id);
    if (!current) throw new Error("Canal não encontrado.");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name.trim().slice(0, 120);
    if (args.destinationId !== undefined) patch.destinationId = args.destinationId.trim();
    if (args.botToken !== undefined && args.botToken.trim()) patch.botToken = args.botToken.trim();
    if (args.niches !== undefined) patch.niches = args.niches.filter((n) => NICHES_BY_ID.has(n));
    if (args.stores !== undefined) patch.stores = args.stores.filter((s) => isOfficialStore(s));
    if (args.mode !== undefined) patch.mode = args.mode;
    if (args.minDiscount !== undefined) patch.minDiscount = Math.max(0, Math.round(args.minDiscount));
    if (args.minPrice !== undefined) patch.minPrice = Math.max(0, args.minPrice);
    if (args.maxPrice !== undefined) patch.maxPrice = Math.max(0, args.maxPrice);
    if (args.perCycle !== undefined) patch.perCycle = Math.max(1, Math.round(args.perCycle));
    if (args.intervalMin !== undefined) patch.intervalMin = Math.max(1, Math.round(args.intervalMin));
    if (args.active !== undefined) patch.active = args.active;

    await ctx.db.patch(args.id, patch);

    const filterChanged = ["niches", "minDiscount", "stores", "minPrice", "maxPrice"].some(
      (k) => (args as Record<string, unknown>)[k] !== undefined
    );
    if (filterChanged) {
      for (const status of ["queued", "discarded"] as const) {
        const rows = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) => q.eq("channelId", args.id).eq("status", status))
          .collect();
        for (const r of rows) {
          if (!r.manual) await ctx.db.delete(r._id);
        }
      }
    }

    return await ctx.db.get(args.id);
  },
});

export const remove = mutation({
  args: { id: v.id("channels") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    for (const status of ["queued", "sent", "discarded"] as const) {
      const rows = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", args.id).eq("status", status))
        .collect();
      for (const r of rows) await ctx.db.delete(r._id);
    }
    const tracking = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", args.id))
      .first();
    if (tracking) await ctx.db.delete(tracking._id);
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const moveQueueItem = mutation({
  args: {
    channelId: v.id("channels"),
    offerId: v.id("offers"),
    status: v.union(v.literal("queued"), v.literal("discarded")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_offer", (q) => q.eq("channelId", args.channelId).eq("offerId", args.offerId))
      .first();
    const now = Date.now();
    const reason = args.status === "discarded" ? "Descartada por você" : "";
    if (existing) {
      await ctx.db.patch(existing._id, { status: args.status, reason, manual: true, updatedAt: now });
    } else {
      await ctx.db.insert("channelQueue", {
        channelId: args.channelId,
        offerId: args.offerId,
        status: args.status,
        reason,
        manual: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

export const getQueue = query({
  args: { channelId: v.id("channels"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channel = await ctx.db.get(args.channelId);
    if (!channel) throw new Error("Canal não encontrado.");
    const brand = await ctx.db.get(channel.brandId);
    const limit = Math.min(200, args.limit ?? 100);

    const loadBucket = async (status: "queued" | "sent" | "discarded") => {
      const items = await ctx.db
        .query("channelQueue")
        .withIndex("by_channel_status", (q) => q.eq("channelId", args.channelId).eq("status", status))
        .order("desc")
        .take(limit);

      const enriched = await Promise.all(
        items.map(async (item) => {
          const offer = await ctx.db.get(item.offerId);
          if (!offer) return null;
          if (status === "queued" && offer.status === "discarded") return null;
          let message = "";
          if (status === "sent") {
            const disp = await ctx.db
              .query("dispatches")
              .withIndex("by_offer_channel", (q) => q.eq("offerId", offer._id).eq("channelId", args.channelId))
              .order("desc")
              .first();
            message = disp?.message || "";
          }
          if (!message) {
            message = formatOfferMessage(
              {
                title: offer.title,
                store: offer.store,
                price: offer.price,
                oldPrice: offer.oldPrice ?? null,
                discountPct: offer.discountPct ?? null,
                coupon: offer.coupon,
                urlAffiliate: offer.urlAffiliate,
              },
              brand?.messageTemplate || "*{{titulo}}*\n\n{{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}"
            );
          }
          return {
            queueId: item._id,
            offerId: offer._id,
            status: item.status,
            reason: item.reason,
            manual: item.manual,
            updatedAt: item.updatedAt,
            title: offer.title,
            store: offer.store,
            price: offer.price,
            oldPrice: offer.oldPrice ?? null,
            discountPct: offer.discountPct ?? null,
            coupon: offer.coupon,
            imageUrl: offer.imageUrl,
            urlAffiliate: offer.urlAffiliate,
            niches: offer.niches,
            createdAt: offer.createdAt,
            message,
          };
        })
      );
      return enriched.filter((x): x is NonNullable<typeof x> => x !== null);
    };

    const [queued, sent, discarded] = await Promise.all([
      loadBucket("queued"),
      loadBucket("sent"),
      loadBucket("discarded"),
    ]);
    return {
      queued,
      sent,
      discarded,
      totals: { queued: queued.length, sent: sent.length, discarded: discarded.length },
    };
  },
});

export const getSummary = query({
  args: { brandId: v.optional(v.id("brands")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channels = args.brandId
      ? await ctx.db
          .query("channels")
          .withIndex("by_brand", (q) => q.eq("brandId", args.brandId!))
          .collect()
      : await ctx.db.query("channels").collect();
    const todayStart = startOfDaySaoPauloMs();

    return await Promise.all(
      channels.map(async (ch) => {
        const dispatchesToday = await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) =>
            q.eq("channelId", ch._id).gte("createdAt", todayStart)
          )
          .collect();
        const sentToday = dispatchesToday.filter(
          (d) => d.status === "sent" || d.status === "simulated"
        ).length;
        const queued = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) => q.eq("channelId", ch._id).eq("status", "queued"))
          .collect();
        const discarded = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_status", (q) =>
            q.eq("channelId", ch._id).eq("status", "discarded")
          )
          .collect();
        return {
          channelId: ch._id,
          sentToday,
          queuedCount: queued.length,
          discardedCount: discarded.length,
        };
      })
    );
  },
});

export const getChannelWithCredsInternal = internalQuery({
  args: { id: v.id("channels") },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.id);
    if (!channel) return null;
    const brand = await ctx.db.get(channel.brandId);
    const bufferAccount = channel.bufferAccountId ? await ctx.db.get(channel.bufferAccountId) : null;
    const tracking = await ctx.db
      .query("channelTracking")
      .withIndex("by_channel", (q) => q.eq("channelId", channel._id))
      .first();
    return { channel, brand, bufferAccount, tracking };
  },
});

export const listActiveAutoInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("channels").collect();
    return all.filter((c) => c.active && c.mode === "auto");
  },
});

export const triageAllInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const channels = await ctx.db.query("channels").collect();
    const socialRow = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "socialRules"))
      .first();
    const parsedSocial = socialRow ? validateSocialRules(socialRow.value) : null;
    const socialRules: SocialRules =
      parsedSocial && "rules" in parsedSocial ? parsedSocial.rules : DEFAULT_SOCIAL_RULES;

    const recentOffers = await ctx.db
      .query("offers")
      .order("desc")
      .take(150);
    const activeOffers = recentOffers.filter((o) => o.status !== "discarded");

    let queued = 0;
    let discarded = 0;
    const now = Date.now();

    for (const ch of channels) {
      if (!ch.active) continue;
      const rules = ch.provider === "buffer" ? socialRules : undefined;
      const repeatSince =
        rules && rules.noRepeatDays > 0 ? now - rules.noRepeatDays * 86_400_000 : 0;

      const recentDispatches = repeatSince
        ? await ctx.db
            .query("dispatches")
            .withIndex("by_channel_createdAt", (q) =>
              q.eq("channelId", ch._id).gte("createdAt", repeatSince)
            )
            .collect()
        : [];
      const recentSentOfferIds = new Set(
        recentDispatches
          .filter((d) => d.status === "sent" || d.status === "simulated")
          .map((d) => d.offerId)
      );

      for (const offer of activeOffers) {
        if (offer.brandId !== ch.brandId) continue;
        const exists = await ctx.db
          .query("channelQueue")
          .withIndex("by_channel_offer", (q) => q.eq("channelId", ch._id).eq("offerId", offer._id))
          .first();
        if (exists) continue;

        let reason = discardReasonForChannel(ch, offer, rules);
        if (!reason && repeatSince && recentSentOfferIds.size > 0) {
          for (const prevId of recentSentOfferIds) {
            if (prevId === offer._id) continue;
            const prevOffer = await ctx.db.get(prevId);
            if (prevOffer && prevOffer.title === offer.title) {
              reason = `Já saiu neste canal nos últimos ${rules!.noRepeatDays} dias`;
              break;
            }
          }
        }

        await ctx.db.insert("channelQueue", {
          channelId: ch._id,
          offerId: offer._id,
          status: reason ? "discarded" : "queued",
          reason: reason || "",
          manual: false,
          createdAt: now,
          updatedAt: now,
        });
        if (reason) discarded++;
        else queued++;
      }
    }

    return { queued, discarded };
  },
});

export const getNextBatchForChannelInternal = internalQuery({
  args: { channelId: v.id("channels"), expireHours: v.number() },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (!channel) return [];
    const cutoff = args.expireHours > 0 ? Date.now() - args.expireHours * 3_600_000 : 0;
    const rows = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_status", (q) => q.eq("channelId", args.channelId).eq("status", "queued"))
      .order("desc")
      .take(100);

    const offers: Doc<"offers">[] = [];
    for (const row of rows) {
      const offer = await ctx.db.get(row.offerId);
      if (!offer || offer.status === "discarded" || offer.createdAt < cutoff) continue;
      offers.push(offer);
    }

    if (channel.provider === "buffer") {
      offers.sort((a, b) => {
        const sa = scoreOffer({
          title: a.title,
          store: a.store,
          price: a.price,
          oldPrice: a.oldPrice ?? null,
          discountPct: a.discountPct ?? null,
          coupon: a.coupon,
          imageUrl: a.imageUrl,
        }).score;
        const sb = scoreOffer({
          title: b.title,
          store: b.store,
          price: b.price,
          oldPrice: b.oldPrice ?? null,
          discountPct: b.discountPct ?? null,
          coupon: b.coupon,
          imageUrl: b.imageUrl,
        }).score;
        return sb - sa || b.createdAt - a.createdAt;
      });
    }

    return offers.slice(0, Math.max(1, channel.perCycle));
  },
});

export const checkGuardrailsInternal = internalQuery({
  args: {
    channelId: v.id("channels"),
    dailyLimit: v.number(),
    intervalSeconds: v.number(),
    scheduleStart: v.string(),
    scheduleEnd: v.string(),
  },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (!channel) return { allowed: false, reason: "Canal não encontrado." };

    if (channel.provider === "buffer") {
      const socialRow = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", "socialRules"))
        .first();
      const parsed = socialRow ? validateSocialRules(socialRow.value) : null;
      const rules = parsed && "rules" in parsed ? parsed.rules : DEFAULT_SOCIAL_RULES;
      if (!isWithinScheduleWindow(rules.scheduleStart, rules.scheduleEnd)) {
        return {
          allowed: false,
          reason: `Fora da janela das redes (${rules.scheduleStart}–${rules.scheduleEnd}).`,
        };
      }
      if (rules.dailyLimit > 0) {
        const todayStart = startOfDaySaoPauloMs();
        const chDispatches = await ctx.db
          .query("dispatches")
          .withIndex("by_channel_createdAt", (q) =>
            q.eq("channelId", args.channelId).gte("createdAt", todayStart)
          )
          .collect();
        const count = chDispatches.filter(
          (d) => d.status === "sent" || d.status === "simulated"
        ).length;
        if (count >= rules.dailyLimit) {
          return {
            allowed: false,
            reason: `Limite diário do canal nas redes (${rules.dailyLimit}) atingido.`,
          };
        }
      }
    }

    if (!isWithinScheduleWindow(args.scheduleStart, args.scheduleEnd)) {
      return {
        allowed: false,
        reason: `Fora da janela de envio (${args.scheduleStart}–${args.scheduleEnd}).`,
      };
    }

    const todayStart = startOfDaySaoPauloMs();
    const todayDispatches = await ctx.db
      .query("dispatches")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", todayStart))
      .collect();
    const sentToday = todayDispatches.filter(
      (d) => d.status === "sent" || d.status === "simulated"
    );
    if (sentToday.length >= args.dailyLimit) {
      return { allowed: false, reason: `Limite diário de ${args.dailyLimit} envios atingido.` };
    }

    if (args.intervalSeconds > 0 && sentToday.length > 0) {
      const latest = Math.max(...sentToday.map((d) => d.createdAt));
      const remaining = Math.ceil((args.intervalSeconds * 1000 - (Date.now() - latest)) / 1000);
      if (remaining > 0) {
        return {
          allowed: false,
          waitingInterval: true,
          reason: `Intervalo de ${args.intervalSeconds}s entre envios: faltam ${remaining}s.`,
        };
      }
    }

    return { allowed: true };
  },
});

export const markQueueItemInternal = internalMutation({
  args: {
    channelId: v.id("channels"),
    offerId: v.id("offers"),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("discarded")),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("channelQueue")
      .withIndex("by_channel_offer", (q) => q.eq("channelId", args.channelId).eq("offerId", args.offerId))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        reason: args.reason ?? "",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("channelQueue", {
        channelId: args.channelId,
        offerId: args.offerId,
        status: args.status,
        reason: args.reason ?? "",
        manual: false,
        createdAt: now,
        updatedAt: now,
      });
    }
  },
});

export const releaseRelinkedOfferInternal = internalMutation({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("channelQueue")
      .withIndex("by_offer", (q) => q.eq("offerId", args.offerId))
      .collect();
    for (const r of rows) {
      if (
        !r.manual &&
        (r.reason === "Sem link oficial de loja" || r.reason === MOTIVO_SEM_TAG)
      ) {
        await ctx.db.delete(r._id);
      }
    }
  },
});

export const recordDispatchInternal = internalMutation({
  args: {
    offerId: v.id("offers"),
    channelId: v.optional(v.id("channels")),
    provider: v.string(),
    destination: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("simulated"),
      v.literal("error"),
      v.literal("blocked")
    ),
    detail: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("dispatches", {
      offerId: args.offerId,
      channelId: args.channelId,
      provider: args.provider,
      destination: args.destination,
      status: args.status,
      detail: args.detail,
      message: args.message,
      createdAt: now,
    });
    if (args.channelId && (args.status === "sent" || args.status === "simulated")) {
      await ctx.db.patch(args.channelId, {
        lastSentAt: now,
        lastStatus: args.status === "simulated" ? "simulado" : "ok",
      });
    }
  },
});

export const touchChannelRoundInternal = internalMutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.channelId, { lastSentAt: Date.now() });
  },
});
