import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin } from "./users";

const highlightValidator = v.object({
  title: v.string(),
  description: v.string(),
});

const faqItemValidator = v.object({
  question: v.string(),
  answer: v.string(),
});

const zarazConfigValidator = v.object({
  enabled: v.boolean(),
  pageviewEvent: v.string(),
  ctaEvent: v.string(),
  adConversionEvent: v.optional(v.string()),
  conversionValue: v.optional(v.number()),
  currency: v.string(),
  campaignTag: v.optional(v.string()),
  utmPassthrough: v.boolean(),
  customPropertiesJson: v.optional(v.string()),
});

function slugify(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function validateSlug(raw: string): string {
  const slug = slugify(raw);
  if (slug.length < 2) {
    throw new Error("O slug da página deve ter pelo menos 2 caracteres válidos (letras, números ou hífen).");
  }
  return slug;
}

function validateInviteUrl(raw: string): string {
  const url = raw.trim();
  if (!/^(https?:\/\/(t\.me|telegram\.me)\/\S+|tg:\/\/\S+)/i.test(url)) {
    throw new Error("Informe um link de convite válido do Telegram (ex.: https://t.me/... ou tg://...).");
  }
  return url;
}

function sanitizeAccentColor(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    throw new Error("Cor de destaque inválida. Use um hexadecimal como #b45309.");
  }
  return trimmed;
}

function sanitizeHighlights(items: Array<{ title: string; description: string }>) {
  return items
    .map((item) => ({
      title: item.title.trim().slice(0, 100),
      description: item.description.trim().slice(0, 260),
    }))
    .filter((item) => item.title.length > 0 || item.description.length > 0)
    .slice(0, 6);
}

function sanitizeFaqItems(items: Array<{ question: string; answer: string }>) {
  return items
    .map((item) => ({
      question: item.question.trim().slice(0, 180),
      answer: item.answer.trim().slice(0, 500),
    }))
    .filter((item) => item.question.length > 0 && item.answer.length > 0)
    .slice(0, 8);
}

function sanitizeZaraz(zaraz: {
  enabled: boolean;
  pageviewEvent: string;
  ctaEvent: string;
  adConversionEvent?: string;
  conversionValue?: number;
  currency: string;
  campaignTag?: string;
  utmPassthrough: boolean;
  customPropertiesJson?: string;
}) {
  const customJson = zaraz.customPropertiesJson?.trim();
  if (customJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(customJson);
    } catch {
      throw new Error("Propriedades customizadas do Zaraz devem ser um JSON válido.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Propriedades customizadas do Zaraz devem ser um objeto JSON chave-valor.");
    }
  }

  const conversionValue =
    zaraz.conversionValue !== undefined && Number.isFinite(zaraz.conversionValue) && zaraz.conversionValue >= 0
      ? Math.round(zaraz.conversionValue * 100) / 100
      : undefined;

  return {
    enabled: Boolean(zaraz.enabled),
    pageviewEvent: (zaraz.pageviewEvent.trim() || "Pageview").slice(0, 80),
    ctaEvent: (zaraz.ctaEvent.trim() || "telegram_join_click").slice(0, 80),
    adConversionEvent: zaraz.adConversionEvent?.trim().slice(0, 80) || undefined,
    conversionValue,
    currency: (zaraz.currency.trim().toUpperCase() || "BRL").slice(0, 10),
    campaignTag: zaraz.campaignTag?.trim().slice(0, 100) || undefined,
    utmPassthrough: Boolean(zaraz.utmPassthrough),
    customPropertiesJson: customJson || undefined,
  };
}

async function assertUniqueSlug(
  ctx: QueryCtx | MutationCtx,
  slug: string,
  excludeId?: Id<"telegramLandingPages">
) {
  const existing = await ctx.db
    .query("telegramLandingPages")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .first();
  if (existing && existing._id !== excludeId) {
    throw new Error(`Já existe uma landing page usando o slug "/tg/${slug}".`);
  }
}

async function nextCopySlug(ctx: MutationCtx, baseSlug: string): Promise<string> {
  const cleanBase = slugify(baseSlug).replace(/-copia(-\d+)?$/, "") || "pagina";
  const firstCandidate = `${cleanBase}-copia`.slice(0, 80);
  const firstHit = await ctx.db
    .query("telegramLandingPages")
    .withIndex("by_slug", (q) => q.eq("slug", firstCandidate))
    .first();
  if (!firstHit) return firstCandidate;

  for (let i = 2; i < 100; i++) {
    const suffix = `-copia-${i}`;
    const candidate = `${cleanBase.slice(0, 80 - suffix.length)}${suffix}`;
    const hit = await ctx.db
      .query("telegramLandingPages")
      .withIndex("by_slug", (q) => q.eq("slug", candidate))
      .first();
    if (!hit) return candidate;
  }
  return `${cleanBase.slice(0, 68)}-${Date.now().toString(36)}`;
}

async function resolveTelegramChannel(ctx: MutationCtx, channelId: Id<"channels">) {
  const channel = await ctx.db.get(channelId);
  if (!channel) {
    throw new Error("Canal ou grupo do Telegram não encontrado.");
  }
  if (channel.provider !== "telegram") {
    throw new Error("Selecione um canal ou grupo do Telegram válido.");
  }
  return channel;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const pages = await ctx.db.query("telegramLandingPages").collect();
    pages.sort((a, b) => b.updatedAt - a.updatedAt);

    return await Promise.all(
      pages.map(async (page) => {
        const [channel, brand] = await Promise.all([
          ctx.db.get(page.channelId),
          ctx.db.get(page.brandId),
        ]);
        const brandLogoUrl =
          brand?.logoStorageId
            ? ((await ctx.storage.getUrl(brand.logoStorageId)) ?? brand.logoUrl ?? "")
            : (brand?.logoUrl ?? "");

        return {
          ...page,
          channelName: channel?.name ?? "Canal removido",
          channelDestinationId: channel?.destinationId ?? "",
          channelActive: Boolean(channel?.active),
          brandName: brand?.name ?? "Rastreia Promo",
          brandHandle: brand?.handle ?? "",
          brandLogoUrl,
        };
      })
    );
  },
});

export const create = mutation({
  args: {
    channelId: v.id("channels"),
    slug: v.string(),
    internalName: v.string(),
    channelKind: v.union(v.literal("channel"), v.literal("group")),
    inviteUrl: v.string(),
    published: v.boolean(),
    eyebrow: v.string(),
    headline: v.string(),
    subheadline: v.string(),
    ctaLabel: v.string(),
    ctaSubnote: v.string(),
    memberCountLabel: v.optional(v.string()),
    highlights: v.array(highlightValidator),
    faqItems: v.array(faqItemValidator),
    showLiveOffers: v.boolean(),
    showActiveCoupons: v.boolean(),
    accentColor: v.optional(v.string()),
    zaraz: zarazConfigValidator,
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const channel = await resolveTelegramChannel(ctx, args.channelId);
    const slug = validateSlug(args.slug);
    await assertUniqueSlug(ctx, slug);

    const inviteUrl = validateInviteUrl(args.inviteUrl);
    const internalName = args.internalName.trim().slice(0, 120);
    const headline = args.headline.trim().slice(0, 180);
    const subheadline = args.subheadline.trim().slice(0, 420);
    const ctaLabel = args.ctaLabel.trim().slice(0, 80);

    if (!internalName) throw new Error("Informe o nome interno da página.");
    if (!headline) throw new Error("Informe o título principal (headline) da página.");
    if (!ctaLabel) throw new Error("Informe o texto do botão principal (CTA).");

    const now = Date.now();
    const id = await ctx.db.insert("telegramLandingPages", {
      channelId: channel._id,
      brandId: channel.brandId,
      slug,
      internalName,
      channelKind: args.channelKind,
      inviteUrl,
      published: args.published,
      eyebrow: args.eyebrow.trim().slice(0, 100),
      headline,
      subheadline,
      ctaLabel,
      ctaSubnote: args.ctaSubnote.trim().slice(0, 160),
      memberCountLabel: args.memberCountLabel?.trim().slice(0, 60) || undefined,
      highlights: sanitizeHighlights(args.highlights),
      faqItems: sanitizeFaqItems(args.faqItems),
      showLiveOffers: args.showLiveOffers,
      showActiveCoupons: args.showActiveCoupons,
      accentColor: sanitizeAccentColor(args.accentColor),
      zaraz: sanitizeZaraz(args.zaraz),
      ctaClicks: 0,
      createdAt: now,
      updatedAt: now,
    });

    return { id, slug };
  },
});

export const update = mutation({
  args: {
    id: v.id("telegramLandingPages"),
    channelId: v.optional(v.id("channels")),
    slug: v.optional(v.string()),
    internalName: v.optional(v.string()),
    channelKind: v.optional(v.union(v.literal("channel"), v.literal("group"))),
    inviteUrl: v.optional(v.string()),
    published: v.optional(v.boolean()),
    eyebrow: v.optional(v.string()),
    headline: v.optional(v.string()),
    subheadline: v.optional(v.string()),
    ctaLabel: v.optional(v.string()),
    ctaSubnote: v.optional(v.string()),
    memberCountLabel: v.optional(v.string()),
    highlights: v.optional(v.array(highlightValidator)),
    faqItems: v.optional(v.array(faqItemValidator)),
    showLiveOffers: v.optional(v.boolean()),
    showActiveCoupons: v.optional(v.boolean()),
    accentColor: v.optional(v.string()),
    zaraz: v.optional(zarazConfigValidator),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("Landing page não encontrada.");
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };

    if (args.channelId !== undefined) {
      const channel = await resolveTelegramChannel(ctx, args.channelId);
      patch.channelId = channel._id;
      patch.brandId = channel.brandId;
    }

    if (args.slug !== undefined) {
      const slug = validateSlug(args.slug);
      await assertUniqueSlug(ctx, slug, args.id);
      patch.slug = slug;
    }

    if (args.internalName !== undefined) {
      const internalName = args.internalName.trim().slice(0, 120);
      if (!internalName) throw new Error("Informe o nome interno da página.");
      patch.internalName = internalName;
    }

    if (args.channelKind !== undefined) patch.channelKind = args.channelKind;
    if (args.inviteUrl !== undefined) patch.inviteUrl = validateInviteUrl(args.inviteUrl);
    if (args.published !== undefined) patch.published = args.published;
    if (args.eyebrow !== undefined) patch.eyebrow = args.eyebrow.trim().slice(0, 100);

    if (args.headline !== undefined) {
      const headline = args.headline.trim().slice(0, 180);
      if (!headline) throw new Error("Informe o título principal (headline) da página.");
      patch.headline = headline;
    }

    if (args.subheadline !== undefined) patch.subheadline = args.subheadline.trim().slice(0, 420);

    if (args.ctaLabel !== undefined) {
      const ctaLabel = args.ctaLabel.trim().slice(0, 80);
      if (!ctaLabel) throw new Error("Informe o texto do botão principal (CTA).");
      patch.ctaLabel = ctaLabel;
    }

    if (args.ctaSubnote !== undefined) patch.ctaSubnote = args.ctaSubnote.trim().slice(0, 160);
    if (args.memberCountLabel !== undefined) {
      patch.memberCountLabel = args.memberCountLabel.trim().slice(0, 60) || undefined;
    }
    if (args.highlights !== undefined) patch.highlights = sanitizeHighlights(args.highlights);
    if (args.faqItems !== undefined) patch.faqItems = sanitizeFaqItems(args.faqItems);
    if (args.showLiveOffers !== undefined) patch.showLiveOffers = args.showLiveOffers;
    if (args.showActiveCoupons !== undefined) patch.showActiveCoupons = args.showActiveCoupons;
    if (args.accentColor !== undefined) patch.accentColor = sanitizeAccentColor(args.accentColor);
    if (args.zaraz !== undefined) patch.zaraz = sanitizeZaraz(args.zaraz);

    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const duplicate = mutation({
  args: { id: v.id("telegramLandingPages") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("Landing page não encontrada para duplicar.");
    }

    const slug = await nextCopySlug(ctx, existing.slug);
    const now = Date.now();
    const id = await ctx.db.insert("telegramLandingPages", {
      channelId: existing.channelId,
      brandId: existing.brandId,
      slug,
      internalName: `${existing.internalName} (Cópia)`.slice(0, 120),
      channelKind: existing.channelKind,
      inviteUrl: existing.inviteUrl,
      published: false,
      eyebrow: existing.eyebrow,
      headline: existing.headline,
      subheadline: existing.subheadline,
      ctaLabel: existing.ctaLabel,
      ctaSubnote: existing.ctaSubnote,
      memberCountLabel: existing.memberCountLabel,
      highlights: existing.highlights,
      faqItems: existing.faqItems,
      showLiveOffers: existing.showLiveOffers,
      showActiveCoupons: existing.showActiveCoupons,
      accentColor: existing.accentColor,
      zaraz: existing.zaraz,
      ctaClicks: 0,
      createdAt: now,
      updatedAt: now,
    });

    return { id, slug };
  },
});

export const remove = mutation({
  args: { id: v.id("telegramLandingPages") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) return { ok: true };
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const listPublishedSlugs = query({
  args: {},
  handler: async (ctx) => {
    const pages = await ctx.db
      .query("telegramLandingPages")
      .withIndex("by_published", (q) => q.eq("published", true))
      .order("desc")
      .take(200);
    return pages.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt }));
  },
});

export const getPublicBySlug = query({
  args: {
    slug: v.string(),
    preview: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const normalizedSlug = slugify(args.slug);
    if (!normalizedSlug) return null;

    const page = await ctx.db
      .query("telegramLandingPages")
      .withIndex("by_slug", (q) => q.eq("slug", normalizedSlug))
      .first();

    if (!page) return null;

    if (!page.published) {
      if (!args.preview) return null;
      try {
        await requireAdmin(ctx);
      } catch {
        return null;
      }
    }

    const [channel, brand] = await Promise.all([
      ctx.db.get(page.channelId),
      ctx.db.get(page.brandId),
    ]);

    const brandLogoUrl =
      brand?.logoStorageId
        ? ((await ctx.storage.getUrl(brand.logoStorageId)) ?? brand.logoUrl ?? "")
        : (brand?.logoUrl ?? "");

    const channelPublicHandle =
      channel?.destinationId && channel.destinationId.trim().startsWith("@")
        ? channel.destinationId.trim()
        : undefined;

    type PublicOffer = {
      _id: Id<"offers">;
      title: string;
      store: string;
      price: number;
      oldPrice?: number;
      discountPct?: number;
      coupon: string;
      imageUrl: string;
      sentAt?: number;
      createdAt: number;
    };

    const liveOffers: PublicOffer[] = [];
    const seenOfferIds = new Set<string>();

    if (page.showLiveOffers) {
      const dispatches = await ctx.db
        .query("dispatches")
        .withIndex("by_channel_createdAt", (q) => q.eq("channelId", page.channelId))
        .order("desc")
        .take(20);

      for (const d of dispatches) {
        if (d.status !== "sent" && d.status !== "simulated") continue;
        if (seenOfferIds.has(d.offerId)) continue;
        const offer = await ctx.db.get(d.offerId);
        if (!offer || offer.status === "discarded") continue;
        seenOfferIds.add(offer._id);
        liveOffers.push({
          _id: offer._id,
          title: offer.title,
          store: offer.store,
          price: offer.price,
          oldPrice: offer.oldPrice,
          discountPct: offer.discountPct,
          coupon: offer.coupon,
          imageUrl: offer.imageUrl,
          sentAt: d.createdAt,
          createdAt: offer.createdAt,
        });
        if (liveOffers.length >= 6) break;
      }

      if (liveOffers.length < 3) {
        const brandOffers = await ctx.db
          .query("offers")
          .withIndex("by_brand_status", (q) => q.eq("brandId", page.brandId).eq("status", "sent"))
          .order("desc")
          .take(12);

        for (const offer of brandOffers) {
          if (seenOfferIds.has(offer._id)) continue;
          seenOfferIds.add(offer._id);
          liveOffers.push({
            _id: offer._id,
            title: offer.title,
            store: offer.store,
            price: offer.price,
            oldPrice: offer.oldPrice,
            discountPct: offer.discountPct,
            coupon: offer.coupon,
            imageUrl: offer.imageUrl,
            sentAt: offer.sentAt,
            createdAt: offer.createdAt,
          });
          if (liveOffers.length >= 6) break;
        }
      }
    }

    const coupons = page.showActiveCoupons
      ? (
          await ctx.db
            .query("coupons")
            .withIndex("by_status", (q) => q.eq("status", "active"))
            .order("desc")
            .take(18)
        )
          .filter((c) => !c.brandId || c.brandId === page.brandId)
          .slice(0, 6)
      : [];

    return {
      _id: page._id,
      slug: page.slug,
      channelKind: page.channelKind,
      inviteUrl: page.inviteUrl,
      published: page.published,
      eyebrow: page.eyebrow,
      headline: page.headline,
      subheadline: page.subheadline,
      ctaLabel: page.ctaLabel,
      ctaSubnote: page.ctaSubnote,
      memberCountLabel: page.memberCountLabel,
      highlights: page.highlights,
      faqItems: page.faqItems,
      showLiveOffers: page.showLiveOffers,
      showActiveCoupons: page.showActiveCoupons,
      accentColor: page.accentColor,
      zaraz: page.zaraz,
      updatedAt: page.updatedAt,
      channelName: channel?.name ?? page.internalName,
      channelPublicHandle,
      brandName: brand?.name ?? "Rastreia Promo",
      brandHandle: brand?.handle ?? "@rastreiapromo",
      brandLogoUrl,
      liveOffers,
      coupons,
    };
  },
});

export const recordCtaClick = mutation({
  args: { id: v.id("telegramLandingPages") },
  handler: async (ctx, args) => {
    const page = await ctx.db.get(args.id);
    if (!page || !page.published) return { ok: false };
    await ctx.db.patch(args.id, { ctaClicks: page.ctaClicks + 1 });
    return { ok: true };
  },
});
