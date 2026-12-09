import { describe, expect, test } from "bun:test";
import { htmlToText, parseTelegramPreviewPosts, telegramChannelFromUrl } from "../src";

function post(id: number, textoHtml: string, extra = "") {
  return `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message text_not_supported_wrap js-widget_message" data-post="ofertas_br/${id}" data-view="x">
${extra}
<div class="tgme_widget_message_text js-message_text" dir="auto">${textoHtml}</div>
<div class="tgme_widget_message_footer"><a class="tgme_widget_message_date" href="https://t.me/ofertas_br/${id}"><time datetime="2026-12-03T20:00:0${id % 10}+00:00" class="time">20:00</time></a></div>
</div></div>`;
}

describe("telegram-public", () => {
  test("parses public channel from url, @ or handle", () => {
    expect(telegramChannelFromUrl("https://t.me/ofertas_br")).toBe("ofertas_br");
    expect(telegramChannelFromUrl("t.me/s/ofertas_br")).toBe("ofertas_br");
    expect(telegramChannelFromUrl("https://telegram.me/ofertas_br/123")).toBe("ofertas_br");
    expect(telegramChannelFromUrl("@ofertas_br")).toBe("ofertas_br");
    expect(telegramChannelFromUrl("ofertas_br")).toBe("ofertas_br");
  });

  test("rejects private groups and other domains", () => {
    expect(telegramChannelFromUrl("https://t.me/+AbCdEfGh")).toBeNull();
    expect(telegramChannelFromUrl("https://t.me/joinchat/AbCdEf")).toBeNull();
    expect(telegramChannelFromUrl("https://t.me.evil.com/ofertas_br")).toBeNull();
    expect(telegramChannelFromUrl("https://www.promobit.com.br/")).toBeNull();
    expect(telegramChannelFromUrl("")).toBeNull();
  });

  test("parses posts in ascending id order with text, link, photo and date", () => {
    const html = `<html><body><section class="tgme_channel_history">
${post(
  42,
  '🔥 <b>Fone Bluetooth XYZ</b><br/><br/>De R$ 199,90 por <b>R$ 99,90</b><br/>🛒 <a href="https://amzn.to/3abcDEF" target="_blank" rel="noopener">https://amzn.to/3abcDEF</a>',
  `<a class="tgme_widget_message_photo_wrap 1 2" href="https://t.me/ofertas_br/42" style="width:800px;background-image:url('https://cdn4.telesco.pe/file/foto42.jpg')"></a>`
)}
${post(41, 'Cupom <code>MELI20</code> &amp; frete grátis<br/><a href="https://mercadolivre.com/sec/1a2b3c">Pegar oferta</a>')}
${post(43, "")}
</section></body></html>`;

    const posts = parseTelegramPreviewPosts(html);
    expect(posts.map((p) => p.id)).toEqual([41, 42]);
    expect(posts[0]?.text).toBe("Cupom MELI20 & frete grátis\nPegar oferta https://mercadolivre.com/sec/1a2b3c");
    expect(posts[1]?.text).toBe("🔥 Fone Bluetooth XYZ\n\nDe R$ 199,90 por R$ 99,90\n🛒 https://amzn.to/3abcDEF");
    expect(posts[1]?.photo).toBe("https://cdn4.telesco.pe/file/foto42.jpg");
    expect(posts[1]?.date).toBe("2026-12-03T20:00:02+00:00");
    expect(posts[0]?.photo).toBe("");
  });

  test("uses channel handle from page and ignores foreign posts", () => {
    const renamed = post(7, "R$ 10,00 https://amzn.to/x").replace("ofertas_br/7", "NomeAtual_do_Canal/7");
    expect(parseTelegramPreviewPosts(renamed).map((p) => p.id)).toEqual([7]);

    const mixed =
      post(7, "R$ 10,00 https://amzn.to/x") +
      post(8, "R$ 20,00 https://amzn.to/y").replace("ofertas_br/8", "outro_canal/8");
    expect(parseTelegramPreviewPosts(mixed).map((p) => p.id)).toEqual([7]);
  });

  test("expands truncated ellipsis links and drops non-http links", () => {
    expect(htmlToText('<a href="https://www.amazon.com.br/dp/B0ABCDEF12?tag=x">www.amazon.com.br/dp/B0AB…</a>')).toBe(
      "https://www.amazon.com.br/dp/B0ABCDEF12?tag=x"
    );
    expect(htmlToText('Fale com <a href="tg://resolve?domain=x">o suporte</a>')).toBe("Fale com o suporte");
  });
});
