import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Account, useSession } from "./Account";
import type { AuthState } from "./Account";
import { product } from "./product";
import { oppositeTheme, routeFrom, themeFrom } from "./settings";
import type { Route } from "./settings";
import "./silsila-tokens.css";
import "./styles.css";

function readSavedTheme(): string | null {
  try {
    return localStorage.getItem(product.themeStorageKey);
  } catch {
    return null;
  }
}

function App() {
  const [route, setRoute] = useState(() => routeFrom(location.hash));
  const previousRoute = useRef(route);
  const auth = useSession();
  const [theme, setTheme] = useState(() =>
    themeFrom(
      readSavedTheme(),
      matchMedia("(prefers-color-scheme: dark)").matches,
    ),
  );
  useEffect(() => {
    function navigate() {
      setRoute(routeFrom(location.hash));
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    const titles = { landing: "", workspace: "Workspace", account: "Account" };
    document.title = titles[route]
      ? `${titles[route]} | ${product.name}`
      : product.name;
    if (previousRoute.current !== route) {
      document.getElementById("page-title")?.focus();
      previousRoute.current = route;
    }
  }, [route]);
  useEffect(() => {
    document.documentElement.dataset.brand = product.brand;
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(product.themeStorageKey, theme);
    } catch {
      // The UI remains usable in browsers that disallow storage.
    }
  }, [theme]);
  const nextTheme = oppositeTheme(theme);
  return (
    <>
      <header className="page-header wrap">
        <nav aria-label="Main navigation">
          <a href="#/" aria-current={route === "landing" ? "page" : undefined}>
            {product.name}
          </a>
          <a
            href="#/app"
            aria-current={route === "workspace" ? "page" : undefined}
          >
            Workspace
          </a>
          <a
            href="#/account"
            aria-current={route === "account" ? "page" : undefined}
          >
            {auth.session ? "Account" : "Sign in"}
          </a>
        </nav>
        <button type="button" onClick={() => setTheme(nextTheme)}>
          Use {nextTheme} theme
        </button>
      </header>
      <Main route={route} auth={auth} />
    </>
  );
}

function Main({ route, auth }: { route: Route; auth: AuthState }) {
  if (route === "account") return <Account {...auth} />;
  if (route === "workspace") {
    return (
      <main className="wrap content">
        <p className="eyebrow">Starter workspace</p>
        <h1 id="page-title" tabIndex={-1}>
          Workspace
        </h1>
        <section className="panel" aria-labelledby="empty-title">
          <h2 id="empty-title">Nothing here yet</h2>
          <p>
            Start with one feature and replace this empty state. This route is
            public; it is not a signed-in area.
          </p>
        </section>
      </main>
    );
  }
  return (
    <main className="wrap content">
      <p className="eyebrow">Silsila Labs</p>
      <h1 id="page-title" tabIndex={-1}>
        A place to start.
      </h1>
      <p>
        A small landing page and workspace. Add the things your new app needs,
        not everything the last one did.
      </p>
      <a href="#/app" className="primary">
        Open workspace
      </a>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
