export const ROUTES = {
  login: "/login",
  register: "/register",
  workbench: "/workbench",
  calendar: "/calendar",
  admin: "/admin",
  adminModelConfigs: "/admin/model-configs",
  adminTools: "/admin/tools",
  adminPositions: "/admin/positions",
  adminLogin: "/admin/login",
} as const;

export type Routes = typeof ROUTES;
