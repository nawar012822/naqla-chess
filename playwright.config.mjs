import { defineConfig } from "@playwright/test";

// BASE_URL defaults to the test site. Locally: `npm run build && npx vite preview` then
// BASE_URL=http://localhost:4173 npm run e2e
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.BASE_URL ?? "https://naqla-chess-test.pages.dev", viewport: { width: 390, height: 844 } },
});
