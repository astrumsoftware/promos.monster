export interface ChannelTrackingConfig {
  amazonTag: string;
  mlWord: string;
  mlTool: string;
  subId: string;
}

const RE_AMAZON_TAG = /^[a-z0-9][a-z0-9-]{1,48}-2[0-9]$/i;

export function isValidAmazonTag(tag: string): boolean {
  return RE_AMAZON_TAG.test(tag.trim());
}

const NETWORK_CODE: Record<string, string> = {
  instagram: "ig",
  x: "x",
  twitter: "x",
  threads: "th",
  bluesky: "bs",
  mastodon: "md",
  facebook: "fb",
  linkedin: "in",
  telegram: "tg",
};

export function cleanSubId(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 40);
}

export function subIdFromDestination(
  destinationKey: string,
  name: string,
  provider?: "telegram" | "buffer" | "webhook"
): string {
  if (destinationKey === "bio") return "bio";
  let prefix = provider === "telegram" ? "tg" : "pg";
  let rest = name || destinationKey;

  const netMatch = /^([A-Za-z]+)[^·]*·\s*(.+)$/.exec(rest);
  if (provider === "buffer" || destinationKey.startsWith("buffer:")) {
    prefix = (netMatch?.[1] && NETWORK_CODE[netMatch[1].toLowerCase()]) || "rd";
    if (netMatch?.[2]) rest = netMatch[2];
  }

  const normalized = rest
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  return (prefix + normalized).slice(0, 40);
}

export function mlLabelFromLink(link: string): { word: string; tool: string } | null {
  try {
    const u = new URL(link.trim());
    const word = (u.searchParams.get("matt_word") || "").trim();
    const tool = (u.searchParams.get("matt_tool") || "").trim();
    return word && /^\d+$/.test(tool) ? { word, tool } : null;
  } catch {
    return null;
  }
}

export function linkWithTracking(url: string, tracking: Partial<ChannelTrackingConfig>): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  const host = u.hostname.toLowerCase();

  if (/(^|\.)amazon\.[a-z.]+$/.test(host) && u.searchParams.has("tag") && tracking.amazonTag && isValidAmazonTag(tracking.amazonTag)) {
    u.searchParams.set("tag", tracking.amazonTag.trim());
    return u.toString();
  }

  if (
    /(^|\.)mercadoli(vre|bre)\.[a-z.]+$/.test(host) &&
    u.searchParams.has("matt_word") &&
    tracking.mlWord &&
    tracking.mlTool &&
    /^\d+$/.test(tracking.mlTool)
  ) {
    u.searchParams.set("matt_word", tracking.mlWord);
    u.searchParams.set("matt_tool", tracking.mlTool);
    return u.toString();
  }

  if (/(^|\.)awin1\.com$/.test(host) && tracking.subId) {
    u.searchParams.set("clickref", cleanSubId(tracking.subId));
    return u.toString();
  }

  return url;
}

export const SHORT_LINK_STORES = ["shopee", "aliexpress", "mercadolivre", "awin"] as const;
export type ShortLinkStore = (typeof SHORT_LINK_STORES)[number];

export function storeFromLink(url: string): ShortLinkStore | "amazon" | null {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (/(^|\.)(amazon\.[a-z.]+|amzn\.to|amzn\.com|a\.co)$/.test(host)) return "amazon";
  if (/(^|\.)shopee\.com\.br$|(^|\.)shope\.ee$/.test(host)) return "shopee";
  if (/(^|\.)aliexpress\.(com|us)$|(^|\.)a\.aliexpress\.com$/.test(host)) return "aliexpress";
  if (/(^|\.)mercadoli(vre|bre)\.[a-z.]+$|(^|\.)meli\.la$/.test(host)) return "mercadolivre";
  if (/(^|\.)awin1\.com$/.test(host)) return "awin";
  return null;
}

export function isBotUA(userAgent: string): boolean {
  const ua = userAgent || "";
  if (!ua.trim()) return true;
  return /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|whatsapp|telegram|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|embedly|pinterest|vkshare|curl\/|wget\/|python|node-fetch|undici|go-http|okhttp|axios|headless|lighthouse/i.test(
    ua
  );
}

export function deviceFromUA(userAgent: string): "mobile" | "desktop" {
  return /android|iphone|ipad|ipod|mobile|windows phone/i.test(userAgent) ? "mobile" : "desktop";
}

export function normalizePublicUrl(v: string): string {
  const t = v.trim();
  if (!t) return "";
  try {
    const u = new URL(t.includes("://") ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol)) return "";
    if (/^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0|\[?::1)/.test(u.hostname)) return "";
    if (!u.hostname.includes(".")) return "";
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}
