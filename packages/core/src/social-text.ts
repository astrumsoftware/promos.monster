export interface SocialTextOffer {
  title: string;
  price: number;
  discountPct: number | null;
  coupon: string;
  urlAffiliate: string;
}

export function stripWhatsAppFormatting(text: string): string {
  return text
    .split(/(https?:\/\/\S+)/i)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/([*_~])(\S(?:[^\n]*?\S)?)\1/g, "$2")))
    .join("");
}

function formatReais(v: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(v)
    .replace(/\u00a0/g, " ");
}

export function shortText(offer: SocialTextOffer, limit: number, linkLength: number): string {
  const coupon = offer.coupon ? ` · cupom ${offer.coupon}` : "";
  const discount = offer.discountPct ? ` (-${offer.discountPct}%)` : "";
  const tail = `\n💰 ${formatReais(offer.price)}${discount}${coupon}\n🛒 `;
  const titleBudget = limit - linkLength - [...tail].length - 6;
  const chars = [...offer.title];
  const title =
    chars.length > titleBudget
      ? `${chars.slice(0, Math.max(10, titleBudget - 1)).join("").trim()}…`
      : offer.title;
  return `🔥 ${title}${tail}${offer.urlAffiliate}`;
}

export function textForNetwork(network: string, offer: SocialTextOffer, message: string): string {
  if (network === "twitter") return shortText(offer, 280, 23);
  if (network === "bluesky") return shortText(offer, 300, offer.urlAffiliate.length);
  const limit = network === "threads" || network === "mastodon" ? 500 : 3000;
  const plain = stripWhatsAppFormatting(message);
  return [...plain].length <= limit ? plain : shortText(offer, limit, offer.urlAffiliate.length);
}
