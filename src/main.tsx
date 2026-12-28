import { StrictMode, Suspense, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createRoot } from "react-dom/client";
import "@silsilalabs/ui/styles.css";
import {
  Banner,
  Button,
  ErrorBoundary,
  Inline,
  Spinner,
  Text,
  ThemeProvider,
} from "@silsilalabs/ui";
import { signOut, useSession } from "./session.ts";
import { DEMO_WHO, Shell, whoFor } from "./Shell.tsx";
import { demoHoldings } from "./demo.ts";
import { createDemoStore } from "./demoStore.ts";
import { createMemoryHoldings } from "./holdingStore.ts";
import type { HoldingStore } from "./holdingStore.ts";
import { lazyPage } from "./lazyPage.tsx";
import { forgetCopies } from "./savedCopy.ts";
import { savedThumbs } from "./savedThumbs.ts";
import type { PieceStore } from "./store.ts";
import { lastSignedIn } from "./supabase.ts";
import { product } from "./product.ts";
import { hrefFor, oppositeTheme, routeFrom, themeFrom } from "./settings.ts";
import type { Route } from "./settings.ts";
import { useAccountStore } from "./useAccountStore.ts";
import { useHoldings } from "./useHoldings.ts";
import { usePieces } from "./usePieces.ts";
import { useStockPrices } from "./useStockPrices.ts";
import { useRates } from "./useRates.ts";
import { PortfolioPage } from "./pages/Portfolio.tsx";
import "../brand/theme.css";
import "./styles.css";

const AuthScreen = lazyPage(() =>
  import("./Account.tsx").then((m) => m.AuthScreen),
);
const AccountPage = lazyPage(() =>
  import("./Account.tsx").then((m) => m.AccountPage),
);
const DemoAccountPage = lazyPage(() =>
  import("./Account.tsx").then((m) => m.DemoAccountPage),
);
const PiecesPage = lazyPage(() =>
  import("./pages/Pieces.tsx").then((m) => m.PiecesPage),
);
const PieceDetail = lazyPage(() =>
  import("./pages/PieceDetail.tsx").then((m) => m.PieceDetail),
);
const PieceForm = lazyPage(() =>
  import("./pages/PieceForm.tsx").then((m) => m.PieceForm),
);
const InvestmentsPage = lazyPage(() =>
  import("./pages/Investments.tsx").then((m) => m.InvestmentsPage),
);
const InvestmentDetail = lazyPage(() =>
  import("./pages/InvestmentDetail.tsx").then((m) => m.InvestmentDetail),
);
const InvestmentForm = lazyPage(() =>
  import("./pages/InvestmentForm.tsx").then((m) => m.InvestmentForm),
);
const ManyPieces = lazyPage(() =>
  import("./pages/ManyPieces.tsx").then((m) => m.ManyPieces),
);
const ManyInvestments = lazyPage(() =>
  import("./pages/ManyInvestments.tsx").then((m) => m.ManyInvestments),
);
const RatesPage = lazyPage(() =>
  import("./pages/RatesPage.tsx").then((m) => m.RatesPage),
);
const ZakatPage = lazyPage(() =>
  import("./pages/ZakatPage.tsx").then((m) => m.ZakatPage),
);
const SettingsPage = lazyPage(() =>
  import("./pages/SettingsPage.tsx").then((m) => m.SettingsPage),
);
const StockPricesPanel = lazyPage(() =>
  import("./pages/StockPricesPanel.tsx").then((m) => m.StockPricesPanel),
);
const DataPanel = lazyPage(() =>
  import("./pages/DataPanel.tsx").then((m) => m.DataPanel),
);
const MovePanel = lazyPage(() =>
  import("./pages/MovePanel.tsx").then((m) => m.MovePanel),
);
const ConnectedApps = lazyPage(() =>
  import("./pages/ConnectedApps.tsx").then((m) => m.ConnectedApps),
);

/** The other pages, in the order people are likely to open them. */
const OTHER_PAGES = [
  PiecesPage,
  InvestmentsPage,
  PieceDetail,
  InvestmentDetail,
  PieceForm,
  InvestmentForm,
  ManyPieces,
  ManyInvestments,
  ZakatPage,
  RatesPage,
  AccountPage,
  DemoAccountPage,
  SettingsPage,
  StockPricesPanel,
  DataPanel,
  MovePanel,
  ConnectedApps,
];

/** Fetches the other pages once the first is up, so opening one doesn't wait. */
async function preloadPages() {
  for (const page of OTHER_PAGES) await page.preload();
}

// The first page is asked for right away, without waiting for the app to draw around it.
const FIRST_PAGES: Partial<Record<Route["name"], () => Promise<unknown>>> = {
  pieces: PiecesPage.preload,
  piece: PieceDetail.preload,
  investments: InvestmentsPage.preload,
  investment: InvestmentDetail.preload,
  zakat: ZakatPage.preload,
  rates: RatesPage.preload,
};
void (lastSignedIn()
  ? FIRST_PAGES[routeFrom(location.hash).name]?.()
  : AuthScreen.preload());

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

function PageLoading() {
  return (
    <div className="page">
      <Inline gap="3" align="center" role="status">
        <Spinner size="sm" decorative />
        <Text tone="muted">Loading…</Text>
      </Inline>
    </div>
  );
}

/**
 * Starts each newly opened page at its top, with its title focused. It sits beside the page
 * inside Suspense, so it waits for a page that's still downloading.
 */
function Arrival({
  href,
  last,
}: {
  href: string;
  /** The address last arrived at. Kept by the app, since each page gets its own Suspense. */
  last: RefObject<string>;
}) {
  useEffect(() => {
    if (last.current === href) return;
    last.current = href;
    window.scrollTo(0, 0);
    document.getElementById("page-title")?.focus();
  }, [href, last]);
  return null;
}

function App() {
  const [route, setRoute] = useState(() => routeFrom(location.hash));
  const arrived = useRef(hrefFor(route));
  const auth = useSession();
  // Until the session is checked, whoever was here last sees what this device kept for them.
  const person = auth.session?.user ?? auth.expected;
  const choice = useAccountStore(auth.session, auth.expected?.id);
  const [demoStore, setDemoStore] = useState<DemoStores | null>(() =>
    demoWasOn() ? createDemo() : null,
  );
  // A real session always wins over the demo.
  const demo = person ? null : demoStore;
  const rates = useRates(demo !== null);
  const pieces = usePieces(
    demo?.pieces ?? choice.store,
    demo ? "device" : choice.where,
    demo ? null : choice.copies?.pieces,
  );
  const holdings = useHoldings(
    demo?.holdings ?? choice.holdings,
    demo ? "device" : choice.where,
    demo ? null : choice.copies?.holdings,
  );
  // Only lists and totals are shown from a kept copy. Pages that change a record wait for the
  // account's own, so an old copy never overwrites a change made on another device.
  const freshPieces = pieces.saved ? { ...pieces, pieces: null } : pieces;
  const freshHoldings = holdings.saved
    ? { ...holdings, holdings: null }
    : holdings;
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
  useEffect(() => {
    // Signed out, here or in another tab. A failed check alone keeps the session and the copies.
    if (auth.session === null && !lastSignedIn()) {
      forgetCopies();
      void savedThumbs.forget();
    }
  }, [auth.session]);
  useEffect(() => {
    if (!person && !demo) return;
    const timer = setTimeout(() => void preloadPages(), 1500);
    return () => clearTimeout(timer);
  }, [!person && !demo]);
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
  if (auth.choosingPassword || (!person && !demo)) {
    // Signed out and not in the demo, every address shows the sign-in screen.
    // A password reset link also stops here first.
    const reason =
      route.name === "landing" || route.name === "account"
        ? undefined
        : `Sign in to see your collection. ${product.name} keeps your records in your account.`;
    content = (
      <Suspense fallback={null}>
        <AuthScreen
          {...auth}
          reason={reason}
          theme={theme}
          onToggleTheme={toggleTheme}
          onDemo={startDemo}
        />
      </Suspense>
    );
  } else {
    const session = auth.session ?? null;
    let page;
    switch (route.name) {
      case "pieces":
        page = <PiecesPage pieces={pieces} rates={rates} />;
        break;
      case "new":
        page = <PieceForm key="new" id={null} pieces={freshPieces} />;
        break;
      case "manyPieces":
        page = <ManyPieces pieces={freshPieces} />;
        break;
      case "edit":
        page = <PieceForm key={route.id} id={route.id} pieces={freshPieces} />;
        break;
      case "piece":
        page = <PieceDetail id={route.id} pieces={freshPieces} rates={rates} />;
        break;
      case "investments":
        page = <InvestmentsPage holdings={holdings} prices={stockPrices} />;
        break;
      case "manyInvestments":
        page = <ManyInvestments holdings={freshHoldings} />;
        break;
      case "newInvestment":
        page = (
          <InvestmentForm
            key="new"
            id={null}
            holdings={freshHoldings}
            prices={stockPrices}
          />
        );
        break;
      case "editInvestment":
        page = (
          <InvestmentForm
            key={route.id}
            id={route.id}
            holdings={freshHoldings}
            prices={stockPrices}
          />
        );
        break;
      case "investment":
        page = (
          <InvestmentDetail
            key={route.id}
            id={route.id}
            holdings={freshHoldings}
          />
        );
        break;
      case "rates":
        page = <RatesPage rates={rates} />;
        break;
      case "zakat":
        page = (
          <ZakatPage
            key={demo ? "demo" : "account"}
            pieces={freshPieces}
            holdings={freshHoldings}
            rates={rates}
            demo={demo !== null}
          />
        );
        break;
      case "account":
        page = !person ? (
          <DemoAccountPage onLeave={leaveDemo} />
        ) : (
          <AccountPage email={person.email} onSignOut={signOut}>
            {/* These read and write the account, so they wait for a ready store. */}
            {session && choice.store && (
              <>
                <MovePanel pieces={freshPieces} />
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
              <DataPanel pieces={freshPieces} holdings={freshHoldings} />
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
          who={person ? whoFor(person.email) : DEMO_WHO}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSignOut={person ? signOut : leaveDemo}
          banner={
            person ? undefined : (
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
          <ErrorBoundary resetKeys={[hrefFor(route)]}>
            <Suspense key={route.name} fallback={<PageLoading />}>
              {page}
              <Arrival href={hrefFor(route)} last={arrived} />
            </Suspense>
          </ErrorBoundary>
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
