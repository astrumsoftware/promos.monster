import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { ConvexReactClient } from "convex/react";
import { useMemo } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { AuthClientProvider, createWebAuthClient } from "./lib/auth-client";

export function loader({ context }: Route.LoaderArgs) {
  const convexUrl =
    context.cloudflare?.env?.VITE_CONVEX_URL ||
    import.meta.env.VITE_CONVEX_URL ||
    "https://api.rastreia.promo";
  const convexSiteUrl =
    context.cloudflare?.env?.VITE_CONVEX_SITE_URL ||
    import.meta.env.VITE_CONVEX_SITE_URL ||
    "https://auth.rastreia.promo";
  return { convexUrl, convexSiteUrl };
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f7f5f0" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#121110" media="(prefers-color-scheme: dark)" />
        <link rel="icon" type="image/png" href="/logos/rastreia.promo.png" />
        <link rel="apple-touch-icon" href="/logos/rastreia.promo.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("rastreia-promo:theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);var s=localStorage.getItem("rastreia-promo:sidebar");if(s==="collapsed"||s==="expanded")document.documentElement.dataset.sidebar=s;}catch(e){}`,
          }}
        />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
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
      <AuthClientProvider client={auth}>
        <Outlet />
      </AuthClientProvider>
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
      <Link to="/" className="mt-6 text-sm font-medium text-primary underline-offset-4 hover:underline">
        Voltar à vitrine
      </Link>
    </main>
  );
}
