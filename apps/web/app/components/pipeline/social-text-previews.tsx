import { formatBRL, formatOfferMessage, textForNetwork } from "@rastreia.promo/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { NetworkBadge, SOCIAL_NETWORKS } from "./network-badges";

export interface TextPreviewOffer {
  _id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
  coupon: string;
  urlAffiliate: string;
  imageUrl: string;
}

const LIMITS: Record<string, number> = {
  twitter: 280,
  bluesky: 300,
  threads: 500,
  mastodon: 500,
};
const NETWORK_ORDER = ["twitter", "threads", "bluesky", "facebook", "linkedin", "mastodon"];

function TextWithHighlightedLinks({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/\S+)/).map((part, i) => {
        if (i % 2 === 0) return <span key={i}>{part}</span>;
        const short = part.replace(/^https?:\/\/(www\.)?/, "");
        return (
          <span key={i} className="break-all text-[#1d9bf0]">
            {short.length > 32 ? `${short.slice(0, 32)}…` : short}
          </span>
        );
      })}
    </>
  );
}

export function SocialTextPreviews({
  offers,
  connectedChannels,
  brandTemplate,
}: {
  offers: TextPreviewOffer[];
  connectedChannels: Array<{ name: string; network: string }>;
  brandTemplate: string;
}) {
  const [index, setIndex] = useState(0);
  const sample = offers[Math.min(index, Math.max(0, offers.length - 1))];
  const activeNetworks = useMemo(
    () => new Set(connectedChannels.map((c) => c.network)),
    [connectedChannels]
  );
  const networks = useMemo(
    () =>
      NETWORK_ORDER.slice().sort(
        (a, b) => Number(activeNetworks.has(b)) - Number(activeNetworks.has(a))
      ),
    [activeNetworks]
  );

  if (!sample) {
    return (
      <div className="surface-card p-10 text-center">
        <h3 className="text-base font-bold text-ink">Sem oferta para mostrar</h3>
        <p className="mt-1 text-sm text-ink-3">
          Assim que a primeira oferta com foto e preço chegar no catálogo, ela aparece aqui em cada
          rede.
        </p>
      </div>
    );
  }

  const baseMessage = formatOfferMessage(
    {
      title: sample.title,
      store: sample.store,
      price: sample.price,
      oldPrice: sample.oldPrice ?? null,
      discountPct: sample.discountPct ?? null,
      coupon: sample.coupon,
      urlAffiliate: sample.urlAffiliate,
    },
    brandTemplate || "*{{titulo}}*\n\n{{bloco_preco}}\n{{bloco_cupom}}\n\n🛒 {{link}}"
  );

  return (
    <div className="space-y-4">
      <div className="surface-card flex items-center gap-3 p-3 pl-4">
        {sample.imageUrl ? (
          <img
            src={sample.imageUrl}
            alt=""
            className="h-12 w-12 shrink-0 rounded-[10px] bg-white object-contain p-1 ring-1 ring-line"
          />
        ) : (
          <span className="h-12 w-12 shrink-0 rounded-[10px] bg-subtle" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{sample.title}</span>
          <span className="num text-xs text-ink-3">
            {`${formatBRL(sample.price)} · oferta ${index + 1} de ${offers.length}`}
          </span>
        </span>
        <button
          type="button"
          className="btn-secondary !min-h-[36px] w-9 !px-0"
          disabled={index <= 0}
          onClick={() => setIndex((i) => i - 1)}
          aria-label="Oferta anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="btn-secondary !min-h-[36px] w-9 !px-0"
          disabled={index >= offers.length - 1}
          onClick={() => setIndex((i) => i + 1)}
          aria-label="Próxima oferta"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="columns-1 gap-4 md:columns-2 xl:columns-3 [&>*]:mb-4">
        {networks.map((network) => {
          const text = textForNetwork(
            network,
            {
              title: sample.title,
              price: sample.price,
              discountPct: sample.discountPct ?? null,
              coupon: sample.coupon,
              urlAffiliate: sample.urlAffiliate,
            },
            baseMessage
          );
          const channel = connectedChannels.find((c) => c.network === network);
          const length =
            network === "twitter"
              ? [...text.replace(sample.urlAffiliate, "")].length +
                (text.includes(sample.urlAffiliate) ? 23 : 0)
              : [...text].length;
          const limit = LIMITS[network];
          return (
            <article key={network} className="surface-card break-inside-avoid p-4">
              <header className="flex items-center gap-3">
                <NetworkBadge network={network} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-ink">
                    {channel?.name || "seu perfil"}
                  </span>
                  <span className="text-xs text-ink-3">
                    {`${SOCIAL_NETWORKS[network]?.name || network} · ${
                      activeNetworks.has(network) ? "na Esteira" : "não ligado"
                    }`}
                  </span>
                </span>
                {limit && (
                  <span
                    className={`num shrink-0 text-xs ${
                      length > limit ? "font-semibold text-err" : "text-ink-3"
                    }`}
                  >
                    {`${length}/${limit}`}
                  </span>
                )}
              </header>
              <p className="mt-3 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink">
                <TextWithHighlightedLinks text={text} />
              </p>
              {sample.imageUrl && (
                <div className="mt-3 flex h-40 items-center justify-center overflow-hidden rounded-[12px] bg-white ring-1 ring-line">
                  <img
                    src={sample.imageUrl}
                    alt=""
                    className="h-full object-contain p-3"
                    loading="lazy"
                  />
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
