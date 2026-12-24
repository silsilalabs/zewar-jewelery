// Finds the throwaway Supabase that `npm run supabase:start` runs in Docker on this machine.
import { execFileSync } from "node:child_process";

const local = new Set(["127.0.0.1", "localhost"]);

/** The local stack's addresses and browser key. Kept in the environment so workers reuse them. */
export function stack() {
  process.env.ZEWAR_E2E_STACK ??= read();
  const found = JSON.parse(process.env.ZEWAR_E2E_STACK);
  // These tests make accounts and pieces, so they must never reach a hosted project.
  for (const address of [found.api, found.mail]) {
    if (!local.has(new URL(address).hostname))
      throw new Error(
        `Sign-in tests only run against this machine: ${address}`,
      );
  }
  return found;
}

function read() {
  let out;
  try {
    out = execFileSync(
      "npm",
      ["run", "-s", "supabase", "--", "status", "-o", "json"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  } catch (error) {
    throw new Error(
      `The test database isn't running. Start Docker, then run "npm run supabase:start".\n${error.stderr ?? ""}`,
    );
  }
  const status = JSON.parse(
    out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1),
  );
  return JSON.stringify({
    api: status.API_URL,
    key: status.PUBLISHABLE_KEY,
    serverKey: status.SERVICE_ROLE_KEY,
    mail: status.MAILPIT_URL,
  });
}
