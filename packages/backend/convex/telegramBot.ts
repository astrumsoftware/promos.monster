"use node";

import crypto from "node:crypto";
import {
  NICHES,
  NICHES_BY_ID,
  detectStore,
  extractDedupHash,
  extractUrlsFromText,
  formatBRL,
  parseBRLNumber,
} from "@promos.monster/core";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { extractUrlMetadata, unshortenUrl } from "./lib/unshorten";

export const BOT_COMMANDS = [
  { command: "start", description: "Abrir menu principal do bot" },
  { command: "menu", description: "Mostrar opções do bot" },
  { command: "categorias", description: "Escolher categorias de alertas" },
  { command: "meus", description: "Ver meus monitoramentos ativos" },
  { command: "cupons", description: "Ver cupons ativos do dia" },
];

type TelegramApiResponse<T = Record<string, unknown>> = {
  ok?: boolean;
  description?: string;
  result?: T;
};

async function tgCall<T = Record<string, unknown>>(
  token: string,
  method: string,
  body?: Record<string, unknown>
): Promise<TelegramApiResponse<T> | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;
  const res = await fetch(`https://api.telegram.org/bot${cleanToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(12_000),
  });
  return (await res.json().catch(() => null)) as TelegramApiResponse<T> | null;
}

async function assertAdmin(ctx: ActionCtx) {
  const viewer = await ctx.runQuery(api.users.viewer, {});
  if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");
}

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📂 Categorias", callback_data: "menu:categories" },
        { text: "📋 Meus alertas", callback_data: "menu:mine" },
      ],
      [{ text: "🎟️ Cupons ativos", callback_data: "menu:coupons" }],
    ],
  };
}

function categoriesKeyboard(activeIds: Set<string>) {
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  for (let i = 0; i < NICHES.length; i += 2) {
    const row = [NICHES[i], NICHES[i + 1]]
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .map((n) => ({
        text: `${activeIds.has(n.id) ? "✅" : "⬜"} ${n.name}`,
        callback_data: `cat:${n.id}`,
      }));
    rows.push(row);
  }
  rows.push([{ text: "« Voltar", callback_data: "menu:home" }]);
  return { inline_keyboard: rows };
}

async function sendMainMenu(token: string, chatId: string, name: string) {
  await tgCall(token, "sendMessage", {
    chat_id: chatId,
    parse_mode: "Markdown",
    text: [
      `Olá, *${name}*! 👋`,
      "",
      "Eu monitoro preços e promoções para você:",
      "• *Cole o link de um produto* (Amazon, Mercado Livre, Shopee, AliExpress) aqui no chat para acompanhar quedas ou definir um preço alvo.",
      "• Ou escolha *Categorias* abaixo para receber ofertas em promoção.",
    ].join("\n"),
    reply_markup: mainMenuKeyboard(),
  });
}

async function sendMyAlerts(
  ctx: ActionCtx,
  token: string,
  chatId: string,
  subscriberId: Id<"subscribers">
) {
  const [monitors, categories] = await Promise.all([
    ctx.runQuery(internal.monitors.listSubscriberMonitorsInternal, { subscriberId }),
    ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, { subscriberId }),
  ]);

  if (monitors.length === 0 && categories.length === 0) {
    await tgCall(token, "sendMessage", {
      chat_id: chatId,
      text: "Você ainda não acompanha nenhum produto ou categoria. Cole um link de produto ou toque em Categorias.",
      reply_markup: mainMenuKeyboard(),
    });
    return;
  }

  const lines: string[] = ["📋 *Seus monitoramentos ativos:*", ""];
  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];

  for (const m of monitors.slice(0, 8)) {
    const targetTxt = m.targetPrice > 0 ? ` · Alvo: ${formatBRL(m.targetPrice)}` : " · Qualquer queda";
    lines.push(
      `• *${m.title.slice(0, 50)}* (${m.currentPrice > 0 ? formatBRL(m.currentPrice) : "verificando"}${targetTxt})`
    );
    buttons.push([
      { text: `🎯 Alvo: ${m.title.slice(0, 18)}`, callback_data: `settarget:${m._id}` },
      { text: "❌ Remover", callback_data: `untrack:${m._id}` },
    ]);
  }

  if (categories.length > 0) {
    lines.push("");
    lines.push(
      `📂 *Categorias:* ${categories
        .map((c: Doc<"categorySubscriptions">) =>
          c.nicheId ? NICHES_BY_ID.get(c.nicheId)?.name || c.nicheId : c.keyword
        )
        .filter(Boolean)
        .join(", ")}`
    );
  }

  buttons.push([{ text: "📂 Gerenciar categorias", callback_data: "menu:categories" }]);

  await tgCall(token, "sendMessage", {
    chat_id: chatId,
    parse_mode: "Markdown",
    text: lines.join("\n"),
    reply_markup: { inline_keyboard: buttons },
  });
}

async function sendCoupons(ctx: ActionCtx, token: string, chatId: string) {
  const coupons = await ctx.runQuery(api.coupons.listPublic, { limit: 10 });
  if (!coupons.length) {
    await tgCall(token, "sendMessage", {
      chat_id: chatId,
      text: "Nenhum cupom ativo no momento.",
      reply_markup: mainMenuKeyboard(),
    });
    return;
  }
  const text = [
    "🎟️ *Cupons ativos:*",
    "",
    ...coupons.map(
      (c: Doc<"coupons">) => `• \`${c.code}\` (${c.store}) — ${c.description || "Cupom verificado"}`
    ),
  ].join("\n");
  await tgCall(token, "sendMessage", {
    chat_id: chatId,
    parse_mode: "Markdown",
    text,
    reply_markup: mainMenuKeyboard(),
  });
}

export const handleUpdateInternal = internalAction({
  args: { update: v.any() },
  handler: async (ctx, args): Promise<{ handled: boolean }> => {
    const { token } = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (!token) return { handled: false };

    const update = args.update as {
      message?: {
        chat?: { id: number | string; type?: string };
        from?: { first_name?: string; last_name?: string; username?: string };
        text?: string;
      };
      callback_query?: {
        id: string;
        data?: string;
        from?: { first_name?: string; last_name?: string; username?: string };
        message?: { chat?: { id: number | string }; message_id?: number };
      };
    };

    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = String(cq.message?.chat?.id ?? "");
      const messageId = cq.message?.message_id;
      const data = cq.data || "";
      if (!chatId) return { handled: false };

      const name =
        [cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(" ") || "Usuário";
      const sub = await ctx.runMutation(internal.monitors.upsertTelegramSubscriberInternal, {
        telegramChatId: chatId,
        telegramUsername: cq.from?.username,
        name,
      });

      await tgCall(token, "answerCallbackQuery", { callback_query_id: cq.id });

      if (data === "menu:home") {
        await sendMainMenu(token, chatId, name);
        return { handled: true };
      }

      if (data === "menu:categories") {
        const cats = await ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, {
          subscriberId: sub._id,
        });
        const activeIds = new Set<string>(
          cats.map((c: Doc<"categorySubscriptions">) => c.nicheId || "").filter(Boolean)
        );
        await tgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "Toque nas categorias abaixo para ativar/desativar alertas de promoções:",
          reply_markup: categoriesKeyboard(activeIds),
        });
        return { handled: true };
      }

      if (data.startsWith("cat:")) {
        const nicheId = data.slice(4);
        await ctx.runMutation(internal.monitors.toggleSubscriberCategoryInternal, {
          subscriberId: sub._id,
          nicheId,
        });
        const cats = await ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, {
          subscriberId: sub._id,
        });
        const activeIds = new Set<string>(
          cats.map((c: Doc<"categorySubscriptions">) => c.nicheId || "").filter(Boolean)
        );
        if (messageId) {
          await tgCall(token, "editMessageReplyMarkup", {
            chat_id: chatId,
            message_id: messageId,
            reply_markup: categoriesKeyboard(activeIds),
          });
        }
        return { handled: true };
      }

      if (data === "menu:mine") {
        await sendMyAlerts(ctx, token, chatId, sub._id);
        return { handled: true };
      }

      if (data === "menu:coupons") {
        await sendCoupons(ctx, token, chatId);
        return { handled: true };
      }

      if (data.startsWith("untrack:")) {
        const monitorId = data.slice(8) as Id<"priceMonitors">;
        await ctx.runMutation(internal.monitors.removeMonitorInternal, {
          monitorId,
          subscriberId: sub._id,
        });
        await tgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "✅ Monitoramento removido.",
          reply_markup: mainMenuKeyboard(),
        });
        return { handled: true };
      }

      if (data.startsWith("settarget:")) {
        const monitorId = data.slice(10) as Id<"priceMonitors">;
        await ctx.runMutation(internal.monitors.setSubscriberAwaitingTargetInternal, {
          subscriberId: sub._id,
          monitorId,
        });
        await tgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "Digite o preço alvo em reais (exemplo: `199,90` ou `0` para avisar em qualquer queda):",
          parse_mode: "Markdown",
        });
        return { handled: true };
      }

      return { handled: true };
    }

    const msg = update.message;
    if (!msg?.chat?.id || !msg.text) return { handled: false };
    // Only respond in private chats for user tracking commands
    if (msg.chat.type && msg.chat.type !== "private") return { handled: false };

    const chatId = String(msg.chat.id);
    const text = msg.text.trim();
    const name =
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || "Usuário";

    const sub = await ctx.runMutation(internal.monitors.upsertTelegramSubscriberInternal, {
      telegramChatId: chatId,
      telegramUsername: msg.from?.username,
      name,
    });

    if (text === "/start" || text === "/menu") {
      await sendMainMenu(token, chatId, name);
      return { handled: true };
    }

    if (text === "/categorias") {
      const cats = await ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, {
        subscriberId: sub._id,
      });
      const activeIds = new Set<string>(
        cats.map((c: Doc<"categorySubscriptions">) => c.nicheId || "").filter(Boolean)
      );
      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        text: "Toque nas categorias abaixo para ativar/desativar alertas de promoções:",
        reply_markup: categoriesKeyboard(activeIds),
      });
      return { handled: true };
    }

    if (text === "/meus") {
      await sendMyAlerts(ctx, token, chatId, sub._id);
      return { handled: true };
    }

    if (text === "/cupons") {
      await sendCoupons(ctx, token, chatId);
      return { handled: true };
    }

    // Check if awaiting target price input
    const awaitingTag = sub.tags.find((t: string) => t.startsWith("awaiting_target:"));
    const urls = extractUrlsFromText(text);

    if (awaitingTag && urls.length === 0) {
      const monitorId = awaitingTag.slice("awaiting_target:".length) as Id<"priceMonitors">;
      const parsed = parseBRLNumber(text);
      await ctx.runMutation(internal.monitors.setSubscriberAwaitingTargetInternal, {
        subscriberId: sub._id,
      });
      await ctx.runMutation(internal.monitors.updateMonitorTargetInternal, {
        monitorId,
        subscriberId: sub._id,
        targetPrice: parsed,
        notifyOnDrop: true,
      });
      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        text:
          parsed > 0
            ? `🎯 Preço alvo atualizado para *${formatBRL(parsed)}*!`
            : "📉 Vou te avisar em qualquer queda de preço desse produto!",
        parse_mode: "Markdown",
        reply_markup: mainMenuKeyboard(),
      });
      return { handled: true };
    }

    if (urls.length > 0) {
      const rawUrl = urls[0]!;
      const expanded = await unshortenUrl(rawUrl);
      const targetUrl = expanded || rawUrl;
      const store = detectStore(targetUrl);
      const meta = await extractUrlMetadata(targetUrl);
      const title = meta.pageTitle || "Produto monitorado";
      const hashDedup = extractDedupHash(targetUrl, title);

      const monitor = await ctx.runMutation(internal.monitors.createMonitorInternal, {
        subscriberId: sub._id,
        title,
        url: targetUrl,
        store,
        imageUrl: meta.imageUrl,
        hashDedup,
        currentPrice: meta.currentPrice,
        targetPrice: 0,
        notifyOnDrop: true,
      });

      const replyText = [
        "✅ *Produto adicionado ao monitor!*",
        "",
        `*${monitor.title}*`,
        monitor.currentPrice > 0
          ? `💰 Preço atual detectado: *${formatBRL(monitor.currentPrice)}*`
          : "💰 Preço será verificado automaticamente em breve.",
        "📉 Modo atual: avisar em qualquer queda de preço.",
      ].join("\n");

      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        parse_mode: "Markdown",
        text: replyText,
        reply_markup: {
          inline_keyboard: [
            [
              { text: "🎯 Definir preço alvo", callback_data: `settarget:${monitor._id}` },
              { text: "❌ Remover", callback_data: `untrack:${monitor._id}` },
            ],
          ],
        },
      });
      return { handled: true };
    }

    await sendMainMenu(token, chatId, name);
    return { handled: true };
  },
});

export const saveAndConfigureBot = action({
  args: {
    token: v.optional(v.string()),
    webhookUrl: v.optional(v.string()),
    webhookSecret: v.optional(v.string()),
    registerWebhook: v.optional(v.boolean()),
    registerCommands: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    ok: boolean;
    botUsername: string;
    botName: string;
    webhookUrl: string;
    webhookRegistered: boolean;
    commandsRegistered: boolean;
  }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    const inputToken = (args.token ?? "").trim();
    const effectiveToken = inputToken || current.token;
    if (!effectiveToken) {
      throw new Error("Informe o Bot Token do @BotFather.");
    }

    const me = await tgCall<{ username?: string; first_name?: string }>(
      effectiveToken,
      "getMe",
      {}
    );
    if (!me?.ok) {
      throw new Error(me?.description || "Token do Telegram inválido.");
    }
    const botUsername = String(me.result?.username || "");
    const botName = String(me.result?.first_name || "");

    const inputSecret = (args.webhookSecret ?? "").trim();
    const effectiveSecret =
      inputSecret || current.webhookSecret || crypto.randomBytes(24).toString("hex");

    const defaultUrl = process.env.CONVEX_SITE_URL
      ? `${process.env.CONVEX_SITE_URL.replace(/\/$/, "")}/telegram/webhook`
      : "";
    const effectiveWebhookUrl =
      (args.webhookUrl ?? "").trim() || current.webhookUrl || defaultUrl;

    await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
      ...(inputToken ? { token: inputToken } : {}),
      webhookSecret: effectiveSecret,
      botUsername,
      botName,
      webhookUrl: effectiveWebhookUrl,
    });

    const shouldRegisterWebhook = args.registerWebhook !== false;
    if (shouldRegisterWebhook) {
      if (!effectiveWebhookUrl.startsWith("https://")) {
        throw new Error("URL do webhook deve começar com https://");
      }
      const wh = await tgCall(effectiveToken, "setWebhook", {
        url: effectiveWebhookUrl,
        secret_token: effectiveSecret,
        allowed_updates: ["message", "callback_query"],
      });
      if (!wh?.ok) {
        throw new Error(wh?.description || "Falha ao registrar webhook no Telegram.");
      }
    }

    const shouldRegisterCommands = args.registerCommands !== false;
    if (shouldRegisterCommands) {
      const cmdRes = await tgCall(effectiveToken, "setMyCommands", {
        commands: BOT_COMMANDS,
      });
      if (!cmdRes?.ok) {
        throw new Error(cmdRes?.description || "Falha ao registrar comandos no Telegram.");
      }
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        commandsSyncedAt: Date.now(),
      });
    }

    return {
      ok: true,
      botUsername,
      botName,
      webhookUrl: effectiveWebhookUrl,
      webhookRegistered: shouldRegisterWebhook,
      commandsRegistered: shouldRegisterCommands,
    };
  },
});

export const getBotWebhookStatus = action({
  args: {},
  handler: async (
    ctx
  ): Promise<{
    configured: boolean;
    botUsername: string;
    botName: string;
    webhook: {
      url: string;
      pendingUpdateCount: number;
      lastErrorDate: number;
      lastErrorMessage: string;
    } | null;
  }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (!current.token) {
      return { configured: false, botUsername: "", botName: "", webhook: null };
    }

    const [me, info] = await Promise.all([
      tgCall<{ username?: string; first_name?: string }>(current.token, "getMe", {}),
      tgCall<{
        url?: string;
        pending_update_count?: number;
        last_error_date?: number;
        last_error_message?: string;
      }>(current.token, "getWebhookInfo", {}),
    ]);

    return {
      configured: true,
      botUsername: String(me?.result?.username || current.botUsername || ""),
      botName: String(me?.result?.first_name || current.botName || ""),
      webhook: info?.ok
        ? {
            url: String(info.result?.url || ""),
            pendingUpdateCount: Number(info.result?.pending_update_count || 0),
            lastErrorDate: Number(info.result?.last_error_date || 0),
            lastErrorMessage: String(info.result?.last_error_message || ""),
          }
        : null,
    };
  },
});

export const registerCommands = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean; commandsCount: number }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (!current.token) {
      throw new Error("Configure o token do bot primeiro.");
    }

    const res = await tgCall(current.token, "setMyCommands", {
      commands: BOT_COMMANDS,
    });
    if (!res?.ok) {
      throw new Error(res?.description || "Falha ao registrar comandos.");
    }

    await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
      commandsSyncedAt: Date.now(),
    });

    return { ok: true, commandsCount: BOT_COMMANDS.length };
  },
});

export const disconnectBot = action({
  args: {
    deleteWebhook: v.optional(v.boolean()),
    clearCredentials: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    await assertAdmin(ctx);

    const current = await ctx.runQuery(internal.settings.getTelegramBotConfigInternal, {});
    if (args.deleteWebhook !== false && current.token) {
      await tgCall(current.token, "deleteWebhook", { drop_pending_updates: false });
    }

    if (args.clearCredentials) {
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        clearPanelConfig: true,
      });
    } else {
      await ctx.runMutation(internal.settings.setTelegramBotConfigInternal, {
        webhookUrl: "",
      });
    }

    return { ok: true };
  },
});
