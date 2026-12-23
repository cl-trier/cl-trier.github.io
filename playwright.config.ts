import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./tests/browser",
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    workers: process.env.CI ? 2 : undefined,
    reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL: "http://127.0.0.1:4321",
        browserName: "chromium",
        headless: true,
        trace: "on-first-retry",
    },
    webServer: {
        // --ignore-lock keeps the server in the foreground: under a coding agent astro would send it to the background,
        // which playwright takes for a crash
        command: "npm run preview -- --host 127.0.0.1 --port 4321 --strictPort --ignore-lock",
        url: "http://127.0.0.1:4321/",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
    },
});
