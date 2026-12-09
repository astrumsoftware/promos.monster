import type { ReactNode } from "react";
import { Facebook, Linkedin, Send } from "lucide-react";

export const SOCIAL_NETWORKS: Record<
  string,
  { name: string; format: string; bg: string; icon: ReactNode }
> = {
  telegram: {
    name: "Telegram",
    format: "Grupo ou canal com foto e botão",
    bg: "#229ED9",
    icon: <Send className="h-[52%] w-[52%]" />,
  },
  instagram: {
    name: "Instagram",
    format: "Story com a arte",
    bg: "#d62976",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-[55%] w-[55%]"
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
    format: "Post com foto e link",
    bg: "#0f0f0f",
    icon: <span className="font-black">𝕏</span>,
  },
  threads: {
    name: "Threads",
    format: "Post com foto e link",
    bg: "#0f0f0f",
    icon: <span className="font-black">@</span>,
  },
  bluesky: {
    name: "Bluesky",
    format: "Post com foto e link",
    bg: "#1185fe",
    icon: (
      <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="currentColor" aria-hidden>
        <path d="M6.3 3.8C8.6 5.5 11.1 9 12 10.9c.9-1.9 3.4-5.4 5.7-7.1 1.7-1.2 4.3-2.2 4.3.8 0 .6-.3 5-.5 5.7-.7 2.5-3.2 3.1-5.5 2.7 4 .7 5 2.9 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.3-.8-.3.8c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.3-1.2-4.5 2.8-5.2-2.3.4-4.8-.2-5.5-2.7C2.3 9.6 2 5.2 2 4.6c0-3 2.6-2 4.3-.8z" />
      </svg>
    ),
  },
  mastodon: {
    name: "Mastodon",
    format: "Post com foto e link",
    bg: "#6364ff",
    icon: <span className="font-black">M</span>,
  },
  facebook: {
    name: "Facebook",
    format: "Post na página",
    bg: "#1877f2",
    icon: <Facebook className="h-[55%] w-[55%]" />,
  },
  linkedin: {
    name: "LinkedIn",
    format: "Post com foto e link",
    bg: "#0a66c2",
    icon: <Linkedin className="h-[55%] w-[55%]" />,
  },
};

export function networkLabel(network: string): string {
  return (
    SOCIAL_NETWORKS[network]?.name || network.charAt(0).toUpperCase() + network.slice(1)
  );
}

export function NetworkBadge({
  network,
  avatar = "",
  size = 36,
}: {
  network: string;
  avatar?: string;
  size?: number;
}) {
  const net = SOCIAL_NETWORKS[network];
  const fontSize = Math.round(size * 0.44);
  if (avatar) {
    const mini = Math.max(14, Math.round(size * 0.42));
    return (
      <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
        <img
          src={avatar}
          alt=""
          className="h-full w-full rounded-full bg-subtle object-cover"
          loading="lazy"
        />
        <span
          className="absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full text-white ring-2 ring-surface"
          style={{
            width: mini,
            height: mini,
            background: net?.bg || "#57524b",
            fontSize: Math.round(mini * 0.5),
          }}
        >
          {net?.icon}
        </span>
      </span>
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full text-white"
      style={{ width: size, height: size, background: net?.bg || "#57524b", fontSize }}
      aria-label={net?.name || network}
    >
      {net?.icon || <span className="font-bold">{network.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}

export function formatRelativeShort(ms: number | null | undefined): string {
  if (!ms) return "—";
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  return new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function SegmentedFilter<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ id: T; name: string; count?: number }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-[12px] bg-subtle p-1"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-xs font-semibold transition ${
            value === o.id
              ? "bg-surface text-ink shadow-xs"
              : "text-ink-3 hover:text-ink"
          }`}
        >
          {o.name}
          {o.count !== undefined && <span className="num text-ink-3">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
