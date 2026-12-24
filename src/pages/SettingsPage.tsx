import type { ReactNode } from "react";
import {
  Panel,
  PanelBody,
  PanelHeading,
  SegmentedControl,
} from "@silsilalabs/ui";
import { product } from "../product.ts";
import { PageHeader } from "../ui.tsx";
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
      <PageHeader
        title="Settings"
        description={`How ${product.name} looks, where prices come from, and a copy of your records.`}
      />
      <Panel aria-labelledby="appearance-title">
        <PanelHeading title={<span id="appearance-title">Appearance</span>} />
        <PanelBody>
          <SegmentedControl
            aria-label="Theme"
            value={theme}
            onChange={(next) => onTheme(next as Theme)}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </PanelBody>
      </Panel>
      {children}
    </div>
  );
}
