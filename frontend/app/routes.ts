import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("display", "routes/display.tsx"),
  route("admin/login", "routes/admin-login.tsx"),
  route("admin/dashboard", "routes/admin-dashboard.tsx"),
  route("display-", "routes/display-alias.tsx"),
  route("admin-login", "routes/admin-login-alias.tsx"),
] satisfies RouteConfig;
