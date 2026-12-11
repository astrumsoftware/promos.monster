"use node";

import {
  NICHES_BY_ID,
  convertAffiliateLink,
  detectStore,
  extractDedupHash,
  formatBRL,
} from "@rastreia.promo/core";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { scrapeOfferProductWithFirecrawl } from "./lib/firecrawl";
import { finalizeAffiliateLink } from "./lib/shopee";
import { extractProductFromMLShowcase, extractUrlMetadata, unshortenUrl } from "./lib/unshorten";

async function sendTelegramBotDM(
  token: string,
  chatId: string,
  text: string,
  imageUrl?: string,
  replyMarkup?: unknown
): Promise<{ ok: boolean; detail: string }> {
  const cleanToken = token.trim();
  if (!cleanToken) return { ok: false, detail: "Bot individual do Telegram não configurado." };

  const withPhoto = Boolean(imageUrl) && text.length <= 1024;
  const endpoint = `https://api.telegram.org/bot${cleanToken}/${withPhoto ? "sendPhoto" : "sendMessage"}`;
  const body: Record<string, unknown> = withPhoto
    ? { chat_id: chatId, photo: imageUrl, caption: text, parse_mode: "Markdown" }
    : { chat_id: chatId, text, parse_mode: "Markdown", disable_web_page_preview: false };
  if (replyMarkup) body.reply_markup = replyMarkup;

  try {
    let res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    let data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (!res.ok && /parse entities/i.test(data.description || "")) {
      delete body.parse_mode;
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
      });
      data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    }
    return { ok: Boolean(res.ok && data.ok), detail: data.description || `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : "Erro ao enviar DM Telegram." };
  }
}

async function inspectAndNormalizeUrl(rawUrl: string) {
  const expanded = await unshortenUrl(rawUrl.trim());
  const targetUrl = expanded || rawUrl.trim();
  const store = detectStore(targetUrl);
  const meta = await extractUrlMetadata(targetUrl);
  const title = meta.pageTitle || "Produto monitorado";
  const hashDedup = extractDedupHash(targetUrl, title);
  return { targetUrl, store, meta, title, hashDedup };
}

async function inspectAndNormalizeAdminUrl(ctx: ActionCtx, rawUrl: string) {
  let targetUrl = (await unshortenUrl(rawUrl.trim())) || rawUrl.trim();
  if (/mercadoli[vb]re\.com(\.[a-z]{2})?\/social\//i.test(targetUrl)) {
    const product = await extractProductFromMLShowcase(targetUrl);
    if (product) targetUrl = product;
  }
  const store = detectStore(targetUrl);
  const scraped = await scrapeOfferProductWithFirecrawl(ctx, targetUrl);
  const title = scraped.title || "Produto monitorado";
  const hashDedup = extractDedupHash(targetUrl, title);
  return { targetUrl, store, scraped, title, hashDedup };
}

export async function runSingleMonitorCheck(
  ctx: ActionCtx,
  monitorId: Id<"priceMonitors">
): Promise<{
  monitorId: Id<"priceMonitors">;
  previousPrice: number;
  currentPrice: number;
  targetHit: boolean;
  shouldNotify: boolean;
} | null> {
  const monitor = await ctx.runQuery(internal.monitors.getMonitorByIdInternal, { id: monitorId });
  if (!monitor) return null;

  const isAdminMonitor = !monitor.subscriberId;
  const meta = isAdminMonitor
    ? await scrapeOfferProductWithFirecrawl(ctx, monitor.url).then((res) => ({
        pageTitle: res.title,
        imageUrl: res.imageUrl,
        currentPrice: res.price,
        oldPrice: res.oldPrice ?? 0,
      }))
    : await extractUrlMetadata(monitor.url);

  const check = await ctx.runMutation(internal.monitors.recordMonitorCheckInternal, {
    monitorId: monitor._id,
    title: meta.pageTitle || monitor.title,
    imageUrl: meta.imageUrl || monitor.imageUrl,
    detectedPrice: meta.currentPrice,
  });
  if (!check) return null;

  if (check.shouldNotify) {
    const settings = await ctx.runQuery(internal.automation.getSettingsInternal, {});
    const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
    const brand =
      (monitor.brandId ? brands.find((b: Doc<"brands">) => b._id === monitor.brandId) : null) ||
      brands.find((b: Doc<"brands">) => b.active) ||
      brands[0];

    let affiliateUrl = monitor.url;
    let store = detectStore(monitor.url);
    if (brand) {
      const conv = await finalizeAffiliateLink(
        convertAffiliateLink(monitor.url, {
          amazonTag: brand.amazonTag,
          shopeeId: brand.shopeeId,
          mercadolivreTag: brand.mercadolivreTag,
          aliexpressId: brand.aliexpressId,
          awinId: brand.awinId,
        }),
        monitor.url,
        settings.shopeeCreds
      );
      affiliateUrl = conv.urlAffiliate;
      store = conv.store;
    }

    const oldPrice =
      meta.oldPrice > check.currentPrice
        ? meta.oldPrice
        : check.previousPrice > check.currentPrice
          ? check.previousPrice
          : undefined;
    const discountPct =
      oldPrice && oldPrice > check.currentPrice
        ? Math.round(((oldPrice - check.currentPrice) / oldPrice) * 100)
        : undefined;

    let offerId: Id<"offers"> | undefined;
    if (brand) {
      const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
        brandId: brand._id,
        title: monitor.title || meta.pageTitle || "Produto monitorado",
        store,
        price: check.currentPrice,
        oldPrice,
        discountPct,
        coupon: "",
        urlOriginal: monitor.url,
        urlAffiliate: affiliateUrl,
        imageUrl: check.imageUrl,
        hashDedup: monitor.hashDedup,
        originLabel: "Monitor de Preço",
        originalText: `[Monitor] ${monitor.title} por ${formatBRL(check.currentPrice)}`,
        status: "approved",
        dedupWindowHours: 24,
      });
      offerId = ingest.offerId;
    }

    if (monitor.subscriberId) {
      const subscriber = await ctx.runQuery(internal.monitors.getSubscriberByIdInternal, {
        id: monitor.subscriberId,
      });
      if (subscriber) {
        if (subscriber.kind === "telegram" && subscriber.telegramChatId && subscriber.notifyTelegram) {
          const lines = [
            check.targetHit ? "🎯 *Preço alvo atingido!*" : "📉 *O preço caiu!*",
            "",
            `*${monitor.title || meta.pageTitle}*`,
            `💰 Agora: *${formatBRL(check.currentPrice)}*${
              check.previousPrice > check.currentPrice
                ? ` (antes ${formatBRL(check.previousPrice)})`
                : ""
            }`,
            monitor.targetPrice > 0 ? `🎯 Seu alvo: ${formatBRL(monitor.targetPrice)}` : null,
            "",
            `🛒 ${affiliateUrl}`,
          ]
            .filter(Boolean)
            .join("\n");

          const { token: botToken } = await ctx.runQuery(
            internal.settings.getTelegramBotConfigInternal,
            {}
          );
          const dm = await sendTelegramBotDM(
            botToken,
            subscriber.telegramChatId,
            lines,
            check.imageUrl,
            {
              inline_keyboard: [
                [{ text: "❌ Parar de rastrear", callback_data: `untrack:${monitor._id}` }],
              ],
            }
          );
          await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
            subscriberId: subscriber._id,
            offerId,
            monitorId: monitor._id,
            channel: "telegram",
            status: dm.ok ? "sent" : "error",
            detail: dm.detail,
          });
        } else if (subscriber.kind === "web") {
          await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
            subscriberId: subscriber._id,
            offerId,
            monitorId: monitor._id,
            channel: "web_pending",
            status: "pending",
            detail: `Preço atingiu ${formatBRL(check.currentPrice)}`,
          });
          if (subscriber.notifyEmail) {
            await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
              subscriberId: subscriber._id,
              offerId,
              monitorId: monitor._id,
              channel: "email_pending",
              status: "pending",
              detail: `Aguardando envio de e-mail para ${subscriber.email || ""}`,
            });
          }
        }
      }
    } else {
      const [botConfig, adminProfiles] = await Promise.all([
        ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {}),
        ctx.runQuery(internal.users.getAdminTelegramIdentitiesInternal, {}),
      ]);
      if (botConfig.token) {
        const numericChatIds = new Set<string>();
        for (const id of botConfig.adminIds) {
          if (/^\d+$/.test(id)) numericChatIds.add(id);
        }
        for (const p of adminProfiles) {
          if (p.telegramChatId && /^\d+$/.test(p.telegramChatId.trim())) {
            numericChatIds.add(p.telegramChatId.trim());
          }
        }
        if (numericChatIds.size > 0) {
          const lines = [
            check.targetHit ? "🎯 *Monitor Admin: Preço alvo atingido!*" : "📉 *Monitor Admin: Preço caiu!*",
            "",
            `*${monitor.title || meta.pageTitle}*`,
            `💰 Agora: *${formatBRL(check.currentPrice)}*${
              check.previousPrice > check.currentPrice
                ? ` (antes ${formatBRL(check.previousPrice)})`
                : ""
            }`,
            monitor.targetPrice > 0 ? `🎯 Alvo: ${formatBRL(monitor.targetPrice)}` : null,
            offerId ? "✅ Oferta aprovada criada na esteira." : null,
            "",
            `🛒 ${affiliateUrl}`,
          ]
            .filter(Boolean)
            .join("\n");

          for (const adminChatId of numericChatIds) {
            await sendTelegramBotDM(botConfig.token, adminChatId, lines, check.imageUrl);
          }
        }
      }
    }
  }

  return {
    monitorId: monitor._id,
    previousPrice: check.previousPrice,
    currentPrice: check.currentPrice,
    targetHit: check.targetHit,
    shouldNotify: check.shouldNotify,
  };
}

export const addWebMonitor = action({
  args: {
    url: v.string(),
    title: v.optional(v.string()),
    targetPrice: v.optional(v.number()),
    notifyOnDrop: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<Doc<"priceMonitors">> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer) throw new Error("UNAUTHENTICATED");

    const sub = await ctx.runMutation(internal.monitors.ensureWebSubscriberInternal, {
      userId: viewer.userId,
    });
    const inspected = await inspectAndNormalizeUrl(args.url);
    return await ctx.runMutation(internal.monitors.createMonitorInternal, {
      subscriberId: sub._id,
      title: args.title?.trim() || inspected.title,
      url: inspected.targetUrl,
      store: inspected.store,
      imageUrl: inspected.meta.imageUrl,
      hashDedup: inspected.hashDedup,
      currentPrice: inspected.meta.currentPrice,
      targetPrice: Math.max(0, args.targetPrice ?? 0),
      notifyOnDrop: args.notifyOnDrop ?? true,
    });
  },
});

export const addAdminMonitor = action({
  args: {
    url: v.string(),
    title: v.optional(v.string()),
    targetPrice: v.optional(v.number()),
    brandId: v.optional(v.id("brands")),
  },
  handler: async (ctx, args): Promise<Doc<"priceMonitors">> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const inspected = await inspectAndNormalizeAdminUrl(ctx, args.url);
    return await ctx.runMutation(internal.monitors.createMonitorInternal, {
      brandId: args.brandId,
      title: args.title?.trim() || inspected.title,
      url: inspected.targetUrl,
      store: inspected.store,
      imageUrl: inspected.scraped.imageUrl,
      hashDedup: inspected.hashDedup,
      currentPrice: inspected.scraped.price,
      targetPrice: Math.max(0, args.targetPrice ?? 0),
      notifyOnDrop: true,
    });
  },
});

export const checkMonitorNow = action({
  args: { monitorId: v.id("priceMonitors") },
  handler: async (ctx, args) => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer) throw new Error("UNAUTHENTICATED");

    const monitor = await ctx.runQuery(internal.monitors.getMonitorByIdInternal, {
      id: args.monitorId,
    });
    if (!monitor) throw new Error("Monitor não encontrado.");

    if (viewer.role !== "admin") {
      const sub = await ctx.runQuery(internal.monitors.getSubscriberByUserIdInternal, {
        userId: viewer.userId,
      });
      if (!sub || monitor.subscriberId !== sub._id) {
        throw new Error("FORBIDDEN");
      }
    }

    return await runSingleMonitorCheck(ctx, args.monitorId);
  },
});

export const checkDueMonitorsInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ checked: number; alerts: number }> => {
    const settings = await ctx.runQuery(internal.automation.getSettingsInternal, {});
    if (settings.automation.active && !settings.automation.checkMonitors) {
      return { checked: 0, alerts: 0 };
    }
    const due = await ctx.runQuery(internal.monitors.listDueMonitorsInternal, {});
    let checked = 0;
    let alerts = 0;
    for (const m of due) {
      try {
        const res = await runSingleMonitorCheck(ctx, m._id);
        checked++;
        if (res?.shouldNotify) alerts++;
      } catch {
        /* continue next monitor */
      }
    }
    if (checked > 0) {
      await ctx.runMutation(internal.automation.recordLogInternal, {
        offersCollected: 0,
        monitorsChecked: checked,
        alertsTriggered: alerts,
        dispatchesSent: 0,
        detail: `Monitores: ${checked} checados, ${alerts} alerta(s).`,
      });
    }
    return { checked, alerts };
  },
});

export const notifyCategorySubscribersForOfferInternal = internalAction({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args): Promise<{ notified: number }> => {
    const res = await ctx.runQuery(internal.monitors.findMatchingCategorySubscribersInternal, {
      offerId: args.offerId,
    });
    if (!res || res.matched.length === 0) return { notified: 0 };

    const { offer, matched } = res;
    const { token: botToken } = await ctx.runQuery(
      internal.settings.getTelegramBotConfigInternal,
      {}
    );
    let notified = 0;

    for (const { subscription, subscriber } of matched) {
      const categoryLabel = subscription.nicheId
        ? NICHES_BY_ID.get(subscription.nicheId)?.name || subscription.nicheId
        : subscription.keyword || "Categoria";

      if (subscriber.kind === "telegram" && subscriber.telegramChatId && subscriber.notifyTelegram) {
        const text = [
          `🔔 *Alerta de ${categoryLabel}*`,
          "",
          `*${offer.title}*`,
          offer.price > 0 ? `💰 *${formatBRL(offer.price)}*${offer.discountPct ? ` (-${offer.discountPct}%)` : ""}` : null,
          offer.coupon ? `🏷️ Cupom: \`${offer.coupon}\`` : null,
          "",
          `🛒 ${offer.urlAffiliate}`,
        ]
          .filter(Boolean)
          .join("\n");

        const dm = await sendTelegramBotDM(botToken, subscriber.telegramChatId, text, offer.imageUrl);
        await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
          subscriberId: subscriber._id,
          offerId: offer._id,
          channel: "telegram",
          status: dm.ok ? "sent" : "error",
          detail: dm.detail,
        });
        if (dm.ok) notified++;
      } else if (subscriber.kind === "web") {
        await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
          subscriberId: subscriber._id,
          offerId: offer._id,
          channel: "web_pending",
          status: "pending",
          detail: `Promoção em ${categoryLabel}`,
        });
        if (subscriber.notifyEmail) {
          await ctx.runMutation(internal.monitors.recordAlertDeliveryInternal, {
            subscriberId: subscriber._id,
            offerId: offer._id,
            channel: "email_pending",
            status: "pending",
            detail: `E-mail pendente (${categoryLabel})`,
          });
        }
        notified++;
      }
    }

    return { notified };
  },
});
