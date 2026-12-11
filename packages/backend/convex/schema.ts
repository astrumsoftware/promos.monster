import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  userProfiles: defineTable({
    userId: v.string(),
    email: v.string(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    telegramChatId: v.optional(v.string()),
    telegramUsername: v.optional(v.string()),
    notifyBrowser: v.boolean(),
    notifyEmail: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_email", ["email"])
    .index("by_telegramChatId", ["telegramChatId"]),

  brands: defineTable({
    name: v.string(),
    slug: v.string(),
    niches: v.array(v.string()),
    blockedWords: v.array(v.string()),
    minPrice: v.number(),
    maxPrice: v.number(),
    amazonTag: v.string(),
    shopeeId: v.string(),
    mercadolivreTag: v.string(),
    aliexpressId: v.string(),
    awinId: v.string(),
    messageTemplate: v.string(),
    telegramTemplate: v.optional(v.string()),
    handle: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    logoStorageId: v.optional(v.id("_storage")),
    active: v.boolean(),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  settings: defineTable({
    key: v.string(),
    value: v.any(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  sources: defineTable({
    brandId: v.id("brands"),
    name: v.string(),
    type: v.union(
      v.literal("rss"),
      v.literal("manual"),
      v.literal("mirror"),
      v.literal("webhook"),
      v.literal("telegram_public")
    ),
    url: v.string(),
    defaultStore: v.string(),
    niche: v.string(),
    active: v.boolean(),
    intervalMin: v.number(),
    lastCollectedAt: v.optional(v.number()),
    totalCollected: v.number(),
    createdAt: v.number(),
  })
    .index("by_brand", ["brandId"])
    .index("by_active", ["active"]),

  sourceState: defineTable({
    sourceId: v.optional(v.id("sources")),
    key: v.string(),
    blockedUntil: v.optional(v.number()),
    lastPostId: v.optional(v.number()),
    lastFetchAt: v.optional(v.number()),
  })
    .index("by_key", ["key"])
    .index("by_sourceId", ["sourceId"]),

  offers: defineTable({
    brandId: v.id("brands"),
    sourceId: v.optional(v.id("sources")),
    title: v.string(),
    store: v.string(),
    price: v.number(),
    oldPrice: v.optional(v.number()),
    discountPct: v.optional(v.number()),
    coupon: v.string(),
    urlOriginal: v.string(),
    urlAffiliate: v.string(),
    imageUrl: v.string(),
    imageSourceUrl: v.optional(v.string()),
    hashDedup: v.string(),
    niches: v.array(v.string()),
    status: v.union(
      v.literal("new"),
      v.literal("approved"),
      v.literal("sent"),
      v.literal("discarded")
    ),
    autoApproved: v.optional(v.boolean()),
    autoApproveReason: v.optional(v.string()),
    clicks: v.number(),
    originLabel: v.string(),
    originalText: v.string(),
    createdAt: v.number(),
    sentAt: v.optional(v.number()),
  })
    .index("by_hashDedup", ["hashDedup"])
    .index("by_urlOriginal", ["urlOriginal"])
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_brand_status", ["brandId", "status"]),

  priceHistory: defineTable({
    hashDedup: v.string(),
    price: v.number(),
    createdAt: v.number(),
  }).index("by_hashDedup", ["hashDedup", "createdAt"]),

  bufferAccounts: defineTable({
    name: v.string(),
    apiKey: v.string(),
    organizationId: v.string(),
    createdAt: v.number(),
  }),

  channels: defineTable({
    brandId: v.id("brands"),
    provider: v.union(v.literal("telegram"), v.literal("buffer"), v.literal("webhook")),
    network: v.union(
      v.literal("telegram"),
      v.literal("instagram"),
      v.literal("twitter"),
      v.literal("threads"),
      v.literal("bluesky"),
      v.literal("facebook"),
      v.literal("linkedin"),
      v.literal("webhook")
    ),
    name: v.string(),
    destinationId: v.string(),
    endpoint: v.optional(v.string()),
    botToken: v.optional(v.string()),
    bufferAccountId: v.optional(v.id("bufferAccounts")),
    niches: v.array(v.string()),
    stores: v.array(v.string()),
    mode: v.union(v.literal("manual"), v.literal("auto")),
    minDiscount: v.number(),
    minPrice: v.number(),
    maxPrice: v.number(),
    perCycle: v.number(),
    intervalMin: v.number(),
    active: v.boolean(),
    lastSentAt: v.optional(v.number()),
    lastStatus: v.string(),
    createdAt: v.number(),
  })
    .index("by_brand", ["brandId"])
    .index("by_provider_destination", ["provider", "destinationId"]),

  channelQueue: defineTable({
    channelId: v.id("channels"),
    offerId: v.id("offers"),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("discarded")),
    reason: v.string(),
    manual: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_channel_status", ["channelId", "status", "updatedAt"])
    .index("by_channel_offer", ["channelId", "offerId"])
    .index("by_offer", ["offerId"]),

  dispatches: defineTable({
    offerId: v.id("offers"),
    channelId: v.optional(v.id("channels")),
    provider: v.string(),
    destination: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("simulated"),
      v.literal("error"),
      v.literal("blocked")
    ),
    detail: v.string(),
    message: v.string(),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_channel_createdAt", ["channelId", "createdAt"])
    .index("by_offer_channel", ["offerId", "channelId"]),

  coupons: defineTable({
    brandId: v.optional(v.id("brands")),
    code: v.string(),
    store: v.string(),
    description: v.string(),
    minValue: v.number(),
    status: v.union(v.literal("active"), v.literal("ending"), v.literal("expired")),
    expiredReports: v.number(),
    validity: v.string(),
    createdAt: v.number(),
  })
    .index("by_code_store", ["code", "store"])
    .index("by_status", ["status", "createdAt"]),

  subscribers: defineTable({
    kind: v.union(v.literal("web"), v.literal("telegram")),
    userId: v.optional(v.string()),
    telegramChatId: v.optional(v.string()),
    name: v.string(),
    email: v.optional(v.string()),
    telegramUsername: v.optional(v.string()),
    tags: v.array(v.string()),
    notes: v.string(),
    notifyBrowser: v.boolean(),
    notifyEmail: v.boolean(),
    notifyTelegram: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_telegramChatId", ["telegramChatId"]),

  priceMonitors: defineTable({
    subscriberId: v.optional(v.id("subscribers")),
    brandId: v.optional(v.id("brands")),
    title: v.string(),
    url: v.string(),
    store: v.string(),
    imageUrl: v.string(),
    imageSourceUrl: v.optional(v.string()),
    hashDedup: v.string(),
    currentPrice: v.number(),
    targetPrice: v.number(),
    lowestPrice: v.number(),
    notifyOnDrop: v.boolean(),
    active: v.boolean(),
    status: v.union(v.literal("monitoring"), v.literal("target_hit"), v.literal("error")),
    lastCheckedAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_subscriber", ["subscriberId"])
    .index("by_active_status", ["active", "status"])
    .index("by_hashDedup", ["hashDedup"]),

  categorySubscriptions: defineTable({
    subscriberId: v.id("subscribers"),
    nicheId: v.optional(v.string()),
    keyword: v.optional(v.string()),
    maxPrice: v.number(),
    minDiscount: v.number(),
    active: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_subscriber", ["subscriberId"])
    .index("by_niche_active", ["nicheId", "active"]),

  alertDeliveries: defineTable({
    subscriberId: v.id("subscribers"),
    offerId: v.optional(v.id("offers")),
    monitorId: v.optional(v.id("priceMonitors")),
    channel: v.union(
      v.literal("telegram"),
      v.literal("web_pending"),
      v.literal("email_pending")
    ),
    status: v.union(v.literal("sent"), v.literal("pending"), v.literal("error")),
    detail: v.string(),
    createdAt: v.number(),
  })
    .index("by_subscriber_offer", ["subscriberId", "offerId"])
    .index("by_subscriber_monitor", ["subscriberId", "monitorId"]),

  channelTracking: defineTable({
    channelId: v.id("channels"),
    amazonTag: v.string(),
    mlWord: v.string(),
    mlTool: v.string(),
    subId: v.string(),
    updatedAt: v.number(),
  }).index("by_channel", ["channelId"]),

  shortLinks: defineTable({
    code: v.string(),
    offerId: v.id("offers"),
    channelKey: v.string(),
    url: v.string(),
    createdAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_offer_channel", ["offerId", "channelKey"]),

  clicks: defineTable({
    code: v.string(),
    visitorHash: v.string(),
    device: v.string(),
    isUnique: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_code_visitor", ["code", "visitorHash", "createdAt"]),

  sales: defineTable({
    externalId: v.string(),
    store: v.string(),
    subId: v.string(),
    product: v.string(),
    amount: v.number(),
    commission: v.number(),
    status: v.string(),
    purchasedAt: v.number(),
    syncedAt: v.number(),
  })
    .index("by_externalId", ["externalId"])
    .index("by_purchasedAt", ["purchasedAt"]),

  automationLogs: defineTable({
    offersCollected: v.number(),
    monitorsChecked: v.number(),
    alertsTriggered: v.number(),
    dispatchesSent: v.number(),
    detail: v.string(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  apiTokens: defineTable({
    name: v.string(),
    tokenHash: v.string(),
    prefix: v.string(),
    scopes: v.optional(v.string()),
    active: v.optional(v.boolean()),
    lastUsedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_tokenHash", ["tokenHash"]),

  crmLeads: defineTable({
    name: v.string(),
    phone: v.string(),
    telegramChatId: v.optional(v.string()),
    tags: v.array(v.string()),
    desiredProduct: v.string(),
    maxPrice: v.number(),
    status: v.union(v.literal("active"), v.literal("notified"), v.literal("converted")),
    notes: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_phone", ["phone"]),

  telegramLandingPages: defineTable({
    channelId: v.id("channels"),
    brandId: v.id("brands"),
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
    highlights: v.array(
      v.object({
        title: v.string(),
        description: v.string(),
      })
    ),
    faqItems: v.array(
      v.object({
        question: v.string(),
        answer: v.string(),
      })
    ),
    showLiveOffers: v.boolean(),
    showActiveCoupons: v.boolean(),
    accentColor: v.optional(v.string()),
    zaraz: v.object({
      enabled: v.boolean(),
      pageviewEvent: v.string(),
      ctaEvent: v.string(),
      adConversionEvent: v.optional(v.string()),
      conversionValue: v.optional(v.number()),
      currency: v.string(),
      campaignTag: v.optional(v.string()),
      utmPassthrough: v.boolean(),
      customPropertiesJson: v.optional(v.string()),
    }),
    ctaClicks: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_channel", ["channelId"])
    .index("by_published", ["published", "updatedAt"]),
});
