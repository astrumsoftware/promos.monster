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

function base64ByteLength(b64: string): number {
  const trimmed = b64.replace(/=+$/, "");
  return Math.floor((trimmed.length * 3) / 4);
}

export function validateStoryTemplate(raw: unknown): { template: StoryTemplate } | { error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof StoryTemplate, unknown>>;
  const text = (v: unknown, def: string, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : def;

  const color = text(b.color, DEFAULT_STORY_TEMPLATE.color, 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) return { error: "Cor inválida. Use o formato #rrggbb." };

  const logo = text(b.logo, "", LOGO_MAX_BYTES * 2);
  if (logo && !RE_LOGO.test(logo)) return { error: "Logo inválido. Envie PNG, JPG, WebP ou SVG." };
  if (logo && base64ByteLength(logo.split(",")[1] || "") > LOGO_MAX_BYTES) {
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
