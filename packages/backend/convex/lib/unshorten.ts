"use node";

import {
  arrivedAtStore,
  extractUrlsFromText,
  isMLShowcase,
  storeHost,
} from "@rastreia.promo/core";
import { BlockedAddressError, safeFetch } from "./safeFetch";

const UA_BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

function hostOf(urlStr: string): string {
  const t = (urlStr || "").trim();
  try {
    return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

async function openHop(url: string): Promise<{ status: number; location: string; html: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await safeFetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": UA_BROWSER,
          "Accept-Language": "pt-BR,pt;q=0.9",
          Accept: "text/html,*/*",
        },
      });
      let html = "";
      if (res.status < 300 && (res.headers.get("content-type") || "").includes("html")) {
        html = (await res.text()).slice(0, 1_500_000);
      }
      clearTimeout(timer);
      return { status: res.status, location: res.headers.get("location") || "", html };
    } catch (e) {
      if (e instanceof BlockedAddressError) return null;
    }
  }
  return null;
}

function nextHopInHtml(html: string, base: string): string | null {
  const toAbs = (v: string) => {
    try {
      return new URL(v.replace(/&amp;/g, "&").replace(/\\\//g, "/"), base).toString();
    } catch {
      return null;
    }
  };
  const refresh = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
  if (refresh?.[1]) return toAbs(refresh[1]);
  const js = html.match(
    /(?:window\.|document\.)?location(?:\.href)?\s*(?:=|\.replace\(|\.assign\()\s*["']([^"']+)["']/i
  );
  if (js?.[1] && /^https?:|^\//i.test(js[1])) return toAbs(js[1]);
  for (const re of [
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
  ]) {
    const m = html.match(re);
    const u = m?.[1] && toAbs(m[1]);
    if (u && storeHost(hostOf(u))) return u;
  }
  return null;
}

function singleProductInHtml(html: string): string | null {
  const text = html.replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&amp;/g, "&");
  const found = new Map<string, string>();
  const patterns: Array<[RegExp, (m: RegExpMatchArray) => [string, string]]> = [
    [
      /https?:\/\/(?:www\.)?amazon\.com\.br\/(?:[^"'\s<>]*\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})/gi,
      (m) => [`amz:${(m[1] ?? "").toUpperCase()}`, `https://www.amazon.com.br/dp/${(m[1] ?? "").toUpperCase()}`],
    ],
    [
      /https?:\/\/(?:www\.)?mercadolivre\.com\.br\/[^"'\s<>?#]*\/p\/(MLB\d+)/gi,
      (m) => [`ml:${m[1] ?? ""}`, m[0]],
    ],
    [
      /https?:\/\/produto\.mercadolivre\.com\.br\/(MLB-\d+)[^"'\s<>?#]*/gi,
      (m) => [`ml:${m[1] ?? ""}`, m[0]],
    ],
    [
      /https?:\/\/(?:www\.)?shopee\.com\.br\/[^"'\s<>?#]*-i\.(\d+)\.(\d+)/gi,
      (m) => [`shp:${m[2] ?? ""}`, m[0]],
    ],
    [
      /https?:\/\/(?:[a-z]{2,3}\.)?aliexpress\.com\/item\/(\d+)\.html/gi,
      (m) => [`ali:${m[1] ?? ""}`, m[0]],
    ],
  ];
  for (const [re, mapper] of patterns) {
    for (const m of text.matchAll(re)) {
      const [key, url] = mapper(m);
      if (!found.has(key)) found.set(key, url);
    }
  }
  return found.size === 1 ? (Array.from(found.values())[0] ?? null) : null;
}

function productFromMLShowcaseHtml(rawHtml: string): string | null {
  const html = rawHtml.replace(/\\u002F/gi, "/");
  const start = html.indexOf('"id":"card-featured"');
  if (start < 0) return null;
  const slice = html.slice(start, start + 40_000);
  const m =
    slice.match(/"url":"(?:https?:\/\/)?((?:www\.)?mercadolivre\.com\.br\/[^"?#]*\/p\/MLB\d+)/i) ||
    slice.match(/"url":"(?:https?:\/\/)?((?:produto|www)\.mercadolivre\.com\.br\/MLB-\d+[^"?#]*)/i);
  return m?.[1] ? `https://${m[1]}` : null;
}

export async function extractProductFromMLShowcase(showcaseUrl: string): Promise<string | null> {
  if (!isMLShowcase(showcaseUrl)) return null;
  const res = await openHop(showcaseUrl);
  return res?.html ? productFromMLShowcaseHtml(res.html) : null;
}

export async function unshortenUrl(initialUrl: string): Promise<string> {
  let current = initialUrl.trim();
  if (!/^https?:\/\//i.test(current)) return current;
  const seen = new Set<string>();
  for (let hop = 0; hop < 10; hop++) {
    if (arrivedAtStore(current)) return current;
    if (seen.has(current)) return current;
    seen.add(current);
    const r = await openHop(current);
    if (!r) return current;
    if (r.status >= 300 && r.status < 400 && r.location) {
      try {
        current = new URL(r.location, current).toString();
      } catch {
        return current;
      }
      continue;
    }
    if (isMLShowcase(current)) return productFromMLShowcaseHtml(r.html) || current;
    if (!r.html) return current;
    const next = nextHopInHtml(r.html, current) || singleProductInHtml(r.html);
    if (!next || next === current) return current;
    current = next;
  }
  return current;
}

export async function findStoreUrlInMessage(text: string): Promise<{ found: string; expanded: string }> {
  const urls = extractUrlsFromText(text).slice(0, 4);
  let first = { found: urls[0] || "", expanded: "" };
  for (const u of urls) {
    const exp = await unshortenUrl(u);
    if (!first.expanded) first = { found: u, expanded: exp };
    if (arrivedAtStore(exp)) return { found: u, expanded: exp };
  }
  return first;
}

export interface ProductMetadata {
  imageUrl: string;
  pageTitle: string;
  currentPrice: number;
  oldPrice: number;
}

function parsePriceNumber(raw: string): number {
  const clean = raw.trim().replace(/[^\d.,]/g, "");
  if (!clean) return 0;
  if (/,\d{1,2}$/.test(clean)) {
    const n = Number(clean.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(clean.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export async function extractUrlMetadata(urlStr: string): Promise<ProductMetadata> {
  if (!urlStr || !/^https?:\/\//i.test(urlStr)) {
    return { imageUrl: "", pageTitle: "", currentPrice: 0, oldPrice: 0 };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await safeFetch(urlStr, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": UA_BROWSER,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });
    clearTimeout(timer);

    if (!res.ok) return { imageUrl: "", pageTitle: "", currentPrice: 0, oldPrice: 0 };
    const html = (await res.text()).slice(0, 180_000);

    const imgPatterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
      /<img[^>]+id=["']landingImage["'][^>]+src=["']([^"']+)["']/i,
      /"image"\s*:\s*"(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i,
    ];

    let imageUrl = "";
    for (const r of imgPatterns) {
      const m = html.match(r);
      if (m?.[1] && /^https?:\/\//i.test(m[1])) {
        imageUrl = m[1].replace(/&amp;/g, "&");
        break;
      }
    }

    const titlePatterns = [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
      /<title[^>]*>([^<]+)<\/title>/i,
    ];

    let pageTitle = "";
    for (const r of titlePatterns) {
      const m = html.match(r);
      if (m?.[1]) {
        pageTitle = m[1]
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\s*\|\s*Amazon.*$/i, "")
          .replace(/\s*\|\s*Mercado Livre.*$/i, "")
          .replace(/\s*\|\s*Shopee.*$/i, "")
          .trim();
        break;
      }
    }

    const pricePatterns = [
      /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']product:price:amount["']/i,
      /<meta[^>]+itemprop=["']price["'][^>]+content=["']([^"']+)["']/i,
      /"(?:lowPrice|price)"\s*:\s*"?(\d+(?:[.,]\d{1,2})?)"?/i,
      /R\$\s*([\d.]+,\d{2})/i,
    ];

    let currentPrice = 0;
    for (const r of pricePatterns) {
      const m = html.match(r);
      if (m?.[1]) {
        const val = parsePriceNumber(m[1]);
        if (val >= 5 && val <= 100_000) {
          currentPrice = val;
          break;
        }
      }
    }

    let oldPrice = 0;
    const oldMatch = html.match(/"(?:highPrice|originalPrice|listPrice)"\s*:\s*"?(\d+(?:[.,]\d{1,2})?)"?/i);
    if (oldMatch?.[1]) {
      const val = parsePriceNumber(oldMatch[1]);
      if (val > currentPrice && val <= 150_000) oldPrice = val;
    }

    return { imageUrl, pageTitle, currentPrice, oldPrice };
  } catch {
    return { imageUrl: "", pageTitle: "", currentPrice: 0, oldPrice: 0 };
  }
}
