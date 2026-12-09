export interface OfferScoreInput {
  title: string;
  store: string;
  price: number;
  oldPrice: number | null;
  discountPct: number | null;
  coupon: string;
  imageUrl: string;
}

export interface OfferScoreResult {
  score: number;
  parts: Array<{ name: string; points: number; max: number }>;
}

const MAJOR_STORES = new Set(["amazon", "mercadolivre", "magalu"]);
const MEDIUM_STORES = new Set(["shopee", "aliexpress"]);

export function offerDiscount(
  o: Pick<OfferScoreInput, "price" | "oldPrice" | "discountPct">
): number {
  const reported = Number(o.discountPct) || 0;
  if (reported > 0) return Math.min(99, Math.round(reported));
  if (o.oldPrice && o.price > 0 && o.oldPrice > o.price) {
    return Math.round((1 - o.price / o.oldPrice) * 100);
  }
  return 0;
}

export function scoreOffer(o: OfferScoreInput): OfferScoreResult {
  const discount = offerDiscount(o);
  const title = (o.title || "").trim();
  const parts = [
    { name: "Desconto", points: Math.round((Math.min(discount, 60) / 60) * 50), max: 50 },
    { name: "Preço antigo confirmado", points: o.oldPrice && o.price > 0 && o.oldPrice > o.price ? 10 : 0, max: 10 },
    { name: "Cupom", points: (o.coupon || "").trim() ? 10 : 0, max: 10 },
    { name: "Foto", points: /^https:\/\//i.test(o.imageUrl || "") ? 10 : 0, max: 10 },
    { name: "Loja", points: MAJOR_STORES.has(o.store) ? 10 : MEDIUM_STORES.has(o.store) ? 5 : 0, max: 10 },
    { name: "Título claro", points: title.length >= 15 && title.length <= 140 ? 10 : 0, max: 10 },
  ];
  return {
    score: Math.min(100, parts.reduce((total, p) => total + p.points, 0)),
    parts,
  };
}
