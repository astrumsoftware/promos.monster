import { index, layout, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("bio", "routes/bio.tsx"),
  layout("layouts/public.tsx", [
    index("routes/home.tsx"),
    route("entrar", "routes/entrar.tsx"),
    route("rastrear", "routes/rastrear.tsx"),
  ]),
  ...prefix("admin", [
    layout("layouts/admin.tsx", [
      index("routes/admin/index.tsx"),
      route("fila", "routes/admin/fila.tsx"),
      route("ofertas", "routes/admin/ofertas.tsx"),
      route("fontes", "routes/admin/fontes.tsx"),
      route("conexoes", "routes/admin/conexoes.tsx"),
      route("redes", "routes/admin/redes.tsx"),
      route("cupons", "routes/admin/cupons.tsx"),
      route("monitor", "routes/admin/monitor.tsx"),
      route("crm", "routes/admin/crm.tsx"),
      route("marcas", "routes/admin/marcas.tsx"),
      route("rastreamento", "routes/admin/rastreamento.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
