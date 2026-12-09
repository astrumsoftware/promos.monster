"use node";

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
import { internalAction } from "./_generated/server";
import { extractUrlMetadata, unshortenUrl } from "./lib/unshorten";

async function tgCall(method: string, body: Record<string, unknown>) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) return null;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  return await res.json().catch(() => null);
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

async function sendMainMenu(chatId: string, name: string) {
  await tgCall("sendMessage", {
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

async function sendMyAlerts(ctx: ActionCtx, chatId: string, subscriberId: Id<"subscribers">) {
  const [monitors, categories] = await Promise.all([
    ctx.runQuery(internal.monitors.listSubscriberMonitorsInternal, { subscriberId }),
    ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, { subscriberId }),
  ]);

  if (monitors.length === 0 && categories.length === 0) {
    await tgCall("sendMessage", {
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

  await tgCall("sendMessage", {
    chat_id: chatId,
    parse_mode: "Markdown",
    text: lines.join("\n"),
    reply_markup: { inline_keyboard: buttons },
  });
}

async function sendCoupons(ctx: ActionCtx, chatId: string) {
  const coupons = await ctx.runQuery(api.coupons.listPublic, { limit: 10 });
  if (!coupons.length) {
    await tgCall("sendMessage", {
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
  await tgCall("sendMessage", {
    chat_id: chatId,
    parse_mode: "Markdown",
    text,
    reply_markup: mainMenuKeyboard(),
  });
}

export const handleUpdateInternal = internalAction({
  args: { update: v.any() },
  handler: async (ctx, args): Promise<{ handled: boolean }> => {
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

      await tgCall("answerCallbackQuery", { callback_query_id: cq.id });

      if (data === "menu:home") {
        await sendMainMenu(chatId, name);
        return { handled: true };
      }

      if (data === "menu:categories") {
        const cats = await ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, {
          subscriberId: sub._id,
        });
        const activeIds = new Set<string>(
          cats.map((c: Doc<"categorySubscriptions">) => c.nicheId || "").filter(Boolean)
        );
        await tgCall("sendMessage", {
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
          await tgCall("editMessageReplyMarkup", {
            chat_id: chatId,
            message_id: messageId,
            reply_markup: categoriesKeyboard(activeIds),
          });
        }
        return { handled: true };
      }

      if (data === "menu:mine") {
        await sendMyAlerts(ctx, chatId, sub._id);
        return { handled: true };
      }

      if (data === "menu:coupons") {
        await sendCoupons(ctx, chatId);
        return { handled: true };
      }

      if (data.startsWith("untrack:")) {
        const monitorId = data.slice(8) as Id<"priceMonitors">;
        await ctx.runMutation(internal.monitors.removeMonitorInternal, {
          monitorId,
          subscriberId: sub._id,
        });
        await tgCall("sendMessage", {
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
        await tgCall("sendMessage", {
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
      await sendMainMenu(chatId, name);
      return { handled: true };
    }

    if (text === "/categorias") {
      const cats = await ctx.runQuery(internal.monitors.listSubscriberCategoriesInternal, {
        subscriberId: sub._id,
      });
      const activeIds = new Set<string>(
        cats.map((c: Doc<"categorySubscriptions">) => c.nicheId || "").filter(Boolean)
      );
      await tgCall("sendMessage", {
        chat_id: chatId,
        text: "Toque nas categorias abaixo para ativar/desativar alertas de promoções:",
        reply_markup: categoriesKeyboard(activeIds),
      });
      return { handled: true };
    }

    if (text === "/meus") {
      await sendMyAlerts(ctx, chatId, sub._id);
      return { handled: true };
    }

    if (text === "/cupons") {
      await sendCoupons(ctx, chatId);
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
      await tgCall("sendMessage", {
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

      await tgCall("sendMessage", {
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

    await sendMainMenu(chatId, name);
    return { handled: true };
  },
});
