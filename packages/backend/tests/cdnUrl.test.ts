import { afterEach, describe, expect, it } from "bun:test";
import {
  DEFAULT_IMAGE_CDN_URL,
  getImageCdnBaseUrl,
  isCdnImageUrl,
  isMirrorableExternalImageUrl,
} from "../convex/lib/cdnUrl";

const originalR2PublicUrl = process.env.R2_PUBLIC_URL;

afterEach(() => {
  if (originalR2PublicUrl === undefined) {
    delete process.env.R2_PUBLIC_URL;
  } else {
    process.env.R2_PUBLIC_URL = originalR2PublicUrl;
  }
});

describe("cdnUrl helpers", () => {
  it("uses default CDN URL and strips trailing slashes", () => {
    delete process.env.R2_PUBLIC_URL;
    expect(getImageCdnBaseUrl()).toBe(DEFAULT_IMAGE_CDN_URL);

    process.env.R2_PUBLIC_URL = "https://cdn.example.com/// ";
    expect(getImageCdnBaseUrl()).toBe("https://cdn.example.com");
  });

  it("detects CDN image URLs accurately", () => {
    delete process.env.R2_PUBLIC_URL;
    expect(isCdnImageUrl("https://i.rastreia.promo/img/ab/abcdef.jpg")).toBe(true);
    expect(isCdnImageUrl("  https://i.rastreia.promo/img/ab/abcdef.jpg  ")).toBe(true);
    expect(isCdnImageUrl("https://i.rastreia.promo")).toBe(false);
    expect(isCdnImageUrl("https://i.rastreia.promo.evil.com/img/a.jpg")).toBe(false);
    expect(isCdnImageUrl("https://m.media-amazon.com/images/I/foo.jpg")).toBe(false);
    expect(isCdnImageUrl("")).toBe(false);
    expect(isCdnImageUrl(undefined)).toBe(false);
  });

  it("identifies mirrorable external http/https URLs", () => {
    delete process.env.R2_PUBLIC_URL;
    expect(isMirrorableExternalImageUrl("https://m.media-amazon.com/images/I/foo.jpg")).toBe(true);
    expect(isMirrorableExternalImageUrl("http://cdn.loja.com.br/foto.png")).toBe(true);
    expect(isMirrorableExternalImageUrl("https://i.rastreia.promo/img/ab/abcdef.jpg")).toBe(false);
    expect(isMirrorableExternalImageUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(false);
    expect(isMirrorableExternalImageUrl("/logos/rastreia.promo.png")).toBe(false);
    expect(isMirrorableExternalImageUrl("")).toBe(false);
    expect(isMirrorableExternalImageUrl(null)).toBe(false);
  });
});
