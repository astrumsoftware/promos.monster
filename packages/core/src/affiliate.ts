import { sha1Hex } from "./hash";

export type DetectedStore =
  | "amazon"
  | "mercadolivre"
  | "shopee"
  | "aliexpress"
  | "awin"
  | "outra";

export const STORE_NAMES: Record<DetectedStore, string> = {
  amazon: "Amazon",
  mercadolivre: "Mercado Livre",
  shopee: "Shopee",
  aliexpress: "AliExpress",
  awin: "Awin",
  outra: "Loja",
};

export const OFFICIAL_STORES = ["amazon", "mercadolivre", "shopee", "aliexpress"] as const;
export type OfficialStore = (typeof OFFICIAL_STORES)[number];

export interface BrandAffiliateTags {
  amazonTag?: string | null;
  shopeeId?: string | null;
  mercadolivreTag?: string | null;
  aliexpressId?: string | null;
  awinId?: string | null;
}

export function isOfficialStore(store: string): store is OfficialStore {
  return (OFFICIAL_STORES as readonly string[]).includes(store);
}

function hostFromUrl(urlStr: string): string {
  const trimmed = (urlStr || "").trim();
  if (!trimmed) return "";
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

const STORE_DOMAINS: Record<OfficialStore, readonly string[]> = {
  amazon: [
    "amazon.com", "amazon.com.br", "amazon.ca", "amazon.com.mx", "amazon.co.uk", "amazon.de",
    "amazon.fr", "amazon.it", "amazon.es", "amazon.nl", "amazon.se", "amazon.pl", "amazon.com.be",
    "amazon.com.tr", "amazon.ae", "amazon.sa", "amazon.eg", "amazon.in", "amazon.co.jp",
    "amazon.sg", "amazon.com.au", "amazon.cn", "amazon.ie",
  ],
  mercadolivre: [
    "mercadolivre.com.br", "mercadolivre.com", "mercadolibre.com", "mercadolibre.com.ar",
    "mercadolibre.com.mx", "mercadolibre.cl", "mercadolibre.com.co", "mercadolibre.com.pe",
    "mercadolibre.com.uy", "mercadolibre.com.ve", "mercadolibre.com.ec", "mercadolibre.com.bo",
    "mercadolibre.com.py", "mercadolibre.co.cr", "mercadolibre.com.do", "mercadolibre.com.pa",
    "mercadolibre.com.gt", "mercadolibre.com.hn", "mercadolibre.com.ni", "mercadolibre.com.sv",
  ],
  shopee: [
    "shopee.com.br", "shopee.com", "shopee.com.mx", "shopee.com.co", "shopee.cl", "shopee.co.id",
    "shopee.com.my", "shopee.ph", "shopee.sg", "shopee.co.th", "shopee.tw", "shopee.vn",
  ],
  aliexpress: ["aliexpress.com", "aliexpress.us", "aliexpress.ru"],
};

export function storeHost(host: string): OfficialStore | null {
  const clean = host.replace(/\.$/, "");
  for (const store of OFFICIAL_STORES) {
    if (STORE_DOMAINS[store].some((d) => clean === d || clean.endsWith(`.${d}`))) return store;
  }
  return null;
}

export function detectStore(urlStr: string): DetectedStore {
  const host = hostFromUrl(urlStr);
  if (!host) return "outra";
  const official = storeHost(host);
  if (official) return official;
  if (/(^|\.)(amzn\.[a-z.]+|a\.co)$|(^|\.)amazon$|\.amazon\.[a-z.]+$/.test(host)) return "amazon";
  if (/(^|\.)(meli\.la|mercadoli[vb]re\.[a-z.]+)$/.test(host)) return "mercadolivre";
  if (/(^|\.)(shope\.ee|shp\.ee|shopee\.[a-z.]+)$/.test(host)) return "shopee";
  if (/(^|\.)aliexpress\.[a-z.]+$/.test(host)) return "aliexpress";
  if (/(^|\.)(awin1\.com|tidd\.ly)$/.test(host)) return "awin";
  return "outra";
}

export function isOfficialStoreLink(url: string | null | undefined): boolean {
  const trimmed = (url || "").trim();
  const host = hostFromUrl(trimmed);
  if (!host) return false;
  if (/^s\.shopee\.com\.br$/.test(host)) return true;
  if (/^s\.click\.aliexpress\.com$/.test(host)) return /\/deep_link\.htm/i.test(trimmed);
  if (!storeHost(host)) return false;
  if (/mercadoli[vb]re\.com(\.[a-z]{2})?\/(sec|social)\//i.test(trimmed)) return false;
  return true;
}

export function isMLShowcase(url: string): boolean {
  return /mercadoli[vb]re\.com(\.[a-z]{2})?\/social\//i.test(url || "");
}

export function isProductPage(url: string): boolean {
  const store = storeHost(hostFromUrl(url));
  if (!store) return false;
  if (store === "amazon") return /\/(dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}/i.test(url);
  if (store === "mercadolivre") return /\/p\/MLB\d+|MLB-?\d{7,}/i.test(url) && !isMLShowcase(url);
  if (store === "shopee") return /-i\.\d+\.\d+|\/product\/\d+\/\d+/.test(url);
  return /\/item\/\d+\.html/.test(url);
}

export function arrivedAtStore(url: string): boolean {
  const host = hostFromUrl(url);
  if (!storeHost(host)) return false;
  if (/^(s\.shopee\.|shope\.ee|shp\.ee|s\.click\.aliexpress\.)/.test(host)) return false;
  if (/mercadoli[vb]re\.com(\.[a-z]{2})?\/(sec|social)\//i.test(url)) return false;
  let pathname = "";
  try {
    pathname = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).pathname;
  } catch {
    return false;
  }
  if (/\/(unsupported|error|captcha|login|signin)(\.html)?([/?#]|$)/i.test(pathname)) return false;
  return true;
}

export function extractDedupHash(urlStr: string, fallbackTitle = ""): string {
  const store = detectStore(urlStr);

  if (store === "amazon") {
    const m = urlStr.match(/(?:\/dp\/|\/gp\/product\/|\/product\/)([A-Z0-9]{10})/i);
    if (m?.[1]) return `amazon:${m[1].toUpperCase()}`;
  }

  if (store === "mercadolivre") {
    const m = urlStr.match(/(MLB-?\d{7,14})/i);
    if (m?.[1]) return `mercadolivre:${m[1].replace("-", "").toUpperCase()}`;
  }

  if (store === "shopee") {
    const m = urlStr.match(/-i\.(\d+)\.(\d+)/) || urlStr.match(/\/product\/(\d+)\/(\d+)/);
    if (m?.[2]) return `shopee:${m[2]}`;
  }

  if (store === "aliexpress") {
    const m = urlStr.match(/\/item\/(\d+)\.html/);
    if (m?.[1]) return `aliexpress:${m[1]}`;
  }

  try {
    const u = new URL(urlStr);
    const base = `${u.hostname}${u.pathname}`.toLowerCase().replace(/\/+$/, "");
    const digest = sha1Hex(base).slice(0, 12);
    return `${store}:${digest}`;
  } catch {
    const norm = fallbackTitle
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .slice(0, 60);
    const digest = sha1Hex(norm || urlStr).slice(0, 12);
    return `${store}:${digest}`;
  }
}

const PLACEHOLDER_TAGS = new Set([
  "suatag-20",
  "sua_tag_ml",
  "seu_id_shopee",
  "seu_id_aliexpress",
  "seu_id_awin",
  "pegaoferta-20",
]);

export function isValidTag(value?: string | null): string {
  const clean = (value || "").trim();
  if (!clean || PLACEHOLDER_TAGS.has(clean.toLowerCase())) return "";
  return clean;
}

export function parseMLTag(value?: string | null): {
  word: string;
  tool: string;
  complete: boolean;
} {
  const clean = isValidTag(value);
  let word = "";
  let tool = "";
  if (/matt_(word|tool)=/i.test(clean)) {
    try {
      const u = new URL(clean.startsWith("http") ? clean : `https://x.com/?${clean.replace(/^.*\?/, "")}`);
      word = (u.searchParams.get("matt_word") || "").trim();
      tool = (u.searchParams.get("matt_tool") || "").trim();
    } catch {
      /* empty */
    }
  } else if (clean.includes(":")) {
    const parts = clean.split(":").map((x) => x.trim()).filter(Boolean);
    if (parts[0]?.toLowerCase() === "matt") parts.shift();
    word = parts[0] || "";
    tool = parts[1] || "";
  } else if (/^\d+$/.test(clean)) {
    tool = clean;
  } else {
    word = clean;
  }

  if (!/^[A-Za-z0-9._-]{2,60}$/.test(word)) word = "";
  if (!/^\d{3,20}$/.test(tool)) tool = "";
  return { word, tool, complete: Boolean(word && tool) };
}

export function validateMLTag(value?: string | null): string | null {
  const raw = (value || "").trim();
  if (!raw || !isValidTag(raw)) return null;
  if (parseMLTag(raw).complete) return null;
  if (/\/social\//i.test(raw) && !/matt_(word|tool)=/i.test(raw)) {
    return "Esse é o link da sua vitrine do Mercado Livre, não a sua tag. No Gerador de Links do ML, gere o link de um produto, abra e cole aqui a URL longa (com matt_word= e matt_tool=), ou digite usuario:ID.";
  }
  return "Tag do Mercado Livre incompleta ou inválida. Precisa do usuário (matt_word) e do ID numérico (matt_tool): cole a URL longa do Gerador de Links ou digite usuario:ID.";
}

export function normalizeMLTag(value?: string | null): string {
  const t = parseMLTag(value);
  if (t.word && t.tool) return `${t.word}:${t.tool}`;
  return t.word || t.tool;
}

export function convertAffiliateLink(
  expandedUrl: string,
  tags: BrandAffiliateTags
): { urlAffiliate: string; store: DetectedStore; converted: boolean } {
  const store = detectStore(expandedUrl);

  try {
    const u = new URL(expandedUrl);
    const paramsToStrip = [
      "tag", "ref", "ref_", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
      "fbclid", "gclid", "matt_tool", "matt_word", "af_siteid", "aff_fcid", "aff_fsk", "aff_platform", "sk",
      "linkCode", "linkId", "ascsubtag", "btn_type", "btn_ref", "creative", "creativeASIN", "camp",
      "mmp_pid", "uls_trackid", "sp_atk", "xptdk", "af_sub_siteid", "af_click_lookback",
      "forceInApp", "matt_event_ts", "matt_d2id",
    ];
    for (const p of paramsToStrip) u.searchParams.delete(p);

    const amz = isValidTag(tags.amazonTag);
    const ml = isValidTag(tags.mercadolivreTag);
    const shp = isValidTag(tags.shopeeId);
    const ali = isValidTag(tags.aliexpressId);
    const awin = isValidTag(tags.awinId);

    if (store === "amazon" && amz) {
      const m = expandedUrl.match(/(?:\/dp\/|\/gp\/product\/)([A-Z0-9]{10})/i);
      const cleanUrl = m?.[1]
        ? `https://www.amazon.com.br/dp/${m[1].toUpperCase()}?tag=${encodeURIComponent(amz)}`
        : (() => {
            u.searchParams.set("tag", amz);
            return u.toString();
          })();
      return { urlAffiliate: cleanUrl, store, converted: true };
    }

    if (store === "mercadolivre" && ml) {
      const t = parseMLTag(ml);
      if (t.word) u.searchParams.set("matt_word", t.word);
      if (t.tool) u.searchParams.set("matt_tool", t.tool);
      return { urlAffiliate: u.toString(), store, converted: t.complete };
    }

    if (store === "shopee" && shp) {
      u.searchParams.set("utm_source", `an_${shp}`);
      u.searchParams.set("utm_medium", "affiliates");
      return { urlAffiliate: u.toString(), store, converted: true };
    }

    if (store === "aliexpress" && ali) {
      const m = expandedUrl.match(/\/item\/(\d+)\.html/);
      const target = m?.[1] ? `https://pt.aliexpress.com/item/${m[1]}.html` : `${u.origin}${u.pathname}`;
      return {
        urlAffiliate: `https://s.click.aliexpress.com/deep_link.htm?aff_short_key=${encodeURIComponent(
          ali
        )}&dl_target_url=${encodeURIComponent(target)}`,
        store,
        converted: true,
      };
    }

    if (awin && store === "awin") {
      const awinOrig = new URL(expandedUrl);
      const mid = awinOrig.searchParams.get("awinmid") || awinOrig.searchParams.get("mid");
      const target = awinOrig.searchParams.get("ued") || awinOrig.searchParams.get("p");
      if (mid && target && /awin1\.com$/i.test(awinOrig.hostname)) {
        return {
          urlAffiliate: `https://www.awin1.com/cread.php?awinmid=${encodeURIComponent(
            mid
          )}&awinaffid=${encodeURIComponent(awin)}&ued=${encodeURIComponent(target)}`,
          store,
          converted: true,
        };
      }
      return { urlAffiliate: expandedUrl, store, converted: false };
    }

    return { urlAffiliate: u.toString(), store, converted: false };
  } catch {
    return { urlAffiliate: expandedUrl, store, converted: false };
  }
}

export function isShopeeShortLink(url: string): boolean {
  try {
    return /(^|\.)(s\.shopee\.com\.br|shope\.ee|shp\.ee)$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function hasUserAffiliateTag(
  url: string | null | undefined,
  tags: BrandAffiliateTags | null | undefined,
  options: { shopeeApiActive: boolean; urlOriginal?: string | null }
): boolean {
  if (!url || !tags) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const store = detectStore(url);

  if (store === "amazon") {
    const tag = isValidTag(tags.amazonTag);
    return Boolean(tag) && u.searchParams.get("tag") === tag;
  }
  if (store === "mercadolivre") {
    const t = parseMLTag(tags.mercadolivreTag);
    return t.complete && u.searchParams.get("matt_word") === t.word && u.searchParams.get("matt_tool") === t.tool;
  }
  if (store === "shopee") {
    if (isShopeeShortLink(url)) {
      const original = (options.urlOriginal || "").trim();
      return (
        options.shopeeApiActive &&
        /^s\.shopee\.com\.br$/i.test(u.hostname) &&
        detectStore(original) === "shopee" &&
        !isShopeeShortLink(original)
      );
    }
    const id = isValidTag(tags.shopeeId);
    return Boolean(id) && u.searchParams.get("utm_source") === `an_${id}`;
  }
  if (store === "aliexpress") {
    const id = isValidTag(tags.aliexpressId);
    return Boolean(id) && u.hostname === "s.click.aliexpress.com" && u.searchParams.get("aff_short_key") === id;
  }
  return false;
}
