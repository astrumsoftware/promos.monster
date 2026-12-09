import { Plus } from "lucide-react";
import { useState } from "react";
import { Drawer } from "~/components/ui/drawer";

export function CrmCreateDrawer({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    phone: string;
    telegramChatId?: string;
    desiredProduct: string;
    maxPrice: number;
    tags: string[];
    notes: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [desiredProduct, setDesiredProduct] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !desiredProduct.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        phone: phone.trim(),
        telegramChatId: telegramChatId.trim() || undefined,
        desiredProduct: desiredProduct.trim(),
        maxPrice: Number(maxPrice) || 0,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        notes: notes.trim(),
      });
      setName("");
      setPhone("");
      setTelegramChatId("");
      setDesiredProduct("");
      setMaxPrice("");
      setTags("");
      setNotes("");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow="Encomendas VIP"
      title="Novo pedido VIP"
      subtitle="Cadastre o que o cliente quer comprar para avisar assim que surgir uma oferta no preço."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Nome</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Lucas"
            className="field-input"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">
              WhatsApp (com DDD)
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="5511999999999"
              className="field-input font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">
              Chat ID Telegram (opcional)
            </label>
            <input
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="123456789"
              className="field-input font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Produto desejado</label>
          <input
            required
            value={desiredProduct}
            onChange={(e) => setDesiredProduct(e.target.value)}
            placeholder="Ex: SSD 1TB ou Air Fryer"
            className="field-input"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">
              Preço máximo (R$)
            </label>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="350"
              className="field-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">Tags</label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="vip, tech"
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Observações</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalhes de cor, voltagem, loja preferida..."
            className="field-input text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={saving || !name.trim() || !desiredProduct.trim()}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-action text-sm font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
        >
          <Plus className="size-4" />
          <span>{saving ? "Salvando..." : "Salvar pedido VIP"}</span>
        </button>
      </form>
    </Drawer>
  );
}
