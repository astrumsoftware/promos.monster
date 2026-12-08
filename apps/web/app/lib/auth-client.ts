import { convexClient, crossDomainClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export function createWebAuthClient(siteUrl: string) {
  return createAuthClient({
    baseURL: siteUrl,
    plugins: [convexClient(), crossDomainClient()],
  });
}

const defaultSiteUrl =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_CONVEX_SITE_URL) ||
  "https://auth.promos.monster";

export const authClient = createWebAuthClient(defaultSiteUrl);
