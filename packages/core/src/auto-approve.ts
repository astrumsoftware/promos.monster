import { hasUserAffiliateTag, isOfficialStoreLink, type BrandAffiliateTags } from "./affiliate";
import { offerDiscount } from "./scoring";

export interface TelegramAutoApproveConfig {
  enabled: boolean;
  requireOwnTag: boolean;
  minDiscountPct: number;
}

export interface AutoApproveOfferInput {
  price: number;
  oldPrice?: number | null;
  discountPct?: number | null;
  urlOriginal?: string | null;
  urlAffiliate?: string | null;
}

export interface AutoApproveResult {
  approved: boolean;
  discountPct: number;
  hasOwnTag: boolean;
  reason: string;
}

export function evaluateTelegramAutoApproval(
  offer: AutoApproveOfferInput,
  brandTags: BrandAffiliateTags | null | undefined,
  config: TelegramAutoApproveConfig,
  options: { shopeeApiActive: boolean }
): AutoApproveResult {
  const discountPct = offerDiscount({
    price: offer.price,
    oldPrice: offer.oldPrice ?? null,
    discountPct: offer.discountPct ?? null,
  });

  const official = isOfficialStoreLink(offer.urlAffiliate);
  const hasOwnTag =
    official &&
    hasUserAffiliateTag(offer.urlAffiliate, brandTags, {
      shopeeApiActive: options.shopeeApiActive,
      urlOriginal: offer.urlOriginal ?? null,
    });

  if (!config.enabled) {
    return {
      approved: false,
      discountPct,
      hasOwnTag,
      reason: "Aprovação automática do Telegram desativada.",
    };
  }

  if (!official) {
    return {
      approved: false,
      discountPct,
      hasOwnTag: false,
      reason: "Sem link oficial de loja.",
    };
  }

  if (config.requireOwnTag && !hasOwnTag) {
    return {
      approved: false,
      discountPct,
      hasOwnTag: false,
      reason: "Link sem a sua tag de afiliado.",
    };
  }

  const minDiscount = Math.max(0, Math.min(95, Math.round(config.minDiscountPct || 0)));
  if (minDiscount > 0 && discountPct < minDiscount) {
    return {
      approved: false,
      discountPct,
      hasOwnTag,
      reason: `Desconto ${discountPct}% abaixo do mínimo (${minDiscount}%).`,
    };
  }

  return {
    approved: true,
    discountPct,
    hasOwnTag,
    reason:
      minDiscount > 0
        ? `Aprovada automaticamente (${discountPct}% OFF >= ${minDiscount}%${config.requireOwnTag ? " + tag própria" : ""}).`
        : `Aprovada automaticamente${config.requireOwnTag ? " (tag própria)" : ""}.`,
  };
}
