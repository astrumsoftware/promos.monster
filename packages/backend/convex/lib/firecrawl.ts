"use node";

import { FirecrawlClient } from "@firecrawl/firecrawl-convex";
import { components } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import {
  COUPON_SCRAPE_JSON_SCHEMA,
  OFFER_SCRAPE_JSON_SCHEMA,
  normalizeScrapedCouponData,
  normalizeScrapedOfferData,
  type NormalizedScrapedCoupon,
  type NormalizedScrapedOffer,
} from "./firecrawlNormalizer";
import { extractUrlMetadata } from "./unshorten";

const firecrawl = new FirecrawlClient(components.firecrawl);

export type { NormalizedScrapedCoupon, NormalizedScrapedOffer };
export { normalizeScrapedCouponData, normalizeScrapedOfferData };

export interface FirecrawlOfferScrapeResult extends NormalizedScrapedOffer {
  usedFirecrawl: boolean;
  firecrawlError?: string;
}

export interface FirecrawlCouponScrapeResult extends NormalizedScrapedCoupon {
  usedFirecrawl: boolean;
  firecrawlError?: string;
}

export function isFirecrawlConfigured(): boolean {
  return Boolean((process.env.FIRECRAWL_API_KEY || "").trim());
}

export async function scrapeOfferProductWithFirecrawl(
  ctx: ActionCtx,
  url: string
): Promise<FirecrawlOfferScrapeResult> {
  if (!isFirecrawlConfigured()) {
    const meta = await extractUrlMetadata(url);
    return {
      ...normalizeScrapedOfferData(null, {
        ogImage: meta.imageUrl,
        title: meta.pageTitle,
        currentPrice: meta.currentPrice,
        oldPrice: meta.oldPrice,
      }),
      usedFirecrawl: false,
      firecrawlError: "FIRECRAWL_API_KEY não configurada",
    };
  }

  try {
    const doc = await firecrawl.scrape(ctx, url, {
      formats: [
        {
          type: "json",
          schema: OFFER_SCRAPE_JSON_SCHEMA,
          prompt:
            "Extract the main e-commerce product details from this Brazilian store page: clean product title, current selling price in BRL, original/previous price in BRL if discounted, discount percentage, any visible coupon code, and main product image URL.",
        },
      ],
      onlyMainContent: true,
      timeout: 25_000,
    });

    const metaOgImage =
      typeof doc.metadata?.ogImage === "string"
        ? doc.metadata.ogImage
        : Array.isArray(doc.images) && typeof doc.images[0] === "string"
          ? doc.images[0]
          : "";
    const metaTitle = typeof doc.metadata?.title === "string" ? doc.metadata.title : "";

    const normalized = normalizeScrapedOfferData(doc.json, {
      ogImage: metaOgImage,
      title: metaTitle,
    });

    if (!normalized.price || !normalized.imageUrl || !normalized.title) {
      const fallback = await extractUrlMetadata(url);
      return {
        ...normalizeScrapedOfferData(
          {
            title: normalized.title || fallback.pageTitle,
            price: normalized.price || fallback.currentPrice,
            oldPrice: normalized.oldPrice ?? fallback.oldPrice,
            discountPct: normalized.discountPct,
            coupon: normalized.coupon,
            imageUrl: normalized.imageUrl || fallback.imageUrl,
            store: normalized.storeHint,
          },
          { ogImage: fallback.imageUrl, title: fallback.pageTitle }
        ),
        usedFirecrawl: true,
      };
    }

    return {
      ...normalized,
      usedFirecrawl: true,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao consultar Firecrawl";
    const meta = await extractUrlMetadata(url);
    return {
      ...normalizeScrapedOfferData(null, {
        ogImage: meta.imageUrl,
        title: meta.pageTitle,
        currentPrice: meta.currentPrice,
        oldPrice: meta.oldPrice,
      }),
      usedFirecrawl: false,
      firecrawlError: message,
    };
  }
}

export async function scrapeCouponWithFirecrawl(
  ctx: ActionCtx,
  url: string
): Promise<FirecrawlCouponScrapeResult> {
  if (!isFirecrawlConfigured()) {
    return {
      code: "",
      description: "",
      minValue: 0,
      validity: "",
      storeHint: "",
      usedFirecrawl: false,
      firecrawlError: "FIRECRAWL_API_KEY não configurada",
    };
  }

  try {
    const doc = await firecrawl.scrape(ctx, url, {
      formats: [
        {
          type: "json",
          schema: COUPON_SCRAPE_JSON_SCHEMA,
          prompt:
            "Extract any active coupon or promotional voucher code visible on this page, along with its short discount description, minimum spend in BRL, and validity period.",
        },
      ],
      onlyMainContent: true,
      timeout: 25_000,
    });

    return {
      ...normalizeScrapedCouponData(doc.json),
      usedFirecrawl: true,
    };
  } catch (err) {
    return {
      code: "",
      description: "",
      minValue: 0,
      validity: "",
      storeHint: "",
      usedFirecrawl: false,
      firecrawlError: err instanceof Error ? err.message : "Erro ao consultar Firecrawl",
    };
  }
}
