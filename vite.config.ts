import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { silsilaLocales } from "@silsilalabs/ui/vite-plugin";
import { supabaseConfigFrom } from "./src/backend.ts";

export default defineConfig(({ mode }) => {
  // Fail the build, before any asset is written, if the Supabase values are
  // half-set or a secret key would be embedded in the public bundle.
  supabaseConfigFrom({
    ...loadEnv(mode, process.cwd(), "VITE_"),
    ...process.env,
  });
  return {
    base: "./",
    plugins: [silsilaLocales(), react()],
  };
});
