import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Account, useSession } from "./Account.tsx";
import { product } from "./product.ts";
import brandIcon from "../brand/logo/zewar.svg";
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
};

const nav: { route: Route; label: string; matches: Route["name"][] }[] = [
  { route: { name: "portfolio" }, label: "Portfolio", matches: ["portfolio"] },
  {
    route: { name: "pieces" },
    label: "Pieces",
    matches: ["pieces", "piece", "new", "edit"],
  },
  { route: { name: "rates" }, label: "Rates", matches: ["rates"] },
  { route: { name: "zakat" }, label: "Zakat", matches: ["zakat"] },
  { route: { name: "account" }, label: "Account", matches: ["account"] },
];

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
  const nextTheme = oppositeTheme(theme);

  // Everything but the landing and the account page needs a signed-in account.
  const signedOut = auth.session === null;
  let page;
  if (signedOut && route.name !== "landing" && route.name !== "account") {
    page = (
      <Account
        {...auth}
        reason={`Sign in to see your collection. ${product.name} keeps your pieces in your account.`}
      />
    );
  } else
    switch (route.name) {
      case "portfolio":
        page = <PortfolioPage pieces={pieces} rates={rates} />;
        break;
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
          <Account {...auth}>
            {/* These read and write the account, so they wait for a signed-in, ready store. */}
            {auth.session && choice.store && (
              <>
                <MovePanel pieces={pieces} />
                <DataPanel pieces={pieces} />
                <ConnectedApps session={auth.session} />
              </>
            )}
          </Account>
        );
        break;
      default:
        page = <Landing signedIn={Boolean(auth.session)} />;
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
      <header className="page-header wrap">
        <a className="brand-mark" href="#/">
          <img
            className="brand-icon"
            src={brandIcon}
            alt=""
            width={32}
            height={32}
          />
          {product.name}
        </a>
        <nav aria-label="Main navigation">
          {nav.map((item) => (
            <a
              key={item.label}
              href={hrefFor(item.route)}
              aria-current={
                item.matches.includes(route.name) ? "page" : undefined
              }
            >
              {item.label}
            </a>
          ))}
        </nav>
        <button
          type="button"
          className="theme-button"
          onClick={() => setTheme(nextTheme)}
        >
          Use {nextTheme} theme
        </button>
      </header>
      {page}
    </>
  );
}

function Landing({ signedIn }: { signedIn: boolean }) {
  return (
    <main className="wrap content landing">
      <p className="eyebrow">Silsila Labs</p>
      <h1 id="page-title" tabIndex={-1}>
        {product.tagline}
      </h1>
      <p>
        {product.name} keeps a record of every piece of gold and jewellery you
        own: its karat and weight, when and where you bought it, what you paid,
        its condition and photos. It values the whole collection at today's gold
        rate and shows how it stands against what you spent.
      </p>
      <p>
        Sign in and your collection is kept in your account, so it's there on
        any device.
      </p>
      {signedIn ? (
        <a href="#/app" className="primary">
          Open your portfolio
        </a>
      ) : (
        <a href="#/account" className="primary">
          Sign in to start
        </a>
      )}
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
