import { index, layout, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("bio", "routes/bio.tsx"),
  route("tg/:slug", "routes/tg.$slug.tsx"),
  route("entrar", "routes/entrar.tsx"),
  layout("layouts/public.tsx", [
    index("routes/home.tsx"),
    route("rastrear", "routes/rastrear.tsx"),
  ]),
  ...prefix("admin", [
    layout("layouts/admin.tsx", [
      index("routes/admin/index.tsx"),
      route("queue", "routes/admin/queue.tsx"),
      route("offers", "routes/admin/offers.tsx"),
      route("sources", "routes/admin/sources.tsx"),
      route("connections", "routes/admin/connections.tsx"),
      route("landing-pages", "routes/admin/landing-pages.tsx"),
      route("social", "routes/admin/social.tsx"),
      route("coupons", "routes/admin/coupons.tsx"),
      route("monitor", "routes/admin/monitor.tsx"),
      route("crm", "routes/admin/crm.tsx"),
      route("brands", "routes/admin/brands.tsx"),
      route("tracking", "routes/admin/tracking.tsx"),
      route("account", "routes/admin/account.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
