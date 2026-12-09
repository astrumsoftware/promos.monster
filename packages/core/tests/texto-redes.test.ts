import { describe, expect, test } from "bun:test";
import { shortText, stripWhatsAppFormatting, textForNetwork } from "../src";

const LINK_ML = "https://www.mercadolivre.com.br/p/MLB123?matt_word=minha_tag&matt_tool=987654";

const longOffer = {
  title:
    "Kit Lavagem Automotiva Completa V-floc Intense Hidracouro Higicouro Sintra Tok Final Vonixx Acessórios Yamase ".repeat(
      3
    ),
  price: 132.92,
  discountPct: 17,
  coupon: "LAVA10",
  urlAffiliate: LINK_ML,
};

describe("social-text", () => {
  test("strips WhatsApp formatting without altering URLs", () => {
    expect(stripWhatsAppFormatting(`🔥 *Fone XYZ* _novo_ ~R$ 199~\n🛒 ${LINK_ML}`)).toBe(
      `🔥 Fone XYZ novo R$ 199\n🛒 ${LINK_ML}`
    );
    const link = "https://s.shopee.com.br/x_y_z?a=*b*";
    expect(stripWhatsAppFormatting(`_oi_ ${link} *fim*`)).toBe(`oi ${link} fim`);
  });

  test("X fits within 280 chars counting link as 23", () => {
    const t = textForNetwork("twitter", longOffer, "");
    const withoutLink = [...t.replace(LINK_ML, "")].length;
    expect(withoutLink + 23).toBeLessThanOrEqual(280);
    expect(t.endsWith(LINK_ML)).toBe(true);
    expect(t).toMatch(/R\$ 132,92 \(-17%\) · cupom LAVA10/);
    expect(t).toMatch(/…/);
  });

  test("Bluesky fits within 300 chars counting full link", () => {
    const t = textForNetwork("bluesky", longOffer, "");
    expect([...t].length).toBeLessThanOrEqual(300);
    expect(t.endsWith(LINK_ML)).toBe(true);
  });

  test("short title is not truncated", () => {
    const t = shortText({ ...longOffer, title: "Fone XYZ" }, 280, 23);
    expect(t).toBe(`🔥 Fone XYZ\n💰 R$ 132,92 (-17%) · cupom LAVA10\n🛒 ${LINK_ML}`);
  });

  test("Threads uses formatted message without WhatsApp markers", () => {
    expect(textForNetwork("threads", longOffer, `*Fone*\n${LINK_ML}`)).toBe(`Fone\n${LINK_ML}`);
  });
});
