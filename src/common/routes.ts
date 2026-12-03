export const ROUTES = {
  login: "/login",
  register: "/register",
  workbench: "/workbench",
  calendar: "/calendar",
  admin: "/admin",
  adminLogin: "/admin/login",
} as const;

export type Routes = typeof ROUTES;
