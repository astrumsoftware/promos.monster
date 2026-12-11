import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { STORE_NAMES, deviceFromUA, formatBRL, isBotUA, sha1Hex, type DetectedStore } from "@rastreia.promo/core";
import { ConvexHttpClient } from "convex/browser";
import { createRequestHandler } from "react-router";

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: {
      env: Env;
      ctx: ExecutionContext;
    };
  }
}

const SITE_URL = "https://rastreia.promo";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

function getConvexClient(env: Env): ConvexHttpClient {
  const url = env.VITE_CONVEX_URL || "https://api.rastreia.promo";
  return new ConvexHttpClient(url);
}

function sanitizeCouponText(text: string): string {
  return text
    .replace(/^Capturado em:\s*/i, "")
    .replace(/^(?:\[[^\]]*\]\s*)+/, "")
    .replace(/·?\s*Detectado automaticamente/gi, "")
    .trim();
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // Edge health / ping for custom short-link verification
    if (url.pathname === "/l/ping") {
      return new Response("pong-ok", {
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      });
    }

    // Search & AI crawler directives
    if (url.pathname === "/robots.txt") {
      const origin =
        url.hostname === "localhost" || url.hostname === "127.0.0.1" ? SITE_URL : url.origin;
      const body = [
        "User-agent: *",
        "Allow: /",
        "Allow: /sitemap.xml",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: GPTBot",
        "Allow: /",
        "Allow: /bio",
        "Allow: /rastrear",
        "Allow: /llms.txt",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: OAI-SearchBot",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: ChatGPT-User",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: ClaudeBot",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: PerplexityBot",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        "User-agent: Google-Extended",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /entrar",
        "Disallow: /ir/",
        "Disallow: /l/",
        "",
        `Sitemap: ${origin}/sitemap.xml`,
      ].join("\n");

      return new Response(body, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    // Dynamic XML sitemap
    if (url.pathname === "/sitemap.xml") {
      let lastModIso = new Date().toISOString().slice(0, 10);
      let landingSlugs: Array<{ slug: string; updatedAt: number }> = [];
      try {
        const convex = getConvexClient(env);
        const [latest, publishedPages] = await Promise.all([
          convex.query(api.offers.listVitrine, { limit: 1 }),
          convex.query(api.telegramLandingPages.listPublishedSlugs, {}),
        ]);
        const latestTs = latest[0]?.sentAt ?? latest[0]?.createdAt;
        if (latestTs) {
          lastModIso = new Date(latestTs).toISOString().slice(0, 10);
        }
        landingSlugs = publishedPages;
      } catch {
        /* fallback to current date */
      }

      const entries = [
        { loc: `${SITE_URL}/`, lastmod: lastModIso, changefreq: "hourly", priority: "1.0" },
        { loc: `${SITE_URL}/bio`, lastmod: lastModIso, changefreq: "daily", priority: "0.8" },
        { loc: `${SITE_URL}/rastrear`, lastmod: lastModIso, changefreq: "weekly", priority: "0.7" },
        ...landingSlugs.map((lp) => ({
          loc: `${SITE_URL}/tg/${lp.slug}`,
          lastmod: new Date(lp.updatedAt).toISOString().slice(0, 10),
          changefreq: "daily",
          priority: "0.8",
        })),
      ];

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...entries.map(
          (entry) =>
            `  <url>\n    <loc>${entry.loc}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
        ),
        "</urlset>",
      ].join("\n");

      return new Response(xml, {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=1800",
        },
      });
    }

    // GEO llms.txt index for AI search engines and assistants
    if (url.pathname === "/llms.txt") {
      let siteName = "Rastreia Promo";
      let subtitle =
        "Achados verificados do dia com link direto de loja oficial, cupons ativos e alertas de queda de preço.";
      let coupons: Array<{
        code: string;
        store: string;
        description: string;
        minValue: number;
      }> = [];
      let offers: Array<{
        _id: string;
        title: string;
        store: string;
        price: number;
        discountPct?: number;
        coupon: string;
      }> = [];

      try {
        const convex = getConvexClient(env);
        const [cfg, pubCoupons, pubOffers] = await Promise.all([
          convex.query(api.settings.getPublicVitrineConfig, {}),
          convex.query(api.coupons.listPublic, { limit: 10 }),
          convex.query(api.offers.listVitrine, { limit: 15 }),
        ]);
        if (cfg?.vitrineName) siteName = cfg.vitrineName;
        if (cfg?.vitrineSubtitle) subtitle = cfg.vitrineSubtitle;
        coupons = pubCoupons;
        offers = pubOffers;
      } catch {
        /* serve static summary if backend is unreachable */
      }

      const lines: string[] = [
        `# ${siteName}`,
        "",
        `> ${subtitle} Monitora ofertas verificadas em reais (BRL) nas principais lojas do Brasil: Amazon, Mercado Livre, Shopee, AliExpress e Magalu.`,
        "",
        "## Páginas principais",
        `- [Vitrine de Ofertas](${SITE_URL}/): Listagem em tempo real de ofertas verificadas com filtros por loja, nicho e ordenação por maior desconto ou menor preço.`,
        `- [Link na Bio — Ofertas dos Stories](${SITE_URL}/bio): Seleção mobile-first das promoções publicadas nos stories e cupons ativos do momento.`,
        `- [Rastrear Preços](${SITE_URL}/rastrear): Criação gratuita de alertas por link de produto ou categoria para receber aviso quando o preço cair.`,
        "",
      ];

      if (coupons.length > 0) {
        lines.push("## Cupons ativos no momento");
        for (const c of coupons) {
          const storeName = STORE_NAMES[(c.store as DetectedStore) || "outra"] || c.store;
          const desc = sanitizeCouponText(c.description);
          const minPart = c.minValue > 0 ? ` (pedido mínimo ${formatBRL(c.minValue)})` : "";
          const descPart = desc ? ` — ${desc}` : "";
          lines.push(`- **${c.code}** (${storeName})${descPart}${minPart}`);
        }
        lines.push("");
      }

      if (offers.length > 0) {
        lines.push("## Ofertas recentes verificadas");
        for (const o of offers) {
          const storeName = STORE_NAMES[(o.store as DetectedStore) || "outra"] || o.store;
          const priceStr = o.price > 0 ? formatBRL(o.price) : "Ver preço";
          const discountStr = o.discountPct ? ` (-${o.discountPct}%)` : "";
          const couponStr = o.coupon ? ` · Cupom: ${o.coupon}` : "";
          lines.push(
            `- [${o.title}](${SITE_URL}/ir/${o._id}) — ${storeName} · ${priceStr}${discountStr}${couponStr}`
          );
        }
        lines.push("");
      }

      lines.push(
        "## Política de transparência",
        "- Preços, estoque e validade de cupons podem mudar a qualquer momento na loja de destino.",
        "- Os links de saída (`/ir/:id`) utilizam identificadores de afiliado para sustentar o serviço sem custo extra para o comprador."
      );

      return new Response(lines.join("\n"), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "public, max-age=300, s-maxage=600",
        },
      });
    }

    // Short link redirect (/l/:code)
    if (url.pathname.startsWith("/l/")) {
      const code = url.pathname.slice(3).split("/")[0] || "";
      if (!/^[A-Za-z0-9]{4,16}$/.test(code)) {
        return new Response("Link não encontrado.", { status: 404 });
      }
      try {
        const convex = getConvexClient(env);
        const target = await convex.query(api.tracking.resolveShortLink, { code });
        if (!target) {
          return new Response("Esse link expirou ou não existe.", { status: 404 });
        }

        const ua = request.headers.get("user-agent") || "";
        if (!isBotUA(ua)) {
          const ip =
            request.headers.get("cf-connecting-ip") ||
            request.headers.get("x-real-ip") ||
            (request.headers.get("x-forwarded-for") || "").split(",").pop()?.trim() ||
            "";
          const day = new Date().toISOString().slice(0, 10);
          const visitorHash = sha1Hex(`${day}|${ip}|${ua}`).slice(0, 16);
          ctx.waitUntil(
            convex
              .mutation(api.tracking.recordClick, {
                code,
                visitorHash,
                device: deviceFromUA(ua),
              })
              .catch(() => {})
          );
        }

        return new Response(null, {
          status: 302,
          headers: {
            Location: target,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Robots-Tag": "noindex, nofollow",
          },
        });
      } catch {
        return new Response("Erro ao resolver link.", { status: 500 });
      }
    }

    // Offer click redirect (/ir/:id)
    if (url.pathname.startsWith("/ir/")) {
      const id = url.pathname.slice(4).split("/")[0] || "";
      if (!id) {
        return Response.redirect(new URL("/", url), 302);
      }
      try {
        const convex = getConvexClient(env);
        const target = await convex.mutation(api.tracking.incrementOfferClick, {
          id: id as Id<"offers">,
        });
        if (!target) {
          return Response.redirect(new URL("/", url), 302);
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: target,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Robots-Tag": "noindex, nofollow",
          },
        });
      } catch {
        return Response.redirect(new URL("/", url), 302);
      }
    }

    const response = await requestHandler(request, {
      cloudflare: { env, ctx },
    });

    if (url.pathname === "/entrar" || url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
} satisfies ExportedHandler<Env>;
