export interface TelegramPublicPost {
  id: number;
  text: string;
  photo: string;
  date: string;
}

const CHANNEL_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;

export function telegramChannelFromUrl(value: string | null | undefined): string | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  if (raw.startsWith("@")) return CHANNEL_NAME_RE.test(raw.slice(1)) ? raw.slice(1) : null;
  if (CHANNEL_NAME_RE.test(raw)) return raw;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!/^(www\.)?(t\.me|telegram\.me)$/i.test(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const name = parts[0] === "s" ? parts[1] : parts[0];
  if (!name || name === "joinchat" || !CHANNEL_NAME_RE.test(name)) return null;
  return name;
}

export function telegramPreviewUrl(channel: string): string {
  return `https://t.me/s/${channel}`;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (full, name: string) => {
    if (name[0] === "#") {
      const n = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : full;
    }
    return ENTITIES[name.toLowerCase()] ?? full;
  });
}

export function htmlToText(html: string): string {
  const withLinks = html.replace(/<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
    const dest = decodeEntities(href).trim();
    const visible = decodeEntities(inner.replace(/<[^>]+>/g, "")).trim();
    if (!/^https?:\/\//i.test(dest)) return visible;
    const stripScheme = (u: string) => u.replace(/^https?:\/\//i, "").replace(/…$|\.\.\.$/, "");
    if (!visible || dest.replace(/^https?:\/\//i, "").startsWith(stripScheme(visible))) return ` ${dest} `;
    return `${visible} ${dest} `;
  });

  const text = withLinks.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseTelegramPreviewPosts(html: string): TelegramPublicPost[] {
  const posts: TelegramPublicPost[] = [];
  const blocks = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
  let pageChannel = "";

  for (const block of blocks) {
    const ref = block.match(/data-post="([A-Za-z0-9_]+)\/(\d+)"/);
    if (!ref?.[1] || !ref[2]) continue;
    pageChannel ||= ref[1].toLowerCase();
    if (ref[1].toLowerCase() !== pageChannel) continue;
    const id = Number(ref[2]);
    if (!Number.isSafeInteger(id) || id <= 0) continue;

    const htmlText =
      block.match(/<div class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)?.[1] || "";
    const text = htmlToText(htmlText);
    if (!text) continue;

    const photo = decodeEntities(
      block.match(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/)?.[1] || ""
    );
    const date = block.match(/<time[^>]*datetime="([^"]+)"/)?.[1] || "";

    posts.push({
      id,
      text,
      photo: /^https:\/\//i.test(photo) ? photo : "",
      date: Number.isNaN(Date.parse(date)) ? "" : date,
    });
  }

  return posts.sort((a, b) => a.id - b.id);
}
