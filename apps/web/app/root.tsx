import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { ConvexReactClient } from "convex/react";
import { useMemo } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { createWebAuthClient } from "./lib/auth-client";

export function loader({ context }: Route.LoaderArgs) {
  const convexUrl =
    context.cloudflare?.env?.VITE_CONVEX_URL ||
    import.meta.env.VITE_CONVEX_URL ||
    "https://api.promos.monster";
  const convexSiteUrl =
    context.cloudflare?.env?.VITE_CONVEX_SITE_URL ||
    import.meta.env.VITE_CONVEX_SITE_URL ||
    "https://auth.promos.monster";
  return { convexUrl, convexSiteUrl };
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const { convexUrl, convexSiteUrl } = useLoaderData<typeof loader>();
  const convex = useMemo(() => new ConvexReactClient(convexUrl), [convexUrl]);
  const auth = useMemo(() => createWebAuthClient(convexSiteUrl), [convexSiteUrl]);

  return (
    <ConvexBetterAuthProvider client={convex} authClient={auth}>
      <Outlet />
    </ConvexBetterAuthProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Ops! Algo deu errado.";
  let details = "Ocorreu um erro inesperado.";

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "Página não encontrada" : `Erro ${error.status}`;
    details = error.statusText || details;
  } else if (error instanceof Error) {
    details = error.message;
  }

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center p-6 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{message}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{details}</p>
    </main>
  );
}
