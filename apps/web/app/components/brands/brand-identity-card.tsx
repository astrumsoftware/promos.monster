import { api } from "@rastreia.promo/backend/api";
import type { Id } from "@rastreia.promo/backend/dataModel";
import { useMutation } from "convex/react";
import { Check, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

interface BrandIdentityCardProps {
  brandId: Id<"brands">;
  brandName: string;
  initialHandle: string;
  initialLogoUrl: string;
  onSaved?: () => void;
}

export function BrandIdentityCard({
  brandId,
  brandName,
  initialHandle,
  initialLogoUrl,
  onSaved,
}: BrandIdentityCardProps) {
  const generateLogoUploadUrl = useMutation(api.brands.generateLogoUploadUrl);
  const updateBrand = useMutation(api.brands.update);

  const [handle, setHandle] = useState(initialHandle || "@rastreiapromo");
  const [logoPreview, setLogoPreview] = useState(initialLogoUrl || "");
  const [logoUrlInput, setLogoUrlInput] = useState(initialLogoUrl || "");
  const [pendingStorageId, setPendingStorageId] = useState<Id<"_storage"> | null>(null);
  const [clearLogo, setClearLogo] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHandle(initialHandle || "@rastreiapromo");
    setLogoPreview(initialLogoUrl || "");
    setLogoUrlInput(initialLogoUrl || "");
    setPendingStorageId(null);
    setClearLogo(false);
    setError(null);
  }, [brandId, initialHandle, initialLogoUrl]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 1_500_000) {
      setError("Escolha uma imagem menor que 1,5 MB (PNG, JPG, WebP ou SVG).");
      return;
    }

    setUploading(true);
    try {
      const uploadUrl = await generateLogoUploadUrl({});
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) {
        throw new Error("Não foi possível enviar a logo.");
      }
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      setPendingStorageId(storageId);
      setClearLogo(false);

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setLogoPreview(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar a logo.");
    } finally {
      setUploading(false);
    }
  }

  function handleRemoveLogo() {
    setLogoPreview("");
    setLogoUrlInput("");
    setPendingStorageId(null);
    setClearLogo(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const cleanHandle = handle.trim() || "@rastreiapromo";
      await updateBrand({
        id: brandId,
        handle: cleanHandle,
        syncVitrine: true,
        ...(clearLogo
          ? { clearLogo: true }
          : pendingStorageId
            ? { logoStorageId: pendingStorageId }
            : logoUrlInput.trim() !== initialLogoUrl
              ? { logoUrl: logoUrlInput.trim() }
              : {}),
      });
      setSaved(true);
      onSaved?.();
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a identidade.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="surface-card hatch-bg p-5">
        <div className="flex items-center gap-4">
          {logoPreview ? (
            <img
              src={logoPreview}
              alt={`Logo ${brandName}`}
              className="h-16 w-16 shrink-0 rounded-[14px] border border-line bg-surface object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[14px] border border-dashed border-line-strong bg-subtle text-ink-3">
              <ImagePlus className="h-6 w-6" />
            </div>
          )}

          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Logo de {brandName}</p>
            <p className="mt-0.5 text-xs text-ink-3">
              Aparece na vitrine pública, no menu lateral, cards 9:16 e artes de cupom.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-subtle">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                <span>{uploading ? "Enviando..." : "Subir logo"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleFileChange(e)}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              {logoPreview && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="inline-flex h-9 items-center gap-1 rounded-[10px] border border-line-strong px-2.5 text-xs font-semibold text-ink-3 transition hover:border-err hover:text-err"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remover</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-ink-2">
          Ou cole a URL direta da logo (opcional)
        </label>
        <input
          type="url"
          value={logoUrlInput}
          onChange={(e) => {
            setLogoUrlInput(e.target.value);
            setLogoPreview(e.target.value);
            setPendingStorageId(null);
            setClearLogo(false);
          }}
          placeholder="https://..."
          className="field-input font-mono text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-ink-2">
          Seu @ da marca / afiliado
        </label>
        <input
          type="text"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="@rastreiapromo"
          className="field-input font-mono text-sm"
        />
        <p className="text-[11px] text-ink-3">
          Usado na vitrine pública, no painel e nos criativos gerados.
        </p>
      </div>

      {error && (
        <p className="rounded-[10px] border border-err/30 bg-err-soft px-3 py-2 text-xs font-semibold text-err">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving || uploading}
        className="btn-primary w-full"
      >
        {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
        <span>{saved ? "Identidade salva!" : saving ? "Salvando..." : "Salvar logo e @"}</span>
      </button>
    </form>
  );
}
