import { NICHES_BY_ID, isOfficialStore } from "@promos.monster/core";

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
  scheduleStart: string;
  scheduleEnd: string;
  noRepeatDays: number;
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
  scheduleStart: "09:00",
  scheduleEnd: "22:00",
  noRepeatDays: 7,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateSocialRules(raw: unknown): { rules: SocialRules } | { error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof SocialRules, unknown>>;
  const num = (v: unknown, def: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
  };
  const level: SelectionLevel = ["all", "good", "hot", "custom"].includes(String(b.level))
    ? (b.level as SelectionLevel)
    : "good";
  const scheduleStart = typeof b.scheduleStart === "string" ? b.scheduleStart : DEFAULT_SOCIAL_RULES.scheduleStart;
  const scheduleEnd = typeof b.scheduleEnd === "string" ? b.scheduleEnd : DEFAULT_SOCIAL_RULES.scheduleEnd;
  if (!TIME_RE.test(scheduleStart) || !TIME_RE.test(scheduleEnd)) {
    return { error: "Horário inválido. Use o formato 09:00." };
  }
  const minPrice = num(b.minPrice, 0, 0, 1_000_000);
  const maxPrice = num(b.maxPrice, 0, 0, 1_000_000);
  if (maxPrice > 0 && maxPrice < minPrice) {
    return { error: "O preço máximo está abaixo do mínimo." };
  }
  return {
    rules: {
      level,
      minScore: level === "custom" ? num(b.minScore, 60, 0, 100) : LEVEL_MIN_SCORE[level],
      niches: Array.isArray(b.niches)
        ? Array.from(new Set(b.niches.map(String).filter((n) => NICHES_BY_ID.has(n))))
        : [],
      stores: Array.isArray(b.stores)
        ? Array.from(new Set(b.stores.map(String).filter((l) => isOfficialStore(l))))
        : [],
      minDiscount: num(b.minDiscount, 0, 0, 95),
      minPrice,
      maxPrice,
      dailyLimit: num(b.dailyLimit, DEFAULT_SOCIAL_RULES.dailyLimit, 0, 100),
      scheduleStart,
      scheduleEnd,
      noRepeatDays: num(b.noRepeatDays, DEFAULT_SOCIAL_RULES.noRepeatDays, 0, 60),
    },
  };
}
