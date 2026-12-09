import { describe, expect, test } from "bun:test";
import { extractPrices } from "../src";

const cases: Array<[string, number, number | null]> = [
  ["R$ 199,90 ou 10x de R$ 19,99", 199.9, null],
  ["De R$ 299,90 por R$ 199,90", 199.9, 299.9],
  ["Frete grátis por R$ 99,90", 99.9, null],
  ["Frete grátis! Apenas R$ 49,90", 49.9, null],
  ["De R$ 199,90 com frete grátis por R$ 99,90", 99.9, 199.9],
  ["Fone R$ 99,90 frete grátis", 99.9, null],
  ["Fone R$ 99,90 + frete R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 frete: R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 frete de R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 frete - R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 frete fixo R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 frete sai por R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 + frete a partir de R$ 12,00", 99.9, null],
  ["Fone R$ 99,90 (frete para SP R$ 15,00)", 99.9, null],
  ["Fone R$ 99,90 + frete por R$ 12,00", 99.9, null],
  ["Fone com frete\nR$ 99,90", 99.9, null],
  ["Fone com frete grátis\nR$ 99,90", 99.9, null],
  ["Frete rápido, por apenas R$ 99,90", 99.9, null],
  ["Fone com frete incluso R$ 99,90", 99.9, null],
  ["Frete grátis | Fone R$ 79,90", 79.9, null],
  ["Fone R$ 59,90 (frete grátis acima de R$ 79)", 59.9, null],
];

describe("extractPrices", () => {
  for (const [message, price, oldPrice] of cases) {
    test(JSON.stringify(message), () => {
      const r = extractPrices(message);
      expect(r.price).toBe(price);
      expect(r.oldPrice).toBe(oldPrice);
    });
  }
});
