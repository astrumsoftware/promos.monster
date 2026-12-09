"use node";

import crypto from "node:crypto";
import type { DetectedStore } from "@promos.monster/core";

const SHOPEE_ENDPOINT = "https://open-api.affiliate.shopee.com.br/graphql";
const shortLinkCache = new Map<string, string>();

export interface ShopeeCredentials {
  appId: string;
  secret: string;
}

function cleanSub(v: string): string {
  return v.replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
}

export async function queryShopeeGraphQL<T>(
  query: string,
  cred: ShopeeCredentials | null,
  timeoutMs = 15_000
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  if (!cred?.appId || !cred.secret) {
    return { ok: false, error: "AppID e Secret da Shopee não configurados." };
  }
  const payload = JSON.stringify({ query });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHash("sha256")
    .update(`${cred.appId}${timestamp}${payload}${cred.secret}`)
    .digest("hex");

  try {
    const res = await fetch(SHOPEE_ENDPOINT, {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        Authorization: `SHA256 Credential=${cred.appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body: payload,
    });
    const d = (await res.json().catch(() => ({}))) as {
      data?: T;
      errors?: Array<{ message?: string }>;
    };
    if (d.errors?.length) return { ok: false, error: d.errors[0]?.message || "Erro na Shopee." };
    if (!res.ok || !d.data) return { ok: false, error: `Shopee respondeu ${res.status}.` };
    return { ok: true, data: d.data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Falha ao falar com a Shopee." };
  }
}

export async function generateShopeeShortLink(
  originUrl: string,
  cred: ShopeeCredentials | null,
  subIds: string[] = ["promosmonster"]
): Promise<{ ok: true; link: string } | { ok: false; error: string }> {
  if (!cred?.appId || !cred.secret) {
    return { ok: false, error: "AppID e Secret da Shopee não configurados." };
  }
  const subs = subIds.map(cleanSub).filter(Boolean).slice(0, 5);
  const cacheKey = `${subs.join(",")}|${originUrl}`;
  const cached = shortLinkCache.get(cacheKey);
  if (cached) return { ok: true, link: cached };

  const query = `mutation{generateShortLink(input:{originUrl:${JSON.stringify(originUrl)},subIds:${JSON.stringify(subs)}}){shortLink}}`;
  const r = await queryShopeeGraphQL<{ generateShortLink?: { shortLink?: string } }>(query, cred, 6000);
  if (!r.ok) return r;
  const link = r.data.generateShortLink?.shortLink;
  if (!link) return { ok: false, error: "Shopee não retornou link curto." };

  if (shortLinkCache.size > 2000) shortLinkCache.clear();
  shortLinkCache.set(cacheKey, link);
  return { ok: true, link };
}

export async function finalizeAffiliateLink<
  T extends { urlAffiliate: string; store: DetectedStore; converted: boolean },
>(conv: T, productUrl: string, cred: ShopeeCredentials | null): Promise<T> {
  if (conv.store !== "shopee" || !cred?.appId || !cred.secret) return conv;
  let clean = productUrl;
  try {
    const u = new URL(productUrl);
    for (const p of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_content",
      "utm_term",
      "af_siteid",
      "sp_atk",
      "xptdk",
    ]) {
      u.searchParams.delete(p);
    }
    clean = u.toString();
  } catch {
    /* keep original */
  }
  const r = await generateShopeeShortLink(clean, cred);
  return r.ok ? { ...conv, urlAffiliate: r.link, converted: true } : conv;
}
