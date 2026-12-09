import { Facebook, Link2, Linkedin, Send } from "lucide-react";
import type { ReactNode } from "react";

const NETWORK_STYLES: Record<
  string,
  { name: string; bg: string; icon: ReactNode }
> = {
  telegram: {
    name: "Telegram",
    bg: "#0088cc",
    icon: <Send className="size-[52%] -translate-x-[1px] translate-y-[1px]" />,
  },
  instagram: {
    name: "Instagram",
    bg: "#d62976",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="size-[55%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
      </svg>
    ),
  },
  twitter: {
    name: "X",
    bg: "#0f0f0f",
    icon: <span className="font-black leading-none">𝕏</span>,
  },
  threads: {
    name: "Threads",
    bg: "#0f0f0f",
    icon: <span className="font-black leading-none">@</span>,
  },
  bluesky: {
    name: "Bluesky",
    bg: "#1185fe",
    icon: (
      <svg viewBox="0 0 24 24" className="size-[55%]" fill="currentColor" aria-hidden>
        <path d="M6.3 3.8C8.6 5.5 11.1 9 12 10.9c.9-1.9 3.4-5.4 5.7-7.1 1.7-1.2 4.3-2.2 4.3.8 0 .6-.3 5-.5 5.7-.7 2.5-3.2 3.1-5.5 2.7 4 .7 5 2.9 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.3-.8-.3.8c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.3-1.2-4.5 2.8-5.2-2.3.4-4.8-.2-5.5-2.7C2.3 9.6 2 5.2 2 4.6c0-3 2.6-2 4.3-.8z" />
      </svg>
    ),
  },
  facebook: {
    name: "Facebook",
    bg: "#1877f2",
    icon: <Facebook className="size-[55%]" />,
  },
  linkedin: {
    name: "LinkedIn",
    bg: "#0a66c2",
    icon: <Linkedin className="size-[55%]" />,
  },
  bio: {
    name: "Link na bio",
    bg: "var(--sec-tracking-fg)",
    icon: <Link2 className="size-[52%]" />,
  },
};

export function ChannelBadge({
  provider,
  network,
  size = 32,
}: {
  provider: string;
  network: string;
  size?: number;
}) {
  const key = provider === "bio" || network === "bio" ? "bio" : network || provider;
  const info = NETWORK_STYLES[key];
  const fontSize = Math.round(size * 0.45);

  return (
    <span
      className="grid shrink-0 place-items-center rounded-full text-white"
      style={{
        width: size,
        height: size,
        background: info?.bg || "#57524b",
        fontSize,
      }}
      aria-label={info?.name || key}
    >
      {info?.icon || <span className="font-bold">{key.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}
