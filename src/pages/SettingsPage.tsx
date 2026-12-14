import type { ReactNode } from "react";
import { product } from "../product.ts";
import type { Theme } from "../settings.ts";

export function SettingsPage({
  theme,
  onTheme,
  children,
}: {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  children?: ReactNode;
}) {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Settings
          </h1>
          <p>How {product.name} looks, and a copy of your collection.</p>
        </div>
      </div>
      <section className="panel" aria-labelledby="appearance-title">
        <div className="panel-heading">
          <h2 id="appearance-title">Appearance</h2>
        </div>
        <div className="panel-body">
          <div className="segmented" role="group" aria-label="Theme">
            {(["light", "dark"] as const).map((option) => (
              <button
                key={option}
                type="button"
                className="segmented-btn"
                aria-pressed={theme === option}
                onClick={() => onTheme(option)}
              >
                {option === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </div>
        </div>
      </section>
      {children}
    </div>
  );
}
