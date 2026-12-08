import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { deviceFromUA, isBotUA, sha1Hex } from "@promos.monster/core";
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

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

function getConvexClient(env: Env): ConvexHttpClient {
  const url = env.VITE_CONVEX_URL || "https://api.promos.monster";
  return new ConvexHttpClient(url);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // Edge health / ping for custom short-link verification
    if (url.pathname === "/l/ping") {
      return new Response("pega-ok", {
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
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
            "X-Robots-Tag": "noindex",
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
          },
        });
      } catch {
        return Response.redirect(new URL("/", url), 302);
      }
    }

    return requestHandler(request, {
      cloudflare: { env, ctx },
    });
  },
} satisfies ExportedHandler<Env>;
