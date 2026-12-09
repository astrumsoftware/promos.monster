import { describe, expect, test } from "bun:test";
import { evaluateTelegramAutoApproval } from "../src";

const BRAND = {
  amazonTag: "minhaloja-20",
  shopeeId: "123456",
  mercadolivreTag: "meuuser:999888",
  aliexpressId: "ali_key",
  awinId: "",
};

describe("evaluateTelegramAutoApproval", () => {
  test("rejects when disabled", () => {
    const res = evaluateTelegramAutoApproval(
      {
        price: 100,
        oldPrice: 200,
        discountPct: 50,
        urlOriginal: "https://www.amazon.com.br/dp/B000111222",
        urlAffiliate: "https://www.amazon.com.br/dp/B000111222?tag=minhaloja-20",
      },
      BRAND,
      { enabled: false, requireOwnTag: true, minDiscountPct: 20 },
      { shopeeApiActive: false }
    );
    expect(res.approved).toBe(false);
    expect(res.hasOwnTag).toBe(true);
    expect(res.discountPct).toBe(50);
  });

  test("approves when own affiliate tag and min discount threshold are met", () => {
    const res = evaluateTelegramAutoApproval(
      {
        price: 150,
        oldPrice: 200,
        discountPct: null,
        urlOriginal: "https://www.amazon.com.br/dp/B000111222",
        urlAffiliate: "https://www.amazon.com.br/dp/B000111222?tag=minhaloja-20",
      },
      BRAND,
      { enabled: true, requireOwnTag: true, minDiscountPct: 25 },
      { shopeeApiActive: false }
    );
    expect(res.approved).toBe(true);
    expect(res.discountPct).toBe(25);
    expect(res.hasOwnTag).toBe(true);
  });

  test("rejects when link has another affiliate tag", () => {
    const res = evaluateTelegramAutoApproval(
      {
        price: 100,
        oldPrice: 200,
        discountPct: 50,
        urlOriginal: "https://www.amazon.com.br/dp/B000111222",
        urlAffiliate: "https://www.amazon.com.br/dp/B000111222?tag=outratag-20",
      },
      BRAND,
      { enabled: true, requireOwnTag: true, minDiscountPct: 20 },
      { shopeeApiActive: false }
    );
    expect(res.approved).toBe(false);
    expect(res.hasOwnTag).toBe(false);
  });

  test("rejects when discount is below minimum threshold", () => {
    const res = evaluateTelegramAutoApproval(
      {
        price: 180,
        oldPrice: 200,
        discountPct: 10,
        urlOriginal: "https://www.amazon.com.br/dp/B000111222",
        urlAffiliate: "https://www.amazon.com.br/dp/B000111222?tag=minhaloja-20",
      },
      BRAND,
      { enabled: true, requireOwnTag: true, minDiscountPct: 20 },
      { shopeeApiActive: false }
    );
    expect(res.approved).toBe(false);
    expect(res.hasOwnTag).toBe(true);
    expect(res.discountPct).toBe(10);
  });

  test("allows official link without own tag when requireOwnTag is false", () => {
    const res = evaluateTelegramAutoApproval(
      {
        price: 100,
        oldPrice: 200,
        discountPct: 50,
        urlOriginal: "https://www.amazon.com.br/dp/B000111222",
        urlAffiliate: "https://www.amazon.com.br/dp/B000111222",
      },
      BRAND,
      { enabled: true, requireOwnTag: false, minDiscountPct: 30 },
      { shopeeApiActive: false }
    );
    expect(res.approved).toBe(true);
    expect(res.hasOwnTag).toBe(false);
  });
});
