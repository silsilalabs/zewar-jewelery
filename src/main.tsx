import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@silsilalabs/ui/styles.css";
import { Banner, Button, ThemeProvider } from "@silsilalabs/ui";
import {
  AccountPage,
  AuthScreen,
  DemoAccountPage,
  signOut,
  useSession,
} from "./Account.tsx";
import { DEMO_WHO, Shell, whoFor } from "./Shell.tsx";
import { demoHoldings } from "./demo.ts";
import { createDemoStore } from "./demoStore.ts";
import { createMemoryHoldings } from "./holdingStore.ts";
import type { HoldingStore } from "./holdingStore.ts";
import type { PieceStore } from "./store.ts";
import { product } from "./product.ts";
import { hrefFor, oppositeTheme, routeFrom, themeFrom } from "./settings.ts";
import type { Route } from "./settings.ts";
import { useAccountStore } from "./useAccountStore.ts";
import { useHoldings } from "./useHoldings.ts";
import { usePieces } from "./usePieces.ts";
import { useStockPrices } from "./useStockPrices.ts";
import { useRates } from "./useRates.ts";
import { DataPanel } from "./pages/DataPanel.tsx";
import { MovePanel } from "./pages/MovePanel.tsx";
import { ConnectedApps } from "./pages/ConnectedApps.tsx";
import { InvestmentDetail } from "./pages/InvestmentDetail.tsx";
import { InvestmentForm } from "./pages/InvestmentForm.tsx";
import { InvestmentsPage } from "./pages/Investments.tsx";
import { ManyInvestments } from "./pages/ManyInvestments.tsx";
import { ManyPieces } from "./pages/ManyPieces.tsx";
import { PieceDetail } from "./pages/PieceDetail.tsx";
import { PieceForm } from "./pages/PieceForm.tsx";
import { PiecesPage } from "./pages/Pieces.tsx";
import { PortfolioPage } from "./pages/Portfolio.tsx";
import { RatesPage } from "./pages/RatesPage.tsx";
import { StockPricesPanel } from "./pages/StockPricesPanel.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { ZakatPage } from "./pages/ZakatPage.tsx";
import "../brand/theme.css";
import "./styles.css";

// The demo lasts for this tab: a reload starts the sample collection afresh.
const DEMO_KEY = `${product.storagePrefix}-demo`;

type DemoStores = { pieces: PieceStore; holdings: HoldingStore };

function createDemo(): DemoStores {
  return {
    pieces: createDemoStore(),
    holdings: createMemoryHoldings(demoHoldings(new Date())),
  };
}

function demoWasOn(): boolean {
  try {
    return sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDemo(on: boolean) {
  try {
    if (on) sessionStorage.setItem(DEMO_KEY, "1");
    else sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // The demo still works for this page without storage.
  }
}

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
  manyPieces: "Add many pieces",
  piece: "Piece",
  edit: "Edit piece",
  investments: "Investments",
  newInvestment: "Add an investment",
  manyInvestments: "Add many investment records",
  investment: "Investment",
  editInvestment: "Edit investment",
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
  const [demoStore, setDemoStore] = useState<DemoStores | null>(() =>
    demoWasOn() ? createDemo() : null,
  );
  // A real session always wins over the demo.
  const demo = auth.session ? null : demoStore;
  const rates = useRates(demo !== null);
  const pieces = usePieces(
    demo?.pieces ?? choice.store,
    demo ? "device" : choice.where,
  );
  const holdings = useHoldings(
    demo?.holdings ?? choice.holdings,
    demo ? "device" : choice.where,
  );
  const stockPrices = useStockPrices(
    auth.session,
    holdings.holdings,
    holdings.reload,
  );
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
    try {
      localStorage.setItem(product.themeStorageKey, theme);
    } catch {
      // The UI remains usable in browsers that disallow storage.
    }
  }, [theme]);
  const toggleTheme = () => setTheme(oppositeTheme(theme));
  useEffect(() => {
    if (auth.session && demoStore) {
      setDemoStore(null);
      rememberDemo(false);
    }
  }, [auth.session, demoStore]);
  function startDemo() {
    setDemoStore(createDemo());
    rememberDemo(true);
    location.hash = hrefFor({ name: "portfolio" });
  }
  function leaveDemo() {
    setDemoStore(null);
    rememberDemo(false);
    location.hash = hrefFor({ name: "landing" });
  }

  let content;
  if (auth.choosingPassword || (!auth.session && !demo)) {
    // Signed out and not in the demo, every address shows the sign-in screen.
    // A password reset link also stops here first.
    const reason =
      route.name === "landing" || route.name === "account"
        ? undefined
        : `Sign in to see your collection. ${product.name} keeps your records in your account.`;
    content = (
      <AuthScreen
        {...auth}
        reason={reason}
        theme={theme}
        onToggleTheme={toggleTheme}
        onDemo={startDemo}
      />
    );
  } else {
    const session = auth.session ?? null;
    let page;
    switch (route.name) {
      case "pieces":
        page = <PiecesPage pieces={pieces} rates={rates} />;
        break;
      case "new":
        page = <PieceForm key="new" id={null} pieces={pieces} />;
        break;
      case "manyPieces":
        page = <ManyPieces pieces={pieces} />;
        break;
      case "edit":
        page = <PieceForm key={route.id} id={route.id} pieces={pieces} />;
        break;
      case "piece":
        page = <PieceDetail id={route.id} pieces={pieces} rates={rates} />;
        break;
      case "investments":
        page = <InvestmentsPage holdings={holdings} prices={stockPrices} />;
        break;
      case "manyInvestments":
        page = <ManyInvestments holdings={holdings} />;
        break;
      case "newInvestment":
        page = (
          <InvestmentForm
            key="new"
            id={null}
            holdings={holdings}
            prices={stockPrices}
          />
        );
        break;
      case "editInvestment":
        page = (
          <InvestmentForm
            key={route.id}
            id={route.id}
            holdings={holdings}
            prices={stockPrices}
          />
        );
        break;
      case "investment":
        page = (
          <InvestmentDetail key={route.id} id={route.id} holdings={holdings} />
        );
        break;
      case "rates":
        page = <RatesPage rates={rates} />;
        break;
      case "zakat":
        page = (
          <ZakatPage
            key={demo ? "demo" : "account"}
            pieces={pieces}
            holdings={holdings}
            rates={rates}
            demo={demo !== null}
          />
        );
        break;
      case "account":
        page = !session ? (
          <DemoAccountPage onLeave={leaveDemo} />
        ) : (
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
            {session && <StockPricesPanel prices={stockPrices} />}
            {(demo ?? choice.store) && (
              <DataPanel pieces={pieces} holdings={holdings} />
            )}
          </SettingsPage>
        );
        break;
      default:
        page = (
          <PortfolioPage pieces={pieces} rates={rates} holdings={holdings} />
        );
    }

    content = (
      <>
        <Shell
          route={route}
          title={titles[route.name] || titles.portfolio}
          who={session ? whoFor(session.user.email) : DEMO_WHO}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSignOut={session ? signOut : leaveDemo}
          banner={
            session ? undefined : (
              <Banner
                tone="info"
                className="demo-banner"
                action={
                  <Button variant="secondary" size="sm" onClick={leaveDemo}>
                    Sign in to save
                  </Button>
                }
              >
                You're exploring sample records. Changes last until you leave.
              </Banner>
            )
          }
        >
          {page}
        </Shell>
      </>
    );
  }

  return (
    <ThemeProvider
      brand="zewar"
      theme={theme}
      messages={{ app: product.name, appFull: product.fullName }}
    >
      {content}
    </ThemeProvider>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
