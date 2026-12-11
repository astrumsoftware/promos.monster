import { convexClient, crossDomainClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { createContext, createElement, useContext, type ReactNode } from "react";

export function createWebAuthClient(siteUrl: string) {
  return createAuthClient({
    baseURL: siteUrl,
    plugins: [convexClient(), crossDomainClient()],
  });
}

export type WebAuthClient = ReturnType<typeof createWebAuthClient>;

const defaultSiteUrl =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_CONVEX_SITE_URL) ||
  "https://auth.rastreia.promo";

export const authClient = createWebAuthClient(defaultSiteUrl);

const AuthClientContext = createContext<WebAuthClient | null>(null);

export function AuthClientProvider({
  client,
  children,
}: {
  client: WebAuthClient;
  children: ReactNode;
}) {
  return createElement(AuthClientContext.Provider, { value: client }, children);
}

export function useAuthClient(): WebAuthClient {
  return useContext(AuthClientContext) ?? authClient;
}
