import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { httpAction } from "./_generated/server";
import { authComponent, createAuth } from "./auth";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth, {
  cors: true,
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
    },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function extractApiToken(request: Request): string {
  const auth = (request.headers.get("authorization") || "").trim();
  const xKey = (request.headers.get("x-api-key") || "").trim();
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  return bearer || xKey;
}

async function authenticateApiV1(
  ctx: ActionCtx,
  request: Request
): Promise<{ ok: boolean; origin?: string }> {
  const token = extractApiToken(request);
  if (!token) return { ok: false };

  const envKey = (
    process.env.RASTREIA_PROMO_API_KEY ||
    process.env.PROMOS_API_KEY ||
    process.env.PEGA_OFERTA_API_KEY ||
    ""
  ).trim();
  if (envKey && constantTimeEqual(token, envKey)) {
    return { ok: true, origin: "env" };
  }

  const check = await ctx.runMutation(internal.apiTokens.verifyTokenInternal, { token });
  return check.valid ? { ok: true, origin: check.name } : { ok: false };
}

function unauthorizedResponse(): Response {
  return jsonResponse(
    {
      erro: "Token de API inválido ou ausente. Envie Authorization: Bearer rp_live_...",
    },
    401
  );
}

http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () => {
    return jsonResponse({ ok: true, service: "rastreia.promo" });
  }),
});

http.route({
  path: "/telegram/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const botConfig = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    const expectedSecret = botConfig.webhookSecret;
    if (expectedSecret) {
      const provided = request.headers.get("x-telegram-bot-api-secret-token") || "";
      if (!constantTimeEqual(provided, expectedSecret)) {
        return new Response("Unauthorized", { status: 401 });
      }
    }

    const update = await request.json().catch(() => null);
    if (update) {
      await ctx.scheduler.runAfter(0, internal.telegramBot.handleUpdateInternal, { update });
    }
    return jsonResponse({ ok: true });
  }),
});

http.route({
  path: "/api/v1/status",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authenticateApiV1(ctx, request);
    if (!auth.ok) return unauthorizedResponse();
    const status = await ctx.runQuery(internal.apiTokens.getV1StatusInternal, {});
    return jsonResponse({ ...status, tokenOrigin: auth.origin });
  }),
});

const handleGetChannels = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();
  const channels = await ctx.runQuery(internal.apiTokens.listV1ChannelsInternal, {});
  return jsonResponse({ channels });
});

http.route({ path: "/api/v1/channels", method: "GET", handler: handleGetChannels });
http.route({ path: "/api/v1/grupos", method: "GET", handler: handleGetChannels });

const handleGetOffers = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();
  const offers = await ctx.runQuery(internal.apiTokens.listV1OffersInternal, { limit: 50 });
  return jsonResponse({ offers });
});

const handleCreateOffer = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();

  const body = (await request.json().catch(() => ({}))) as {
    text?: string;
    texto?: string;
    brandId?: string;
    marca_id?: string;
    dispatch?: boolean;
    disparar?: boolean;
    originLabel?: string;
    origem_label?: string;
    imageUrl?: string;
    imagem_url?: string;
  };

  const text = (body.text ?? body.texto ?? "").trim();
  if (!text) return jsonResponse({ erro: "Campo text/texto obrigatório." }, 400);

  const parsed = await ctx.runAction(internal.collector.parseQuickPasteInternal, {
    text,
    brandId: (body.brandId ?? body.marca_id) as Id<"brands"> | undefined,
    save: true,
    originLabel: (body.originLabel ?? body.origem_label ?? "API v1").trim(),
    imageUrl: (body.imageUrl ?? body.imagem_url ?? "").trim() || undefined,
    status: body.dispatch || body.disparar ? "approved" : "new",
  });

  if (parsed.duplicate) {
    return jsonResponse({ duplicada: true, parsed }, 409);
  }

  let dispatchResult = null;
  if ((body.dispatch || body.disparar) && parsed.savedOfferId) {
    dispatchResult = await ctx.runAction(internal.dispatcher.dispatchOfferInternal, {
      offerId: parsed.savedOfferId,
    });
  }

  return jsonResponse({ offerId: parsed.savedOfferId, offer: parsed, dispatch: dispatchResult }, 201);
});

http.route({ path: "/api/v1/offers", method: "GET", handler: handleGetOffers });
http.route({ path: "/api/v1/ofertas", method: "GET", handler: handleGetOffers });
http.route({ path: "/api/v1/offers", method: "POST", handler: handleCreateOffer });
http.route({ path: "/api/v1/ofertas", method: "POST", handler: handleCreateOffer });

const handleDispatch = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();

  const body = (await request.json().catch(() => ({}))) as {
    offerId?: string;
    oferta_id?: string;
    channelIds?: string[];
    customMessage?: string;
    ignoreGuardrails?: boolean;
    ignorar_travas?: boolean;
  };

  const offerId = (body.offerId ?? body.oferta_id) as Id<"offers"> | undefined;
  if (!offerId) {
    return jsonResponse({ erro: "Informe offerId / oferta_id." }, 400);
  }

  const res = await ctx.runAction(internal.dispatcher.dispatchOfferInternal, {
    offerId,
    channelIds: body.channelIds as Id<"channels">[] | undefined,
    customMessage: body.customMessage,
    ignoreGuardrails: Boolean(body.ignoreGuardrails ?? body.ignorar_travas),
  });
  return jsonResponse(res, res.ok ? 200 : 422);
});

http.route({ path: "/api/v1/dispatch", method: "POST", handler: handleDispatch });
http.route({ path: "/api/v1/disparar", method: "POST", handler: handleDispatch });

const handleGetCoupons = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();
  const coupons = await ctx.runQuery(internal.apiTokens.listV1CouponsInternal, { limit: 50 });
  return jsonResponse({ coupons });
});

const handleCreateCoupon = httpAction(async (ctx, request) => {
  const auth = await authenticateApiV1(ctx, request);
  if (!auth.ok) return unauthorizedResponse();
  const body = (await request.json().catch(() => ({}))) as {
    code?: string;
    codigo?: string;
    store?: string;
    loja?: string;
    description?: string;
    descricao?: string;
  };
  const code = (body.code ?? body.codigo ?? "").trim().toUpperCase();
  if (!code) return jsonResponse({ erro: "Campo code/codigo obrigatório." }, 400);

  const id = await ctx.runMutation(internal.coupons.upsertAutomaticInternal, {
    code,
    store: (body.store ?? body.loja ?? "outra").trim(),
    description: (body.description ?? body.descricao ?? "").trim(),
  });
  return jsonResponse({ ok: true, id, code }, 201);
});

http.route({ path: "/api/v1/coupons", method: "GET", handler: handleGetCoupons });
http.route({ path: "/api/v1/cupons", method: "GET", handler: handleGetCoupons });
http.route({ path: "/api/v1/coupons", method: "POST", handler: handleCreateCoupon });
http.route({ path: "/api/v1/cupons", method: "POST", handler: handleCreateCoupon });

export default http;
