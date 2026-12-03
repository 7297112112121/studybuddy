export const ROUTES = {
  login: "/login",
  register: "/register",
  workbench: "/workbench",
  calendar: "/calendar",
  admin: "/admin",
} as const;

export type Routes = typeof ROUTES;
