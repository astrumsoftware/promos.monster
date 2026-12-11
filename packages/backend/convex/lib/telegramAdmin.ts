import {
  isValidTag,
  parseMLTag,
  type BrandAffiliateTags,
  type DetectedStore,
} from "@rastreia.promo/core";

export function parseAdminIdentifiers(raw: string | string[] | undefined): string[] {
  const items = Array.isArray(raw) ? raw : raw ? raw.split(/[\n,;]+/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = String(item || "").trim();
    if (!trimmed) continue;
    const normalized = trimmed.startsWith("@")
      ? trimmed.slice(1).trim().toLowerCase()
      : /^\d+$/.test(trimmed)
        ? trimmed
        : trimmed.toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

export function isAuthorizedTelegramAdmin(params: {
  chatId: string;
  userId?: string;
  username?: string;
  configuredAdminIds: string[];
  adminProfiles: Array<{ telegramChatId?: string; telegramUsername?: string }>;
}): boolean {
  const allowedIds = new Set<string>();
  const allowedUsernames = new Set<string>();

  for (const entry of parseAdminIdentifiers(params.configuredAdminIds)) {
    if (/^\d+$/.test(entry)) {
      allowedIds.add(entry);
    } else {
      allowedUsernames.add(entry);
    }
  }

  for (const profile of params.adminProfiles) {
    const chatId = (profile.telegramChatId || "").trim();
    if (chatId) allowedIds.add(chatId);
    const uname = (profile.telegramUsername || "").trim().replace(/^@/, "").toLowerCase();
    if (uname) allowedUsernames.add(uname);
  }

  const senderChatId = (params.chatId || "").trim();
  const senderUserId = (params.userId || "").trim();
  const senderUsername = (params.username || "").trim().replace(/^@/, "").toLowerCase();

  if (senderChatId && allowedIds.has(senderChatId)) return true;
  if (senderUserId && allowedIds.has(senderUserId)) return true;
  if (senderUsername && allowedUsernames.has(senderUsername)) return true;

  return false;
}

export function hasConfiguredAffiliateForStore(
  store: DetectedStore,
  brand: BrandAffiliateTags | null | undefined,
  shopeeApiActive: boolean
): boolean {
  if (!brand) return false;
  switch (store) {
    case "amazon":
      return Boolean(isValidTag(brand.amazonTag));
    case "mercadolivre":
      return parseMLTag(brand.mercadolivreTag).complete;
    case "shopee":
      return Boolean(isValidTag(brand.shopeeId) || shopeeApiActive);
    case "aliexpress":
      return Boolean(isValidTag(brand.aliexpressId));
    case "awin":
      return Boolean(isValidTag(brand.awinId));
    default:
      return false;
  }
}

const AFFILIATE_CHECK_ORDER: DetectedStore[] = [
  "amazon",
  "mercadolivre",
  "shopee",
  "aliexpress",
  "awin",
];

export function listConfiguredAffiliateStores(
  brand: BrandAffiliateTags | null | undefined,
  shopeeApiActive: boolean
): DetectedStore[] {
  return AFFILIATE_CHECK_ORDER.filter((store) =>
    hasConfiguredAffiliateForStore(store, brand, shopeeApiActive)
  );
}
