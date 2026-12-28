export type Theme = "light" | "dark";
export type Route =
  | { name: "landing" }
  | { name: "portfolio" }
  | { name: "pieces" }
  | { name: "new" }
  | { name: "manyPieces" }
  | { name: "piece"; id: string }
  | { name: "edit"; id: string }
  | { name: "investments" }
  | { name: "newInvestment" }
  | { name: "manyInvestments" }
  | { name: "investment"; id: string }
  | { name: "editInvestment"; id: string }
  | { name: "rates" }
  | { name: "zakat" }
  | { name: "account" }
  | { name: "settings" };

export function themeFrom(value: unknown, prefersDark: boolean): Theme {
  if (value === "light" || value === "dark") return value;
  return prefersDark ? "dark" : "light";
}

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

export function routeFrom(hash: string): Route {
  const path = hash.replace(/^#/, "");
  if (path === "/app") return { name: "portfolio" };
  if (path === "/pieces") return { name: "pieces" };
  if (path === "/pieces/new") return { name: "new" };
  if (path === "/pieces/many") return { name: "manyPieces" };
  if (path === "/investments") return { name: "investments" };
  if (path === "/investments/new") return { name: "newInvestment" };
  if (path === "/investments/many") return { name: "manyInvestments" };
  if (path === "/rates") return { name: "rates" };
  if (path === "/zakat") return { name: "zakat" };
  if (path === "/account") return { name: "account" };
  if (path === "/settings") return { name: "settings" };
  const piece = /^\/pieces\/([^/]+)(\/edit)?$/.exec(path);
  if (piece && idPattern.test(piece[1])) {
    return piece[2]
      ? { name: "edit", id: piece[1] }
      : { name: "piece", id: piece[1] };
  }
  const investment = /^\/investments\/([^/]+)(\/edit)?$/.exec(path);
  if (investment && idPattern.test(investment[1])) {
    return {
      name: investment[2] ? "editInvestment" : "investment",
      id: investment[1],
    };
  }
  return { name: "landing" };
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case "landing":
      return "#/";
    case "portfolio":
      return "#/app";
    case "pieces":
      return "#/pieces";
    case "new":
      return "#/pieces/new";
    case "manyPieces":
      return "#/pieces/many";
    case "piece":
      return `#/pieces/${route.id}`;
    case "edit":
      return `#/pieces/${route.id}/edit`;
    case "investments":
      return "#/investments";
    case "newInvestment":
      return "#/investments/new";
    case "manyInvestments":
      return "#/investments/many";
    case "investment":
      return `#/investments/${route.id}`;
    case "editInvestment":
      return `#/investments/${route.id}/edit`;
    case "rates":
      return "#/rates";
    case "zakat":
      return "#/zakat";
    case "account":
      return "#/account";
    case "settings":
      return "#/settings";
  }
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "light" ? "dark" : "light";
}
