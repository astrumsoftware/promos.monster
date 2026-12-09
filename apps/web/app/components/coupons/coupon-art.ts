import { convertAffiliateLink, type BrandAffiliateTags } from "@promos.monster/core";

export interface StoreStyle {
  name: string;
  bg: string;
  fg: string;
  accent: string;
  badgeBg: string;
  badgeFg: string;
  initials: string;
  logoUrl: string;
  needsLightPill: boolean;
}

export interface CouponPatternConfig {
  style: "official" | "dark" | "custom";
  title: string;
  subtitle: string;
  cta: string;
  showStoreLogo: boolean;
  showHandle: boolean;
  messageTemplate: string;
  backgroundDataUrl: string;
  storeLinks: Record<string, string>;
}

export const DEFAULT_COUPON_PATTERN: CouponPatternConfig = {
  style: "official",
  title: "CUPOM NOVO",
  subtitle: "Aplique no carrinho antes de acabar",
  cta: "Teste agora no link da mensagem",
  showStoreLogo: true,
  showHandle: true,
  messageTemplate: [
    "🎟️ *CUPOM NOVO — {loja}*",
    "",
    "Código: *{codigo}*",
    "👉 Teste agora nesse link: {link}",
    "",
    "Via {arroba}",
  ].join("\n"),
  backgroundDataUrl: "",
  storeLinks: {},
};

export const STORE_STYLES: Record<string, StoreStyle> = {
  mercadolivre: {
    name: "Mercado Livre",
    bg: "#FFE600",
    fg: "#2D3277",
    accent: "#2D3277",
    badgeBg: "#2D3277",
    badgeFg: "#FFE600",
    initials: "ML",
    logoUrl: "/logos/mercadolivre-oficial.png",
    needsLightPill: false,
  },
  shopee: {
    name: "Shopee",
    bg: "#EE4D2D",
    fg: "#FFFFFF",
    accent: "#EE4D2D",
    badgeBg: "#EE4D2D",
    badgeFg: "#FFFFFF",
    initials: "SP",
    logoUrl: "/logos/shopee.svg",
    needsLightPill: true,
  },
  amazon: {
    name: "Amazon",
    bg: "#131921",
    fg: "#FFFFFF",
    accent: "#FF9900",
    badgeBg: "#FF9900",
    badgeFg: "#131921",
    initials: "AZ",
    logoUrl: "/logos/amazon.svg",
    needsLightPill: true,
  },
  aliexpress: {
    name: "AliExpress",
    bg: "#E62E04",
    fg: "#FFFFFF",
    accent: "#FF6A00",
    badgeBg: "#E62E04",
    badgeFg: "#FFFFFF",
    initials: "AE",
    logoUrl: "/logos/aliexpress.svg",
    needsLightPill: true,
  },
  awin: {
    name: "Magalu / Awin",
    bg: "#0086FF",
    fg: "#FFFFFF",
    accent: "#0086FF",
    badgeBg: "#0086FF",
    badgeFg: "#FFFFFF",
    initials: "MG",
    logoUrl: "/logos/magalu.png",
    needsLightPill: false,
  },
  outra: {
    name: "Cupom Especial",
    bg: "#181B22",
    fg: "#FFFFFF",
    accent: "#F06526",
    badgeBg: "#F06526",
    badgeFg: "#FFFFFF",
    initials: "CP",
    logoUrl: "",
    needsLightPill: false,
  },
};

const STORE_COUPON_BASE_URLS: Record<string, string> = {
  mercadolivre: "https://www.mercadolivre.com.br/cupons",
  shopee: "https://shopee.com.br/m/cupom-de-desconto",
  amazon: "https://www.amazon.com.br/gp/goldbox",
  aliexpress: "https://pt.aliexpress.com/",
  awin: "https://www.magazineluiza.com.br/",
  outra: "",
};

const DEFAULT_PROJECT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 4 76 82" width="100" height="100">
  <rect x="46" y="10" width="8" height="14" rx="4" fill="#D94E0F"/>
  <circle cx="50" cy="11" r="6.5" fill="#F06526"/>
  <rect x="16" y="23" width="68" height="60" rx="22" fill="#F06526"/>
  <rect x="24" y="34" width="52" height="36" rx="14" fill="#111318"/>
  <rect x="34" y="45" width="9" height="14" rx="4.5" fill="#FFFFFF"/>
  <rect x="57" y="45" width="9" height="14" rx="4.5" fill="#FFFFFF"/>
  <rect x="45" y="75" width="10" height="3.5" rx="1.75" fill="#111318" opacity="0.35"/>
</svg>`;

export function getDefaultProjectLogoDataUrl(): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DEFAULT_PROJECT_LOGO_SVG)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function cleanInternalText(text: string): string {
  if (!text) return "";
  let s = text.trim();
  s = s.replace(/^Capturado em:\s*/i, "");
  while (s.startsWith("[")) {
    let depth = 0;
    let endIdx = -1;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "[") depth++;
      else if (s[i] === "]") {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx >= 0) {
      s = s.slice(endIdx + 1).trim();
    } else {
      break;
    }
  }
  return s
    .replace(/·\s*Detectado automaticamente/gi, "")
    .replace(/Detectado automaticamente/gi, "")
    .trim();
}

export function cleanPublicValidity(validity: string): string {
  const v = (validity || "").trim();
  if (!v || /detectado automaticamente/i.test(v)) return "";
  return v;
}

export function resolveStoreCouponLinks(
  pattern: CouponPatternConfig,
  brand?: BrandAffiliateTags | null
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [store, baseUrl] of Object.entries(STORE_COUPON_BASE_URLS)) {
    const custom = (pattern.storeLinks?.[store] || "").trim();
    const target = custom || baseUrl;
    if (!target) {
      out[store] = "";
      continue;
    }
    out[store] = brand ? convertAffiliateLink(target, brand).urlAffiliate : target;
  }
  return out;
}

export function buildCouponCaption(params: {
  template: string;
  code: string;
  store: string;
  link: string;
  handle: string;
  minValue?: number;
  validity?: string;
}): string {
  const st = STORE_STYLES[params.store] || STORE_STYLES.outra!;
  const cleanLink = (params.link || "").trim();
  const cleanValidity = cleanPublicValidity(params.validity || "");
  const minText =
    params.minValue && params.minValue > 0 ? `R$ ${params.minValue.toFixed(0)}` : "";
  const cleanHandle = (params.handle || "").trim();

  const lines = (params.template || DEFAULT_COUPON_PATTERN.messageTemplate).split("\n");
  const rendered = lines
    .map((line) => {
      if (line.includes("{link}") && !cleanLink) return null;
      if (line.includes("{arroba}") && !cleanHandle) return null;
      if (line.includes("{minimo}") && !minText) return null;
      if (line.includes("{validade}") && !cleanValidity) return null;
      return line
        .replace(/\{loja\}/gi, st.name)
        .replace(/\{codigo\}/gi, params.code.toUpperCase())
        .replace(/\{link\}/gi, cleanLink)
        .replace(/\{arroba\}/gi, cleanHandle)
        .replace(/\{minimo\}/gi, minText)
        .replace(/\{validade\}/gi, cleanValidity);
    })
    .filter((l): l is string => l !== null);

  return rendered.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function renderCouponArtPng(params: {
  code: string;
  store: string;
  handle: string;
  projectLogoUrl?: string;
  minValue?: number;
  validity?: string;
  pattern: CouponPatternConfig;
}): Promise<string> {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const st = STORE_STYLES[params.store] || STORE_STYLES.outra!;
  const { pattern } = params;
  const isDark = pattern.style === "dark";
  const isCustom = pattern.style === "custom" && Boolean(pattern.backgroundDataUrl);

  // 1. Background
  if (isCustom) {
    const bgImg = await loadImage(pattern.backgroundDataUrl);
    if (bgImg) {
      const scale = Math.max(1080 / bgImg.width, 1080 / bgImg.height);
      const w = bgImg.width * scale;
      const h = bgImg.height * scale;
      ctx.drawImage(bgImg, (1080 - w) / 2, (1080 - h) / 2, w, h);
      ctx.fillStyle = "rgba(10, 12, 18, 0.36)";
      ctx.fillRect(0, 0, 1080, 1080);
    } else {
      ctx.fillStyle = st.bg;
      ctx.fillRect(0, 0, 1080, 1080);
    }
  } else if (isDark) {
    ctx.fillStyle = "#0F1219";
    ctx.fillRect(0, 0, 1080, 1080);
    ctx.fillStyle = st.bg;
    ctx.fillRect(0, 0, 1080, 22);
  } else {
    ctx.fillStyle = st.bg;
    ctx.fillRect(0, 0, 1080, 1080);
  }

  // 2. Store logo on top
  if (pattern.showStoreLogo && st.logoUrl) {
    const logoImg = await loadImage(st.logoUrl);
    if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
      const maxW = 420;
      const maxH = 98;
      const ratio = Math.min(maxW / logoImg.naturalWidth, maxH / logoImg.naturalHeight);
      const drawW = logoImg.naturalWidth * ratio;
      const drawH = logoImg.naturalHeight * ratio;
      const centerX = 540;
      const centerY = 122;

      const useWhitePill =
        isDark || isCustom ? params.store !== "awin" : st.needsLightPill;

      if (useWhitePill) {
        const pillW = drawW + 64;
        const pillH = drawH + 34;
        ctx.fillStyle =
          params.store === "mercadolivre" && (isDark || isCustom) ? "#FFE600" : "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(centerX - pillW / 2, centerY - pillH / 2, pillW, pillH, 24);
        ctx.fill();
      }

      ctx.drawImage(logoImg, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
    }
  }

  // 3. Main centered card
  const cardY = pattern.showStoreLogo && st.logoUrl ? 216 : 150;
  const cardH = pattern.showStoreLogo && st.logoUrl ? 764 : 780;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.14)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = isDark ? "#181C26" : "rgba(255, 255, 255, 0.97)";
  ctx.beginPath();
  ctx.roundRect(76, cardY, 928, cardH, 40);
  ctx.fill();
  ctx.restore();

  if (isDark) {
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(76, cardY, 928, cardH, 40);
    ctx.stroke();
  }

  // 4. Title pill
  const titleText = (pattern.title || "CUPOM NOVO").toUpperCase();
  ctx.font = "800 30px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const pillW = Math.min(720, Math.max(280, ctx.measureText(titleText).width + 76));
  const pillX = (1080 - pillW) / 2;
  const pillY = cardY + 56;

  ctx.fillStyle = isDark ? st.bg : st.badgeBg;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, 62, 31);
  ctx.fill();

  ctx.fillStyle = isDark ? st.fg : st.badgeFg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(titleText, 540, pillY + 32);

  // 5. Subtitle
  const subText = pattern.subtitle || "Aplique no carrinho antes de acabar";
  ctx.fillStyle = isDark ? "#A1A9B8" : "#4B5563";
  ctx.font = "600 32px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(subText.slice(0, 56), 540, pillY + 114);

  // 6. Dashed code box
  const boxY = pillY + 158;
  ctx.fillStyle = isDark ? "#0F1219" : "#F5F7FA";
  ctx.strokeStyle = isDark ? st.bg : st.accent;
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.roundRect(142, boxY, 796, 194, 26);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  const code = params.code.toUpperCase();
  ctx.fillStyle = isDark ? "#FFFFFF" : "#111318";
  const fontSize = code.length > 14 ? 56 : code.length > 10 ? 70 : 88;
  ctx.font = `900 ${fontSize}px ui-monospace, 'Cascadia Mono', Consolas, monospace`;
  ctx.fillText(code, 540, boxY + 99);

  // 7. Bottom CTA
  const ctaText = pattern.cta || "Teste agora no link da mensagem";
  ctx.fillStyle = isDark ? "#E5E7EB" : "#1F2937";
  ctx.font = "700 34px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(ctaText.slice(0, 54), 540, boxY + 258);

  // 8. Min value & validity
  const realValidity = cleanPublicValidity(params.validity || "");
  const extras = [
    params.minValue && params.minValue > 0
      ? `Pedido mínimo R$ ${params.minValue.toFixed(0)}`
      : null,
    realValidity || null,
  ]
    .filter(Boolean)
    .join("  ·  ");

  if (extras) {
    ctx.fillStyle = isDark ? "#8B93A3" : "#6B7280";
    ctx.font = "500 28px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(extras, 540, boxY + 312);
  }

  // 9. Footer with project logo + @handle
  if (pattern.showHandle) {
    const footerY = cardY + cardH - 64;
    const logoSrc = params.projectLogoUrl?.trim() || getDefaultProjectLogoDataUrl();
    const projImg = await loadImage(logoSrc);
    const handleText = (params.handle || "@promosmonster").trim();

    ctx.font = "700 34px system-ui, -apple-system, 'Segoe UI', sans-serif";
    const textW = handleText ? ctx.measureText(handleText).width : 0;
    const iconSize = projImg ? 54 : 0;
    const gap = projImg && handleText ? 16 : 0;
    const totalW = iconSize + gap + textW;
    const startX = 540 - totalW / 2;

    if (projImg) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, footerY - iconSize / 2, iconSize, iconSize, 14);
      ctx.clip();
      const s = Math.max(iconSize / projImg.width, iconSize / projImg.height);
      const w = projImg.width * s;
      const h = projImg.height * s;
      ctx.drawImage(
        projImg,
        startX + (iconSize - w) / 2,
        footerY - iconSize / 2 + (iconSize - h) / 2,
        w,
        h
      );
      ctx.restore();
    }

    if (handleText) {
      ctx.fillStyle = isDark ? "#E5E7EB" : "#111318";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(handleText, startX + iconSize + gap, footerY + 2);
      ctx.textAlign = "center";
    }
  }

  return canvas.toDataURL("image/png");
}
