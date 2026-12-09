import { STORE_NAMES, type DetectedStore } from "./affiliate";
import { formatBRL } from "./price";

const NOT_COUPON = new Set([
  "DE", "DO", "DA", "POR", "PARA", "COM", "LINK", "LOJA", "OFERTA", "GRATIS", "ABAIXO", "ACIMA", "AQUI",
  "AGORA", "HOJE", "NO", "NA", "EXCLUSIVO", "EXCLUSIVA", "PROMOCIONAL", "DESCONTO", "DISPONIVEL", "VALIDO",
  "ATIVO", "APLICADO", "AUTOMATICO", "CARRINHO", "SITE", "APP", "PAGINA", "PRODUTO", "FRETE", "CUPOM",
  "CUPONS", "CODIGO", "NOVO", "NOVA", "SECRETO", "SECRETA", "ESPECIAL", "MELI", "SHOPEE", "AMAZON",
]);

export function looksLikeCouponCode(raw: string): boolean {
  const c = (raw || "").trim();
  if (c.length < 4 || c.length > 22) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(c)) return false;
  if (NOT_COUPON.has(c.toUpperCase())) return false;
  return /\d/.test(c) || c === c.toUpperCase();
}

export function extractCoupon(text: string): string {
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, " ");
  const patterns = [
    /\b(?:cupom|c[oó]digo|use\s+o\s+cupom|aplicar)\s*[:\-]?\s*[`"'*]?([A-Za-z0-9_-]{4,22})[`"'*]?/gi,
    /🏷️?\s*(?:cupom:?\s*)?[`*]?([A-Z0-9]{5,18})\b/g,
  ];
  for (const r of patterns) {
    for (const m of withoutUrls.matchAll(r)) {
      if (m[1] && looksLikeCouponCode(m[1])) return m[1].toUpperCase();
    }
  }
  if (/\b(?:cupom|c[oó]digo)\b/i.test(withoutUrls)) {
    const m = withoutUrls.match(/\b([A-Z]{2,}\d+[A-Z0-9]*)\b/);
    if (m?.[1] && looksLikeCouponCode(m[1])) return m[1];
  }
  return "";
}

const NON_OFFER_HOST =
  /(^|\.)(chat\.whatsapp\.com|wa\.me|whatsapp\.com|t\.me|telegram\.me|instagram\.com|facebook\.com|fb\.me|youtube\.com|youtu\.be|tiktok\.com|twitter\.com|x\.com|linktr\.ee|discord\.gg)$/i;

function trimUrlTrailingPunctuation(u: string): string {
  return u.replace(/[.,;:!?*_~'"”’)\]]+$/, "");
}

export function extractUrlsFromText(text: string): string[] {
  const found: Array<{ pos: number; url: string }> = [];
  for (const m of text.matchAll(/https?:\/\/[^\s<>()]+/gi)) {
    found.push({ pos: m.index ?? 0, url: trimUrlTrailingPunctuation(m[0]) });
  }
  const withoutScheme =
    /(?:^|[\s(*_~])((?:[a-z0-9-]+\.)*(?:amzn\.[a-z]{2,3}|a\.co|[a-z0-9-]+\.amazon|amazon\.com(?:\.br)?|meli\.la|mercadoli[vb]re\.com(?:\.br)?|shopee\.com\.br|shope\.ee|shp\.ee|aliexpress\.com|bit\.ly|tinyurl\.com|cutt\.ly|tidd\.ly)\/[^\s<>()]+)/gi;
  for (const m of text.matchAll(withoutScheme)) {
    if (!m[1]) continue;
    if (/https?:\/\/$/i.test(text.slice(0, (m.index ?? 0) + m[0].indexOf(m[1])))) continue;
    found.push({ pos: m.index ?? 0, url: `https://${trimUrlTrailingPunctuation(m[1])}` });
  }
  const seen = new Set<string>();
  return found
    .sort((a, b) => a.pos - b.pos)
    .map((a) => a.url)
    .filter((u) => {
      let host = "";
      try {
        host = new URL(u).hostname;
      } catch {
        return false;
      }
      if (NON_OFFER_HOST.test(host) || seen.has(u)) return false;
      seen.add(u);
      return true;
    });
}

export function cleanOfferTitle(raw: string): string {
  return (raw || "")
    .replace(/[\uFE0F\u200D]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/[*_~`]/g, "")
    .replace(/^[\s•\-–—|\]>]+|[\s•\-–—|\[]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractTitleFromText(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => cleanOfferTitle(l.replace(/https?:\/\/\S+/gi, "")))
    .filter((l) => l.length >= 6);

  const candidate =
    lines.find(
      (l) => !/^(de\s+r\$|por\s+r\$|r\$|cupom|use\s+o\s+cupom|compre\s+aqui|link|loja)/i.test(l)
    ) ||
    lines[0] ||
    "Oferta sem titulo";

  const cleaned = candidate
    .replace(/\s*(?:de\s+)?R\$\s*[\d.,]+.*$/i, "")
    .replace(/\s*cupom\s*:?.*$/i, "")
    .trim();

  const finalStr = cleaned.length >= 4 ? cleaned : candidate;
  if (finalStr === finalStr.toUpperCase() && finalStr.length > 10) {
    return finalStr.charAt(0).toUpperCase() + finalStr.slice(1).toLowerCase();
  }
  return finalStr.slice(0, 140);
}

function stripPlaceholderParams(urlStr: string): string {
  if (!urlStr) return "";
  try {
    const u = new URL(urlStr);
    const placeholders = new Set([
      "suatag-20",
      "sua_tag_ml",
      "an_seu_id_shopee",
      "seu_id_shopee",
      "seu_id_aliexpress",
      "seu_id_awin",
      "pegaoferta-20",
    ]);
    for (const [k, v] of Array.from(u.searchParams.entries())) {
      if (placeholders.has(v.toLowerCase())) {
        u.searchParams.delete(k);
      }
    }
    return u.toString();
  } catch {
    return urlStr;
  }
}

export interface FormattableOffer {
  title: string;
  store: string;
  price: number;
  oldPrice: number | null;
  discountPct: number | null;
  coupon: string;
  urlAffiliate: string;
}

export function formatOfferMessage(
  offer: FormattableOffer,
  template: string,
  extras?: { brand?: string; vitrine?: string }
): string {
  const storeName = STORE_NAMES[(offer.store as DetectedStore) || "outra"] || offer.store;

  const hasOld = Boolean(offer.price > 0 && offer.oldPrice && offer.oldPrice > offer.price);
  const savingsVal = hasOld && offer.oldPrice ? offer.oldPrice - offer.price : 0;
  const savingsFmt = savingsVal > 0 ? formatBRL(savingsVal) : "";
  const installmentsFmt = offer.price >= 100 ? `10x de ${formatBRL(offer.price / 10)} sem juros` : "";

  let priceBlock = "";
  if (hasOld && offer.oldPrice) {
    const disc = offer.discountPct ? ` (-${offer.discountPct}%)` : "";
    priceBlock = `De ~${formatBRL(offer.oldPrice)}~ por *${formatBRL(offer.price)}*${disc}`;
  } else if (offer.price > 0) {
    priceBlock = `Por *${formatBRL(offer.price)}*`;
  }

  const couponBlock = offer.coupon ? `🏷️ Cupom: \`${offer.coupon}\`` : "";
  const cleanTitle = cleanOfferTitle(offer.title) || offer.title;
  const cleanLink = stripPlaceholderParams(offer.urlAffiliate);

  const vars: Record<string, string> = {
    "{{titulo}}": cleanTitle,
    "{{preco}}": offer.price > 0 ? formatBRL(offer.price) : "",
    "{{preco_antigo}}": hasOld && offer.oldPrice ? formatBRL(offer.oldPrice) : "",
    "{{desconto}}": offer.discountPct ? `${offer.discountPct}%` : "",
    "{{economia}}": savingsFmt,
    "{{parcelas}}": installmentsFmt,
    "{{cupom}}": offer.coupon || "",
    "{{loja}}": storeName,
    "{{link}}": cleanLink,
    "{{bloco_preco}}": priceBlock,
    "{{bloco_cupom}}": couponBlock,
    "{{marca}}": extras?.brand || "",
    "{{vitrine}}": extras?.vitrine || "",
  };

  const lines = template.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const varsInLine = line.match(/\{\{[a-z_]+\}\}/g) || [];
    let replaced = line;
    for (const [k, v] of Object.entries(vars)) {
      replaced = replaced.replaceAll(k, v);
    }
    if (varsInLine.length > 0) {
      const anyFilled = varsInLine.some((v) => Boolean(vars[v]));
      if (!anyFilled) continue;
    }
    out.push(replaced.replace(/[ \t]+$/g, ""));
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
