import { describe, expect, test } from "bun:test";
import { classifyNiches, offerDiscount, scoreOffer } from "../src";

const base = {
  title: "Fone Bluetooth JBL Tune 520BT com Microfone",
  store: "amazon",
  price: 99.9,
  oldPrice: 249.9,
  discountPct: 60,
  coupon: "JBL10",
  imageUrl: "https://m.media-amazon.com/foto.jpg",
};

describe("scoreOffer & niches", () => {
  test("full offer with 60% discount scores 100", () => {
    expect(scoreOffer(base).score).toBe(100);
  });

  test("discount accounts for half the score and caps at 60%", () => {
    expect(scoreOffer({ ...base, discountPct: 90 }).score).toBe(100);
    const noDisc = scoreOffer({ ...base, discountPct: 0, oldPrice: null });
    expect(noDisc.parts.find((p) => p.name === "Desconto")?.points).toBe(0);
    expect(noDisc.score).toBe(40);
  });

  test("falls back to oldPrice when discountPct is missing", () => {
    expect(offerDiscount({ price: 50, oldPrice: 100, discountPct: null })).toBe(50);
    expect(offerDiscount({ price: 50, oldPrice: 40, discountPct: null })).toBe(0);
  });

  test("weak offer scores below 60", () => {
    const weak = {
      title: "Kit",
      store: "outra",
      price: 10,
      oldPrice: null,
      discountPct: 10,
      coupon: "",
      imageUrl: "",
    };
    expect(scoreOffer(weak).score).toBeLessThan(60);
  });

  test("Shopee and AliExpress receive half store points", () => {
    expect(scoreOffer({ ...base, store: "shopee" }).score).toBe(95);
  });

  test("Brinquedos niche matches toys and respects whole-word boundaries", () => {
    const n = classifyNiches("LEGO City Caminhão de Bombeiros 60374");
    expect(n).toContain("brinquedos");
    expect(classifyNiches("Boneca Barbie Fashionista")).toContain("brinquedos");
    expect(classifyNiches("Brinquedo educativo infantil")).toContain("bebes");
    expect(classifyNiches("Controle remoto para ar condicionado")).not.toContain("brinquedos");
    expect(classifyNiches("Pistola Fixação Finca Pino")).not.toContain("brinquedos");
  });
});
