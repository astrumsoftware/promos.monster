"use node";

import crypto from "node:crypto";
import {
  STORE_NAMES,
  convertAffiliateLink,
  detectStore,
  extractCoupon,
  extractDedupHash,
  extractPrices,
  extractTitleFromText,
  extractUrlsFromText,
  formatBRL,
  looksLikeCouponCode,
  parseBRLNumber,
  type BrandAffiliateTags,
  type DetectedStore,
} from "@rastreia.promo/core";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import {
  isFirecrawlConfigured,
  scrapeCouponWithFirecrawl,
  scrapeOfferProductWithFirecrawl,
} from "./lib/firecrawl";
import { finalizeAffiliateLink } from "./lib/shopee";
import {
  hasConfiguredAffiliateForStore,
  isAuthorizedTelegramAdmin,
  listConfiguredAffiliateStores,
  parseAdminIdentifiers,
} from "./lib/telegramAdmin";
import { extractProductFromMLShowcase, unshortenUrl } from "./lib/unshorten";

export const BOT_COMMANDS = [
  { command: "start", description: "Abrir menu administrativo do bot" },
  { command: "menu", description: "Mostrar comandos e ações do bot" },
  { command: "oferta", description: "Criar oferta a partir de um link" },
  { command: "cupom", description: "Criar cupom a partir de link ou texto" },
  { command: "monitor", description: "Criar monitor de preço admin" },
  { command: "monitores", description: "Listar monitores de preço admin" },
  { command: "status", description: "Ver lojas afiliadas ativas e Firecrawl" },
];

type TelegramApiResponse<T = Record<string, unknown>> = {
  ok?: boolean;
  description?: string;
  result?: T;
};

interface AdminDraftState {
  url: string;
  rawText: string;
  brandId: Id<"brands">;
  store: DetectedStore;
  createdAt: number;
}

function brandTags(brand: Doc<"brands">): BrandAffiliateTags {
  return {
    amazonTag: brand.amazonTag,
    shopeeId: brand.shopeeId,
    mercadolivreTag: brand.mercadolivreTag,
    aliexpressId: brand.aliexpressId,
    awinId: brand.awinId,
  };
}

async function tgCall<T = Record<string, unknown>>(
  token: string,
  method: string,
  body?: Record<string, unknown>
): Promise<TelegramApiResponse<T> | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;
  const res = await fetch(`https://api.telegram.org/bot${cleanToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(12_000),
  });
  return (await res.json().catch(() => null)) as TelegramApiResponse<T> | null;
}

async function tgSend(
  token: string,
  chatId: string,
  text: string,
  replyMarkup?: Record<string, unknown>
) {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "Markdown",
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  };
  const res = await tgCall(token, "sendMessage", body);
  if (res && !res.ok && /parse entities/i.test(res.description || "")) {
    delete body.parse_mode;
    await tgCall(token, "sendMessage", body);
  }
}

async function assertAdmin(ctx: ActionCtx) {
  const viewer = await ctx.runQuery(api.users.viewer, {});
  if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
}

function formatStoreList(stores: DetectedStore[]): string {
  if (stores.length === 0) return "Nenhuma loja com afiliado configurado no painel";
  return stores.map((s) => STORE_NAMES[s] || s).join(", ");
}

function detectStoreFromText(text: string): DetectedStore {
  const t = text.toLowerCase();
  if (t.includes("amazon") || t.includes("amzn")) return "amazon";
  if (t.includes("mercado livre") || t.includes("mercadolivre") || t.includes("meli") || /\bml\b/.test(t)) {
    return "mercadolivre";
  }
  if (t.includes("shopee") || t.includes("shope.ee")) return "shopee";
  if (t.includes("aliexpress") || /\bali\b/.test(t)) return "aliexpress";
  if (
    t.includes("awin") ||
    t.includes("magalu") ||
    t.includes("magazine") ||
    t.includes("kabum") ||
    t.includes("casas bahia")
  ) {
    return "awin";
  }
  return "outra";
}

function extractExplicitTargetPrice(rawText: string): number {
  const withoutUrls = rawText.replace(/https?:\/\/\S+/gi, " ").trim();
  if (!withoutUrls) return 0;
  const match = withoutUrls.match(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/);
  if (!match?.[1]) return 0;
  if (match[1].includes(",")) return parseBRLNumber(match[1]);
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function extractCouponCandidate(text: string): string {
  const fromParser = extractCoupon(text);
  if (fromParser) return fromParser;
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, " ").trim();
  const tokens = withoutUrls.split(/\s+/).filter(Boolean);
  for (const rawTok of tokens) {
    const clean = rawTok.replace(/^[`"'*]+|[`"'*.,;:!?]+$/g, "");
    if (clean.startsWith("/")) continue;
    if (looksLikeCouponCode(clean)) return clean.toUpperCase();
  }
  return "";
}

async function resolveAdminUrlContext(
  ctx: ActionCtx,
  rawUrl: string,
  preferredBrandId?: Id<"brands">
) {
  let targetUrl = (await unshortenUrl(rawUrl.trim())) || rawUrl.trim();
  if (/mercadoli[vb]re\.com(\.[a-z]{2})?\/social\//i.test(targetUrl)) {
    const product = await extractProductFromMLShowcase(targetUrl);
    if (product) targetUrl = product;
  }

  const store = detectStore(targetUrl);
  const [brands, settings] = await Promise.all([
    ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ctx.runQuery(internal.automation.getSettingsInternal, {}),
  ]);

  const shopeeApiActive = Boolean(settings.shopeeCreds);
  const activeBrands = brands.filter((b: Doc<"brands">) => b.active);
  const candidateBrands = activeBrands.length > 0 ? activeBrands : brands;

  const preferredBrand = preferredBrandId
    ? brands.find((b: Doc<"brands">) => b._id === preferredBrandId)
    : undefined;
  const primaryBrand = preferredBrand ?? candidateBrands[0] ?? null;

  const matchingBrand =
    (primaryBrand && hasConfiguredAffiliateForStore(store, brandTags(primaryBrand), shopeeApiActive)
      ? primaryBrand
      : candidateBrands.find((b: Doc<"brands">) =>
          hasConfiguredAffiliateForStore(store, brandTags(b), shopeeApiActive)
        )) ?? primaryBrand;

  const configuredStores = matchingBrand
    ? listConfiguredAffiliateStores(brandTags(matchingBrand), shopeeApiActive)
    : [];
  const isAffiliateConfigured = Boolean(
    matchingBrand && hasConfiguredAffiliateForStore(store, brandTags(matchingBrand), shopeeApiActive)
  );

  return {
    targetUrl,
    store,
    brand: matchingBrand,
    settings,
    shopeeApiActive,
    configuredStores,
    isAffiliateConfigured,
  };
}

function unconfiguredStoreMessage(store: DetectedStore, configuredStores: DetectedStore[]): string {
  const storeName = STORE_NAMES[store] || store;
  return [
    `⚠️ A loja *${storeName}* não possui programa de afiliado configurado no painel admin.`,
    "",
    `Lojas com afiliado ativo: *${formatStoreList(configuredStores)}*.`,
    "Configure a tag da loja em *Marcas / Afiliados* no painel antes de criar ofertas, cupons ou monitores por aqui.",
  ].join("\n");
}

async function sendAdminMenu(ctx: ActionCtx, token: string, chatId: string, name: string) {
  const [brands, settings] = await Promise.all([
    ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ctx.runQuery(internal.automation.getSettingsInternal, {}),
  ]);
  const primaryBrand = brands.find((b: Doc<"brands">) => b.active) ?? brands[0] ?? null;
  const configuredStores = primaryBrand
    ? listConfiguredAffiliateStores(brandTags(primaryBrand), Boolean(settings.shopeeCreds))
    : [];

  await tgSend(
    token,
    chatId,
    [
      `🛠️ *Bot Admin — ${primaryBrand?.name || "Rastreia Promo"}*`,
      `Olá, *${name}*! Acesso administrativo liberado.`,
      "",
      "*Como usar:*",
      "• *Envie o link de um produto* (de uma loja com afiliado configurado) para escolher entre *Criar Oferta*, *Monitorar Preço* ou *Criar Cupom* via Firecrawl.",
      "• `/oferta <link>` — Cria oferta aprovada imediatamente.",
      "• `/cupom <código ou link>` — Cadastra cupom na loja afiliada.",
      "• `/monitor <link> [alvo]` — Cria monitor de preço admin.",
      "• `/monitores` — Lista e gerencia monitores admin.",
      "• `/status` — Mostra lojas afiliadas ativas e status do Firecrawl.",
      "",
      `🏪 *Lojas afiliadas ativas:* ${formatStoreList(configuredStores)}`,
      `🔥 *Firecrawl:* ${isFirecrawlConfigured() ? "Ativo" : "Não configurado (fallback HTML)"}`,
    ].join("\n"),
    {
      inline_keyboard: [
        [
          { text: "📉 Monitores Admin", callback_data: "admin:list_monitors" },
          { text: "⚙️ Status", callback_data: "admin:status" },
        ],
      ],
    }
  );
}

async function sendAdminStatus(ctx: ActionCtx, token: string, chatId: string) {
  const [brands, settings] = await Promise.all([
    ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ctx.runQuery(internal.automation.getSettingsInternal, {}),
  ]);
  const primaryBrand = brands.find((b: Doc<"brands">) => b.active) ?? brands[0] ?? null;
  const configuredStores = primaryBrand
    ? listConfiguredAffiliateStores(brandTags(primaryBrand), Boolean(settings.shopeeCreds))
    : [];

  await tgSend(
    token,
    chatId,
    [
      "⚙️ *Status do Bot Admin*",
      "",
      `🏷️ *Marca ativa:* ${primaryBrand?.name || "Nenhuma"}`,
      `🏪 *Afiliados configurados:* ${formatStoreList(configuredStores)}`,
      `🛍️ *Shopee API:* ${settings.shopeeCreds ? "Ativa" : "Inativa"}`,
      `🔥 *Firecrawl:* ${isFirecrawlConfigured() ? "Ativo (FIRECRAWL_API_KEY ok)" : "Não configurado (usando fallback HTML)"}`,
    ].join("\n")
  );
}

async function sendAdminMonitorsList(ctx: ActionCtx, token: string, chatId: string) {
  const monitors = await ctx.runQuery(internal.monitors.listAdminMonitorsInternal, { limit: 10 });
  if (monitors.length === 0) {
    await tgSend(
      token,
      chatId,
      "📉 Nenhum monitor de preço administrativo ativo.\nEnvie `/monitor <link> [alvo]` ou cole um link de produto."
    );
    return;
  }

  const lines: string[] = ["📉 *Monitores de Preço Admin:*", ""];
  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];

  for (const m of monitors.slice(0, 8)) {
    const targetTxt = m.targetPrice > 0 ? ` · Alvo: ${formatBRL(m.targetPrice)}` : " · Qualquer queda";
    lines.push(
      `• *${m.title.slice(0, 50)}* (${m.currentPrice > 0 ? formatBRL(m.currentPrice) : "sem preço"}${targetTxt})`
    );
    buttons.push([
      { text: `🎯 Alvo: ${m.title.slice(0, 18)}`, callback_data: `admin:settarget:${m._id}` },
      { text: "❌ Remover", callback_data: `admin:rmmonitor:${m._id}` },
    ]);
  }

  await tgSend(token, chatId, lines.join("\n"), { inline_keyboard: buttons });
}

async function executeCreateOffer(
  ctx: ActionCtx,
  token: string,
  chatId: string,
  params: { rawUrl: string; rawText: string; brandId?: Id<"brands"> }
) {
  const resolved = await resolveAdminUrlContext(ctx, params.rawUrl, params.brandId);
  if (!resolved.brand || !resolved.isAffiliateConfigured) {
    await tgSend(
      token,
      chatId,
      unconfiguredStoreMessage(resolved.store, resolved.configuredStores)
    );
    return;
  }

  const scraped = await scrapeOfferProductWithFirecrawl(ctx, resolved.targetUrl);
  const textPrices = extractPrices(params.rawText);
  const price = textPrices.price > 0 ? textPrices.price : scraped.price;
  const oldPrice =
    textPrices.oldPrice && textPrices.oldPrice > price
      ? textPrices.oldPrice
      : scraped.oldPrice && scraped.oldPrice > price
        ? scraped.oldPrice
        : undefined;
  const discountPct =
    textPrices.discountPct ??
    (oldPrice && price > 0 ? Math.round(((oldPrice - price) / oldPrice) * 100) : scraped.discountPct);

  const explicitCoupon = extractCoupon(params.rawText);
  const coupon = explicitCoupon || scraped.coupon;

  const textTitle = extractTitleFromText(params.rawText);
  const title = (
    textTitle !== "Oferta sem titulo"
      ? textTitle
      : scraped.title || "Oferta sem titulo"
  ).slice(0, 140);

  const conv = await finalizeAffiliateLink(
    convertAffiliateLink(resolved.targetUrl, brandTags(resolved.brand)),
    resolved.targetUrl,
    resolved.settings.shopeeCreds
  );
  const hashDedup = extractDedupHash(resolved.targetUrl, title);

  const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
    brandId: resolved.brand._id,
    title,
    store: conv.store,
    price,
    oldPrice,
    discountPct,
    coupon,
    urlOriginal: resolved.targetUrl,
    urlAffiliate: conv.urlAffiliate || resolved.targetUrl,
    imageUrl: scraped.imageUrl,
    hashDedup,
    originLabel: "Bot Admin Telegram",
    originalText: params.rawText.slice(0, 2000),
    status: "approved",
    dedupWindowHours: resolved.settings.operational.dedupWindowHours,
  });

  await ctx.runMutation(internal.channels.triageAllInternal, {});

  const priceLine =
    price > 0
      ? `💰 *${formatBRL(price)}*${
          oldPrice ? ` (antes ${formatBRL(oldPrice)}${discountPct ? ` · -${discountPct}%` : ""})` : ""
        }`
      : "💰 Preço não detectado (edite no painel se necessário)";

  await tgSend(
    token,
    chatId,
    [
      ingest.duplicate ? "♻️ *Oferta já existente (reaprovada):*" : "✅ *Oferta criada e aprovada!*",
      "",
      `*${title}*`,
      `🏪 Loja: *${STORE_NAMES[conv.store] || conv.store}*`,
      priceLine,
      coupon ? `🏷️ Cupom: \`${coupon}\`` : null,
      scraped.imageUrl ? "🖼️ Imagem capturada." : "⚠️ Sem imagem detectada.",
      `🔥 Coleta: ${scraped.usedFirecrawl ? "Firecrawl" : "Fallback HTML"}`,
      "",
      `🔗 ${conv.urlAffiliate || resolved.targetUrl}`,
    ]
      .filter(Boolean)
      .join("\n"),
    {
      inline_keyboard: [
        [
          { text: "🚀 Disparar agora", callback_data: `admin:dispatch:${ingest.offerId}` },
          { text: "📉 Monitorar preço", callback_data: `admin:monitor_from_offer:${ingest.offerId}` },
        ],
      ],
    }
  );
}

async function executeCreateCoupon(
  ctx: ActionCtx,
  token: string,
  chatId: string,
  params: { rawText: string; rawUrl?: string; brandId?: Id<"brands"> }
) {
  const urls = params.rawUrl ? [params.rawUrl] : extractUrlsFromText(params.rawText);
  const rawWithoutCmd = params.rawText.replace(/^\/cupom\b\s*/i, "").trim();

  if (urls.length > 0) {
    const resolved = await resolveAdminUrlContext(ctx, urls[0]!, params.brandId);
    if (!resolved.brand || !resolved.isAffiliateConfigured) {
      await tgSend(
        token,
        chatId,
        unconfiguredStoreMessage(resolved.store, resolved.configuredStores)
      );
      return;
    }

    const scraped = await scrapeCouponWithFirecrawl(ctx, resolved.targetUrl);
    const explicitCode = extractCouponCandidate(rawWithoutCmd);
    const code = explicitCode || scraped.code;

    if (!code) {
      await tgSend(
        token,
        chatId,
        [
          "⚠️ Não encontrei um código de cupom nessa página.",
          "Envie informando o código junto do link, ex.: `/cupom PROMO10 https://...`",
        ].join("\n")
      );
      return;
    }

    const textSummary = rawWithoutCmd
      .replace(/https?:\/\/\S+/gi, "")
      .replace(new RegExp(`\\b${code}\\b`, "i"), "")
      .replace(/\s+/g, " ")
      .trim();
    const description =
      textSummary || scraped.description || `Cupom ${STORE_NAMES[resolved.store] || resolved.store}`;

    await ctx.runMutation(internal.coupons.upsertAutomaticInternal, {
      code,
      store: resolved.store,
      description,
      brandId: resolved.brand._id,
      minValue: scraped.minValue > 0 ? scraped.minValue : undefined,
      validity: scraped.validity || undefined,
    });

    await tgSend(
      token,
      chatId,
      [
        "🎟️ *Cupom salvo com sucesso!*",
        "",
        `🏷️ Código: \`${code}\``,
        `🏪 Loja: *${STORE_NAMES[resolved.store] || resolved.store}*`,
        `📝 Descrição: ${description}`,
        scraped.minValue > 0 ? `💵 Pedido mínimo: ${formatBRL(scraped.minValue)}` : null,
        scraped.validity ? `⏳ Validade: ${scraped.validity}` : null,
        `🔥 Coleta: ${scraped.usedFirecrawl ? "Firecrawl" : "Texto/Fallback"}`,
      ]
        .filter(Boolean)
        .join("\n")
    );
    return;
  }

  // No URL: extract code + store from text
  const code = extractCouponCandidate(rawWithoutCmd);
  const store = detectStoreFromText(rawWithoutCmd);
  const [brands, settings] = await Promise.all([
    ctx.runQuery(internal.automation.listBrandsInternal, {}),
    ctx.runQuery(internal.automation.getSettingsInternal, {}),
  ]);
  const primaryBrand = brands.find((b: Doc<"brands">) => b.active) ?? brands[0] ?? null;
  const shopeeApiActive = Boolean(settings.shopeeCreds);
  const configuredStores = primaryBrand
    ? listConfiguredAffiliateStores(brandTags(primaryBrand), shopeeApiActive)
    : [];

  if (!code) {
    await tgSend(
      token,
      chatId,
      "Uso: `/cupom CODIGO loja descrição` ou `/cupom https://link-da-loja`\nEx.: `/cupom PRIME15 amazon 15% OFF em eletrônicos`"
    );
    return;
  }

  if (
    store === "outra" ||
    !primaryBrand ||
    !hasConfiguredAffiliateForStore(store, brandTags(primaryBrand), shopeeApiActive)
  ) {
    await tgSend(
      token,
      chatId,
      [
        store === "outra"
          ? "⚠️ Informe a loja ou envie um link de produto de uma loja afiliada."
          : unconfiguredStoreMessage(store, configuredStores),
        store === "outra" ? `Lojas com afiliado ativo: *${formatStoreList(configuredStores)}*.` : null,
      ]
        .filter(Boolean)
        .join("\n")
    );
    return;
  }

  const description =
    rawWithoutCmd
      .replace(new RegExp(`\\b${code}\\b`, "i"), "")
      .replace(/\s+/g, " ")
      .trim() || `Cupom ${STORE_NAMES[store] || store}`;

  await ctx.runMutation(internal.coupons.upsertAutomaticInternal, {
    code,
    store,
    description,
    brandId: primaryBrand._id,
  });

  await tgSend(
    token,
    chatId,
    [
      "🎟️ *Cupom salvo com sucesso!*",
      "",
      `🏷️ Código: \`${code}\``,
      `🏪 Loja: *${STORE_NAMES[store] || store}*`,
      `📝 Descrição: ${description}`,
    ].join("\n")
  );
}

async function executeCreateAdminMonitor(
  ctx: ActionCtx,
  token: string,
  chatId: string,
  params: { rawUrl: string; rawText?: string; targetPrice?: number; brandId?: Id<"brands"> }
) {
  const resolved = await resolveAdminUrlContext(ctx, params.rawUrl, params.brandId);
  if (!resolved.brand || !resolved.isAffiliateConfigured) {
    await tgSend(
      token,
      chatId,
      unconfiguredStoreMessage(resolved.store, resolved.configuredStores)
    );
    return;
  }

  const scraped = await scrapeOfferProductWithFirecrawl(ctx, resolved.targetUrl);
  const title = (scraped.title || "Produto monitorado").slice(0, 140);
  const hashDedup = extractDedupHash(resolved.targetUrl, title);
  const targetPrice =
    params.targetPrice !== undefined && params.targetPrice > 0
      ? params.targetPrice
      : extractExplicitTargetPrice(params.rawText || "");

  const monitor = await ctx.runMutation(internal.monitors.createMonitorInternal, {
    brandId: resolved.brand._id,
    title,
    url: resolved.targetUrl,
    store: resolved.store,
    imageUrl: scraped.imageUrl,
    hashDedup,
    currentPrice: scraped.price,
    targetPrice,
    notifyOnDrop: true,
  });

  await tgSend(
    token,
    chatId,
    [
      "✅ *Monitor de preço admin criado!*",
      "",
      `*${monitor.title}*`,
      `🏪 Loja: *${STORE_NAMES[resolved.store] || resolved.store}*`,
      monitor.currentPrice > 0
        ? `💰 Preço atual: *${formatBRL(monitor.currentPrice)}*`
        : "💰 Preço será verificado automaticamente no próximo ciclo.",
      monitor.targetPrice > 0
        ? `🎯 Preço alvo: *${formatBRL(monitor.targetPrice)}*`
        : "📉 Modo atual: avisar e aprovar oferta em qualquer queda de preço.",
      `🔥 Coleta: ${scraped.usedFirecrawl ? "Firecrawl" : "Fallback HTML"}`,
    ].join("\n"),
    {
      inline_keyboard: [
        [
          { text: "🎯 Definir preço alvo", callback_data: `admin:settarget:${monitor._id}` },
          { text: "❌ Remover", callback_data: `admin:rmmonitor:${monitor._id}` },
        ],
      ],
    }
  );
}

export const handleUpdateInternal = internalAction({
  args: { update: v.any() },
  handler: async (ctx, args): Promise<{ handled: boolean }> => {
    const botConfig = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    const token = botConfig.token;
    if (!token) return { handled: false };

    const update = args.update as {
      message?: {
        chat?: { id: number | string; type?: string };
        from?: { id?: number | string; first_name?: string; last_name?: string; username?: string };
        text?: string;
      };
      callback_query?: {
        id: string;
        data?: string;
        from?: { id?: number | string; first_name?: string; last_name?: string; username?: string };
        message?: { chat?: { id: number | string; type?: string }; message_id?: number };
      };
    };

    const adminProfiles = await ctx.runQuery(internal.users.getAdminTelegramIdentitiesInternal, {});

    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = String(cq.message?.chat?.id ?? "");
      const data = cq.data || "";
      if (!chatId) return { handled: false };

      const authorized = isAuthorizedTelegramAdmin({
        chatId,
        userId: cq.from?.id !== undefined ? String(cq.from.id) : undefined,
        username: cq.from?.username,
        configuredAdminIds: botConfig.adminIds,
        adminProfiles,
      });

      if (!authorized) {
        await tgCall(token, "answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "⛔ Acesso restrito aos administradores.",
          show_alert: true,
        });
        return { handled: true };
      }

      await tgCall(token, "answerCallbackQuery", { callback_query_id: cq.id });
      const name = [cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(" ") || "Admin";
      const draftKey = `tgAdminDraft:${chatId}`;
      const targetKey = `tgAdminTarget:${chatId}`;

      if (data === "admin:status") {
        await sendAdminStatus(ctx, token, chatId);
        return { handled: true };
      }

      if (data === "admin:list_monitors") {
        await sendAdminMonitorsList(ctx, token, chatId);
        return { handled: true };
      }

      if (data === "admin:draft:cancel") {
        await ctx.runMutation(internal.settings.setTelegramAdminStateInternal, {
          key: draftKey,
          value: null,
        });
        await tgSend(token, chatId, "❌ Ação cancelada.");
        return { handled: true };
      }

      if (
        data === "admin:draft:offer" ||
        data === "admin:draft:monitor" ||
        data === "admin:draft:coupon"
      ) {
        const draft = (await ctx.runQuery(internal.settings.getTelegramAdminStateInternal, {
          key: draftKey,
        })) as AdminDraftState | null;

        if (!draft?.url) {
          await tgSend(token, chatId, "⚠️ Rascunho expirado. Envie o link novamente.");
          return { handled: true };
        }

        await ctx.runMutation(internal.settings.setTelegramAdminStateInternal, {
          key: draftKey,
          value: null,
        });

        if (data === "admin:draft:offer") {
          await executeCreateOffer(ctx, token, chatId, {
            rawUrl: draft.url,
            rawText: draft.rawText || draft.url,
            brandId: draft.brandId,
          });
        } else if (data === "admin:draft:monitor") {
          await executeCreateAdminMonitor(ctx, token, chatId, {
            rawUrl: draft.url,
            rawText: draft.rawText,
            brandId: draft.brandId,
          });
        } else {
          await executeCreateCoupon(ctx, token, chatId, {
            rawUrl: draft.url,
            rawText: draft.rawText || draft.url,
            brandId: draft.brandId,
          });
        }
        return { handled: true };
      }

      if (data.startsWith("admin:dispatch:")) {
        const offerId = data.slice("admin:dispatch:".length) as Id<"offers">;
        const res = await ctx.runAction(internal.dispatcher.dispatchOfferInternal, { offerId });
        await tgSend(
          token,
          chatId,
          res.ok ? `🚀 *Disparo concluído:* ${res.detail}` : `⚠️ *Falha no disparo:* ${res.detail}`
        );
        return { handled: true };
      }

      if (data.startsWith("admin:monitor_from_offer:")) {
        const offerId = data.slice("admin:monitor_from_offer:".length) as Id<"offers">;
        const offer = await ctx.runQuery(internal.offers.getByIdInternal, { id: offerId });
        if (!offer) {
          await tgSend(token, chatId, "⚠️ Oferta não encontrada.");
          return { handled: true };
        }
        const monitor = await ctx.runMutation(internal.monitors.createMonitorInternal, {
          brandId: offer.brandId,
          title: offer.title,
          url: offer.urlOriginal,
          store: offer.store,
          imageUrl: offer.imageUrl,
          hashDedup: offer.hashDedup,
          currentPrice: offer.price,
          targetPrice: 0,
          notifyOnDrop: true,
        });
        await tgSend(
          token,
          chatId,
          `📉 *Monitor admin criado para:* ${monitor.title}`,
          {
            inline_keyboard: [
              [
                { text: "🎯 Definir preço alvo", callback_data: `admin:settarget:${monitor._id}` },
                { text: "❌ Remover", callback_data: `admin:rmmonitor:${monitor._id}` },
              ],
            ],
          }
        );
        return { handled: true };
      }

      if (data.startsWith("admin:rmmonitor:")) {
        const monitorId = data.slice("admin:rmmonitor:".length) as Id<"priceMonitors">;
        const removed = await ctx.runMutation(internal.monitors.removeAdminMonitorInternal, {
          monitorId,
        });
        await tgSend(
          token,
          chatId,
          removed ? "✅ Monitor admin removido." : "⚠️ Monitor não encontrado."
        );
        return { handled: true };
      }

      if (data.startsWith("admin:settarget:")) {
        const monitorId = data.slice("admin:settarget:".length) as Id<"priceMonitors">;
        await ctx.runMutation(internal.settings.setTelegramAdminStateInternal, {
          key: targetKey,
          value: monitorId,
        });
        await tgSend(
          token,
          chatId,
          "Digite o preço alvo em reais (exemplo: `199,90` ou `0` para avisar em qualquer queda):"
        );
        return { handled: true };
      }

      await sendAdminMenu(ctx, token, chatId, name);
      return { handled: true };
    }

    const msg = update.message;
    if (!msg?.chat?.id || !msg.text) return { handled: false };
    if (msg.chat.type && msg.chat.type !== "private") return { handled: false };

    const chatId = String(msg.chat.id);
    const text = msg.text.trim();
    const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || "Admin";

    const authorized = isAuthorizedTelegramAdmin({
      chatId,
      userId: msg.from?.id !== undefined ? String(msg.from.id) : undefined,
      username: msg.from?.username,
      configuredAdminIds: botConfig.adminIds,
      adminProfiles,
    });

    if (!authorized) {
      await tgSend(
        token,
        chatId,
        [
          "⛔ *Acesso restrito.*",
          "Este bot é de uso exclusivo dos administradores da plataforma.",
          "",
          `Seu ID do Telegram: \`${chatId}\``,
        ].join("\n")
      );
      return { handled: true };
    }

    const draftKey = `tgAdminDraft:${chatId}`;
    const targetKey = `tgAdminTarget:${chatId}`;

    if (text === "/start" || text === "/menu") {
      await sendAdminMenu(ctx, token, chatId, name);
      return { handled: true };
    }

    if (text === "/status") {
      await sendAdminStatus(ctx, token, chatId);
      return { handled: true };
    }

    if (text === "/monitores") {
      await sendAdminMonitorsList(ctx, token, chatId);
      return { handled: true };
    }

    if (text.startsWith("/oferta")) {
      const urls = extractUrlsFromText(text);
      if (urls.length === 0) {
        await tgSend(
          token,
          chatId,
          "Uso: `/oferta <link do produto> [preço/cupom opcional]`\nEx.: `/oferta https://www.amazon.com.br/dp/...`"
        );
        return { handled: true };
      }
      await executeCreateOffer(ctx, token, chatId, {
        rawUrl: urls[0]!,
        rawText: text.replace(/^\/oferta\b\s*/i, "").trim(),
      });
      return { handled: true };
    }

    if (text.startsWith("/cupom")) {
      await executeCreateCoupon(ctx, token, chatId, { rawText: text });
      return { handled: true };
    }

    if (text.startsWith("/monitor")) {
      const urls = extractUrlsFromText(text);
      if (urls.length === 0) {
        await tgSend(
          token,
          chatId,
          "Uso: `/monitor <link do produto> [preço_alvo]`\nEx.: `/monitor https://www.amazon.com.br/dp/... 199,90`"
        );
        return { handled: true };
      }
      await executeCreateAdminMonitor(ctx, token, chatId, {
        rawUrl: urls[0]!,
        rawText: text.replace(/^\/monitor\b\s*/i, "").trim(),
      });
      return { handled: true };
    }

    const urls = extractUrlsFromText(text);
    const awaitingTargetMonitorId = (await ctx.runQuery(
      internal.settings.getTelegramAdminStateInternal,
      { key: targetKey }
    )) as Id<"priceMonitors"> | null;

    if (awaitingTargetMonitorId && urls.length === 0) {
      const parsed = parseBRLNumber(text);
      await ctx.runMutation(internal.settings.setTelegramAdminStateInternal, {
        key: targetKey,
        value: null,
      });
      const updated = await ctx.runMutation(internal.monitors.updateAdminMonitorTargetInternal, {
        monitorId: awaitingTargetMonitorId,
        targetPrice: parsed,
        notifyOnDrop: true,
      });
      await tgSend(
        token,
        chatId,
        updated
          ? parsed > 0
            ? `🎯 Preço alvo atualizado para *${formatBRL(parsed)}*!`
            : "📉 Monitor atualizado: avisar em qualquer queda de preço!"
          : "⚠️ Monitor não encontrado."
      );
      return { handled: true };
    }

    if (urls.length > 0) {
      const resolved = await resolveAdminUrlContext(ctx, urls[0]!);
      if (!resolved.brand || !resolved.isAffiliateConfigured) {
        await tgSend(
          token,
          chatId,
          unconfiguredStoreMessage(resolved.store, resolved.configuredStores)
        );
        return { handled: true };
      }

      const draft: AdminDraftState = {
        url: resolved.targetUrl,
        rawText: text,
        brandId: resolved.brand._id,
        store: resolved.store,
        createdAt: Date.now(),
      };
      await ctx.runMutation(internal.settings.setTelegramAdminStateInternal, {
        key: draftKey,
        value: draft,
      });

      const storeName = STORE_NAMES[resolved.store] || resolved.store;
      await tgSend(
        token,
        chatId,
        [
          `🔗 Link detectado da loja *${storeName}* (afiliado *${resolved.brand.name}*).`,
          "Escolha a ação desejada (os dados serão coletados via Firecrawl):",
        ].join("\n"),
        {
          inline_keyboard: [
            [
              { text: "📦 Criar Oferta", callback_data: "admin:draft:offer" },
              { text: "📉 Monitorar Preço", callback_data: "admin:draft:monitor" },
            ],
            [
              { text: "🎟️ Criar Cupom", callback_data: "admin:draft:coupon" },
              { text: "❌ Cancelar", callback_data: "admin:draft:cancel" },
            ],
          ],
        }
      );
      return { handled: true };
    }

    await sendAdminMenu(ctx, token, chatId, name);
    return { handled: true };
  },
});

export const saveAndConfigureBot = action({
  args: {
    token: v.optional(v.string()),
    webhookUrl: v.optional(v.string()),
    webhookSecret: v.optional(v.string()),
    adminIds: v.optional(v.array(v.string())),
    registerWebhook: v.optional(v.boolean()),
    registerCommands: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    ok: boolean;
    botUsername: string;
    botName: string;
    webhookUrl: string;
    webhookRegistered: boolean;
    commandsRegistered: boolean;
  }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    const inputToken = (args.token ?? "").trim();
    const effectiveToken = inputToken || current.token;
    if (!effectiveToken) {
      throw new Error("Informe o Bot Token do @BotFather.");
    }

    const me = await tgCall<{ username?: string; first_name?: string }>(
      effectiveToken,
      "getMe",
      {}
    );
    if (!me?.ok) {
      throw new Error(me?.description || "Token do Telegram inválido.");
    }
    const botUsername = String(me.result?.username || "");
    const botName = String(me.result?.first_name || "");

    const inputSecret = (args.webhookSecret ?? "").trim();
    const effectiveSecret =
      inputSecret || current.webhookSecret || crypto.randomBytes(24).toString("hex");

    const defaultUrl = process.env.CONVEX_SITE_URL
      ? `${process.env.CONVEX_SITE_URL.replace(/\/$/, "")}/telegram/webhook`
      : "";
    const effectiveWebhookUrl =
      (args.webhookUrl ?? "").trim() || current.webhookUrl || defaultUrl;

    await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
      ...(inputToken ? { token: inputToken } : {}),
      webhookSecret: effectiveSecret,
      botUsername,
      botName,
      webhookUrl: effectiveWebhookUrl,
      ...(args.adminIds !== undefined
        ? { adminIds: parseAdminIdentifiers(args.adminIds) }
        : {}),
    });

    const shouldRegisterWebhook = args.registerWebhook !== false;
    if (shouldRegisterWebhook) {
      if (!effectiveWebhookUrl.startsWith("https://")) {
        throw new Error("URL do webhook deve começar com https://");
      }
      const wh = await tgCall(effectiveToken, "setWebhook", {
        url: effectiveWebhookUrl,
        secret_token: effectiveSecret,
        allowed_updates: ["message", "callback_query"],
      });
      if (!wh?.ok) {
        throw new Error(wh?.description || "Falha ao registrar webhook no Telegram.");
      }
    }

    const shouldRegisterCommands = args.registerCommands !== false;
    if (shouldRegisterCommands) {
      const cmdRes = await tgCall(effectiveToken, "setMyCommands", {
        commands: BOT_COMMANDS,
      });
      if (!cmdRes?.ok) {
        throw new Error(cmdRes?.description || "Falha ao registrar comandos no Telegram.");
      }
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        commandsSyncedAt: Date.now(),
      });
    }

    return {
      ok: true,
      botUsername,
      botName,
      webhookUrl: effectiveWebhookUrl,
      webhookRegistered: shouldRegisterWebhook,
      commandsRegistered: shouldRegisterCommands,
    };
  },
});

export const getBotWebhookStatus = action({
  args: {},
  handler: async (
    ctx
  ): Promise<{
    configured: boolean;
    botUsername: string;
    botName: string;
    webhook: {
      url: string;
      pendingUpdateCount: number;
      lastErrorDate: number;
      lastErrorMessage: string;
    } | null;
  }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (!current.token) {
      return { configured: false, botUsername: "", botName: "", webhook: null };
    }

    const [me, info] = await Promise.all([
      tgCall<{ username?: string; first_name?: string }>(current.token, "getMe", {}),
      tgCall<{
        url?: string;
        pending_update_count?: number;
        last_error_date?: number;
        last_error_message?: string;
      }>(current.token, "getWebhookInfo", {}),
    ]);

    return {
      configured: true,
      botUsername: String(me?.result?.username || current.botUsername || ""),
      botName: String(me?.result?.first_name || current.botName || ""),
      webhook: info?.ok
        ? {
            url: String(info.result?.url || ""),
            pendingUpdateCount: Number(info.result?.pending_update_count || 0),
            lastErrorDate: Number(info.result?.last_error_date || 0),
            lastErrorMessage: String(info.result?.last_error_message || ""),
          }
        : null,
    };
  },
});

export const registerCommands = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean; commandsCount: number }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (!current.token) {
      throw new Error("Configure o token do bot primeiro.");
    }

    const res = await tgCall(current.token, "setMyCommands", {
      commands: BOT_COMMANDS,
    });
    if (!res?.ok) {
      throw new Error(res?.description || "Falha ao registrar comandos.");
    }

    await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
      commandsSyncedAt: Date.now(),
    });

    return { ok: true, commandsCount: BOT_COMMANDS.length };
  },
});

export const disconnectBot = action({
  args: {
    deleteWebhook: v.optional(v.boolean()),
    clearCredentials: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (args.deleteWebhook !== false && current.token) {
      await tgCall(current.token, "deleteWebhook", { drop_pending_updates: false });
    }

    if (args.clearCredentials) {
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        clearPanelConfig: true,
      });
    } else {
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        webhookUrl: "",
      });
    }

    return { ok: true };
  },
});
