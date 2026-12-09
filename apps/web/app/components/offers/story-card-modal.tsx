import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";

export interface StoryCardOffer {
  id: string;
  title: string;
  store: string;
  price: number;
  oldPrice?: number | null;
  discountPct?: number | null;
  coupon?: string;
}

const STORE_LABELS: Record<string, string> = {
  amazon: "AMAZON",
  mercadolivre: "MERCADO LIVRE",
  shopee: "SHOPEE",
  aliexpress: "ALIEXPRESS",
  awin: "AWIN",
  outra: "OFERTA VERIFICADA",
};

function formatBRL(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export function StoryCardModal({
  offer,
  initialHandle,
  initialLogo,
  onClose,
}: {
  offer: StoryCardOffer;
  initialHandle: string;
  initialLogo: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dark, setDark] = useState(true);
  const [handle, setHandle] = useState(initialHandle || "@promosmonster");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    const draw = (logoImg?: HTMLImageElement) => {
      ctx.fillStyle = dark ? "#0d0f12" : "#f5f6f8";
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.05)" : "rgba(15,20,25,0.06)";
      ctx.lineWidth = 2;
      for (let i = -H; i < W + H; i += 28) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i - 600, 600);
        ctx.stroke();
      }
      ctx.restore();

      const cardX = 80;
      const cardY = 260;
      const cardW = W - 160;
      const cardH = 1360;

      ctx.fillStyle = dark ? "#15181d" : "#ffffff";
      ctx.strokeStyle = dark ? "#262b33" : "#e3e6eb";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 48);
      ctx.fill();
      ctx.stroke();

      const topY = cardY + 90;
      if (logoImg) {
        const size = 92;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cardX + 70, topY - 46, size, size, 22);
        ctx.clip();
        ctx.drawImage(logoImg, cardX + 70, topY - 46, size, size);
        ctx.restore();
        ctx.fillStyle = dark ? "#eceef2" : "#0f1419";
        ctx.font = "700 38px sans-serif";
        ctx.fillText(handle, cardX + 184, topY + 12);
      } else {
        ctx.fillStyle = dark ? "#eceef2" : "#0f1419";
        ctx.font = "700 40px sans-serif";
        ctx.fillText(handle, cardX + 70, topY + 12);
      }

      const storeTxt = STORE_LABELS[offer.store] || "OFERTA";
      ctx.fillStyle = dark ? "#18203a" : "#edf1fd";
      ctx.beginPath();
      ctx.roundRect(cardX + 70, cardY + 210, 320, 62, 31);
      ctx.fill();
      ctx.fillStyle = dark ? "#8ea6ff" : "#3e63dd";
      ctx.font = "700 26px monospace";
      ctx.fillText(storeTxt, cardX + 105, cardY + 250);

      if (offer.discountPct) {
        ctx.fillStyle = dark ? "#13251a" : "#e7f5ec";
        ctx.beginPath();
        ctx.roundRect(cardX + 410, cardY + 210, 210, 62, 31);
        ctx.fill();
        ctx.fillStyle = dark ? "#4ade80" : "#15803d";
        ctx.font = "700 28px monospace";
        ctx.fillText(`-${offer.discountPct}% OFF`, cardX + 442, cardY + 250);
      }

      ctx.fillStyle = dark ? "#eceef2" : "#0f1419";
      ctx.font = "700 58px sans-serif";
      const lines = wrapLines(ctx, offer.title, cardW - 140);
      lines.forEach((l, idx) => {
        ctx.fillText(l, cardX + 70, cardY + 370 + idx * 78);
      });

      const priceBaseY = cardY + 780;
      if (offer.oldPrice && offer.oldPrice > offer.price) {
        const oldTxt = `De ${formatBRL(offer.oldPrice)}`;
        ctx.fillStyle = dark ? "#858c98" : "#6b7280";
        ctx.font = "500 42px monospace";
        ctx.fillText(oldTxt, cardX + 70, priceBaseY);
        const wOld = ctx.measureText(oldTxt).width;
        ctx.strokeStyle = dark ? "#858c98" : "#6b7280";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cardX + 70, priceBaseY - 14);
        ctx.lineTo(cardX + 70 + wOld, priceBaseY - 14);
        ctx.stroke();
      }

      ctx.fillStyle = dark ? "#4ade80" : "#15803d";
      ctx.font = "800 128px sans-serif";
      ctx.fillText(offer.price > 0 ? formatBRL(offer.price) : "VER PREÇO", cardX + 70, priceBaseY + 145);

      if (offer.coupon) {
        ctx.fillStyle = dark ? "#1b1f25" : "#eef0f3";
        ctx.strokeStyle = dark ? "#363c46" : "#cdd2da";
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.roundRect(cardX + 70, priceBaseY + 210, cardW - 140, 128, 26);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = dark ? "#858c98" : "#6b7280";
        ctx.font = "600 24px monospace";
        ctx.fillText("USE O CUPOM", cardX + 110, priceBaseY + 258);

        ctx.fillStyle = dark ? "#eceef2" : "#0f1419";
        ctx.font = "700 48px monospace";
        ctx.fillText(offer.coupon, cardX + 110, priceBaseY + 312);
      }

      ctx.fillStyle = dark ? "#eceef2" : "#1b1f26";
      ctx.beginPath();
      ctx.roundRect(cardX + 70, cardY + cardH - 165, cardW - 140, 100, 24);
      ctx.fill();
      ctx.fillStyle = dark ? "#0d0f12" : "#ffffff";
      ctx.font = "700 34px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LINK NO GRUPO OU NA BIO", W / 2, cardY + cardH - 103);
      ctx.textAlign = "left";

      ctx.fillStyle = dark ? "#858c98" : "#6b7280";
      ctx.font = "500 28px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`Oferta verificada · ${handle}`, W / 2, H - 140);
      ctx.textAlign = "left";
    };

    if (initialLogo) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => draw(img);
      img.onerror = () => draw();
      img.src = initialLogo;
    } else {
      draw();
    }
  }, [offer, dark, handle, initialLogo]);

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `story-${offer.id}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="surface-card hatch-bg grid w-full max-w-3xl grid-cols-1 gap-6 p-6 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center md:col-span-6">
          <canvas
            ref={canvasRef}
            className="max-h-[460px] w-auto rounded-[16px] border border-line shadow-[var(--shadow-lg)]"
          />
        </div>

        <div className="flex flex-col justify-between md:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <p className="eyebrow">CARD 9:16 · STORIES &amp; STATUS</p>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-3 hover:text-ink"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h2 className="display mt-2 text-2xl font-bold text-ink">
              Criativo pronto sem abrir o Canva.
            </h2>
            <p className="mt-1 text-sm text-ink-2">
              Exporta em 1080×1920px com sua logo e seu @ configurados em Contas de Afiliado.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Seu @ no card
                </label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  className="field-input font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Tema do card
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDark(true)}
                    className={`h-10 rounded-[10px] border text-xs font-semibold transition ${
                      dark
                        ? "border-action bg-action text-action-text"
                        : "border-line bg-surface text-ink-2"
                    }`}
                  >
                    Escuro
                  </button>
                  <button
                    type="button"
                    onClick={() => setDark(false)}
                    className={`h-10 rounded-[10px] border text-xs font-semibold transition ${
                      !dark
                        ? "border-action bg-action text-action-text"
                        : "border-line bg-surface text-ink-2"
                    }`}
                  >
                    Claro
                  </button>
                </div>
              </div>
            </div>
          </div>

          <button type="button" onClick={downloadPng} className="btn-primary mt-6 w-full">
            <Download className="h-4 w-4" />
            <span>Baixar PNG 9:16 (1080×1920)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
