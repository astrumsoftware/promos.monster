import { cleanOfferTitle, looksLikeCouponCode, parseBRLNumber } from "@rastreia.promo/core";

export const OFFER_SCRAPE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Clean product title without store name suffix or marketing fluff",
    },
    price: {
      type: "number",
      description: "Current selling price in BRL as a decimal number (e.g. 199.90). 0 if unavailable.",
    },
    oldPrice: {
      type: "number",
      description: "Previous or original list price before discount in BRL (e.g. 299.90). 0 if none.",
    },
    discountPct: {
      type: "number",
      description: "Discount percentage as an integer from 0 to 99. 0 if none.",
    },
    coupon: {
      type: "string",
      description: "Visible promo or coupon code shown on the product page, or empty string if none.",
    },
    imageUrl: {
      type: "string",
      description: "Absolute HTTPS URL of the main product image.",
    },
    store: {
      type: "string",
      description: "Store name (e.g. Amazon, Mercado Livre, Shopee, AliExpress).",
    },
  },
  required: ["title", "price"],
};

export const COUPON_SCRAPE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    code: {
      type: "string",
      description: "Uppercase coupon or promo code found on the page, or empty string if none.",
    },
    description: {
      type: "string",
      description: "Short description of the discount (e.g. 15% OFF em eletrônicos, R$ 30 OFF).",
    },
    minValue: {
      type: "number",
      description: "Minimum purchase value in BRL required to use the coupon, or 0 if none.",
    },
    validity: {
      type: "string",
      description: "Expiration date or validity terms (e.g. Válido hoje, Até 31/12), or empty string.",
    },
    store: {
      type: "string",
      description: "Store name where this coupon applies.",
    },
  },
  required: ["code", "description"],
};

export interface NormalizedScrapedOffer {
  title: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  imageUrl: string;
  storeHint: string;
}

export interface NormalizedScrapedCoupon {
  code: string;
  description: string;
  minValue: number;
  validity: string;
  storeHint: string;
}

export function parseScrapedPrice(value: unknown): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0 || value > 500_000) return 0;
    return Math.round(value * 100) / 100;
  }
  if (typeof value !== "string") return 0;
  const cleaned = value.trim().replace(/[^\d.,]/g, "");
  if (!cleaned) return 0;

  let parsed = 0;
  if (/,\d{1,2}$/.test(cleaned)) {
    parsed = parseBRLNumber(cleaned);
  } else if (/\.\d{1,2}$/.test(cleaned)) {
    const noCommas = cleaned.replace(/,/g, "");
    const parts = noCommas.split(".");
    if (parts.length === 2) {
      parsed = Number(noCommas);
    } else {
      parsed = parseBRLNumber(cleaned);
    }
  } else {
    parsed = parseBRLNumber(cleaned);
  }

  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 500_000) return 0;
  return Math.round(parsed * 100) / 100;
}

function cleanImageUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().replace(/&amp;/g, "&");
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : "";
}

function cleanCouponCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[`"'*\s]/g, "").toUpperCase();
  if (cleaned.length < 3 || cleaned.length > 24) return "";
  if (looksLikeCouponCode(cleaned) || /^[A-Z0-9_-]{4,22}$/.test(cleaned)) {
    return cleaned;
  }
  return "";
}

export function normalizeScrapedOfferData(
  raw: unknown,
  fallbackMetadata?: { ogImage?: string; title?: string; currentPrice?: number; oldPrice?: number }
): NormalizedScrapedOffer {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const rawTitle =
    (typeof obj.title === "string" ? obj.title : "") || fallbackMetadata?.title || "";
  const title = cleanOfferTitle(rawTitle)
    .replace(/\s*\|\s*(?:Amazon|Mercado Livre|Shopee|AliExpress).*$/i, "")
    .slice(0, 140);

  const scrapedPrice = parseScrapedPrice(obj.price);
  const price = scrapedPrice > 0 ? scrapedPrice : parseScrapedPrice(fallbackMetadata?.currentPrice);

  const rawOldPrice = parseScrapedPrice(obj.oldPrice);
  const fallbackOld = parseScrapedPrice(fallbackMetadata?.oldPrice);
  const candidateOld = rawOldPrice > 0 ? rawOldPrice : fallbackOld;
  const oldPrice = price > 0 && candidateOld > price ? candidateOld : undefined;

  let discountPct: number | undefined;
  const rawDiscount = Number(obj.discountPct);
  if (Number.isFinite(rawDiscount) && rawDiscount >= 1 && rawDiscount <= 99) {
    discountPct = Math.round(rawDiscount);
  } else if (oldPrice && price > 0) {
    const computed = Math.round(((oldPrice - price) / oldPrice) * 100);
    if (computed >= 1 && computed <= 99) discountPct = computed;
  }

  const coupon = cleanCouponCode(obj.coupon);
  const imageUrl = cleanImageUrl(obj.imageUrl) || cleanImageUrl(fallbackMetadata?.ogImage);
  const storeHint = typeof obj.store === "string" ? obj.store.trim() : "";

  return {
    title,
    price,
    oldPrice,
    discountPct,
    coupon,
    imageUrl,
    storeHint,
  };
}

export function normalizeScrapedCouponData(raw: unknown): NormalizedScrapedCoupon {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const code = cleanCouponCode(obj.code);
  const description =
    typeof obj.description === "string" ? obj.description.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  const minValue = parseScrapedPrice(obj.minValue);
  const validity =
    typeof obj.validity === "string" ? obj.validity.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const storeHint = typeof obj.store === "string" ? obj.store.trim() : "";

  return {
    code,
    description,
    minValue,
    validity,
    storeHint,
  };
}
