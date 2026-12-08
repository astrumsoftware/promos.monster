export function parseBRLNumber(raw: string): number {
  const cleaned = raw.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

const SHIPPING_PREFIX =
  "frete(?:[ \\t]*[:=-])?(?:[ \\t]+(?!(?:gr[aá]tis|gratuito|free|incluso|inclu[ií]do)(?![A-Za-zÀ-ÿ0-9]))[A-Za-zÀ-ÿ0-9/]+){0,4}[ \\t]*[:=-]?[ \\t]*";

const NON_PRICE_AMOUNT = new RegExp(
  `(?:\\d{1,2}\\s*x\\s*(?:de\\s*)?|parcelas?\\s+de\\s*|${SHIPPING_PREFIX}|acima\\s+de\\s*|compras?\\s+(?:a\\s+partir\\s+)?de\\s*|m[ií]nimo\\s+(?:de\\s*)?|cashback\\s+(?:de\\s*)?|economi[az]e?\\s+(?:de\\s*)?)R\\$\\s*[\\d.,]+`,
  "gi"
);

const RE_VALUE = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/i;

export interface ExtractedPrices {
  price: number;
  oldPrice: number | null;
  discountPct: number | null;
}

export function extractPrices(text: string): ExtractedPrices {
  const cleaned = text.replace(NON_PRICE_AMOUNT, " ");
  const withDiscount = (price: number, oldPrice: number | null): ExtractedPrices => ({
    price,
    oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
    discountPct: oldPrice && oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : null,
  });

  const fromTo = cleaned.match(
    new RegExp(`\\bde\\s*:?\\s*~?${RE_VALUE.source}~?[\\s\\S]{0,40}?\\bpor\\s*:?\\s*\\*?${RE_VALUE.source}`, "i")
  );
  if (fromTo?.[1] && fromTo[2]) {
    const oldVal = parseBRLNumber(fromTo[1]);
    const price = parseBRLNumber(fromTo[2]);
    if (price > 0) return withDiscount(price, oldVal);
  }

  const found: number[] = [];
  for (const m of cleaned.matchAll(new RegExp(RE_VALUE.source, "gi"))) {
    if (!m[1]) continue;
    const val = parseBRLNumber(m[1]);
    if (val > 0) found.push(val);
  }

  if (found.length === 0) return { price: 0, oldPrice: null, discountPct: null };
  if (found.length === 1) return withDiscount(found[0]!, null);

  const sorted = [...found].sort((a, b) => a - b);
  const price = sorted[0]!;
  const oldVal = sorted[sorted.length - 1]!;
  return withDiscount(price, oldVal > price && price >= oldVal * 0.1 ? oldVal : null);
}
