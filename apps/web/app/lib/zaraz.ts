export type ZarazScope = "page" | "session" | "persist";

export interface ZarazSetOptions {
  scope?: ZarazScope;
}

export interface ZarazApi {
  track: (eventName: string, eventProperties?: Record<string, unknown>) => Promise<void>;
  set: (key: string, value: unknown, options?: ZarazSetOptions) => void;
  ecommerce: (eventName: string, parameters: Record<string, unknown>) => Promise<void>;
  debug?: (debugKey?: string) => void;
}

declare global {
  interface Window {
    zaraz?: ZarazApi;
  }
}

export interface TelegramLandingZarazConfig {
  enabled: boolean;
  pageviewEvent: string;
  ctaEvent: string;
  adConversionEvent?: string;
  conversionValue?: number;
  currency: string;
  campaignTag?: string;
  utmPassthrough: boolean;
  customPropertiesJson?: string;
}

export interface TelegramLandingZarazContext {
  slug: string;
  channelName: string;
  channelKind: "channel" | "group";
  brandName: string;
  zaraz: TelegramLandingZarazConfig;
}

export const ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
  "gclid",
  "wbraid",
  "gbraid",
  "ttclid",
] as const;

export function extractAttributionParams(search: string): Record<string, string> {
  if (!search) return {};
  const params = new URLSearchParams(search);
  const result: Record<string, string> = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = params.get(key)?.trim();
    if (value) {
      result[key] = value.slice(0, 200);
    }
  }
  return result;
}

export function parseCustomProperties(json?: string): Record<string, string | number | boolean> {
  if (!json?.trim()) return {};
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string | number | boolean> = {};
    for (const [k, val] of Object.entries(parsed)) {
      if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
        clean[k] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export async function waitForZaraz(timeoutMs = 1200): Promise<ZarazApi | null> {
  if (typeof window === "undefined") return null;
  if (window.zaraz && typeof window.zaraz.track === "function") {
    return window.zaraz;
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (window.zaraz && typeof window.zaraz.track === "function") {
      return window.zaraz;
    }
  }
  return null;
}

export function zarazSet(key: string, value: unknown, scope: ZarazScope = "page"): void {
  if (typeof window === "undefined" || !window.zaraz || typeof window.zaraz.set !== "function") {
    return;
  }
  try {
    window.zaraz.set(key, value, { scope });
  } catch {
    /* ignore Zaraz set errors */
  }
}

export async function zarazTrack(
  eventName: string,
  properties?: Record<string, unknown>
): Promise<boolean> {
  if (typeof window === "undefined" || !window.zaraz || typeof window.zaraz.track !== "function") {
    return false;
  }
  try {
    await window.zaraz.track(eventName, properties);
    return true;
  } catch {
    return false;
  }
}

function buildBaseProperties(
  context: TelegramLandingZarazContext,
  attribution: Record<string, string>
): Record<string, unknown> {
  const customProps = parseCustomProperties(context.zaraz.customPropertiesJson);
  return {
    lp_slug: context.slug,
    content_name: context.channelName,
    content_category: "telegram",
    channel_kind: context.channelKind,
    brand_name: context.brandName,
    ...(context.zaraz.campaignTag ? { lp_campaign: context.zaraz.campaignTag } : {}),
    ...attribution,
    ...customProps,
  };
}

export async function initTelegramLandingZaraz(
  context: TelegramLandingZarazContext,
  search: string
): Promise<Record<string, string>> {
  const attribution = context.zaraz.utmPassthrough ? extractAttributionParams(search) : {};
  if (!context.zaraz.enabled) return attribution;

  const zaraz = await waitForZaraz();
  if (!zaraz) return attribution;

  zarazSet("lp_slug", context.slug, "page");
  zarazSet("lp_channel_name", context.channelName, "page");
  zarazSet("lp_channel_kind", context.channelKind, "page");
  zarazSet("lp_brand_name", context.brandName, "page");
  if (context.zaraz.campaignTag) {
    zarazSet("lp_campaign", context.zaraz.campaignTag, "page");
  }

  const customProps = parseCustomProperties(context.zaraz.customPropertiesJson);
  for (const [k, v] of Object.entries(customProps)) {
    zarazSet(k, v, "page");
  }

  if (context.zaraz.utmPassthrough) {
    for (const [k, v] of Object.entries(attribution)) {
      zarazSet(k, v, "session");
    }
  }

  const baseProps = buildBaseProperties(context, attribution);
  const pageviewEvent = context.zaraz.pageviewEvent.trim() || "Pageview";

  await Promise.allSettled([
    zarazTrack(pageviewEvent, baseProps),
    zarazTrack("telegram_lp_view", baseProps),
  ]);

  return attribution;
}

export async function trackTelegramJoinClick(
  context: TelegramLandingZarazContext,
  location: "hero" | "feed" | "sticky" | "final",
  inviteUrl: string,
  attribution: Record<string, string>
): Promise<void> {
  if (!context.zaraz.enabled) return;

  const baseProps = buildBaseProperties(context, attribution);
  const valueProps =
    context.zaraz.conversionValue !== undefined
      ? {
          value: context.zaraz.conversionValue,
          currency: context.zaraz.currency || "BRL",
        }
      : { currency: context.zaraz.currency || "BRL" };

  const ctaEvent = context.zaraz.ctaEvent.trim() || "telegram_join_click";
  const dispatches: Promise<boolean>[] = [
    zarazTrack(ctaEvent, {
      ...baseProps,
      ...valueProps,
      cta_location: location,
      destination_url: inviteUrl,
    }),
  ];

  const adConversionEvent = context.zaraz.adConversionEvent?.trim();
  if (adConversionEvent) {
    dispatches.push(
      zarazTrack(adConversionEvent, {
        ...baseProps,
        ...valueProps,
        cta_location: location,
        destination_url: inviteUrl,
      })
    );
  }

  await Promise.race([
    Promise.allSettled(dispatches),
    new Promise((resolve) => setTimeout(resolve, 350)),
  ]);
}
