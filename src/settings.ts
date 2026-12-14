export type Theme = "light" | "dark";
export type Route = "landing" | "workspace" | "account";

export function themeFrom(value: unknown, prefersDark: boolean): Theme {
  if (value === "light" || value === "dark") return value;
  return prefersDark ? "dark" : "light";
}

export function routeFrom(hash: string): Route {
  if (hash === "#/app") return "workspace";
  if (hash === "#/account") return "account";
  return "landing";
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "light" ? "dark" : "light";
}
