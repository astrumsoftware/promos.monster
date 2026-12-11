import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import authConfig from "./auth.config";

const siteUrl = process.env.SITE_URL || "http://localhost:5173";

export type SocialProviderId = "google";

export const authComponent = createClient<DataModel>(components.betterAuth);

function getConfiguredSocialProviders() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!googleClientId || !googleClientSecret) {
    return {};
  }

  return {
    google: {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      prompt: "select_account" as const,
    },
  };
}

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  return betterAuth({
    baseURL: process.env.CONVEX_SITE_URL || process.env.SITE_URL || "http://localhost:3211",
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: false,
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
      },
    },
    socialProviders: getConfiguredSocialProviders(),
    plugins: [crossDomain({ siteUrl }), convex({ authConfig })],
  });
};

export const { getAuthUser } = authComponent.clientApi();
