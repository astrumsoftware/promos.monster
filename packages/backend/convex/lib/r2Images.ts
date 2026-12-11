"use node";

import { createHash } from "node:crypto";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { getImageCdnBaseUrl, isMirrorableExternalImageUrl } from "./cdnUrl";
import { safeFetch } from "./safeFetch";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (compatible; RastreiaPromoBot/1.0; +https://rastreia.promo)";

interface R2ImagesConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

let cachedClientKey = "";
let cachedClient: S3Client | null = null;

function getR2ImagesConfig(): R2ImagesConfig | null {
  const endpoint = (process.env.R2_ENDPOINT ?? "").trim().replace(/\/+$/, "");
  const bucket = (process.env.R2_IMAGES_BUCKET ?? "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? "").trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return {
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: getImageCdnBaseUrl(),
  };
}

function getS3Client(config: R2ImagesConfig): S3Client {
  const key = `${config.endpoint}|${config.accessKeyId}`;
  if (cachedClient && cachedClientKey === key) {
    return cachedClient;
  }
  cachedClientKey = key;
  cachedClient = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return cachedClient;
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  if (e.$metadata?.httpStatusCode === 404) return true;
  return e.name === "NotFound" || e.name === "NoSuchKey" || e.Code === "NotFound" || e.Code === "NoSuchKey";
}

export async function mirrorExternalImageToR2(sourceUrl: string): Promise<{
  cdnUrl: string;
  key: string;
  bytes: number;
  deduplicated: boolean;
} | null> {
  const trimmed = sourceUrl.trim();
  if (!isMirrorableExternalImageUrl(trimmed)) return null;

  const config = getR2ImagesConfig();
  if (!config) return null;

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
    const cdnUrl = `${config.publicBaseUrl}/${key}`;
    const client = getS3Client(config);

    try {
      await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
      return { cdnUrl, key, bytes: jpeg.byteLength, deduplicated: true };
    } catch (headErr) {
      if (!isNotFoundError(headErr)) {
        throw headErr;
      }
    }

    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: jpeg,
        ContentType: "image/jpeg",
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    return { cdnUrl, key, bytes: jpeg.byteLength, deduplicated: false };
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : String(err);
    console.warn("[r2Images] Failed to mirror image:", trimmed, errMessage);
    return null;
  }
}
