import { useState } from "react";

export interface ChannelTrackingFormProps {
  channelName: string;
  amazonTag: string;
  mlWord: string;
  mlTool: string;
  subId: string;
  isAutoSubId: boolean;
  onSave: (payload: {
    amazonTag: string;
    mlLink?: string;
    clearMl?: boolean;
    subId: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function ChannelTrackingEditor({
  channelName,
  amazonTag: initialAmazon,
  mlWord,
  mlTool,
  subId: initialSubId,
  isAutoSubId,
  onSave,
  onClose,
}: ChannelTrackingFormProps) {
  const [amazonTag, setAmazonTag] = useState(initialAmazon);
  const [mlLink, setMlLink] = useState("");
  const [clearMl, setClearMl] = useState(false);
  const [subId, setSubId] = useState(isAutoSubId ? "" : initialSubId);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        amazonTag: amazonTag.trim(),
        mlLink: mlLink.trim() || undefined,
        clearMl: clearMl || undefined,
        subId: subId.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : `Não deu para salvar ${channelName}.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="grid gap-4 border-t border-line bg-subtle/60 px-5 py-4 lg:grid-cols-3"
    >
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Tag da Amazon do canal</span>
        <input
          value={amazonTag}
          onChange={(e) => setAmazonTag(e.target.value)}
          placeholder="seunome-tg-20"
          className="field-input mt-1.5 !min-h-10 font-mono text-xs"
        />
        <span className="mt-1 block text-[11px] text-ink-3">
          Crie em Amazon Associados, em Gerenciar IDs de rastreamento. Vazio usa a tag da marca.
        </span>
      </label>

      <div className="block">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-ink">Etiqueta do Mercado Livre</span>
          {mlTool && !clearMl && (
            <button
              type="button"
              onClick={() => {
                setClearMl(true);
                setMlLink("");
              }}
              className="text-[11px] font-semibold text-err hover:underline"
            >
              Limpar etiqueta
            </button>
          )}
        </div>
        <input
          value={mlLink}
          onChange={(e) => {
            setMlLink(e.target.value);
            if (e.target.value) setClearMl(false);
          }}
          placeholder={
            clearMl
              ? "Etiqueta será removida ao salvar"
              : mlTool
                ? `Atual: ${mlWord} · ${mlTool}`
                : "Cole um link gerado com a etiqueta"
          }
          className="field-input mt-1.5 !min-h-10 font-mono text-xs"
        />
        <span className="mt-1 block text-[11px] text-ink-3">
          No Gerador de Links do ML, escolha a etiqueta do canal, gere o link de qualquer produto e
          cole aqui.
        </span>
      </div>

      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Sub-ID (Shopee e Awin)</span>
        <input
          value={subId}
          onChange={(e) => setSubId(e.target.value)}
          placeholder={`Automático: ${initialSubId}`}
          maxLength={40}
          className="field-input mt-1.5 !min-h-10 font-mono text-xs"
        />
        <span className="mt-1 block text-[11px] text-ink-3">
          Só letras e números. Deixe vazio para usar o sub-ID automático ({initialSubId}).
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-3">
        {error && (
          <span role="alert" className="mr-auto text-xs font-medium text-err">
            {error}
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center justify-center rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-subtle"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-9 items-center justify-center rounded-[10px] bg-action px-4 text-xs font-semibold text-action-text transition hover:bg-action-strong disabled:opacity-50"
        >
          {saving ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}
