import { NICHES_BY_ID, isOfficialStore } from "@rastreia.promo/core";

export type SelectionLevel = "all" | "good" | "hot" | "custom";

export const LEVEL_MIN_SCORE: Record<Exclude<SelectionLevel, "custom">, number> = {
  all: 0,
  good: 60,
  hot: 80,
};

export interface SocialRules {
  level: SelectionLevel;
  minScore: number;
  niches: string[];
  stores: string[];
  minDiscount: number;
  minPrice: number;
  maxPrice: number;
  dailyLimit: number;
  intervalMinutes: number;
  scheduleStart: string;
  scheduleEnd: string;
  noRepeatDays: number;
  autoSend: boolean;
}

export const DEFAULT_SOCIAL_RULES: SocialRules = {
  level: "good",
  minScore: 60,
  niches: [],
  stores: [],
  minDiscount: 0,
  minPrice: 0,
  maxPrice: 0,
  dailyLimit: 8,
  intervalMinutes: 30,
  scheduleStart: "09:00",
  scheduleEnd: "22:00",
  noRepeatDays: 7,
  autoSend: false,
};

export interface TelegramRules {
  autoSend: boolean;
  autoApprove: boolean;
  requireAffiliateTag: boolean;
  minDiscountPct: number;
  niches: string[];
  stores: string[];
  minPrice: number;
  maxPrice: number;
  dailyLimit: number;
  intervalMinutes: number;
  intervalSeconds: number;
  scheduleStart: string;
  scheduleEnd: string;
  noRepeatDays: number;
}

export const DEFAULT_TELEGRAM_RULES: TelegramRules = {
  autoSend: false,
  autoApprove: false,
  requireAffiliateTag: true,
  minDiscountPct: 0,
  niches: [],
  stores: [],
  minPrice: 0,
  maxPrice: 0,
  dailyLimit: 80,
  intervalMinutes: 5,
  intervalSeconds: 45,
  scheduleStart: "08:00",
  scheduleEnd: "23:00",
  noRepeatDays: 1,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
}

function parseNiches(raw: unknown): string[] {
  return Array.isArray(raw)
    ? Array.from(new Set(raw.map(String).filter((n) => NICHES_BY_ID.has(n))))
    : [];
}

function parseStores(raw: unknown): string[] {
  return Array.isArray(raw)
    ? Array.from(new Set(raw.map(String).filter((l) => isOfficialStore(l))))
    : [];
}

export function validateSocialRules(raw: unknown): { rules: SocialRules } | { error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof SocialRules, unknown>>;
  const level: SelectionLevel = ["all", "good", "hot", "custom"].includes(String(b.level))
    ? (b.level as SelectionLevel)
    : "good";
  const scheduleStart =
    typeof b.scheduleStart === "string" ? b.scheduleStart : DEFAULT_SOCIAL_RULES.scheduleStart;
  const scheduleEnd =
    typeof b.scheduleEnd === "string" ? b.scheduleEnd : DEFAULT_SOCIAL_RULES.scheduleEnd;
  if (!TIME_RE.test(scheduleStart) || !TIME_RE.test(scheduleEnd)) {
    return { error: "Horário inválido. Use o formato 09:00." };
  }
  const minPrice = clampInt(b.minPrice, 0, 0, 1_000_000);
  const maxPrice = clampInt(b.maxPrice, 0, 0, 1_000_000);
  if (maxPrice > 0 && maxPrice < minPrice) {
    return { error: "O preço máximo está abaixo do mínimo." };
  }
  return {
    rules: {
      level,
      minScore: level === "custom" ? clampInt(b.minScore, 60, 0, 100) : LEVEL_MIN_SCORE[level],
      niches: parseNiches(b.niches),
      stores: parseStores(b.stores),
      minDiscount: clampInt(b.minDiscount, 0, 0, 95),
      minPrice,
      maxPrice,
      dailyLimit: clampInt(b.dailyLimit, DEFAULT_SOCIAL_RULES.dailyLimit, 0, 100),
      intervalMinutes: clampInt(b.intervalMinutes, DEFAULT_SOCIAL_RULES.intervalMinutes, 1, 1440),
      scheduleStart,
      scheduleEnd,
      noRepeatDays: clampInt(b.noRepeatDays, DEFAULT_SOCIAL_RULES.noRepeatDays, 0, 60),
      autoSend: b.autoSend === true,
    },
  };
}

export function validateTelegramRules(raw: unknown): { rules: TelegramRules } | { error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof TelegramRules, unknown>
  >;
  const scheduleStart =
    typeof b.scheduleStart === "string" ? b.scheduleStart : DEFAULT_TELEGRAM_RULES.scheduleStart;
  const scheduleEnd =
    typeof b.scheduleEnd === "string" ? b.scheduleEnd : DEFAULT_TELEGRAM_RULES.scheduleEnd;
  if (!TIME_RE.test(scheduleStart) || !TIME_RE.test(scheduleEnd)) {
    return { error: "Horário inválido. Use o formato 08:00." };
  }
  const minPrice = clampInt(b.minPrice, 0, 0, 1_000_000);
  const maxPrice = clampInt(b.maxPrice, 0, 0, 1_000_000);
  if (maxPrice > 0 && maxPrice < minPrice) {
    return { error: "O preço máximo está abaixo do mínimo." };
  }
  return {
    rules: {
      autoSend: b.autoSend === true,
      autoApprove: b.autoApprove === true,
      requireAffiliateTag:
        b.requireAffiliateTag === undefined
          ? DEFAULT_TELEGRAM_RULES.requireAffiliateTag
          : Boolean(b.requireAffiliateTag),
      minDiscountPct: clampInt(b.minDiscountPct, DEFAULT_TELEGRAM_RULES.minDiscountPct, 0, 95),
      niches: parseNiches(b.niches),
      stores: parseStores(b.stores),
      minPrice,
      maxPrice,
      dailyLimit: clampInt(b.dailyLimit, DEFAULT_TELEGRAM_RULES.dailyLimit, 0, 10_000),
      intervalMinutes: clampInt(b.intervalMinutes, DEFAULT_TELEGRAM_RULES.intervalMinutes, 1, 1440),
      intervalSeconds: clampInt(b.intervalSeconds, DEFAULT_TELEGRAM_RULES.intervalSeconds, 0, 86_400),
      scheduleStart,
      scheduleEnd,
      noRepeatDays: clampInt(b.noRepeatDays, DEFAULT_TELEGRAM_RULES.noRepeatDays, 0, 60),
    },
  };
}
