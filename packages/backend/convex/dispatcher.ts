"use node";

import {
  STORE_NAMES,
  evaluateTelegramAutoApproval,
  formatOfferMessage,
  hasUserAffiliateTag,
  isOfficialStoreLink,
  linkWithTracking,
  storeFromLink,
  subIdFromDestination,
  type DetectedStore,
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
import { resolveCouponStoreLinks } from "./lib/couponPattern";
import { BlockedAddressError, safeFetch } from "./lib/safeFetch";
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
    tracking?.subId || subIdFromDestination(channel.destinationId, channel.name, channel.provider === "buffer" ? "buffer" : "telegram");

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
  imageUrl: string,
  imageBase64?: string
): Promise<{ ok: boolean; detail: string }> {
  if (!botToken || !chatId) {
    return { ok: false, detail: "Bot Token ou Chat ID do Telegram não configurado." };
  }

  if (imageBase64 && message.length <= 1024) {
    const cleanB64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const bytes = Buffer.from(cleanB64, "base64");
    const sendMultipart = async (markdown: boolean) => {
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("caption", message);
      if (markdown) form.append("parse_mode", "Markdown");
      form.append("photo", new Blob([bytes], { type: "image/png" }), "cupom.png");
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
      return { ok: Boolean(res.ok && data.ok), detail: data.description || `Telegram HTTP ${res.status}` };
    };
    let r = await sendMultipart(true);
    if (!r.ok && /parse entities/i.test(r.detail)) r = await sendMultipart(false);
    return r.ok ? { ok: true, detail: "Enviado via Telegram Bot API." } : r;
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

async function sendWebhookMessage(
  endpoint: string,
  destination: string,
  token: string | undefined,
  message: string,
  imageUrl: string,
  payloadExtra?: Record<string, unknown>
): Promise<{ ok: boolean; detail: string }> {
  if (!endpoint) {
    return { ok: false, detail: "URL do webhook não configurada." };
  }
  try {
    const res = await safeFetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        destination,
        message,
        imageUrl,
        ...payloadExtra,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return { ok: false, detail: `Webhook retornou HTTP ${res.status}.` };
    }
    return { ok: true, detail: "Enviado via Webhook." };
  } catch (err) {
    return {
      ok: false,
      detail:
        err instanceof BlockedAddressError
          ? "Endereço local ou da rede interna bloqueado."
          : err instanceof Error
            ? err.message
            : "Falha ao enviar para o Webhook.",
    };
  }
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

  const fallbackTemplate =
    "🔥 *{{titulo}}*\n\n💰 {{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}";
  const template =
    channel.provider === "telegram"
      ? brand?.telegramTemplate || brand?.messageTemplate || fallbackTemplate
      : brand?.messageTemplate || fallbackTemplate;
  const brandHandle = brand?.handle || settings.operational.brandHandle || brand?.name || "";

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
        template,
        { brand: brandHandle }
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
        template,
        { brand: brandHandle }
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
  } else if (channel.provider === "webhook") {
    sendResult = await sendWebhookMessage(
      channel.endpoint || channel.destinationId,
      channel.destinationId,
      channel.botToken,
      message,
      offer.imageUrl,
      {
        offer: {
          id: offer._id,
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice ?? null,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: channelUrl,
        },
      }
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

async function runDispatchOfferMulti(
  ctx: ActionCtx,
  args: {
    offerId: Id<"offers">;
    channelIds?: Id<"channels">[];
    customMessage?: string;
    ignoreGuardrails?: boolean;
  }
): Promise<{ ok: boolean; sent: number; total: number; detail: string }> {
  const offer = await ctx.runQuery(internal.offers.getByIdInternal, { id: args.offerId });
  if (!offer) throw new Error("Oferta não encontrada.");

  let targetIds = args.channelIds?.length ? args.channelIds : [];
  if (targetIds.length === 0) {
    const autoChannels = await ctx.runQuery(internal.channels.listActiveAutoInternal, {});
    targetIds = autoChannels
      .filter((c: Doc<"channels">) => c.brandId === offer.brandId)
      .map((c: Doc<"channels">) => c._id);
  }
  if (targetIds.length === 0) {
    return {
      ok: false,
      sent: 0,
      total: 0,
      detail: "Nenhum canal de destino selecionado ou no automático.",
    };
  }

  let sent = 0;
  let lastDetail = "";
  for (const chId of targetIds) {
    const r = await dispatchSingle(
      ctx,
      chId,
      args.offerId,
      args.customMessage,
      Boolean(args.ignoreGuardrails)
    );
    if (r.ok) sent++;
    lastDetail = r.detail;
  }

  return {
    ok: sent > 0,
    sent,
    total: targetIds.length,
    detail:
      sent > 0
        ? `Enviada para ${sent} de ${targetIds.length} canal(is).`
        : lastDetail || "Não foi possível disparar.",
  };
}

export const dispatchOffer = action({
  args: {
    offerId: v.id("offers"),
    channelIds: v.optional(v.array(v.id("channels"))),
    customMessage: v.optional(v.string()),
    ignoreGuardrails: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
    return await runDispatchOfferMulti(ctx, args);
  },
});

export const dispatchOfferInternal = internalAction({
  args: {
    offerId: v.id("offers"),
    channelIds: v.optional(v.array(v.id("channels"))),
    customMessage: v.optional(v.string()),
    ignoreGuardrails: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => await runDispatchOfferMulti(ctx, args),
});

export const runDispatchRoundInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ sent: number; notes: string[] }> => {
    const settings = await getSettings(ctx);
    await ctx.runMutation(internal.offers.expireOldInternal, {
      expireHours: settings.operational.expireOffersHours,
    });
    if (settings.automation.telegramAutoApprove) {
      await ctx.runMutation(internal.offers.autoApproveEligibleInternal, {});
    }
    await ctx.runMutation(internal.channels.triageAllInternal, {});

    const [autoChannels, brands] = await Promise.all([
      ctx.runQuery(internal.channels.listActiveAutoInternal, {}),
      ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ]);
    const brandMap = new Map(brands.map((b: Doc<"brands">) => [b._id, b]));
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

      const brand = brandMap.get(ch.brandId);
      const filteredBatch =
        ch.provider === "telegram" && settings.automation.telegramAutoApprove
          ? batch.filter((offer: Doc<"offers">) => {
              if (offer.status === "new") return false;
              const check = evaluateTelegramAutoApproval(
                {
                  price: offer.price,
                  oldPrice: offer.oldPrice ?? null,
                  discountPct: offer.discountPct ?? null,
                  urlOriginal: offer.urlOriginal,
                  urlAffiliate: offer.urlAffiliate,
                },
                brand
                  ? {
                      amazonTag: brand.amazonTag,
                      shopeeId: brand.shopeeId,
                      mercadolivreTag: brand.mercadolivreTag,
                      aliexpressId: brand.aliexpressId,
                      awinId: brand.awinId,
                    }
                  : null,
                {
                  enabled: true,
                  requireOwnTag: settings.automation.telegramRequireOwnTag,
                  minDiscountPct: settings.automation.telegramMinDiscountPct,
                },
                { shopeeApiActive: Boolean(settings.shopeeCreds) }
              );
              return check.approved;
            })
          : batch;

      if (filteredBatch.length === 0) continue;

      let sentInChannel = 0;
      let waitingInterval = false;
      let lastDetail = "";

      for (const offer of filteredBatch) {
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
  handler: async (ctx, args): Promise<{ ok: boolean; detail: string; botUsername?: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, {
      id: args.channelId,
    });
    if (!bundle || bundle.channel.provider !== "telegram") {
      throw new Error("Canal Telegram não encontrado.");
    }
    let botUsername: string | undefined;
    if (bundle.channel.botToken) {
      try {
        const meRes = await fetch(`https://api.telegram.org/bot${bundle.channel.botToken}/getMe`, {
          signal: AbortSignal.timeout(8000),
        });
        const meData = (await meRes.json().catch(() => ({}))) as {
          ok?: boolean;
          result?: { username?: string };
        };
        if (meData.ok && meData.result?.username) {
          botUsername = meData.result.username;
        }
      } catch {
        /* ignore getMe error, sendTelegramMessage reports actual failure */
      }
    }
    const sent = await sendTelegramMessage(
      bundle.channel.botToken || "",
      bundle.channel.destinationId,
      "✅ *Promos Monster conectado!*\nCanal configurado e pronto para receber ofertas.",
      ""
    );
    return { ...sent, ...(botUsername ? { botUsername } : {}) };
  },
});

export const testWebhookChannel = action({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args): Promise<{ ok: boolean; detail: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, {
      id: args.channelId,
    });
    if (!bundle || bundle.channel.provider !== "webhook") {
      throw new Error("Canal Webhook não encontrado.");
    }
    const endpoint = bundle.channel.endpoint || bundle.channel.destinationId;
    return await sendWebhookMessage(
      endpoint,
      bundle.channel.destinationId,
      bundle.channel.botToken,
      "✅ Promos Monster conectado! Teste de webhook.",
      "",
      { test: true }
    );
  },
});

export const saveAndTestShopeeApi = action({
  args: {
    appId: v.string(),
    secret: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    configured: boolean;
    appId: string;
    test: { ok: boolean; link?: string; error?: string } | null;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const saved = await ctx.runMutation(internal.settings.setShopeeCredsInternal, {
      appId: args.appId,
      secret: args.secret,
    });
    if (!saved.configured) {
      return { configured: false, appId: saved.appId, test: null };
    }
    const test = await generateShopeeShortLink("https://shopee.com.br/", {
      appId: saved.appId,
      secret: saved.secret,
    });
    return {
      configured: true,
      appId: saved.appId,
      test: test.ok ? { ok: true, link: test.link } : { ok: false, error: test.error },
    };
  },
});

export const dispatchCouponToChannels = action({
  args: {
    couponId: v.id("coupons"),
    channelIds: v.array(v.id("channels")),
    customMessage: v.optional(v.string()),
    imageBase64: v.optional(v.string()),
    linkCupom: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    ok: boolean;
    simulated: boolean;
    message: string;
    sent: number;
    total: number;
    results: Array<{ channelId: Id<"channels">; ok: boolean; detail: string }>;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const coupon = await ctx.runQuery(internal.coupons.getByIdInternal, { id: args.couponId });
    if (!coupon) throw new Error("Cupom não encontrado.");

    if (args.channelIds.length === 0) {
      throw new Error("Escolha pelo menos um canal de destino.");
    }

    const [settings, brands] = await Promise.all([
      getSettings(ctx),
      ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ]);
    const primaryBrand =
      (coupon.brandId ? brands.find((b: Doc<"brands">) => b._id === coupon.brandId) : null) ||
      brands.find((b: Doc<"brands">) => b.active) ||
      brands[0];

    const resolvedLinks = resolveCouponStoreLinks(
      settings.couponPattern,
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

    const storeName =
      STORE_NAMES[coupon.store as DetectedStore] || coupon.store || "Oferta Especial";
    const linkFinal = (args.linkCupom || resolvedLinks[coupon.store] || "").trim();
    const minTxt = coupon.minValue > 0 ? `R$ ${coupon.minValue.toFixed(0)}` : "";
    const validityClean =
      coupon.validity && !/detectado automaticamente/i.test(coupon.validity)
        ? coupon.validity.trim()
        : "";
    const handle = primaryBrand?.handle || settings.operational.brandHandle || "";

    const message =
      args.customMessage?.trim() ||
      settings.couponPattern.messageTemplate
        .split("\n")
        .map((line: string) => {
          if (line.includes("{link}") && !linkFinal) return null;
          if (line.includes("{arroba}") && !handle) return null;
          if (line.includes("{minimo}") && !minTxt) return null;
          if (line.includes("{validade}") && !validityClean) return null;
          return line
            .replace(/\{loja\}/gi, storeName)
            .replace(/\{codigo\}/gi, coupon.code.toUpperCase())
            .replace(/\{link\}/gi, linkFinal)
            .replace(/\{arroba\}/gi, handle)
            .replace(/\{minimo\}/gi, minTxt)
            .replace(/\{validade\}/gi, validityClean);
        })
        .filter((l: string | null): l is string => l !== null)
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    if (settings.operational.testMode) {
      return {
        ok: true,
        simulated: true,
        message,
        sent: args.channelIds.length,
        total: args.channelIds.length,
        results: args.channelIds.map((channelId) => ({
          channelId,
          ok: true,
          detail: "Modo teste ativo: envio simulado.",
        })),
      };
    }

    const results: Array<{ channelId: Id<"channels">; ok: boolean; detail: string }> = [];
    for (const chId of args.channelIds) {
      const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, { id: chId });
      if (!bundle) {
        results.push({ channelId: chId, ok: false, detail: "Canal não encontrado." });
        continue;
      }
      if (bundle.channel.provider === "telegram") {
        const res = await sendTelegramMessage(
          bundle.channel.botToken || "",
          bundle.channel.destinationId,
          message,
          "",
          args.imageBase64
        );
        results.push({ channelId: chId, ok: res.ok, detail: res.detail });
      } else if (bundle.channel.provider === "webhook") {
        const res = await sendWebhookMessage(
          bundle.channel.endpoint || bundle.channel.destinationId,
          bundle.channel.destinationId,
          bundle.channel.botToken,
          message,
          ""
        );
        results.push({ channelId: chId, ok: res.ok, detail: res.detail });
      } else {
        results.push({
          channelId: chId,
          ok: false,
          detail: "Disparo de cupom suportado apenas para Telegram e Webhook.",
        });
      }
    }

    const sent = results.filter((r) => r.ok).length;
    return {
      ok: sent > 0,
      simulated: false,
      message,
      sent,
      total: args.channelIds.length,
      results,
    };
  },
});

export const notifyCrmLead = action({
  args: {
    leadId: v.id("crmLeads"),
    offerId: v.id("offers"),
    channelId: v.optional(v.id("channels")),
    customMessage: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{ ok: boolean; simulated: boolean; message: string; detail: string }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const [lead, offer, settings, brands] = await Promise.all([
      ctx.runQuery(internal.crm.getLeadByIdInternal, { id: args.leadId }),
      ctx.runQuery(internal.offers.getByIdInternal, { id: args.offerId }),
      getSettings(ctx),
      ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ]);
    if (!lead) throw new Error("Contato VIP não encontrado.");
    if (!offer) throw new Error("Oferta não encontrada.");

    const brand = brands.find((b: Doc<"brands">) => b._id === offer.brandId);
    const blockReason = linkBlockReason(offer, brand, Boolean(settings.shopeeCreds));
    if (blockReason) {
      return { ok: false, simulated: false, message: "", detail: blockReason };
    }

    const firstName = lead.name.trim().split(/\s+/)[0] || "";
    const priceStr = offer.price > 0 ? `R$ ${offer.price.toFixed(2).replace(".", ",")}` : "";
    const message =
      args.customMessage?.trim() ||
      [
        `Oi${firstName ? `, ${firstName}` : ""}! Apareceu o que você pediu:`,
        "",
        `*${offer.title}*`,
        priceStr ? `💰 ${priceStr}` : null,
        offer.coupon ? `🎟️ Cupom: ${offer.coupon}` : null,
        "",
        `🛒 ${offer.urlAffiliate}`,
      ]
        .filter((l): l is string => l !== null)
        .join("\n");

    const chatId = (lead.telegramChatId || "").trim();
    if (!chatId) {
      return {
        ok: false,
        simulated: false,
        message,
        detail: "Contato sem Chat ID do Telegram. Copie a mensagem para enviar manualmente.",
      };
    }

    if (settings.operational.testMode) {
      await ctx.runMutation(internal.crm.markLeadNotifiedInternal, { id: lead._id });
      return {
        ok: true,
        simulated: true,
        message,
        detail: "Modo teste ativo: aviso simulado e contato marcado como avisado.",
      };
    }

    const botConfig = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    let botToken = botConfig.token;
    if (args.channelId) {
      const bundle = await ctx.runQuery(internal.channels.getChannelWithCredsInternal, {
        id: args.channelId,
      });
      if (bundle?.channel.botToken) botToken = bundle.channel.botToken;
    }

    const res = await sendTelegramMessage(botToken, chatId, message, offer.imageUrl);
    if (res.ok) {
      await ctx.runMutation(internal.crm.markLeadNotifiedInternal, { id: lead._id });
    }
    return { ok: res.ok, simulated: false, message, detail: res.detail };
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
