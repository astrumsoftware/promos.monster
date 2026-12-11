"use node";

import {
  arrivedAtStore,
  cleanOfferTitle,
  convertAffiliateLink,
  detectStore,
  evaluateTelegramAutoApproval,
  extractCoupon,
  extractDedupHash,
  extractPrices,
  extractTitleFromText,
  formatOfferMessage,
  hasUserAffiliateTag,
  isOfficialStore,
  isOfficialStoreLink,
  isShopeeShortLink,
  parseTelegramPreviewPosts,
  telegramChannelFromUrl,
  telegramPreviewUrl,
  type BrandAffiliateTags,
  type DetectedStore,
} from "@rastreia.promo/core";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { safeFetch } from "./lib/safeFetch";
import { finalizeAffiliateLink, type ShopeeCredentials } from "./lib/shopee";
import {
  extractProductFromMLShowcase,
  extractUrlMetadata,
  findStoreUrlInMessage,
  unshortenUrl,
} from "./lib/unshorten";

const UA_BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const PROMOBIT_PAUSE_MS = 1200;
const PROMOBIT_COOLDOWN_MS = 15 * 60_000;
const TELEGRAM_MIN_INTERVAL_MS = 60_000;
const TELEGRAM_FIRST_RUN_WINDOW_MS = 30 * 60_000;

export interface CollectResult {
  sourceId: string;
  sourceName: string;
  read: number;
  added: number;
  duplicates: number;
  filtered: number;
  coupons: number;
  error?: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function mapStoreFromDomain(domain?: string | null, name?: string | null): DetectedStore {
  const s = `${domain || ""} ${name || ""}`.toLowerCase();
  if (s.includes("amazon")) return "amazon";
  if (s.includes("mercadolivre") || s.includes("mercadolibre") || s.includes("mercado livre")) {
    return "mercadolivre";
  }
  if (s.includes("shopee")) return "shopee";
  if (s.includes("aliexpress")) return "aliexpress";
  if (
    s.includes("magalu") ||
    s.includes("magazineluiza") ||
    s.includes("kabum") ||
    s.includes("nike") ||
    s.includes("netshoes")
  ) {
    return "awin";
  }
  return "outra";
}

function passesBrandFilters(title: string, price: number, brand: Doc<"brands">): boolean {
  const lower = title.toLowerCase();
  if (brand.blockedWords.some((b) => b.trim() && lower.includes(b.trim().toLowerCase()))) {
    return false;
  }
  if (price > 0) {
    if (brand.minPrice > 0 && price < brand.minPrice) return false;
    if (brand.maxPrice > 0 && price > brand.maxPrice) return false;
  }
  return true;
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

function autoApproveMeta(
  offer: {
    price: number;
    oldPrice?: number;
    discountPct?: number;
    urlOriginal: string;
    urlAffiliate: string;
  },
  brand: Doc<"brands">,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): {
  status: "new" | "approved";
  autoApproved?: boolean;
  autoApproveReason?: string;
} {
  if (!settings.automation.telegramAutoApprove) {
    return { status: "new" };
  }
  const res = evaluateTelegramAutoApproval(
    offer,
    brandTags(brand),
    {
      enabled: settings.automation.telegramAutoApprove,
      requireOwnTag: settings.automation.telegramRequireOwnTag,
      minDiscountPct: settings.automation.telegramMinDiscountPct,
    },
    { shopeeApiActive: Boolean(settings.shopeeCreds) }
  );
  return res.approved
    ? { status: "approved", autoApproved: true, autoApproveReason: res.reason }
    : { status: "new", autoApproved: false, autoApproveReason: res.reason };
}

async function resolveStoreLinkWithTag(
  destUrl: string,
  brand: Doc<"brands">,
  shopeeCreds: ShopeeCredentials | null
): Promise<{ urlStore: string; urlAffiliate: string; store: DetectedStore } | null> {
  const hostInit = hostOf(destUrl);
  let finalUrl = /(^|\.)(promobit|pechinchou)\.com\.br$/.test(hostInit)
    ? destUrl
    : await unshortenUrl(destUrl);

  if (/mercadoli[vb]re\.com(\.[a-z]{2})?\/social\//i.test(finalUrl)) {
    const product = await extractProductFromMLShowcase(finalUrl);
    if (!product) return null;
    finalUrl = product;
  }

  const host = hostOf(finalUrl);
  if (!host || /(^|\.)(promobit|pechinchou)\.com\.br$/.test(host)) return null;

  const store = detectStore(finalUrl);
  if (!isOfficialStore(store)) return null;
  if (isShopeeShortLink(finalUrl)) return null;

  const conv = await finalizeAffiliateLink(
    convertAffiliateLink(finalUrl, brandTags(brand)),
    finalUrl,
    shopeeCreds
  );
  return { urlStore: finalUrl, urlAffiliate: conv.urlAffiliate, store: conv.store };
}

interface PromobitOffer {
  offerId?: number;
  offerTitle?: string;
  offerPrice?: number;
  offerOldPrice?: number;
  offerDiscontPercentage?: number;
  offerCoupon?: string | null;
  offerPhoto?: string;
  offerSlug?: string;
  storeName?: string;
  storeDomain?: string;
  offerPublished?: string;
}

interface PromobitCoupon {
  couponCode?: string | null;
  couponDiscount?: string | null;
  couponTitle?: string | null;
  couponInstructions?: string | null;
  storeName?: string | null;
  storeDomain?: string | null;
}

async function fetchPromobitRedirect(offerId: number): Promise<string | null | "blocked"> {
  try {
    const res = await safeFetch(`https://www.promobit.com.br/Redirect/to/${offerId}/`, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": UA_BROWSER, "Accept-Language": "pt-BR,pt;q=0.9" },
    });
    if (res.status === 429 || res.status === 403) return "blocked";
    if (!res.ok) return null;
    const html = await res.text();
    const dest =
      html.match(/\bl\s*=\s*'(https?:\/\/[^']+)'/)?.[1] ||
      html.match(/<a href="(https?:\/\/[^"]+)"[^>]*>\s*clique aqui/i)?.[1] ||
      null;
    return dest ? dest.replace(/&amp;/g, "&") : null;
  } catch {
    return null;
  }
}

async function collectPromobit(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): Promise<CollectResult> {
  const shopeeCreds = settings.shopeeCreds;
  const dedupWindowHours = settings.operational.dedupWindowHours;
  const result: CollectResult = {
    sourceId: source._id,
    sourceName: source.name,
    read: 0,
    added: 0,
    duplicates: 0,
    filtered: 0,
    coupons: 0,
  };

  try {
    const res = await safeFetch(source.url || "https://www.promobit.com.br/", {
      signal: AbortSignal.timeout(12_000),
      headers: {
        "User-Agent": UA_BROWSER,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });
    if (!res.ok) {
      result.error = `Promobit retornou HTTP ${res.status}.`;
      return result;
    }

    const html = await res.text();
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!match?.[1]) {
      result.error = "Estrutura de dados do Promobit não encontrada.";
      return result;
    }

    const json = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          serverOffers?: { offers?: PromobitOffer[] };
          serverFeaturedOffers?: PromobitOffer[];
          serverCoupons?: PromobitCoupon[];
          coupons?: PromobitCoupon[];
          initialCoupons?: PromobitCoupon[];
        };
      };
    };

    const pp = json.props?.pageProps || {};
    const promobitCoupons: PromobitCoupon[] = [
      ...(pp.serverCoupons || []),
      ...(pp.coupons || []),
      ...(pp.initialCoupons || []),
    ];
    const rawOffers: PromobitOffer[] = [
      ...(pp.serverOffers?.offers || []),
      ...(pp.serverFeaturedOffers || []),
    ];

    const seenIds = new Set<number>();
    const list = rawOffers
      .filter((o) => {
        if (!o.offerTitle || !o.offerId || seenIds.has(o.offerId)) return false;
        seenIds.add(o.offerId);
        return true;
      })
      .slice(0, 24);
    result.read = list.length;

    const cooldownState = await ctx.runQuery(internal.sources.getStateInternal, {
      key: "promobit:cooldown",
    });
    const cooldownActive =
      Boolean(cooldownState?.blockedUntil) && Date.now() < (cooldownState?.blockedUntil ?? 0);

    for (const o of list) {
      const title = cleanOfferTitle(o.offerTitle || "").slice(0, 140);
      const price = Number(o.offerPrice) || 0;
      const oldRaw = Number(o.offerOldPrice) || 0;
      const oldPrice = oldRaw > price && price > 0 ? oldRaw : undefined;
      const discountPct =
        o.offerDiscontPercentage && o.offerDiscontPercentage > 0
          ? Math.round(o.offerDiscontPercentage)
          : oldPrice && price > 0
            ? Math.round(((oldPrice - price) / oldPrice) * 100)
            : undefined;

      if (!passesBrandFilters(title, price, brand)) {
        result.filtered++;
        continue;
      }

      if (!o.offerId || /(^|\.)promobit\.com\.br$/i.test(o.storeDomain || "")) {
        result.filtered++;
        continue;
      }
      if (cooldownActive) {
        result.error = "Promobit limitou os acessos. Aguardando cooldown.";
        break;
      }

      await new Promise((r) => setTimeout(r, PROMOBIT_PAUSE_MS));
      const dest = await fetchPromobitRedirect(o.offerId);
      if (dest === "blocked") {
        await ctx.runMutation(internal.sources.setStateInternal, {
          key: "promobit:cooldown",
          blockedUntil: Date.now() + PROMOBIT_COOLDOWN_MS,
        });
        result.error = "Promobit limitou os acessos. As ofertas restantes entram na próxima coleta.";
        break;
      }

      const link = dest ? await resolveStoreLinkWithTag(dest, brand, shopeeCreds) : null;
      if (!link) {
        result.filtered++;
        continue;
      }

      const storeFinal =
        link.store !== "outra" ? link.store : mapStoreFromDomain(o.storeDomain, o.storeName);
      const imageUrl = o.offerPhoto
        ? o.offerPhoto.startsWith("http")
          ? o.offerPhoto
          : `https://i.promobit.com.br${o.offerPhoto}`
        : "";
      const coupon = (o.offerCoupon || "").trim().toUpperCase();
      const createdAt =
        o.offerPublished && !Number.isNaN(Date.parse(o.offerPublished))
          ? Date.parse(o.offerPublished)
          : Date.now();

      const approve = autoApproveMeta(
        {
          price,
          oldPrice,
          discountPct,
          urlOriginal: link.urlStore,
          urlAffiliate: link.urlAffiliate,
        },
        brand,
        settings
      );

      const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
        brandId: brand._id,
        sourceId: source._id,
        sourceNiche: source.niche || undefined,
        title,
        store: storeFinal,
        price,
        oldPrice,
        discountPct,
        coupon,
        urlOriginal: link.urlStore,
        urlAffiliate: link.urlAffiliate,
        imageUrl,
        hashDedup: `promobit:${o.offerId}`,
        originLabel: o.storeName ? `Promobit · ${o.storeName}` : "Promobit",
        originalText: `${title} — ${o.storeName || ""}`.slice(0, 300),
        status: approve.status,
        autoApproved: approve.autoApproved,
        autoApproveReason: approve.autoApproveReason,
        createdAt,
        dedupWindowHours,
      });

      if (ingest.duplicate) result.duplicates++;
      else {
        result.added++;
        if (coupon) result.coupons++;
      }
    }

    for (const c of promobitCoupons) {
      const code = (c.couponCode || "").trim().toUpperCase();
      if (!code || code.length < 3) continue;
      const store = mapStoreFromDomain(c.storeDomain, c.storeName);
      const desc = c.couponDiscount || c.couponTitle || c.couponInstructions || `Cupom ${c.storeName || ""}`;
      await ctx.runMutation(internal.coupons.upsertAutomaticInternal, {
        code,
        store,
        description: `${c.storeName ? `${c.storeName} · ` : ""}${desc}`,
        brandId: brand._id,
      });
      result.coupons++;
    }

    await ctx.runMutation(internal.sources.markCollectedInternal, {
      id: source._id,
      addedCount: result.added,
    });
    return result;
  } catch (e) {
    result.error = e instanceof Error ? e.message : "Erro ao coletar Promobit.";
    return result;
  }
}

interface PechinchouPromo {
  id: number;
  title?: string;
  price?: string | number | null;
  old_price?: string | number | null;
  image?: string | null;
  long_url?: string | null;
  short_url?: string | null;
  status?: string | null;
  created_at?: string | null;
  store?: { name?: string | null } | null;
  subcategory?: { name?: string | null } | null;
  coupons?: Array<{ coupon?: string | null } | string> | null;
}

async function collectPechinchou(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): Promise<CollectResult> {
  const shopeeCreds = settings.shopeeCreds;
  const dedupWindowHours = settings.operational.dedupWindowHours;
  const result: CollectResult = {
    sourceId: source._id,
    sourceName: source.name,
    read: 0,
    added: 0,
    duplicates: 0,
    filtered: 0,
    coupons: 0,
  };

  try {
    const res = await safeFetch(source.url || "https://www.pechinchou.com.br/", {
      signal: AbortSignal.timeout(12_000),
      headers: {
        "User-Agent": UA_BROWSER,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });
    if (!res.ok) {
      result.error = `Pechinchou retornou HTTP ${res.status}.`;
      return result;
    }
    const html = await res.text();
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!match?.[1]) {
      result.error = "Estrutura de dados do Pechinchou não encontrada.";
      return result;
    }

    const json = JSON.parse(match[1]) as {
      props?: { pageProps?: { promos?: { results?: PechinchouPromo[] } } };
    };
    const list = (json.props?.pageProps?.promos?.results || []).slice(0, 30);
    result.read = list.length;

    for (const p of list) {
      const title = cleanOfferTitle(p.title || "").slice(0, 140);
      const price = Number(p.price) || 0;
      const oldRaw = Number(p.old_price) || 0;
      const linkRaw = (p.long_url || p.short_url || "").trim();

      if (!title || !linkRaw || price <= 0 || (p.status && p.status !== "ACTIVE")) {
        result.filtered++;
        continue;
      }
      if (!passesBrandFilters(title, price, brand)) {
        result.filtered++;
        continue;
      }

      const storeLink = await resolveStoreLinkWithTag(linkRaw, brand, shopeeCreds);
      if (!storeLink) {
        result.filtered++;
        continue;
      }

      const oldPrice = oldRaw > price ? oldRaw : undefined;
      const discountPct = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : undefined;
      const coupon =
        (p.coupons || [])
          .map((c) => (typeof c === "string" ? c : c?.coupon || ""))
          .find((c) => c && c.trim().length >= 3)
          ?.trim()
          .toUpperCase() || "";
      const store = storeLink.store !== "outra" ? storeLink.store : mapStoreFromDomain(null, p.store?.name);
      const createdAt =
        p.created_at && !Number.isNaN(Date.parse(p.created_at)) ? Date.parse(p.created_at) : Date.now();

      const approve = autoApproveMeta(
        {
          price,
          oldPrice,
          discountPct,
          urlOriginal: storeLink.urlStore,
          urlAffiliate: storeLink.urlAffiliate,
        },
        brand,
        settings
      );

      const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
        brandId: brand._id,
        sourceId: source._id,
        sourceNiche: source.niche || undefined,
        title,
        store,
        price,
        oldPrice,
        discountPct,
        coupon,
        urlOriginal: storeLink.urlStore,
        urlAffiliate: storeLink.urlAffiliate,
        imageUrl: p.image || "",
        hashDedup: `pechinchou:${p.id}`,
        originLabel: p.store?.name ? `Pechinchou · ${p.store.name}` : "Pechinchou",
        originalText: `${title} — ${p.subcategory?.name || ""}`.slice(0, 300),
        status: approve.status,
        autoApproved: approve.autoApproved,
        autoApproveReason: approve.autoApproveReason,
        createdAt,
        dedupWindowHours,
      });

      if (ingest.duplicate) result.duplicates++;
      else {
        result.added++;
        if (coupon) result.coupons++;
      }
    }

    await ctx.runMutation(internal.sources.markCollectedInternal, {
      id: source._id,
      addedCount: result.added,
    });
    return result;
  } catch (e) {
    result.error = e instanceof Error ? e.message : "Erro ao coletar Pechinchou.";
    return result;
  }
}

async function collectAwinPromotions(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  awinApiToken: string
): Promise<CollectResult> {
  const result: CollectResult = {
    sourceId: source._id,
    sourceName: source.name,
    read: 0,
    added: 0,
    duplicates: 0,
    filtered: 0,
    coupons: 0,
  };
  if (!awinApiToken) {
    result.error = "Informe seu Awin API Token nas Configurações para sincronizar a Awin.";
    return result;
  }
  try {
    const res = await safeFetch(source.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${awinApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ filters: { status: "active" }, pagination: { page: 1, pageSize: 50 } }),
    });
    if (!res.ok) {
      result.error = `Awin API retornou HTTP ${res.status}.`;
      return result;
    }
    const json = (await res.json()) as {
      data?: Array<{
        title?: string;
        description?: string;
        voucher?: { code?: string };
        advertiser?: { name?: string };
      }>;
    };
    const items = json.data || [];
    result.read = items.length;
    for (const it of items) {
      const code = (it.voucher?.code || "").trim().toUpperCase();
      if (!code) continue;
      await ctx.runMutation(internal.coupons.upsertAutomaticInternal, {
        code,
        store: "awin",
        description: `${it.advertiser?.name ? `${it.advertiser.name} · ` : ""}${it.title || it.description || "Cupom Awin"}`,
        brandId: brand._id,
      });
      result.coupons++;
    }
    await ctx.runMutation(internal.sources.markCollectedInternal, {
      id: source._id,
      addedCount: result.coupons,
    });
    return result;
  } catch (e) {
    result.error = e instanceof Error ? e.message : "Erro ao consultar Awin API.";
    return result;
  }
}

async function collectPublicTelegram(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  channelHandle: string,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): Promise<CollectResult> {
  const shopeeCreds = settings.shopeeCreds;
  const dedupWindowHours = settings.operational.dedupWindowHours;
  const result: CollectResult = {
    sourceId: source._id,
    sourceName: source.name,
    read: 0,
    added: 0,
    duplicates: 0,
    filtered: 0,
    coupons: 0,
  };

  const stateKey = `tg_public:${source._id}`;
  const state = await ctx.runQuery(internal.sources.getStateInternal, { key: stateKey });
  const now = Date.now();
  if (state?.lastFetchAt && now - state.lastFetchAt < TELEGRAM_MIN_INTERVAL_MS) {
    return result;
  }

  try {
    const res = await safeFetch(telegramPreviewUrl(channelHandle), {
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; rastreia-promo)", Accept: "text/html" },
    });
    if (!res.ok) {
      result.error = `HTTP ${res.status} ao ler o canal do Telegram.`;
      return result;
    }
    const posts = parseTelegramPreviewPosts(await res.text());
    if (posts.length === 0) {
      result.error =
        "Canal sem prévia pública. Use o link de um canal público (t.me/nome); grupo e canal privado não funcionam.";
      return result;
    }

    const lastPostId = state?.lastPostId;
    const freshPosts = posts.filter((p) =>
      lastPostId
        ? p.id > lastPostId
        : Boolean(p.date) && Date.parse(p.date) >= now - TELEGRAM_FIRST_RUN_WINDOW_MS
    );
    result.read = freshPosts.length;

    for (const post of freshPosts) {
      const { found, expanded } = await findStoreUrlInMessage(post.text);
      const urlForStore = expanded || found;
      const meta = expanded ? await extractUrlMetadata(expanded) : { imageUrl: "", pageTitle: "", currentPrice: 0, oldPrice: 0 };
      const { price, oldPrice, discountPct } = extractPrices(post.text);
      const coupon = extractCoupon(post.text);
      const extractedTitle = extractTitleFromText(post.text);
      const title =
        extractedTitle === "Oferta sem titulo" && meta.pageTitle
          ? meta.pageTitle.slice(0, 140)
          : extractedTitle;

      const conv = expanded
        ? await finalizeAffiliateLink(convertAffiliateLink(expanded, brandTags(brand)), expanded, shopeeCreds)
        : { urlAffiliate: urlForStore, store: detectStore(urlForStore), converted: false };

      if (price <= 0 && !coupon) {
        result.filtered++;
        continue;
      }
      if (!isOfficialStore(conv.store) || !passesBrandFilters(title, price, brand)) {
        result.filtered++;
        continue;
      }

      const urlOriginal = expanded || found;
      const urlAffiliate = conv.urlAffiliate || found;
      const approve = autoApproveMeta(
        {
          price,
          oldPrice: oldPrice ?? undefined,
          discountPct: discountPct ?? undefined,
          urlOriginal,
          urlAffiliate,
        },
        brand,
        settings
      );

      const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
        brandId: brand._id,
        sourceId: source._id,
        sourceNiche: source.niche || undefined,
        title,
        store: conv.store,
        price,
        oldPrice: oldPrice ?? undefined,
        discountPct: discountPct ?? undefined,
        coupon,
        urlOriginal,
        urlAffiliate,
        imageUrl: meta.imageUrl || post.photo,
        hashDedup: extractDedupHash(expanded || title, title),
        originLabel: source.name,
        originalText: post.text.slice(0, 2000),
        status: approve.status,
        autoApproved: approve.autoApproved,
        autoApproveReason: approve.autoApproveReason,
        createdAt: post.date ? Date.parse(post.date) : now,
        dedupWindowHours,
      });

      if (ingest.duplicate) result.duplicates++;
      else {
        result.added++;
        if (coupon) result.coupons++;
      }
    }

    const maxPostId = posts[posts.length - 1]!.id;
    await ctx.runMutation(internal.sources.setStateInternal, {
      key: stateKey,
      sourceId: source._id,
      lastPostId: Math.max(lastPostId ?? 0, maxPostId),
      lastFetchAt: now,
    });
    await ctx.runMutation(internal.sources.markCollectedInternal, {
      id: source._id,
      addedCount: result.added,
    });
    return result;
  } catch (e) {
    result.error = e instanceof Error ? e.message : "Erro ao ler o canal do Telegram.";
    return result;
  }
}

function cleanXmlHtml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m?.[1] ? cleanXmlHtml(m[1]) : "";
}

function extractXmlImage(block: string): string {
  const m =
    block.match(/<enclosure[^>]+url=["']([^"']+)["']/i) ||
    block.match(/<media:content[^>]+url=["']([^"']+)["']/i) ||
    block.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m?.[1] || "";
}

async function collectGenericRss(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): Promise<CollectResult> {
  const shopeeCreds = settings.shopeeCreds;
  const dedupWindowHours = settings.operational.dedupWindowHours;
  const result: CollectResult = {
    sourceId: source._id,
    sourceName: source.name,
    read: 0,
    added: 0,
    duplicates: 0,
    filtered: 0,
    coupons: 0,
  };
  if (!source.url) return result;

  try {
    const res = await safeFetch(source.url, {
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": UA_BROWSER },
    });
    if (!res.ok) {
      result.error = `HTTP ${res.status}`;
      return result;
    }
    const xml = await res.text();
    const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi)]
      .map((m) => m[0])
      .slice(0, 20);
    result.read = items.length;

    for (const block of items) {
      const rawTitle = extractXmlTag(block, "title");
      const linkTag =
        extractXmlTag(block, "link") ||
        block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ||
        "";
      const desc = extractXmlTag(block, "description") || extractXmlTag(block, "content");
      const fullText = `${rawTitle}\n${desc}\n${linkTag}`;
      const title = cleanOfferTitle(rawTitle).slice(0, 140);
      if (!title || !linkTag) {
        result.filtered++;
        continue;
      }

      const { price, oldPrice, discountPct } = extractPrices(fullText);
      if (!passesBrandFilters(title, price, brand)) {
        result.filtered++;
        continue;
      }

      const storeLink = await resolveStoreLinkWithTag(linkTag, brand, shopeeCreds);
      if (!storeLink) {
        result.filtered++;
        continue;
      }

      const coupon = extractCoupon(fullText);
      const imageUrl = extractXmlImage(block);

      const approve = autoApproveMeta(
        {
          price,
          oldPrice: oldPrice ?? undefined,
          discountPct: discountPct ?? undefined,
          urlOriginal: storeLink.urlStore,
          urlAffiliate: storeLink.urlAffiliate,
        },
        brand,
        settings
      );

      const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
        brandId: brand._id,
        sourceId: source._id,
        sourceNiche: source.niche || undefined,
        title,
        store: storeLink.store,
        price,
        oldPrice: oldPrice ?? undefined,
        discountPct: discountPct ?? undefined,
        coupon,
        urlOriginal: storeLink.urlStore,
        urlAffiliate: storeLink.urlAffiliate,
        imageUrl,
        hashDedup: extractDedupHash(storeLink.urlStore, title),
        originLabel: source.name,
        originalText: fullText.slice(0, 1000),
        status: approve.status,
        autoApproved: approve.autoApproved,
        autoApproveReason: approve.autoApproveReason,
        dedupWindowHours,
      });

      if (ingest.duplicate) result.duplicates++;
      else {
        result.added++;
        if (coupon) result.coupons++;
      }
    }

    await ctx.runMutation(internal.sources.markCollectedInternal, {
      id: source._id,
      addedCount: result.added,
    });
    return result;
  } catch (e) {
    result.error = e instanceof Error ? e.message : "Erro ao coletar RSS.";
    return result;
  }
}

async function runSourceCollection(
  ctx: ActionCtx,
  source: Doc<"sources">,
  brand: Doc<"brands">,
  settings: Awaited<ReturnType<typeof getBackendSettings>>
): Promise<CollectResult> {
  if (/promobit\.com\.br/i.test(source.url)) {
    return collectPromobit(ctx, source, brand, settings);
  }
  if (/pechinchou\.com\.br/i.test(source.url)) {
    return collectPechinchou(ctx, source, brand, settings);
  }
  if (/api\.awin\.com/i.test(source.url)) {
    return collectAwinPromotions(ctx, source, brand, settings.awinApiToken);
  }
  const tgChannel = telegramChannelFromUrl(source.url);
  if (tgChannel && (source.type === "telegram_public" || source.type === "rss" || source.type === "mirror")) {
    return collectPublicTelegram(ctx, source, brand, tgChannel, settings);
  }
  return collectGenericRss(ctx, source, brand, settings);
}

async function getBackendSettings(ctx: ActionCtx) {
  return await ctx.runQuery(internal.automation.getSettingsInternal, {});
}

export const collectSource = action({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, args): Promise<CollectResult> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const source = await ctx.runQuery(internal.sources.getByIdInternal, { id: args.sourceId });
    if (!source) throw new Error("Fonte não encontrada.");
    const brand = await ctx.runQuery(internal.automation.getBrandInternal, { id: source.brandId });
    if (!brand) throw new Error("Marca não encontrada.");

    const settings = await getBackendSettings(ctx);
    const res = await runSourceCollection(ctx, source, brand, settings);
    await ctx.runMutation(internal.channels.triageAllInternal, {});
    return res;
  },
});

async function runCollectAllActive(
  ctx: ActionCtx,
  force = false
): Promise<{ collected: number; results: CollectResult[] }> {
  const settings = await getBackendSettings(ctx);
  if (!force && (!settings.automation.active || !settings.automation.collectSources)) {
    return { collected: 0, results: [] };
  }

  const sources = await ctx.runQuery(internal.sources.listActiveInternal, {});
  const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
  const brandMap = new Map(brands.map((b) => [b._id, b]));
  const now = Date.now();
  const results: CollectResult[] = [];
  let totalAdded = 0;

  for (const src of sources) {
    if (src.type !== "rss" && src.type !== "telegram_public") continue;
    if (!force && src.lastCollectedAt && now - src.lastCollectedAt < src.intervalMin * 60_000) {
      continue;
    }
    const brand = brandMap.get(src.brandId);
    if (!brand || !brand.active) continue;

    const r = await runSourceCollection(ctx, src, brand, settings);
    results.push(r);
    totalAdded += r.added;
  }

  if (settings.automation.telegramAutoApprove) {
    await ctx.runMutation(internal.offers.autoApproveEligibleInternal, {});
  }
  await ctx.runMutation(internal.channels.triageAllInternal, {});

  if (totalAdded > 0 && settings.automation.telegramAutoApprove) {
    await ctx.scheduler.runAfter(0, internal.dispatcher.runDispatchRoundInternal, {});
  }

  if (results.length > 0) {
    await ctx.runMutation(internal.automation.recordLogInternal, {
      offersCollected: totalAdded,
      monitorsChecked: 0,
      alertsTriggered: 0,
      dispatchesSent: 0,
      detail: `Coleta ${force ? "manual" : "automática"}: +${totalAdded} oferta(s) de ${results.length} fonte(s).`,
    });
  }

  return { collected: totalAdded, results };
}

export const collectAllActive = action({
  args: { force: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<{ collected: number; results: CollectResult[] }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
    return await runCollectAllActive(ctx, args.force !== false);
  },
});

export const collectAllActiveInternal = internalAction({
  args: { force: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<{ collected: number; results: CollectResult[] }> => {
    return await runCollectAllActive(ctx, Boolean(args.force));
  },
});

export const testAffiliateLink = action({
  args: {
    brandId: v.optional(v.id("brands")),
    textOrUrl: v.optional(v.string()),
    url: v.optional(v.string()),
    text: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    urlOriginal: string;
    urlAffiliate: string;
    store: DetectedStore;
    converted: boolean;
    hasOwnTag: boolean;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    const input = (args.textOrUrl ?? args.url ?? args.text ?? "").trim();
    if (!input) throw new Error("Informe um link ou texto com URL para testar.");

    const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
    const brand =
      (args.brandId ? brands.find((b) => b._id === args.brandId) : null) ||
      brands.find((b) => b.active) ||
      brands[0];
    if (!brand) throw new Error("Marca não encontrada.");

    const settings = await getBackendSettings(ctx);
    const { found, expanded } = await findStoreUrlInMessage(input);
    const targetUrl = expanded || found || input;
    const conv = targetUrl
      ? await finalizeAffiliateLink(
          convertAffiliateLink(targetUrl, brandTags(brand)),
          targetUrl,
          settings.shopeeCreds
        )
      : { urlAffiliate: input, store: detectStore(input), converted: false };

    const hasOwnTag = hasUserAffiliateTag(conv.urlAffiliate, brandTags(brand), {
      shopeeApiActive: Boolean(settings.shopeeCreds),
      urlOriginal: targetUrl,
    });

    return {
      urlOriginal: targetUrl,
      urlAffiliate: conv.urlAffiliate || targetUrl,
      store: conv.store,
      converted: conv.converted,
      hasOwnTag,
    };
  },
});

async function runParseQuickPaste(
  ctx: ActionCtx,
  args: {
    text: string;
    brandId?: Id<"brands">;
    save?: boolean;
    originLabel?: string;
    imageUrl?: string;
    status?: "new" | "approved";
  }
): Promise<{
  title: string;
  store: DetectedStore;
  price: number;
  oldPrice: number | null;
  discountPct: number | null;
  coupon: string;
  urlOriginal: string;
  urlAffiliate: string;
  imageUrl: string;
  converted: boolean;
  hashDedup: string;
  previewMessage: string;
  savedOfferId: Id<"offers"> | null;
  duplicate: boolean;
}> {
  const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
  const brand =
    (args.brandId ? brands.find((b) => b._id === args.brandId) : null) ||
    brands.find((b) => b.active) ||
    brands[0];
  if (!brand) throw new Error("Marca não encontrada.");

  const settings = await getBackendSettings(ctx);
  const { found, expanded } = await findStoreUrlInMessage(args.text);
  const meta = expanded
    ? await extractUrlMetadata(expanded)
    : { imageUrl: "", pageTitle: "", currentPrice: 0, oldPrice: 0 };

  const { price, oldPrice, discountPct } = extractPrices(args.text);
  const coupon = extractCoupon(args.text);
  const extractedTitle = extractTitleFromText(args.text);
  const title =
    extractedTitle === "Oferta sem titulo" && meta.pageTitle
      ? meta.pageTitle.slice(0, 140)
      : extractedTitle;

  const conv = expanded
    ? await finalizeAffiliateLink(
        convertAffiliateLink(expanded, brandTags(brand)),
        expanded,
        settings.shopeeCreds
      )
    : { urlAffiliate: found, store: detectStore(found), converted: false };

  const hashDedup = extractDedupHash(expanded || title, title);
  const preview = formatOfferMessage(
    {
      title,
      store: conv.store,
      price,
      oldPrice,
      discountPct,
      coupon,
      urlAffiliate: conv.urlAffiliate || found,
    },
    brand.messageTemplate,
    { brand: brand.handle || settings.operational.brandHandle || brand.name }
  );

  let savedOfferId: Id<"offers"> | null = null;
  let duplicate = false;
  if (args.save) {
    const ingest = await ctx.runMutation(internal.offers.ingestOfferInternal, {
      brandId: brand._id,
      title,
      store: conv.store,
      price,
      oldPrice: oldPrice ?? undefined,
      discountPct: discountPct ?? undefined,
      coupon,
      urlOriginal: expanded || found,
      urlAffiliate: conv.urlAffiliate || found,
      imageUrl: args.imageUrl?.trim() || meta.imageUrl,
      hashDedup,
      originLabel: args.originLabel?.trim() || "Cola Rápida",
      originalText: args.text.slice(0, 2000),
      status: args.status ?? "approved",
      dedupWindowHours: settings.operational.dedupWindowHours,
    });
    savedOfferId = ingest.offerId;
    duplicate = ingest.duplicate;
    await ctx.runMutation(internal.channels.triageAllInternal, {});
  }

  return {
    title,
    store: conv.store,
    price,
    oldPrice,
    discountPct,
    coupon,
    urlOriginal: expanded || found,
    urlAffiliate: conv.urlAffiliate || found,
    imageUrl: args.imageUrl?.trim() || meta.imageUrl,
    converted: conv.converted,
    hashDedup,
    previewMessage: preview,
    savedOfferId,
    duplicate,
  };
}

export const parseQuickPaste = action({
  args: {
    text: v.string(),
    brandId: v.id("brands"),
    save: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
    const res = await runParseQuickPaste(ctx, {
      text: args.text,
      brandId: args.brandId,
      save: args.save,
    });
    const { duplicate: _dup, ...rest } = res;
    return rest;
  },
});

export const parseQuickPasteInternal = internalAction({
  args: {
    text: v.string(),
    brandId: v.optional(v.id("brands")),
    save: v.optional(v.boolean()),
    originLabel: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    status: v.optional(v.union(v.literal("new"), v.literal("approved"))),
  },
  handler: async (ctx, args) => await runParseQuickPaste(ctx, args),
});

export const relinkFailedOffersInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ relinked: number; attempted: number }> => {
    const candidates = await ctx.runQuery(internal.offers.listCandidatesForRelinkInternal, {});
    if (candidates.length === 0) return { relinked: 0, attempted: 0 };

    const settings = await getBackendSettings(ctx);
    const brands = await ctx.runQuery(internal.automation.listBrandsInternal, {});
    const brandMap = new Map(brands.map((b) => [b._id, b]));
    let relinked = 0;

    for (const item of candidates) {
      const offer = item.offer;
      const brand = brandMap.get(offer.brandId) || brands[0];
      if (!brand) continue;

      let storeUrl = "";
      for (const candidateUrl of [offer.urlOriginal, offer.urlAffiliate]) {
        if (!candidateUrl || !/^https?:\/\//i.test(candidateUrl)) continue;
        if (/^https?:\/\/([a-z0-9-]+\.)*(promobit|pechinchou)\.com\.br\//i.test(candidateUrl)) continue;
        const exp = await unshortenUrl(candidateUrl);
        if (arrivedAtStore(exp)) {
          storeUrl = exp;
          break;
        }
      }
      if (!storeUrl && offer.originalText) {
        const res = await findStoreUrlInMessage(offer.originalText);
        if (arrivedAtStore(res.expanded)) storeUrl = res.expanded;
      }
      if (!storeUrl) continue;

      const conv = await finalizeAffiliateLink(
        convertAffiliateLink(storeUrl, brandTags(brand)),
        storeUrl,
        settings.shopeeCreds
      );
      if (!isOfficialStoreLink(conv.urlAffiliate)) continue;
      if (
        !hasUserAffiliateTag(conv.urlAffiliate, brandTags(brand), {
          shopeeApiActive: Boolean(settings.shopeeCreds),
          urlOriginal: storeUrl,
        })
      ) {
        continue;
      }

      await ctx.runMutation(internal.offers.updateLinkInternal, {
        id: offer._id,
        urlOriginal: storeUrl,
        urlAffiliate: conv.urlAffiliate,
        store: conv.store,
      });
      await ctx.runMutation(internal.channels.releaseRelinkedOfferInternal, {
        offerId: offer._id,
      });
      relinked++;
    }

    if (relinked > 0) {
      await ctx.runMutation(internal.channels.triageAllInternal, {});
    }
    return { relinked, attempted: candidates.length };
  },
});
