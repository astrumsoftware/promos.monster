import { Plus } from "lucide-react";
import { useState } from "react";
import { Drawer } from "~/components/ui/drawer";
import { STORE_STYLES } from "./coupon-art";

export function CouponCreateDrawer({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    code: string;
    store: string;
    description: string;
    minValue: number;
    validity: string;
  }) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [store, setStore] = useState("mercadolivre");
  const [description, setDescription] = useState("");
  const [minValue, setMinValue] = useState("0");
  const [validity, setValidity] = useState("Até acabar a verba");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({
        code: code.trim().toUpperCase(),
        store,
        description: description.trim(),
        minValue: Number(minValue) || 0,
        validity: validity.trim(),
      });
      setCode("");
      setDescription("");
      setMinValue("0");
      setValidity("Até acabar a verba");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow="Novo Cupom"
      title="Cadastrar cupom"
      subtitle="Adicione manualmente um cupom para aparecer na vitrine e disparar com arte."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Código do cupom</label>
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Ex: MELI20"
            className="field-input font-mono uppercase"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Loja</label>
          <select
            value={store}
            onChange={(e) => setStore(e.target.value)}
            className="field-input"
          >
            {Object.entries(STORE_STYLES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-2">Regra / Desconto</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex: R$ 20 OFF acima de R$ 150"
            className="field-input"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">Mínimo (R$)</label>
            <input
              type="number"
              min={0}
              value={minValue}
              onChange={(e) => setMinValue(e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-2">Validade</label>
            <input
              value={validity}
              onChange={(e) => setValidity(e.target.value)}
              className="field-input"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !code.trim()}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-action text-sm font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
        >
          <Plus className="size-4" />
          <span>{saving ? "Salvando..." : "Salvar cupom"}</span>
        </button>
      </form>
    </Drawer>
  );
}
