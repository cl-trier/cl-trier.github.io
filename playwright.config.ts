import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./tests/browser",
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    workers: process.env.CI ? 2 : undefined,
    reporter: process.env.CI ? "github" : "list",
    use: {
        baseURL: "http://127.0.0.1:4321",
        browserName: "chromium",
        headless: true,
    },
    webServer: {
        command: "npm run preview -- --host 127.0.0.1 --port 4321 --strictPort",
        url: "http://127.0.0.1:4321/",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
    },
});
