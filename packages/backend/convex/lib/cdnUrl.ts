export const DEFAULT_IMAGE_CDN_URL = "https://i.rastreia.promo";

export function getImageCdnBaseUrl(): string {
  const raw = process.env.R2_PUBLIC_URL || DEFAULT_IMAGE_CDN_URL;
  return raw.trim().replace(/\/+$/, "") || DEFAULT_IMAGE_CDN_URL;
}

export function isCdnImageUrl(url: string | undefined | null): boolean {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return false;
  return trimmed.startsWith(`${getImageCdnBaseUrl()}/`);
}

export function isMirrorableExternalImageUrl(url: string | undefined | null): boolean {
  const trimmed = (url ?? "").trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  return !isCdnImageUrl(trimmed);
}
