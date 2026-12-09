import { describe, expect, test } from "bun:test";
import {
  cleanSubId,
  deviceFromUA,
  isBotUA,
  isValidAmazonTag,
  linkWithTracking,
  mlLabelFromLink,
  normalizePublicUrl,
  storeFromLink,
  subIdFromDestination,
} from "../src";

describe("tracking links", () => {
  test("Amazon: replaces account tag with channel tag", () => {
    const u = linkWithTracking("https://www.amazon.com.br/dp/B0ABC12345?tag=conta-20&th=1", {
      amazonTag: "conta-ig-20",
    });
    expect(new URL(u).searchParams.get("tag")).toBe("conta-ig-20");
    expect(new URL(u).searchParams.get("th")).toBe("1");
  });

  test("Amazon: short link and invalid tag stay untouched", () => {
    expect(linkWithTracking("https://amzn.to/3abc", { amazonTag: "conta-ig-20" })).toBe("https://amzn.to/3abc");
    const longUrl = "https://www.amazon.com.br/dp/B0ABC12345?tag=conta-20";
    expect(linkWithTracking(longUrl, { amazonTag: "qualquer" })).toBe(longUrl);
    expect(isValidAmazonTag("meunome-ig-20")).toBe(true);
    expect(isValidAmazonTag("meunome")).toBe(false);
  });

  test("Mercado Livre: replaces matt_word and matt_tool together", () => {
    const u = new URL(
      linkWithTracking("https://produto.mercadolivre.com.br/MLB-123?matt_word=conta&matt_tool=111", {
        mlWord: "conta",
        mlTool: "999",
      })
    );
    expect(u.searchParams.get("matt_tool")).toBe("999");
    expect(mlLabelFromLink("https://www.mercadolivre.com.br/x?matt_word=eu&matt_tool=4242")).toEqual({
      word: "eu",
      tool: "4242",
    });
    expect(mlLabelFromLink("https://www.mercadolivre.com.br/x?matt_word=eu")).toBeNull();
  });

  test("Awin: sets clickref to cleaned subId", () => {
    const u = new URL(
      linkWithTracking("https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued=x", {
        subId: "ig-app_korely",
      })
    );
    expect(u.searchParams.get("clickref")).toBe("igappkorely");
  });

  test("Shopee short link does not change", () => {
    const s = "https://s.shopee.com.br/abc";
    expect(linkWithTracking(s, { subId: "x", amazonTag: "a-20" })).toBe(s);
  });

  test("subIdFromDestination builds alphanumeric sub-IDs", () => {
    expect(subIdFromDestination("buffer:123", "Instagram (story) · appkorely", "buffer")).toBe("igappkorely");
    expect(subIdFromDestination("-100123456", "Promoções Tech ⚡", "telegram")).toBe("tgpromocoestech");
    expect(subIdFromDestination("buffer:9", "X · mongarde_", "buffer")).toBe("xmongarde");
    expect(cleanSubId("açaí-01!")).toBe("acai01");
  });

  test("storeFromLink detects stores", () => {
    expect(storeFromLink("https://amzn.to/abc")).toBe("amazon");
    expect(storeFromLink("https://www.amazon.com.br/dp/X?tag=a-20")).toBe("amazon");
    expect(storeFromLink("https://s.shopee.com.br/abc")).toBe("shopee");
    expect(storeFromLink("https://produto.mercadolivre.com.br/MLB-1")).toBe("mercadolivre");
    expect(storeFromLink("https://s.click.aliexpress.com/e/_x")).toBe("aliexpress");
    expect(storeFromLink("nada")).toBeNull();
  });

  test("bot detection ignores link preview bots", () => {
    expect(isBotUA("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isBotUA("facebookexternalhit/1.1")).toBe(true);
    expect(isBotUA("TelegramBot (like TwitterBot)")).toBe(true);
    expect(isBotUA("")).toBe(true);
    expect(isBotUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Instagram 300.0")).toBe(false);
    expect(deviceFromUA("Mozilla/5.0 (Linux; Android 14) Mobile")).toBe("mobile");
  });

  test("normalizePublicUrl validates public URLs", () => {
    expect(normalizePublicUrl("oferta.meusite.com/")).toBe("https://oferta.meusite.com");
    expect(normalizePublicUrl("http://localhost:3000")).toBe("");
    expect(normalizePublicUrl("ftp://x.com")).toBe("");
  });
});
