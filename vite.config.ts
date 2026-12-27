import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { silsilaLocales } from "@silsilalabs/ui/vite-plugin";
import type { Plugin } from "vite";
import { supabaseConfigFrom } from "./src/backend.ts";

/** Downloads the Supabase SDK alongside the app, rather than once the app asks for it. */
function preloadSupabase(): Plugin {
  return {
    name: "preload-supabase",
    transformIndexHtml(_html, { bundle }) {
      const sdk = Object.values(bundle ?? {}).find(
        (file) =>
          file.type === "chunk" &&
          file.facadeModuleId?.includes("/node_modules/@supabase/supabase-js/"),
      );
      if (!sdk) return [];
      return [
        {
          tag: "link",
          attrs: {
            rel: "modulepreload",
            crossorigin: true,
            href: `./${sdk.fileName}`,
          },
          injectTo: "head",
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => {
  // Fail the build, before any asset is written, if the Supabase values are
  // half-set or a secret key would be embedded in the public bundle.
  supabaseConfigFrom({
    ...loadEnv(mode, process.cwd(), "VITE_"),
    ...process.env,
  });
  return {
    base: "./",
    plugins: [silsilaLocales(), react(), preloadSupabase()],
  };
});
