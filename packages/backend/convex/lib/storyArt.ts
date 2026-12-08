import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import sharp from "sharp";
import { safeFetch } from "./safeFetch";

export type LogoPosition = "left" | "center" | "right";
export type StoryLayout = "card" | "vitrine" | "tag";
export const STORY_LAYOUTS: StoryLayout[] = ["card", "vitrine", "tag"];

export interface StoryTemplate {
  layout: StoryLayout;
  theme: "light" | "dark";
  color: string;
  logo: string;
  logoPosition: LogoPosition;
  logoHeight: number;
  handle: string;
  cta: string;
  subCta: string;
}

export const DEFAULT_STORY_TEMPLATE: StoryTemplate = {
  layout: "card",
  theme: "light",
  color: "#b45309",
  logo: "",
  logoPosition: "center",
  logoHeight: 110,
  handle: "",
  cta: "ENTRE NO NOSSO GRUPO",
  subCta: "link na bio",
};

const LOGO_MAX_BYTES = 512 * 1024;
const RE_LOGO = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export function validateStoryTemplate(raw: unknown): { template: StoryTemplate } | { error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof StoryTemplate, unknown>>;
  const text = (v: unknown, def: string, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : def;

  const color = text(b.color, DEFAULT_STORY_TEMPLATE.color, 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) return { error: "Cor inválida. Use o formato #rrggbb." };

  const logo = text(b.logo, "", LOGO_MAX_BYTES * 2);
  if (logo && !RE_LOGO.test(logo)) return { error: "Logo inválido. Envie PNG, JPG, WebP ou SVG." };
  if (logo && Buffer.byteLength(logo.split(",")[1] || "", "base64") > LOGO_MAX_BYTES) {
    return { error: "Logo grande demais (máximo 512 KB)." };
  }

  const logoPosition: LogoPosition =
    b.logoPosition === "left" || b.logoPosition === "right" ? b.logoPosition : "center";
  const height = Math.round(Number(b.logoHeight));
  const handle = text(b.handle, "", 31).replace(/^@*/, "");
  if (handle && !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return { error: "@ do perfil inválido." };

  return {
    template: {
      layout: STORY_LAYOUTS.includes(b.layout as StoryLayout) ? (b.layout as StoryLayout) : "card",
      theme: b.theme === "dark" ? "dark" : "light",
      color: color.toLowerCase(),
      logo,
      logoPosition,
      logoHeight: Number.isFinite(height) ? Math.min(200, Math.max(50, height)) : DEFAULT_STORY_TEMPLATE.logoHeight,
      handle: handle ? `@${handle}` : "",
      cta: text(b.cta, DEFAULT_STORY_TEMPLATE.cta, 28) || DEFAULT_STORY_TEMPLATE.cta,
      subCta: text(b.subCta, DEFAULT_STORY_TEMPLATE.subCta, 40),
    },
  };
}

const STORE_LABELS: Record<string, string> = {
  amazon: "Amazon",
  mercadolivre: "Mercado Livre",
  shopee: "Shopee",
  aliexpress: "AliExpress",
  awin: "Awin",
};

let cachedFonts: { r: Buffer; b: Buffer } | null = null;
function loadPlexFonts(): { r: Buffer; b: Buffer } {
  if (!cachedFonts) {
    const req = createRequire(import.meta.url);
    const regularPath = req.resolve("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff");
    const dir = path.dirname(regularPath);
    cachedFonts = {
      r: fs.readFileSync(regularPath),
      b: fs.readFileSync(path.join(dir, "ibm-plex-mono-latin-700-normal.woff")),
    };
  }
  return cachedFonts;
}

async function fetchProductPhoto(url: string): Promise<string> {
  if (!/^https:\/\//i.test(url || "")) return "";
  try {
    const res = await safeFetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "image/*" } });
    if (!res.ok || !/^image\//i.test(res.headers.get("content-type") || "")) return "";
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 15 * 1024 * 1024) return "";
    const png = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return "";
  }
}

function formatBRL(v: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(v)
    .replace(/\u00a0/g, " ");
}

const logoCache = new Map<string, string>();

async function prepareLogo(logo: string, height: number): Promise<string> {
  if (!logo.startsWith("data:image/svg+xml")) return logo;
  const key = `${height}:${logo}`;
  const cached = logoCache.get(key);
  if (cached) return cached;
  try {
    const svg = Buffer.from(logo.slice(logo.indexOf(",") + 1), "base64");
    const png = await sharp(svg, { density: 300, limitInputPixels: 40_000_000 })
      .resize({ height: height * 2 })
      .png()
      .toBuffer();
    const out = `data:image/png;base64,${png.toString("base64")}`;
    if (logoCache.size > 20) logoCache.clear();
    logoCache.set(key, out);
    return out;
  } catch {
    return "";
  }
}

type VNodeChild = VNode | string | number | null | undefined | false;
interface VNode {
  type: string;
  props: Record<string, unknown>;
}

function h(type: string, props: Record<string, unknown> | null, ...children: VNodeChild[]): VNode {
  const flat = children.flat().filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...(props ?? {}),
      children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat,
    },
  };
}

export interface StoryArtOffer {
  title: string;
  store: string;
  price: number;
  oldPrice?: number | null;
  discountPct?: number | null;
  coupon?: string;
  imageUrl: string;
}

export async function generateStoryArt(
  offer: StoryArtOffer,
  template: StoryTemplate = DEFAULT_STORY_TEMPLATE
): Promise<Buffer> {
  const dark = template.theme === "dark";
  const palette = {
    bg: dark ? "#141210" : "#f7f5f0",
    text: dark ? "#f5f1ea" : "#181614",
    muted: dark ? "#a8a097" : "#57524b",
    ctaBg: dark ? template.color : "#1c1917",
    ctaMuted: dark ? "rgba(255,255,255,0.82)" : "#e7e2da",
  };

  const [photo, logo] = await Promise.all([
    fetchProductPhoto(offer.imageUrl),
    template.logo ? prepareLogo(template.logo, template.logoHeight) : Promise.resolve(""),
  ]);

  const store = (STORE_LABELS[offer.store] || offer.store || "").toUpperCase();
  const topLabel = [template.handle || "OFERTA", store].filter(Boolean).join(" · ");
  const oldPrice = offer.oldPrice && offer.oldPrice > offer.price ? offer.oldPrice : null;
  const align = { left: "flex-start", center: "center", right: "flex-end" }[template.logoPosition];

  const logoTop = logo
    ? h(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: align,
            height: template.logoHeight,
            marginBottom: 28,
            flexShrink: 0,
          },
        },
        h("img", {
          src: logo,
          style: { height: template.logoHeight, maxWidth: 936, objectFit: "contain" },
          alt: "",
        })
      )
    : null;

  const photoOrStore = photo
    ? h("img", {
        src: photo,
        style: { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" },
        alt: "",
      })
    : h("div", { style: { fontSize: 44, color: "#857e75" } }, STORE_LABELS[offer.store] || "Oferta");

  const titleBlock = (size: number, lines: number, color: string) =>
    h(
      "div",
      {
        style: {
          maxHeight: Math.ceil(size * 1.25 * lines) + 2,
          flexShrink: 0,
          overflow: "hidden",
          fontSize: size,
          fontWeight: 700,
          lineHeight: 1.25,
          color,
          display: "block",
          lineClamp: lines,
        },
      },
      offer.title
    );

  const cardTree = h(
    "div",
    {
      style: {
        width: 1080,
        height: 1920,
        display: "flex",
        flexDirection: "column",
        background: palette.bg,
        color: palette.text,
        fontFamily: "Plex",
        padding: "250px 72px 260px",
      },
    },
    logoTop,
    h(
      "div",
      { style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 } },
      h("div", { style: { fontSize: 38, color: palette.muted, letterSpacing: 2 } }, topLabel),
      offer.discountPct
        ? h(
            "div",
            {
              style: {
                fontSize: 52,
                fontWeight: 700,
                color: "#ffffff",
                background: template.color,
                padding: "10px 28px",
                borderRadius: 16,
              },
            },
            `-${offer.discountPct}%`
          )
        : null
    ),
    h(
      "div",
      {
        style: {
          marginTop: 36,
          flexGrow: 1,
          flexShrink: 1,
          minHeight: 300,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
          borderRadius: 40,
          padding: 44,
        },
      },
      photoOrStore
    ),
    h(
      "div",
      {
        style: {
          marginTop: 36,
          maxHeight: 173,
          flexShrink: 0,
          overflow: "hidden",
          fontSize: 46,
          fontWeight: 700,
          lineHeight: 1.25,
          display: "block",
          lineClamp: 3,
        },
      },
      offer.title
    ),
    h(
      "div",
      { style: { marginTop: 20, display: "flex", flexDirection: "column", flexShrink: 0 } },
      oldPrice
        ? h(
            "div",
            { style: { fontSize: 44, color: palette.muted, textDecoration: "line-through" } },
            `de ${formatBRL(oldPrice)}`
          )
        : null,
      h(
        "div",
        {
          style: {
            fontSize: 128,
            fontWeight: 700,
            color: template.color,
            lineHeight: 1.05,
            letterSpacing: -4,
          },
        },
        formatBRL(offer.price)
      ),
      offer.coupon ? h("div", { style: { marginTop: 8, fontSize: 44 } }, `cupom ${offer.coupon}`) : null
    ),
    h(
      "div",
      {
        style: {
          marginTop: 36,
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          background: palette.ctaBg,
          color: "#ffffff",
          borderRadius: 32,
          padding: "36px 32px",
        },
      },
      h("div", { style: { fontSize: 54, fontWeight: 700 } }, template.cta),
      template.subCta
        ? h("div", { style: { marginTop: 10, fontSize: 40, color: palette.ctaMuted } }, template.subCta)
        : null
    )
  );

  const vitrineTree = h(
    "div",
    {
      style: {
        width: 1080,
        height: 1920,
        display: "flex",
        flexDirection: "column",
        background: "#ffffff",
        fontFamily: "Plex",
      },
    },
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          flexShrink: 1,
          padding: "250px 72px 40px",
          minHeight: 600,
        },
      },
      logoTop,
      h(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexShrink: 0,
            color: "#57524b",
          },
        },
        h("div", { style: { fontSize: 36, letterSpacing: 2 } }, topLabel),
        offer.discountPct
          ? h("div", { style: { fontSize: 50, fontWeight: 700, color: template.color } }, `-${offer.discountPct}%`)
          : null
      ),
      h(
        "div",
        {
          style: {
            display: "flex",
            flexGrow: 1,
            alignItems: "center",
            justifyContent: "center",
            marginTop: 24,
            minHeight: 300,
          },
        },
        photoOrStore
      )
    ),
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          background: dark ? "#141210" : template.color,
          color: "#ffffff",
          padding: "56px 72px 260px",
          borderTopLeftRadius: 56,
          borderTopRightRadius: 56,
        },
      },
      titleBlock(44, 2, "rgba(255,255,255,0.92)"),
      oldPrice
        ? h(
            "div",
            { style: { marginTop: 18, fontSize: 42, color: "rgba(255,255,255,0.7)", textDecoration: "line-through" } },
            `de ${formatBRL(oldPrice)}`
          )
        : null,
      h(
        "div",
        {
          style: {
            fontSize: 136,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: -4,
            color: dark ? template.color : "#ffffff",
          },
        },
        formatBRL(offer.price)
      ),
      offer.coupon ? h("div", { style: { marginTop: 6, fontSize: 42 } }, `cupom ${offer.coupon}`) : null,
      h(
        "div",
        {
          style: {
            marginTop: 40,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "#ffffff",
            color: dark ? "#141210" : template.color,
            borderRadius: 999,
            padding: "26px 32px",
          },
        },
        h("div", { style: { fontSize: 50, fontWeight: 700 } }, template.cta),
        template.subCta
          ? h("div", { style: { marginTop: 4, fontSize: 34, color: "#57524b" } }, template.subCta)
          : null
      )
    )
  );

  const tagTree = h(
    "div",
    {
      style: {
        width: 1080,
        height: 1920,
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        background: palette.bg,
        color: palette.text,
        fontFamily: "Plex",
        padding: "250px 72px 260px",
      },
    },
    logoTop,
    h(
      "div",
      { style: { display: "flex", justifyContent: "center", fontSize: 36, color: palette.muted, letterSpacing: 2, flexShrink: 0 } },
      topLabel
    ),
    h(
      "div",
      { style: { display: "flex", justifyContent: "center", marginTop: 36, flexShrink: 0 } },
      h(
        "div",
        {
          style: {
            width: 640,
            height: 640,
            borderRadius: 320,
            background: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 90,
            border: `12px solid ${template.color}`,
          },
        },
        photoOrStore
      )
    ),
    h(
      "div",
      { style: { display: "flex", justifyContent: "center", marginTop: 44, textAlign: "center", flexShrink: 0 } },
      titleBlock(42, 2, palette.text)
    ),
    h(
      "div",
      { style: { display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "center", minHeight: 280 } },
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            background: template.color,
            color: "#ffffff",
            borderRadius: 28,
            padding: "28px 56px 28px 40px",
            transform: "rotate(-4deg)",
          },
        },
        h("div", { style: { width: 40, height: 40, borderRadius: 20, background: palette.bg, marginRight: 32 } }),
        h(
          "div",
          { style: { display: "flex", flexDirection: "column" } },
          oldPrice || offer.discountPct
            ? h(
                "div",
                { style: { fontSize: 38, color: "rgba(255,255,255,0.85)" } },
                [oldPrice ? `de ${formatBRL(oldPrice)}` : "", offer.discountPct ? `-${offer.discountPct}%` : ""]
                  .filter(Boolean)
                  .join("  ·  ")
              )
            : null,
          h("div", { style: { fontSize: 124, fontWeight: 700, lineHeight: 1.05, letterSpacing: -4 } }, formatBRL(offer.price)),
          offer.coupon ? h("div", { style: { fontSize: 38 } }, `cupom ${offer.coupon}`) : null
        )
      )
    ),
    h(
      "div",
      { style: { display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 } },
      h("div", { style: { fontSize: 54, fontWeight: 700, borderBottom: `8px solid ${template.color}`, paddingBottom: 8 } }, template.cta),
      template.subCta
        ? h("div", { style: { marginTop: 14, fontSize: 38, color: palette.muted } }, template.subCta)
        : null
    )
  );

  const selectedTree =
    template.layout === "vitrine" ? vitrineTree : template.layout === "tag" ? tagTree : cardTree;
  const jpegBg = template.layout === "vitrine" ? "#ffffff" : palette.bg;

  const { r, b } = loadPlexFonts();
  const svg = await satori(selectedTree as Parameters<typeof satori>[0], {
    width: 1080,
    height: 1920,
    fonts: [
      { name: "Plex", data: r, weight: 400, style: "normal" },
      { name: "Plex", data: b, weight: 700, style: "normal" },
    ],
  });

  const pngBuffer = new Resvg(svg, { fitTo: { mode: "width", value: 1080 } }).render().asPng();
  return await sharp(pngBuffer).flatten({ background: jpegBg }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
