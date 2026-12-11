"use node";

import { textForNetwork } from "@rastreia.promo/core";
import { generateStoryArt } from "./storyArt";
import { DEFAULT_STORY_TEMPLATE, type StoryTemplate } from "./storyTemplate";

const BUFFER_API = "https://api.buffer.com";
const BUFFER_UPLOADS = "https://uploads.buffer.com/uploads";

export const BUFFER_NETWORKS: Record<string, string> = {
  instagram: "Instagram (story)",
  twitter: "X",
  threads: "Threads",
  bluesky: "Bluesky",
  mastodon: "Mastodon",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

export interface BufferAccountCreds {
  id: string;
  name: string;
  apiKey: string;
  organizationId: string;
}

export interface BufferChannelInfo {
  id: string;
  name: string;
  network: string;
  type: string;
  avatar: string;
  accountId: string;
  supported: boolean;
  reminderOnly: boolean;
  locked: boolean;
}

export function maskBufferKey(key: string): string {
  return key ? `••••${key.slice(-4)}` : "";
}

async function graphql<T>(apiKey: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  if (!apiKey) throw new Error("Conecte uma conta do Buffer em Redes.");
  const res = await fetch(BUFFER_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("O Buffer recusou a chave. Confira ou gere outra em Buffer → API.");
  }
  if (res.status === 429) {
    throw new Error("Limite de pedidos do Buffer atingido. Tente mais tarde.");
  }
  const body = (await res.json().catch(() => null)) as {
    data?: T;
    errors?: Array<{ message?: string; extensions?: { code?: string } }>;
  } | null;
  if (!res.ok || !body) throw new Error(`Buffer respondeu HTTP ${res.status}.`);
  if (body.errors?.length) {
    if (body.errors[0]?.extensions?.code === "UNAUTHENTICATED") {
      throw new Error("Chave expirada ou revogada. Gere outra em Buffer → API e troque aqui.");
    }
    throw new Error(body.errors[0]?.message || "Erro no Buffer.");
  }
  return body.data as T;
}

export async function verifyBufferKey(apiKey: string): Promise<{ organizationId: string }> {
  const clean = apiKey.trim();
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(clean)) throw new Error("Chave do Buffer inválida.");
  const d = await graphql<{ account: { organizations: Array<{ id: string }> } }>(
    clean,
    "query { account { organizations { id } } }"
  );
  const org = d.account?.organizations?.[0]?.id;
  if (!org) throw new Error("Essa conta do Buffer não tem organização.");
  return { organizationId: org };
}

type ChannelApiRow = {
  id: string;
  name: string;
  service: string;
  type: string;
  avatar?: string;
  isLocked: boolean;
  isDisconnected: boolean;
};

export async function fetchBufferChannels(accounts: BufferAccountCreds[]): Promise<{
  channels: BufferChannelInfo[];
  errors: Record<string, string>;
}> {
  const responses = await Promise.all(
    accounts.map(async (account) => {
      try {
        const query = (fields: string) =>
          graphql<{ channels: ChannelApiRow[] }>(
            account.apiKey,
            `query($org: OrganizationId!) { channels(input: { organizationId: $org }) { ${fields} } }`,
            { org: account.organizationId }
          );
        const baseFields = "id name service type isLocked isDisconnected";
        const d = await query(`${baseFields} avatar`).catch((e: Error) => {
          if (/avatar/i.test(e.message)) return query(baseFields);
          throw e;
        });
        return { account, channels: d.channels || [], error: "" };
      } catch (e) {
        return {
          account,
          channels: [] as ChannelApiRow[],
          error: e instanceof Error ? e.message : "Falha ao listar os canais.",
        };
      }
    })
  );

  const seen = new Set<string>();
  const channels: BufferChannelInfo[] = [];
  const errors: Record<string, string> = {};

  for (const r of responses) {
    if (r.error) errors[r.account.id] = r.error;
    for (const c of r.channels) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      channels.push({
        id: c.id,
        name: c.name,
        network: c.service,
        type: c.type,
        avatar: /^https:\/\//.test(c.avatar || "") ? c.avatar || "" : "",
        accountId: r.account.id,
        supported: c.service in BUFFER_NETWORKS,
        reminderOnly: c.service === "instagram" && c.type === "profile",
        locked: c.isLocked || c.isDisconnected,
      });
    }
  }

  return { channels, errors };
}

async function uploadBufferImage(account: BufferAccountCreds, jpeg: Buffer): Promise<string> {
  const b64 = (v: string) => Buffer.from(v).toString("base64");
  const res = await fetch(BUFFER_UPLOADS, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${account.apiKey}`,
      "Tus-Resumable": "1.0.0",
      "Content-Type": "application/offset+octet-stream",
      "Upload-Length": String(jpeg.length),
      "Upload-Metadata": `filename ${b64("oferta.jpg")},organizationId ${b64(account.organizationId)}`,
    },
    body: new Uint8Array(jpeg),
    signal: AbortSignal.timeout(60_000),
  });
  const d = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (res.status === 403) {
    throw new Error("A chave do Buffer não tem permissão de enviar imagem (assets:write).");
  }
  if (!res.ok || !d.id) throw new Error(d.message || `Upload no Buffer falhou (HTTP ${res.status}).`);
  return d.id;
}

const CREATE_POST_MUTATION = `mutation($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id status } }
    ... on MutationError { message }
  }
}`;

export async function publishOfferToBuffer(
  account: BufferAccountCreds,
  channelId: string,
  network: string,
  offer: {
    title: string;
    store: string;
    price: number;
    oldPrice?: number | null;
    discountPct?: number | null;
    coupon: string;
    urlAffiliate: string;
    imageUrl: string;
  },
  message: string,
  storyTemplate: StoryTemplate = DEFAULT_STORY_TEMPLATE
): Promise<{ ok: boolean; detail: string }> {
  try {
    if (!(network in BUFFER_NETWORKS)) {
      return { ok: false, detail: `Publicação em ${network} pelo Buffer ainda não é suportada.` };
    }

    const input: Record<string, unknown> = {
      channelId,
      schedulingType: "automatic",
      mode: "shareNow",
    };

    if (network === "instagram") {
      const jpeg = await generateStoryArt(offer, storyTemplate);
      input.text = offer.title.slice(0, 200);
      input.assets = [{ image: { id: await uploadBufferImage(account, jpeg) } }];
      input.metadata = { instagram: { type: "story", shouldShareToFeed: false } };
    } else {
      input.text = textForNetwork(
        network,
        {
          title: offer.title,
          price: offer.price,
          discountPct: offer.discountPct ?? null,
          coupon: offer.coupon,
          urlAffiliate: offer.urlAffiliate,
        },
        message
      );
      if (/^https:\/\//i.test(offer.imageUrl || "")) {
        input.assets = [{ image: { url: offer.imageUrl } }];
      }
      if (network === "facebook") {
        input.metadata = { facebook: { type: "post" } };
      }
    }

    const d = await graphql<{
      createPost: { post?: { id: string; status: string }; message?: string };
    }>(account.apiKey, CREATE_POST_MUTATION, { input });

    const post = d.createPost?.post;
    if (!post) return { ok: false, detail: d.createPost?.message || "O Buffer não aceitou o post." };
    if (post.status === "error") return { ok: false, detail: "O Buffer aceitou, mas a rede recusou o post." };
    return { ok: true, detail: `Publicado pelo Buffer (${BUFFER_NETWORKS[network]}).` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : "Falha ao falar com o Buffer." };
  }
}
