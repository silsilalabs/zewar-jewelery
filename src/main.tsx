import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AccountPage, AuthScreen, signOut, useSession } from "./Account.tsx";
import { Shell } from "./Shell.tsx";
import { product } from "./product.ts";
import { hrefFor, oppositeTheme, routeFrom, themeFrom } from "./settings.ts";
import type { Route } from "./settings.ts";
import { useAccountStore } from "./useAccountStore.ts";
import { usePieces } from "./usePieces.ts";
import { useRates } from "./useRates.ts";
import { DataPanel } from "./pages/DataPanel.tsx";
import { MovePanel } from "./pages/MovePanel.tsx";
import { ConnectedApps } from "./pages/ConnectedApps.tsx";
import { PieceDetail } from "./pages/PieceDetail.tsx";
import { PieceForm } from "./pages/PieceForm.tsx";
import { PiecesPage } from "./pages/Pieces.tsx";
import { PortfolioPage } from "./pages/Portfolio.tsx";
import { RatesPage } from "./pages/RatesPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { ZakatPage } from "./pages/ZakatPage.tsx";
import "./silsila-tokens.css";
import "../brand/theme.css";
import "./styles.css";

function readSavedTheme(): string | null {
  try {
    return localStorage.getItem(product.themeStorageKey);
  } catch {
    return null;
  }
}

const titles: Record<Route["name"], string> = {
  landing: "",
  portfolio: "Portfolio",
  pieces: "Pieces",
  new: "Add a piece",
  piece: "Piece",
  edit: "Edit piece",
  rates: "Rates",
  zakat: "Zakat",
  account: "Account",
  settings: "Settings",
};

function App() {
  const [route, setRoute] = useState(() => routeFrom(location.hash));
  const previousRoute = useRef(hrefFor(route));
  const auth = useSession();
  const choice = useAccountStore(auth.session);
  const pieces = usePieces(choice.store, choice.where);
  const rates = useRates();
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
    const title = titles[route.name];
    document.title = title ? `${title} | ${product.name}` : product.fullName;
    const href = hrefFor(route);
    if (previousRoute.current !== href) {
      window.scrollTo(0, 0);
      document.getElementById("page-title")?.focus();
      previousRoute.current = href;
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
  const toggleTheme = () => setTheme(oppositeTheme(theme));

  // Signed out, every address shows the sign-in screen.
  if (!auth.session) {
    const reason =
      route.name === "landing" || route.name === "account"
        ? undefined
        : `Sign in to see your collection. ${product.name} keeps your pieces in your account.`;
    return (
      <AuthScreen
        {...auth}
        reason={reason}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const session = auth.session;
  let page;
  switch (route.name) {
    case "pieces":
      page = <PiecesPage pieces={pieces} rates={rates} />;
      break;
    case "new":
      page = <PieceForm key="new" id={null} pieces={pieces} />;
      break;
    case "edit":
      page = <PieceForm key={route.id} id={route.id} pieces={pieces} />;
      break;
    case "piece":
      page = <PieceDetail id={route.id} pieces={pieces} rates={rates} />;
      break;
    case "rates":
      page = <RatesPage rates={rates} />;
      break;
    case "zakat":
      page = <ZakatPage pieces={pieces} rates={rates} />;
      break;
    case "account":
      page = (
        <AccountPage session={session} onSignOut={signOut}>
          {/* These read and write the account, so they wait for a ready store. */}
          {choice.store && (
            <>
              <MovePanel pieces={pieces} />
              <ConnectedApps session={session} />
            </>
          )}
        </AccountPage>
      );
      break;
    case "settings":
      page = (
        <SettingsPage theme={theme} onTheme={setTheme}>
          {choice.store && <DataPanel pieces={pieces} />}
        </SettingsPage>
      );
      break;
    default:
      page = <PortfolioPage pieces={pieces} rates={rates} />;
  }

  return (
    <>
      <a
        className="skip-link"
        href="#page-title"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("page-title")?.focus();
        }}
      >
        Skip to content
      </a>
      <Shell
        route={route}
        title={titles[route.name] || titles.portfolio}
        email={session.user.email}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignOut={signOut}
      >
        {page}
      </Shell>
    </>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
