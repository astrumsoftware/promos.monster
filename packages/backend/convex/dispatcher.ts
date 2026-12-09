"use node";

import {
  formatOfferMessage,
  hasUserAffiliateTag,
  isOfficialStoreLink,
  linkWithTracking,
  storeFromLink,
  subIdFromDestination,
} from "@promos.monster/core";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import {
  fetchBufferChannels,
  publishOfferToBuffer,
  verifyBufferKey,
} from "./lib/bufferApi";
import { safeFetch } from "./lib/safeFetch";
import { generateShopeeShortLink } from "./lib/shopee";
import { generateStoryArt } from "./lib/storyArt";
import { validateStoryTemplate } from "./lib/storyTemplate";

const MSG_AGGREGATOR_LINK =
  "Essa oferta não tem link oficial de loja (Amazon, Mercado Livre, Shopee ou AliExpress). Ela foi bloqueada para não postar link sem a sua comissão.";
const MSG_MISSING_TAG =
  "O link dessa oferta não tem a SUA tag de afiliado (ou é um link curto gerado por outra pessoa). Ela foi bloqueada para não postar sem a sua comissão.";

function linkBlockReason(
  offer: Doc<"offers">,
  brand: Doc<"brands"> | null | undefined,
  shopeeApiActive: boolean
): string | null {
  if (!isOfficialStoreLink(offer.urlAffiliate)) return MSG_AGGREGATOR_LINK;
  const hasTag = hasUserAffiliateTag(
    offer.urlAffiliate,
    brand
      ? {
          amazonTag: brand.amazonTag,
          shopeeId: brand.shopeeId,
          mercadolivreTag: brand.mercadolivreTag,
          aliexpressId: brand.aliexpressId,
          awinId: brand.awinId,
        }
      : null,
    { shopeeApiActive, urlOriginal: offer.urlOriginal }
  );
  return hasTag ? null : MSG_MISSING_TAG;
}

async function buildChannelUrl(
  ctx: ActionCtx,
  offer: Doc<"offers">,
  channel: Doc<"channels">,
  tracking: Doc<"channelTracking"> | null,
  settings: Awaited<ReturnType<typeof getSettings>>
): Promise<string> {
  const url = offer.urlAffiliate;
  let storeUrl = url;
  const subId =
    tracking?.subId || subIdFromDestination(channel.destinationId, channel.name, channel.provider);

  try {
    const isShopee = /(^|\.)shopee\.com\.br$/i.test(new URL(url).hostname);
    if (isShopee && settings.shopeeCreds && subId) {
      const res = await safeFetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      const u = new URL(res.url);
      if (/(^|\.)shopee\.com\.br$/i.test(u.hostname)) {
        for (const p of Array.from(u.searchParams.keys())) {
          if (/^(utm_|af_|sp_atk|xptdk|mmp_pid|uls_trackid|gads_)/i.test(p)) {
            u.searchParams.delete(p);
          }
        }
        const generated = await generateShopeeShortLink(u.toString(), settings.shopeeCreds, [
          "promosmonster",
          subId,
        ]);
        storeUrl = generated.ok ? generated.link : url;
      }
    } else if (tracking) {
      storeUrl = linkWithTracking(url, {
        amazonTag: tracking.amazonTag,
        mlWord: tracking.mlWord,
        mlTool: tracking.mlTool,
        subId,
      });
    }
  } catch {
    storeUrl = url;
  }

  if (channel.network === "instagram") return storeUrl;
  if (!settings.customShortLink.enabled) return storeUrl;

  const linkStore = storeFromLink(storeUrl);
  if (!linkStore || linkStore === "amazon" || !settings.customShortLink.stores.includes(linkStore)) {
    return storeUrl;
  }

  const code = await ctx.runMutation(internal.tracking.getOrCreateShortLinkInternal, {
    offerId: offer._id,
    channelKey: channel._id,
    url: storeUrl,
  });
  return `${settings.customShortLink.baseUrl}/l/${code}`;
}

async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  message: string,
  imageUrl: string
): Promise<{ ok: boolean; detail: string }> {
  if (!botToken || !chatId) {
    return { ok: false, detail: "Bot Token ou Chat ID do Telegram não configurado." };
  }
  const withPhoto = Boolean(imageUrl) && message.length <= 1024;
  const attempt = async (markdown: boolean) => {
    const endpoint = `https://api.telegram.org/bot${botToken}/${withPhoto ? "sendPhoto" : "sendMessage"}`;
    const body: Record<string, unknown> = withPhoto
      ? { chat_id: chatId, photo: imageUrl, caption: message }
      : { chat_id: chatId, text: message, disable_web_page_preview: false };
    if (markdown) body.parse_mode = "Markdown";

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    return { ok: Boolean(res.ok && data.ok), detail: data.description || `Telegram HTTP ${res.status}` };
  };

  let res = await attempt(true);
  if (!res.ok && /parse entities/i.test(res.detail)) {
    res = await attempt(false);
  }
  return res.ok ? { ok: true, detail: "Enviado via Telegram Bot API." } : res;
}

async function getSettings(ctx: ActionCtx) {
  return await ctx.runQuery(internal.automation.getSettingsInternal, {});
}

async function dispatchSingle(
  ctx: ActionCtx,
  channelId: Id<"channels">,
  offerId: Id<"offers">,
  customMessage?: string,
  ignoreGuardrails = false
): Promise<{ ok: boolean; stop: boolean; waitingInterval?: boolean; detail: string }> {
  const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, { id: channelId });
  if (!bundle) return { ok: false, stop: true, detail: "Canal não encontrado." };
  const { channel, brand, bufferAccount, tracking } = bundle;

  const offer = await ctx.runQuery(internal.offers.getByIdInternal, { id: offerId });
  if (!offer) {
    await ctx.runMutation(internal.channels.markQueueItemInternal, {
      channelId,
      offerId,
      status: "discarded",
      reason: "Oferta apagada",
    });
    return { ok: false, stop: false, detail: "Oferta não encontrada." };
  }

  const settings = await getSettings(ctx);
  const blockReason = linkBlockReason(offer, brand, Boolean(settings.shopeeCreds));
  if (blockReason) {
    await ctx.runMutation(internal.channels.markQueueItemInternal, {
      channelId,
      offerId,
      status: "discarded",
      reason: /oficial/.test(blockReason) ? "Sem link oficial de loja" : "Link sem a sua tag de afiliado",
    });
    return { ok: false, stop: false, detail: blockReason };
  }

  const template =
    brand?.messageTemplate || "🔥 *{{titulo}}*\n\n💰 {{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}";

  if (!ignoreGuardrails) {
    const guard = await ctx.runQuery(internal.channels.checkGuardrailsInternal, {
      channelId,
      dailyLimit: settings.operational.dailyLimit,
      intervalSeconds: settings.operational.intervalSeconds,
      scheduleStart: settings.operational.scheduleStart,
      scheduleEnd: settings.operational.scheduleEnd,
    });
    if (!guard.allowed) {
      const preview = formatOfferMessage(
        {
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: offer.urlAffiliate,
        },
        template
      );
      if (!guard.waitingInterval) {
        await ctx.runMutation(internal.channels.recordDispatchInternal, {
          offerId,
          channelId,
          provider: "sistema",
          destination: channel.destinationId,
          status: "blocked",
          detail: guard.reason || "Bloqueado pelas travas.",
          message: preview,
        });
      }
      return {
        ok: false,
        stop: true,
        waitingInterval: guard.waitingInterval,
        detail: guard.reason || "Bloqueado pelas travas.",
      };
    }
  }

  const channelUrl = await buildChannelUrl(ctx, offer, channel, tracking, settings);
  const message = customMessage?.trim()
    ? channelUrl === offer.urlAffiliate
      ? customMessage.trim()
      : customMessage.trim().split(offer.urlAffiliate).join(channelUrl)
    : formatOfferMessage(
        {
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: channelUrl,
        },
        template
      );

  if (settings.operational.testMode) {
    await ctx.runMutation(internal.channels.recordDispatchInternal, {
      offerId,
      channelId,
      provider: channel.provider,
      destination: channel.destinationId,
      status: "simulated",
      detail: "Modo teste ativo: mensagem simulada sem disparo real.",
      message,
    });
    await ctx.runMutation(internal.channels.markQueueItemInternal, {
      channelId,
      offerId,
      status: "sent",
    });
    await ctx.runMutation(internal.offers.markSentInternal, { id: offerId });
    return { ok: true, stop: false, detail: "Modo teste ativo: envio simulado." };
  }

  let sendResult: { ok: boolean; detail: string };
  if (channel.provider === "telegram") {
    sendResult = await sendTelegramMessage(
      channel.botToken || "",
      channel.destinationId,
      message,
      offer.imageUrl
    );
  } else {
    if (!bufferAccount) {
      sendResult = { ok: false, detail: "Conta do Buffer vinculada não encontrada." };
    } else {
      sendResult = await publishOfferToBuffer(
        {
          id: bufferAccount._id,
          name: bufferAccount.name,
          apiKey: bufferAccount.apiKey,
          organizationId: bufferAccount.organizationId,
        },
        channel.destinationId,
        channel.network,
        {
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: channelUrl,
          imageUrl: offer.imageUrl,
        },
        message,
        settings.storyTemplate
      );
    }
  }

  await ctx.runMutation(internal.channels.recordDispatchInternal, {
    offerId,
    channelId,
    provider: channel.provider,
    destination: channel.destinationId,
    status: sendResult.ok ? "sent" : "error",
    detail: sendResult.detail,
    message,
  });

  if (sendResult.ok) {
    await ctx.runMutation(internal.channels.markQueueItemInternal, {
      channelId,
      offerId,
      status: "sent",
    });
    await ctx.runMutation(internal.offers.markSentInternal, { id: offerId });
    return { ok: true, stop: false, detail: sendResult.detail };
  }

  return { ok: false, stop: true, detail: sendResult.detail };
}

export const dispatchOfferToChannel = action({
  args: {
    channelId: v.id("channels"),
    offerId: v.optional(v.id("offers")),
    customMessage: v.optional(v.string()),
    ignoreGuardrails: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ sent: number; detail: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    await ctx.runMutation(internal.channels.triageAllInternal, {});
    const settings = await getSettings(ctx);

    const ids: Id<"offers">[] = args.offerId
      ? [args.offerId]
      : (
          await ctx.runQuery(internal.channels.getNextBatchForChannelInternal, {
            channelId: args.channelId,
            expireHours: settings.operational.expireOffersHours,
          })
        ).map((o: Doc<"offers">) => o._id);

    if (ids.length === 0) {
      return { sent: 0, detail: "A fila desse canal está vazia." };
    }

    let sent = 0;
    let detail = "";
    for (const id of ids) {
      const r = await dispatchSingle(
        ctx,
        args.channelId,
        id,
        args.offerId ? args.customMessage : undefined,
        Boolean(args.ignoreGuardrails)
      );
      if (r.ok) sent++;
      detail = r.detail;
      if (r.stop) break;
    }

    return { sent, detail };
  },
});

export const runDispatchRoundInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ sent: number; notes: string[] }> => {
    const settings = await getSettings(ctx);
    await ctx.runMutation(internal.offers.expireOldInternal, {
      expireHours: settings.operational.expireOffersHours,
    });
    await ctx.runMutation(internal.channels.triageAllInternal, {});

    const autoChannels = await ctx.runQuery(internal.channels.listActiveAutoInternal, {});
    const now = Date.now();
    let totalSent = 0;
    const notes: string[] = [];

    for (const ch of autoChannels) {
      if (ch.lastSentAt && now - ch.lastSentAt < ch.intervalMin * 60_000) continue;
      const batch = await ctx.runQuery(internal.channels.getNextBatchForChannelInternal, {
        channelId: ch._id,
        expireHours: settings.operational.expireOffersHours,
      });
      if (batch.length === 0) continue;

      let sentInChannel = 0;
      let waitingInterval = false;
      let lastDetail = "";

      for (const offer of batch) {
        const r = await dispatchSingle(ctx, ch._id, offer._id);
        if (r.ok) sentInChannel++;
        lastDetail = r.detail;
        if (r.stop) {
          waitingInterval = Boolean(r.waitingInterval);
          break;
        }
      }

      if (sentInChannel > 0 || !waitingInterval) {
        await ctx.runMutation(internal.channels.touchChannelRoundInternal, { channelId: ch._id });
      }
      totalSent += sentInChannel;
      if (sentInChannel > 0 || lastDetail) {
        notes.push(`${ch.name}: ${sentInChannel}${sentInChannel ? "" : ` (${lastDetail})`}`);
      }
    }

    if (totalSent > 0) {
      await ctx.runMutation(internal.automation.recordLogInternal, {
        offersCollected: 0,
        monitorsChecked: 0,
        alertsTriggered: 0,
        dispatchesSent: totalSent,
        detail: `Envio automático: ${notes.join(" | ")}`,
      });
    }

    return { sent: totalSent, notes };
  },
});

export const testTelegramChannel = action({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args): Promise<{ ok: boolean; detail: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, {
      id: args.channelId,
    });
    if (!bundle || bundle.channel.provider !== "telegram") {
      throw new Error("Canal Telegram não encontrado.");
    }
    return await sendTelegramMessage(
      bundle.channel.botToken || "",
      bundle.channel.destinationId,
      "✅ *Promos Monster conectado!*\nCanal configurado e pronto para receber ofertas.",
      ""
    );
  },
});

export const saveBufferAccount = action({
  args: {
    id: v.optional(v.id("bufferAccounts")),
    name: v.optional(v.string()),
    apiKey: v.string(),
  },
  handler: async (ctx, args): Promise<{ id: Id<"bufferAccounts">; organizationId: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const { organizationId } = await verifyBufferKey(args.apiKey);
    const id = await ctx.runMutation(internal.channels.upsertBufferAccountInternal, {
      id: args.id,
      name: args.name || "",
      apiKey: args.apiKey.trim(),
      organizationId,
    });
    return { id, organizationId };
  },
});

export const listBufferAccountChannels = action({
  args: {},
  handler: async (
    ctx
  ): Promise<{
    channels: Array<{
      id: string;
      name: string;
      network: string;
      type: string;
      avatar: string;
      accountId: string;
      supported: boolean;
      reminderOnly: boolean;
      locked: boolean;
    }>;
    errors: Record<string, string>;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const accounts = await ctx.runQuery(internal.channels.listBufferAccountsCredsInternal, {});
    return await fetchBufferChannels(
      accounts.map((a: Doc<"bufferAccounts">) => ({
        id: a._id,
        name: a.name,
        apiKey: a.apiKey,
        organizationId: a.organizationId,
      }))
    );
  },
});

export const previewStoryArt = action({
  args: {
    title: v.string(),
    store: v.string(),
    price: v.number(),
    oldPrice: v.optional(v.number()),
    discountPct: v.optional(v.number()),
    coupon: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    template: v.optional(v.any()),
  },
  handler: async (ctx, args): Promise<{ dataUri: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const settings = await getSettings(ctx);
    let template = settings.storyTemplate;
    if (args.template) {
      const parsed = validateStoryTemplate(args.template);
      if ("error" in parsed) throw new Error(parsed.error);
      template = parsed.template;
    }

    const jpeg = await generateStoryArt(
      {
        title: args.title,
        store: args.store,
        price: args.price,
        oldPrice: args.oldPrice,
        discountPct: args.discountPct,
        coupon: args.coupon,
        imageUrl: args.imageUrl || "",
      },
      template
    );
    return { dataUri: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
  },
});
