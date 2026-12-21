import { expect, test } from "@playwright/test";
import {
    findMatches,
    getSearchTerms,
    markdownToText,
    matchesAll,
    scoreMatch,
    toSearchText,
} from "../../src/lib/search";

const matches = (text: string, query: string) => matchesAll(toSearchText(text), getSearchTerms(query));

test.describe("search matching", () => {
    test("umlauts match their spelled-out and accent-free forms", () => {
        for (const query of ["münker", "Muenker", "munker", "MÜNKER"]) {
            expect(matches("Simon Münker", query), query).toBe(true);
        }
        expect(matches("Johannes Höhmann", "hoehmann")).toBe(true);
        expect(matches("Straße", "strasse")).toBe(true);
        expect(matches("Simon Münker", "muenkel")).toBe(false);
    });

    test("terms of one or two characters only match at the start of a word", () => {
        expect(matches("explainable models", "ai")).toBe(false);
        expect(matches("AI and language", "ai")).toBe(true);
        expect(matches("agents and (AI)", "ai")).toBe(true);
        expect(matches("explainable models", "plain")).toBe(true);
    });

    test("every term has to match", () => {
        expect(matches("Social media simulation", "social sim")).toBe(true);
        expect(matches("Social media simulation", "social bias")).toBe(false);
    });

    test("title matches rank above matches in the body", () => {
        const terms = getSearchTerms("rettinger");
        const title = scoreMatch(toSearchText("Achim Rettinger"), toSearchText("Achim Rettinger Professor"), terms);
        const body = scoreMatch(toSearchText("KONVENS 2027"), toSearchText("KONVENS 2027 chaired by Rettinger"), terms);
        expect(title).toBeGreaterThan(body);
    });

    test("highlight ranges cover the matched source text", () => {
        const text = "by Simon Münker and Co";
        expect(findMatches(text, getSearchTerms("muenker")).map(([start, end]) => text.slice(start, end))).toEqual(["Münker"]);
        expect(findMatches(text, getSearchTerms("munker")).map(([start, end]) => text.slice(start, end))).toEqual(["Münker"]);
        expect(findMatches("Straße", getSearchTerms("strasse")).map(([start, end]) => "Straße".slice(start, end))).toEqual(["Straße"]);
    });
});

test.describe("search index text", () => {
    test("class names and other non-text props do not leak into the text", () => {
        const text = markdownToText([
            '<div class="not-prose grid [&>section]:my-0 gap-y-10">',
            '<Banner eyebrow="Proposal deadline" title="Workshops" class="mx-auto my-8" titleHref="https://example.org/">',
            "Plain **text**",
            "</Banner>",
            "</div>",
        ].join("\n"));
        expect(text).toBe("Proposal deadline Workshops Plain text");
    });
});

test.describe("search results", () => {
    const open = async (page: import("@playwright/test").Page, query: string) => {
        await page.goto("/");
        await page.getByRole("button", { name: /^Search site:/ }).click();
        const dialog = page.getByRole("dialog", { name: "Search" });
        await dialog.getByRole("searchbox").fill(query);
        await expect(dialog.getByRole("status")).toContainText(/\d+ results?/);
        return dialog;
    };

    test("a person is found by the transliterated spelling of their name", async ({ page }) => {
        for (const query of ["muenker", "münker", "munker"]) {
            const dialog = await open(page, query);
            await expect(dialog.getByRole("heading", { name: "Simon Münker", level: 3 }).first(), query).toBeVisible();
        }
    });

    test("the best match comes first, and its group before the others", async ({ page }) => {
        const dialog = await open(page, "Rettinger");
        const headings = dialog.locator("[data-search-results] h2, [data-search-results] h3");
        // group heading first, then the person whose name matches, before pages that only mention them
        await expect(headings.nth(0)).toHaveText(/People/);
        await expect(headings.nth(1)).toHaveText("Achim Rettinger");
    });

    test("class names from page sources are not searchable", async ({ page }) => {
        await page.goto("/");
        await page.getByRole("button", { name: /^Search site:/ }).click();
        const dialog = page.getByRole("dialog", { name: "Search" });
        await dialog.getByRole("searchbox").fill("gap-y-10");
        await expect(dialog.getByRole("status")).toContainText("No results");
    });

    test("arrow keys move from the field to the results, enter opens the best match", async ({ page }) => {
        const dialog = await open(page, "Rettinger");
        const input = dialog.getByRole("searchbox");
        const links = dialog.locator("[data-search-item] :is(h2, h3) a");

        await input.press("ArrowDown");
        await expect(links.first()).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(links.nth(1)).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("ArrowUp");
        await expect(input).toBeFocused();

        await input.press("Enter");
        await expect(page).toHaveURL(/\/people\/achim-rettinger\//);
    });
});

test.describe("search dialog", () => {
    test("is modal: the page behind is inert and focus stays inside", async ({ page }) => {
        await page.goto("/");
        const trigger = page.getByRole("button", { name: /^Search site:/ });
        await trigger.click();

        const dialog = page.getByRole("dialog", { name: "Search" });
        await expect(dialog).toBeVisible();
        expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(true);

        // past its last control focus leaves for the browser, it never lands on the page behind
        for (let i = 0; i < 25; i++) {
            await page.keyboard.press("Tab");
            const trapped = await dialog.evaluate((element) =>
                element.contains(document.activeElement) || document.activeElement === document.body);
            expect(trapped, `tab ${i + 1}`).toBe(true);
        }

        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test("closes on a click outside of it and restores focus to its opener", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto("/people/");
        const trigger = page.getByRole("button", { name: /^Search site:/ });
        await trigger.focus();
        await trigger.press("Enter");

        const dialog = page.getByRole("dialog", { name: "Search" });
        await expect(dialog).toBeVisible();
        // a click inside the padding of the dialog does not close it
        const box = (await dialog.boundingBox())!;
        await page.mouse.click(box.x + 8, box.y + box.height - 8);
        await expect(dialog).toBeVisible();

        await page.mouse.click(8, 900 - 8);
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test("the search button keeps its size next to the site name at every phone width", async ({ page }) => {
        for (const route of ["/", "/people/", "/publications/", "/konvens-2027/"]) {
            for (const width of [320, 360, 375, 390, 414, 430, 480, 540, 768]) {
                await page.setViewportSize({ width, height: 800 });
                await page.goto(route);
                const box = await page.locator('nav [data-search-open="true"]').boundingBox();
                const name = await page.locator("nav > div > a, nav > div > div > a").first().boundingBox();
                expect(box?.width, `${route} at ${width}px`).toBeGreaterThanOrEqual(44);
                expect(box?.height, `${route} at ${width}px`).toBeGreaterThanOrEqual(44);
                expect((name?.x ?? 0) + (name?.width ?? 0), `${route} at ${width}px: name overlaps search`).toBeLessThanOrEqual(box?.x ?? 0);
            }
        }
    });
});
