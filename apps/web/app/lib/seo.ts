import type { MetaDescriptor } from "react-router";

export const SITE_URL = "https://rastreia.promo";
export const SITE_NAME = "Rastreia Promo";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/logos/rastreia.promo.png`;
export const DEFAULT_OG_IMAGE_WIDTH = "400";
export const DEFAULT_OG_IMAGE_HEIGHT = "400";
export const DEFAULT_DESCRIPTION =
  "Achados verificados do dia com cupons ativos, menor preço histórico e alertas de queda de preço em Amazon, Mercado Livre, Shopee e AliExpress.";

export interface BuildMetaOptions {
  title: string;
  description?: string;
  path: string;
  image?: string;
  imageAlt?: string;
  type?: "website" | "profile";
  noindex?: boolean;
  siteName?: string;
}

export function buildMeta(options: BuildMetaOptions): MetaDescriptor[] {
  const {
    title,
    description = DEFAULT_DESCRIPTION,
    path,
    image,
    imageAlt,
    type = "website",
    noindex = false,
    siteName = SITE_NAME,
  } = options;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const canonicalUrl = `${SITE_URL}${normalizedPath}`;
  const ogImage = image || DEFAULT_OG_IMAGE;
  const isDefaultImage = ogImage === DEFAULT_OG_IMAGE;
  const alt = imageAlt || `${siteName} — Ofertas verificadas e cupons ativos`;

  const meta: MetaDescriptor[] = [
    { title },
    { name: "description", content: description },
    {
      name: "robots",
      content: noindex
        ? "noindex, nofollow"
        : "index, follow, max-image-preview:large, max-snippet:-1",
    },
    { property: "og:site_name", content: siteName },
    { property: "og:locale", content: "pt_BR" },
    { property: "og:type", content: type },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: canonicalUrl },
    { property: "og:image", content: ogImage },
    { property: "og:image:secure_url", content: ogImage },
    ...(isDefaultImage
      ? [
          { property: "og:image:type", content: "image/png" },
          { property: "og:image:width", content: DEFAULT_OG_IMAGE_WIDTH },
          { property: "og:image:height", content: DEFAULT_OG_IMAGE_HEIGHT },
        ]
      : []),
    { property: "og:image:alt", content: alt },
    {
      name: "twitter:card",
      content: isDefaultImage ? "summary" : "summary_large_image",
    },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: ogImage },
    { name: "twitter:image:alt", content: alt },
  ];

  if (!noindex) {
    meta.push({ tagName: "link", rel: "canonical", href: canonicalUrl });
  }

  return meta;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function getConvexUrl(context?: {
  cloudflare?: { env?: { VITE_CONVEX_URL?: string } };
}): string {
  return (
    context?.cloudflare?.env?.VITE_CONVEX_URL ||
    import.meta.env.VITE_CONVEX_URL ||
    "https://api.rastreia.promo"
  );
}
