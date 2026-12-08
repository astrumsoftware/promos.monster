import { describe, expect, test } from "bun:test";
import {
  convertAffiliateLink,
  extractDedupHash,
  hasUserAffiliateTag,
  sha1Hex,
} from "../src";

describe("affiliate conversion and tag verification", () => {
  test("pure-JS sha1Hex matches standard SHA-1 output", () => {
    expect(sha1Hex("abc")).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(extractDedupHash("https://www.amazon.com.br/dp/B0BBWH1R8H?tag=other-20")).toBe("amazon:B0BBWH1R8H");
    expect(extractDedupHash("https://www.mercadolivre.com.br/p/MLB22699234")).toBe("mercadolivre:MLB22699234");
  });

  test("strips third-party affiliate tags and injects user tags", () => {
    const amz = convertAffiliateLink("https://www.amazon.com.br/dp/B0BBWH1R8H?tag=other-20&ref_=nav", {
      amazonTag: "meutag-20",
    });
    expect(amz.converted).toBe(true);
    expect(amz.urlAffiliate).toBe("https://www.amazon.com.br/dp/B0BBWH1R8H?tag=meutag-20");
    expect(hasUserAffiliateTag(amz.urlAffiliate, { amazonTag: "meutag-20" }, { shopeeApiActive: false })).toBe(true);
    expect(hasUserAffiliateTag(amz.urlAffiliate, { amazonTag: "outro-20" }, { shopeeApiActive: false })).toBe(false);

    const ml = convertAffiliateLink(
      "https://produto.mercadolivre.com.br/MLB-12345678?matt_word=old&matt_tool=111",
      { mercadolivreTag: "meuuser:999888" }
    );
    expect(ml.converted).toBe(true);
    expect(
      hasUserAffiliateTag(ml.urlAffiliate, { mercadolivreTag: "meuuser:999888" }, { shopeeApiActive: false })
    ).toBe(true);
  });
});
