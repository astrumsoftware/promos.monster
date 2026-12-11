import { convertAffiliateLink, type BrandAffiliateTags } from "@rastreia.promo/core";

export interface CouponPattern {
  style: "official" | "dark" | "custom";
  title: string;
  subtitle: string;
  cta: string;
  showStoreLogo: boolean;
  showHandle: boolean;
  messageTemplate: string;
  backgroundDataUrl: string;
  storeLinks: Record<string, string>;
}

export const STORE_COUPON_BASE_LINKS: Record<string, string> = {
  mercadolivre: "https://www.mercadolivre.com.br/cupons",
  shopee: "https://shopee.com.br/m/cupom-de-desconto",
  amazon: "https://www.amazon.com.br/gp/goldbox",
  aliexpress: "https://pt.aliexpress.com/",
  awin: "https://www.magazineluiza.com.br/",
  outra: "",
};

export const DEFAULT_COUPON_PATTERN: CouponPattern = {
  style: "official",
  title: "CUPOM NOVO",
  subtitle: "Aplique no carrinho antes de acabar",
  cta: "Teste agora no link da mensagem",
  showStoreLogo: true,
  showHandle: true,
  messageTemplate: [
    "🎟️ *CUPOM NOVO — {loja}*",
    "",
    "Código: *{codigo}*",
    "👉 Teste agora nesse link: {link}",
    "",
    "Via {arroba}",
  ].join("\n"),
  backgroundDataUrl: "",
  storeLinks: {},
};

export function normalizeCouponPattern(raw: unknown): CouponPattern {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawStyle = String(b.style ?? b.estilo ?? DEFAULT_COUPON_PATTERN.style);
  const style: CouponPattern["style"] =
    rawStyle === "dark"
      ? "dark"
      : rawStyle === "custom" || rawStyle === "personalizado"
        ? "custom"
        : "official";

  const storeLinksRaw = (b.storeLinks ?? b.linksPorLoja ?? {}) as Record<string, unknown>;
  const storeLinks: Record<string, string> = {};
  if (storeLinksRaw && typeof storeLinksRaw === "object") {
    for (const [k, v] of Object.entries(storeLinksRaw)) {
      if (typeof v === "string") storeLinks[k] = v.trim().slice(0, 500);
    }
  }

  return {
    style,
    title:
      typeof (b.title ?? b.titulo) === "string"
        ? String(b.title ?? b.titulo).slice(0, 60)
        : DEFAULT_COUPON_PATTERN.title,
    subtitle:
      typeof (b.subtitle ?? b.subtitulo) === "string"
        ? String(b.subtitle ?? b.subtitulo).slice(0, 90)
        : DEFAULT_COUPON_PATTERN.subtitle,
    cta:
      typeof (b.cta ?? b.chamada) === "string"
        ? String(b.cta ?? b.chamada).slice(0, 90)
        : DEFAULT_COUPON_PATTERN.cta,
    showStoreLogo:
      typeof (b.showStoreLogo ?? b.mostrarLogoLoja) === "boolean"
        ? Boolean(b.showStoreLogo ?? b.mostrarLogoLoja)
        : DEFAULT_COUPON_PATTERN.showStoreLogo,
    showHandle:
      typeof (b.showHandle ?? b.mostrarArroba) === "boolean"
        ? Boolean(b.showHandle ?? b.mostrarArroba)
        : DEFAULT_COUPON_PATTERN.showHandle,
    messageTemplate:
      typeof (b.messageTemplate ?? b.templateMensagem) === "string"
        ? String(b.messageTemplate ?? b.templateMensagem).slice(0, 1200)
        : DEFAULT_COUPON_PATTERN.messageTemplate,
    backgroundDataUrl:
      typeof (b.backgroundDataUrl ?? b.fundoDataUrl) === "string"
        ? String(b.backgroundDataUrl ?? b.fundoDataUrl).slice(0, 3_000_000)
        : "",
    storeLinks,
  };
}

export function resolveCouponStoreLinks(
  pattern: CouponPattern,
  brandTags?: BrandAffiliateTags | null
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [store, baseUrl] of Object.entries(STORE_COUPON_BASE_LINKS)) {
    const custom = (pattern.storeLinks?.[store] || "").trim();
    const target = custom || baseUrl;
    if (!target) {
      result[store] = "";
      continue;
    }
    result[store] = brandTags ? convertAffiliateLink(target, brandTags).urlAffiliate : target;
  }
  return result;
}
