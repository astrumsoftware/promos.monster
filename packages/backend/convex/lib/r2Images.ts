"use node";

import { createHash } from "node:crypto";
import { R2 } from "@convex-dev/r2";
import sharp from "sharp";
import { components } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import { getImageCdnBaseUrl, isMirrorableExternalImageUrl } from "./cdnUrl";
import { safeFetch } from "./safeFetch";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (compatible; RastreiaPromoBot/1.0; +https://rastreia.promo)";

interface R2Config {
  bucket: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function getR2Config(): R2Config | null {
  const bucket = (process.env.R2_BUCKET ?? "").trim();
  const endpoint = (process.env.R2_ENDPOINT ?? "").trim().replace(/\/+$/, "");
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? "").trim();
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { bucket, endpoint, accessKeyId, secretAccessKey };
}

export async function mirrorExternalImageToR2(
  ctx: ActionCtx,
  sourceUrl: string
): Promise<{
  cdnUrl: string;
  key: string;
  bytes: number;
  deduplicated: boolean;
} | null> {
  const trimmed = sourceUrl.trim();
  if (!isMirrorableExternalImageUrl(trimmed)) return null;

  const config = getR2Config();
  if (!config) return null;

  const r2 = new R2(components.r2, config);

  try {
    const res = await safeFetch(trimmed, {
      signal: AbortSignal.timeout(15_000),
      headers: {
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        "User-Agent": USER_AGENT,
      },
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!/^image\//.test(contentType) || contentType.includes("image/svg+xml")) {
      await res.body?.cancel().catch(() => {});
      return null;
    }

    const contentLengthHeader = res.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_IMAGE_BYTES) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    const jpeg = await sharp(buf)
      .rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();

    const hash = createHash("sha256").update(jpeg).digest("hex");
    const key = `img/${hash.slice(0, 2)}/${hash}.jpg`;
    const cdnUrl = `${getImageCdnBaseUrl()}/${key}`;

    const existing = await r2.getMetadata(ctx, key);
    if (existing) {
      return { cdnUrl, key, bytes: jpeg.byteLength, deduplicated: true };
    }

    try {
      await r2.store(ctx, jpeg, {
        key,
        type: "image/jpeg",
        cacheControl: "public, max-age=31536000, immutable",
      });
    } catch (storeErr) {
      const msg = storeErr instanceof Error ? storeErr.message : String(storeErr);
      if (msg.includes("Metadata already exists for key")) {
        return { cdnUrl, key, bytes: jpeg.byteLength, deduplicated: true };
      }
      throw storeErr;
    }

    return { cdnUrl, key, bytes: jpeg.byteLength, deduplicated: false };
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : String(err);
    console.warn("[r2Images] Failed to mirror image:", trimmed, errMessage);
    return null;
  }
}
