import { api } from "@promos.monster/backend/api";
import type { Id } from "@promos.monster/backend/dataModel";
import { normalizeMLTag, validateMLTag } from "@promos.monster/core";
import { useMutation, useQuery } from "convex/react";
import { Building2, KeyRound, Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";

export function meta() {
  return [{ title: "Marcas & Afiliados · Admin" }];
}

export default function AdminMarcasPage() {
  const brands = useQuery(api.brands.list);
  const settings = useQuery(api.settings.getOperational);
  const createBrand = useMutation(api.brands.create);
  const updateBrand = useMutation(api.brands.update);
  const seedDefault = useMutation(api.brands.seedDefault);
  const setSetting = useMutation(api.settings.setSetting);

  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [editingId, setEditingId] = useState<Id<"brands"> | null>(null);
  const [amazonTag, setAmazonTag] = useState("");
  const [shopeeId, setShopeeId] = useState("");
  const [mlTag, setMlTag] = useState("");
  const [aliexpressId, setAliexpressId] = useState("");
  const [awinId, setAwinId] = useState("");
  const [minPrice, setMinPrice] = useState("20");
  const [maxPrice, setMaxPrice] = useState("10000");
  const [blockedWords, setBlockedWords] = useState("");
  const [template, setTemplate] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);

  const [shopeeAppId, setShopeeAppId] = useState("");
  const [shopeeSecret, setShopeeSecret] = useState("");
  const [awinApiToken, setAwinApiToken] = useState("");
  const [savingApi, setSavingApi] = useState(false);

  const selectedBrand = brands?.find((b) => b._id === editingId) || brands?.[0] || null;
  const mlError = validateMLTag(mlTag);

  function loadIntoEditor(b: NonNullable<typeof selectedBrand>) {
    setEditingId(b._id);
    setAmazonTag(b.amazonTag);
    setShopeeId(b.shopeeId);
    setMlTag(b.mercadolivreTag);
    setAliexpressId(b.aliexpressId);
    setAwinId(b.awinId);
    setMinPrice(String(b.minPrice));
    setMaxPrice(String(b.maxPrice));
    setBlockedWords(b.blockedWords.join(", "));
    setTemplate(b.messageTemplate);
    setSaveError(null);
  }

  async function handleCreateBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newSlug.trim()) return;
    const id = await createBrand({
      name: newName,
      slug: newSlug,
      niches: [],
      blockedWords: ["usado", "recondicionado"],
      minPrice: 20,
      maxPrice: 10000,
    });
    setNewName("");
    setNewSlug("");
    setEditingId(id);
  }

  async function handleSaveBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBrand) return;
    if (mlError) {
      setSaveError(mlError);
      return;
    }
    setSaveError(null);
    await updateBrand({
      id: selectedBrand._id,
      amazonTag,
      shopeeId,
      mercadolivreTag: normalizeMLTag(mlTag),
      aliexpressId,
      awinId,
      minPrice: Number(minPrice) || 0,
      maxPrice: Number(maxPrice) || 0,
      blockedWords: blockedWords
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      messageTemplate: template,
    });
  }

  async function handleSaveApis(e: React.FormEvent) {
    e.preventDefault();
    setSavingApi(true);
    try {
      if (shopeeAppId.trim()) await setSetting({ key: "shopeeAppId", value: shopeeAppId.trim() });
      if (shopeeSecret.trim()) await setSetting({ key: "shopeeSecret", value: shopeeSecret.trim() });
      if (awinApiToken.trim()) await setSetting({ key: "awinApiToken", value: awinApiToken.trim() });
      setShopeeSecret("");
      setAwinApiToken("");
    } finally {
      setSavingApi(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Marcas &amp; Afiliados</h1>
          <p className="text-sm text-muted-foreground">
            Cada marca tem suas próprias tags de comissão, faixa de preço e template de mensagem.
          </p>
        </div>
        {brands && brands.length === 0 && (
          <Button onClick={() => void seedDefault()}>Criar marca padrão</Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="size-4 text-primary" />
              Suas marcas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {brands?.map((b) => (
                <button
                  key={b._id}
                  type="button"
                  onClick={() => loadIntoEditor(b)}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                    selectedBrand?._id === b._id
                      ? "border-primary bg-primary/5 font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  <div>
                    <p>{b.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{b.slug}</p>
                  </div>
                  <Badge variant={b.active ? "default" : "secondary"}>
                    {b.active ? "Ativa" : "Inativa"}
                  </Badge>
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateBrand} className="space-y-2 border-t pt-4">
              <Label className="text-xs">Nova marca</Label>
              <Input
                placeholder="Nome (ex.: Achados Tech)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                placeholder="Slug (ex.: achados-tech)"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="size-4" /> Adicionar marca
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              {selectedBrand ? `Configurar: ${selectedBrand.name}` : "Selecione uma marca"}
            </CardTitle>
            <CardDescription>
              Clique em uma marca à esquerda para carregar ou editar suas tags.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedBrand ? (
              <form onSubmit={handleSaveBrand} className="space-y-4">
                {editingId !== selectedBrand._id && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => loadIntoEditor(selectedBrand)}
                  >
                    Carregar dados de {selectedBrand.name} no editor
                  </Button>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Amazon Tag</Label>
                    <Input
                      value={amazonTag}
                      onChange={(e) => setAmazonTag(e.target.value)}
                      placeholder="minhatag-20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Shopee Affiliate ID</Label>
                    <Input
                      value={shopeeId}
                      onChange={(e) => setShopeeId(e.target.value)}
                      placeholder="183940201"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Mercado Livre (usuario:toolId ou URL longa do Gerador)</Label>
                    <Input
                      value={mlTag}
                      onChange={(e) => setMlTag(e.target.value)}
                      placeholder="usuario:12345678"
                    />
                    {mlError && <p className="text-xs text-destructive">{mlError}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label>AliExpress (aff_short_key)</Label>
                    <Input
                      value={aliexpressId}
                      onChange={(e) => setAliexpressId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Awin Publisher ID</Label>
                    <Input value={awinId} onChange={(e) => setAwinId(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Preço mínimo (R$)</Label>
                    <Input
                      type="number"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Preço máximo (R$)</Label>
                    <Input
                      type="number"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Palavras bloqueadas (separadas por vírgula)</Label>
                  <Input
                    value={blockedWords}
                    onChange={(e) => setBlockedWords(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Template de mensagem</Label>
                  <Textarea
                    rows={5}
                    value={template}
                    onChange={(e) => setTemplate(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                {saveError && <p className="text-sm text-destructive">{saveError}</p>}
                <Button type="submit">Salvar marca</Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma marca cadastrada.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4 text-primary" />
            Credenciais de APIs Oficiais (Shopee Open API &amp; Awin)
          </CardTitle>
          <CardDescription>
            Status: Shopee Open API {settings?.hasShopeeApi ? "configurada" : "não configurada"} · Awin{" "}
            {settings?.hasAwinToken ? "configurada" : "não configurada"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveApis} className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Shopee AppID</Label>
              <Input
                value={shopeeAppId}
                onChange={(e) => setShopeeAppId(e.target.value)}
                placeholder="Deixe vazio para manter"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Shopee Secret</Label>
              <Input
                type="password"
                value={shopeeSecret}
                onChange={(e) => setShopeeSecret(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Awin API Token</Label>
              <Input
                type="password"
                value={awinApiToken}
                onChange={(e) => setAwinApiToken(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={savingApi}>
                {savingApi ? "Salvando..." : "Atualizar credenciais"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
