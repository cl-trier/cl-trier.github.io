import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const dist = path.resolve("dist");

function htmlFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return htmlFiles(file);
        return entry.isFile() && entry.name.endsWith(".html") ? [file] : [];
    });
}

test("search cards are generated once and the index is lazy-loaded", async ({ page }) => {
    for (const file of htmlFiles(dist)) {
        const html = readFileSync(file, "utf8");
        expect(html, file).not.toContain("data-search-item");
        expect(html, file).not.toContain("<template data-search-index");
    }

    const resource = readFileSync(path.join(dist, "search-index.json"), "utf8");
    expect(resource).toContain("data-search-item");

    const requests: string[] = [];
    page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/search-index.json") requests.push(request.url());
    });
    await page.goto("/");
    expect(requests).toHaveLength(0);

    await page.getByRole("button", { name: /^Search site:/ }).click();
    await expect.poll(() => requests.length).toBe(1);
    await page.getByRole("searchbox").fill("empirical realism");
    await expect(page.getByRole("dialog", { name: "Search" }).getByRole("status")).toContainText("1 result");
});

test("search retries after a transient index failure", async ({ page }) => {
    let attempts = 0;
    await page.route("**/search-index.json", async (route) => {
        attempts += 1;
        if (attempts === 1) {
            await route.fulfill({ status: 503, body: "temporarily unavailable" });
            return;
        }
        await route.continue();
    });

    await page.goto("/");
    const trigger = page.getByRole("button", {
        name: "Search pages, people, projects, and publications",
        exact: true,
    });
    await trigger.click();
    await expect(page.getByRole("dialog").getByRole("status")).toContainText("temporarily unavailable");
    await page.getByRole("button", { name: /close/ }).click();

    await trigger.click();
    await page.getByRole("searchbox").fill("empirical realism");
    await expect(page.getByRole("dialog").getByRole("status")).toContainText("1 result");
    expect(attempts).toBe(2);
});

test("every valid non-empty search URL state opens search", async ({ page }) => {
    const states = [
        ["q=empirical", "searchbox", "empirical"],
        ["year=2026", "year", "2026"],
        ["person=simon-muenker", "person", "simon-muenker"],
        ["project=2023--twon", "project", "2023--twon"],
        ["topic=social-simulation", "topic", "social-simulation"],
    ] as const;

    for (const [query, control, value] of states) {
        await page.goto(`/?${query}`);
        const dialog = page.getByRole("dialog", { name: "Search" });
        await expect(dialog).toBeVisible();
        if (control === "searchbox") {
            await expect(dialog.getByRole("searchbox")).toHaveValue(value);
        } else {
            await expect(dialog.locator(`[data-search-filter="${control}"]`)).toHaveValue(value);
        }
    }
});

test("inner search is icon-only and remains clearly labelled at every size", async ({ page }) => {
    await page.goto("/");
    const homepageTrigger = page.getByRole("button", {
        name: "Search pages, people, projects, and publications",
        exact: true,
    });
    const homepageWidth = (await homepageTrigger.boundingBox())?.width ?? 0;

    for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto("/people/");
        const innerTrigger = page.getByRole("button", {
            name: /Search site: Search pages, people, projects, and publications/,
        });
        const label = innerTrigger.locator("span");
        await expect(label).toBeHidden();
        const innerWidth = (await innerTrigger.boundingBox())?.width ?? 0;
        expect(innerWidth).toBeLessThan(homepageWidth / 2);
    }
});

test("filters are hidden on phones, where a filter set by the URL still applies and can be cleared", async ({ page }) => {
    await page.setViewportSize({ width: 639, height: 844 });
    await page.goto("/?year=2025");
    const dialog = page.getByRole("dialog", { name: "Search" });
    const filters = dialog.locator("[data-search-filters]");
    await expect(dialog).toBeVisible();
    await expect(filters).toBeHidden();
    await expect(dialog.locator("[data-search-item]").first()).toBeVisible();

    await dialog.getByRole("button", { name: "Clear search and filters" }).click();
    await expect(dialog.locator("[data-search-item]")).toHaveCount(0);

    await page.setViewportSize({ width: 640, height: 844 });
    await expect(filters).toBeVisible();
});

test("a topic tag further down opens search at the top of the page, closing returns to the tag", async ({ page }) => {
    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/publications/");
        const tag = page.locator("main a[data-search-topic]:visible").last();
        await tag.scrollIntoViewIfNeeded();
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
        // the page scrolls smoothly, wait until it has settled
        await tag.click({ trial: true });
        const before = await page.evaluate(() => window.scrollY);

        await tag.click();
        const dialog = page.getByRole("dialog", { name: "Search" });
        await expect(dialog).toBeVisible();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeInViewport();

        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
    }
});

test("cloned results retain logical headings and accessible highlights", async ({ page }) => {
    await page.goto("/?q=empirical");
    const results = page.locator("[data-search-results]");
    const mark = results.locator("mark").first();
    await expect(mark).toBeVisible();

    const ratio = await mark.evaluate((element) => {
        const rgb = (color: string) => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const context = canvas.getContext("2d")!;
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const luminance = (color: string) => {
            const channels = rgb(color).map((value) => {
                const channel = value / 255;
                return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            });
            return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
        };
        const style = getComputedStyle(element);
        const values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);

    const levels = await results.locator("h1, h2, h3, h4, h5, h6").evaluateAll((headings) =>
        headings.map((heading) => Number(heading.tagName.slice(1)))
    );
    expect(levels.length).toBeGreaterThan(0);
    expect(levels).not.toContain(4);
    for (let index = 1; index < levels.length; index++) {
        expect(levels[index]).toBeLessThanOrEqual(levels[index - 1] + 1);
    }
});
