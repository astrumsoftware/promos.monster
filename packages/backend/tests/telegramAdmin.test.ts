import { describe, expect, it } from "bun:test";
import {
  normalizeScrapedCouponData,
  normalizeScrapedOfferData,
  parseScrapedPrice,
} from "../convex/lib/firecrawlNormalizer";
import {
  hasConfiguredAffiliateForStore,
  isAuthorizedTelegramAdmin,
  listConfiguredAffiliateStores,
  parseAdminIdentifiers,
} from "../convex/lib/telegramAdmin";

describe("telegramAdmin authorization helpers", () => {
  it("parses admin identifiers from strings and arrays cleanly", () => {
    expect(parseAdminIdentifiers("12345, @AdminUser; @adminuser \n 999")).toEqual([
      "12345",
      "adminuser",
      "999",
    ]);
    expect(parseAdminIdentifiers(["@Foo", "foo", "  42 "])).toEqual(["foo", "42"]);
    expect(parseAdminIdentifiers(undefined)).toEqual([]);
  });

  it("authorizes admins by numeric chatId, userId, or case-insensitive username", () => {
    const base = {
      configuredAdminIds: ["1001", "@BossUser"],
      adminProfiles: [{ telegramChatId: "2002", telegramUsername: "@PanelAdmin" }],
    };

    expect(isAuthorizedTelegramAdmin({ ...base, chatId: "1001" })).toBe(true);
    expect(isAuthorizedTelegramAdmin({ ...base, chatId: "9999", userId: "2002" })).toBe(true);
    expect(
      isAuthorizedTelegramAdmin({ ...base, chatId: "9999", username: "bossuser" })
    ).toBe(true);
    expect(
      isAuthorizedTelegramAdmin({ ...base, chatId: "9999", username: "@paneladmin" })
    ).toBe(true);
    expect(
      isAuthorizedTelegramAdmin({ ...base, chatId: "9999", userId: "8888", username: "random" })
    ).toBe(false);
  });

  it("checks configured affiliate programs per store", () => {
    const brand = {
      amazonTag: "mytag-20",
      mercadolivreTag: "user:123456",
      shopeeId: "",
      aliexpressId: "ali123",
      awinId: "awin99",
    };

    expect(hasConfiguredAffiliateForStore("amazon", brand, false)).toBe(true);
    expect(hasConfiguredAffiliateForStore("mercadolivre", brand, false)).toBe(true);
    expect(hasConfiguredAffiliateForStore("shopee", brand, false)).toBe(false);
    expect(hasConfiguredAffiliateForStore("shopee", brand, true)).toBe(true);
    expect(hasConfiguredAffiliateForStore("aliexpress", brand, false)).toBe(true);
    expect(hasConfiguredAffiliateForStore("awin", brand, false)).toBe(true);
    expect(hasConfiguredAffiliateForStore("outra", brand, true)).toBe(false);

    expect(
      hasConfiguredAffiliateForStore(
        "mercadolivre",
        { mercadolivreTag: "incomplete" },
        false
      )
    ).toBe(false);

    expect(listConfiguredAffiliateStores(brand, false)).toEqual([
      "amazon",
      "mercadolivre",
      "aliexpress",
      "awin",
    ]);
  });
});

describe("firecrawl normalizers", () => {
  it("parses numeric and BRL/USD price representations", () => {
    expect(parseScrapedPrice(199.9)).toBe(199.9);
    expect(parseScrapedPrice("199.90")).toBe(199.9);
    expect(parseScrapedPrice("R$ 1.299,90")).toBe(1299.9);
    expect(parseScrapedPrice("0")).toBe(0);
    expect(parseScrapedPrice(-10)).toBe(0);
  });

  it("normalizes scraped offer JSON and computes discount percentage", () => {
    const normalized = normalizeScrapedOfferData(
      {
        title: "🔥 Fone Bluetooth XYZ | Amazon.com.br",
        price: 150,
        oldPrice: 200,
        coupon: "promo20",
        imageUrl: "https://m.media-amazon.com/images/I/test.jpg",
        store: "Amazon",
      },
      { ogImage: "https://fallback.example/img.jpg", title: "Fallback" }
    );

    expect(normalized.title).toBe("Fone Bluetooth XYZ");
    expect(normalized.price).toBe(150);
    expect(normalized.oldPrice).toBe(200);
    expect(normalized.discountPct).toBe(25);
    expect(normalized.coupon).toBe("PROMO20");
    expect(normalized.imageUrl).toBe("https://m.media-amazon.com/images/I/test.jpg");
    expect(normalized.storeHint).toBe("Amazon");
  });

  it("falls back to ogImage and drops invalid oldPrice", () => {
    const normalized = normalizeScrapedOfferData(
      {
        title: "",
        price: 300,
        oldPrice: 250,
        imageUrl: "not-a-url",
      },
      { ogImage: "https://cdn.example/og.png", title: "Produto Fallback" }
    );

    expect(normalized.title).toBe("Produto Fallback");
    expect(normalized.price).toBe(300);
    expect(normalized.oldPrice).toBeUndefined();
    expect(normalized.discountPct).toBeUndefined();
    expect(normalized.imageUrl).toBe("https://cdn.example/og.png");
  });

  it("normalizes scraped coupon JSON", () => {
    const coupon = normalizeScrapedCouponData({
      code: "  `melhor15` ",
      description: "15% OFF em compras acima de R$ 100",
      minValue: "100,00",
      validity: "Hoje",
      store: "Mercado Livre",
    });

    expect(coupon).toEqual({
      code: "MELHOR15",
      description: "15% OFF em compras acima de R$ 100",
      minValue: 100,
      validity: "Hoje",
      storeHint: "Mercado Livre",
    });
  });
});
