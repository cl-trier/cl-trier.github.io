import { readdirSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const dist = path.resolve("dist");

function htmlFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return htmlFiles(file);
        return entry.isFile() && entry.name.endsWith(".html") ? [file] : [];
    });
}

function routeFor(file: string): string {
    const relative = path.relative(dist, file).split(path.sep).join("/");
    if (relative === "404.html") return "/404.html";
    return `/${relative.replace(/index\.html$/, "")}`;
}

const routes = htmlFiles(dist).map(routeFor).sort();
const viewportWidths = [320, 375, 768, 1024, 1280];
const accessibilityTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];

async function expectNoAxeViolations(page: Page) {
    const results = await new AxeBuilder({ page }).withTags(accessibilityTags).analyze();
    const message = results.violations
        .map(({ id, impact, description, nodes }) =>
            `${id} (${impact}): ${description}\n${nodes.map(({ target }) => `  ${target.join(", ")}`).join("\n")}`,
        )
        .join("\n");
    expect(results.violations, message).toEqual([]);
}

test.describe("Generated routes", () => {
    for (const route of routes) {
        test(`loads ${route}`, async ({ page }) => {
            const response = await page.goto(route);

            expect(response?.status(), `${route} should load successfully`).toBe(200);
            await expect(page.locator("main")).toHaveCount(1);
            await expect(page.locator("main h1")).toHaveCount(1);
        });
    }
});

test.describe("Responsive layout", () => {
    for (const route of routes) {
        for (const width of viewportWidths) {
            test(`${route} has no horizontal overflow at ${width}px`, async ({ page }) => {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(route);

                const layout = await page.evaluate(() => ({
                    clientWidth: document.documentElement.clientWidth,
                    scrollWidth: Math.max(
                        document.documentElement.scrollWidth,
                        document.body.scrollWidth,
                    ),
                }));

                expect(
                    layout.scrollWidth,
                    `${route} overflows at ${width}px (${layout.scrollWidth}px content)`,
                ).toBeLessThanOrEqual(layout.clientWidth);
            });
        }
    }
});

test.describe("Accessibility", () => {
    for (const route of routes) {
        test(`${route} has no axe violations`, async ({ page }) => {
            await page.goto(route);
            await expectNoAxeViolations(page);
        });
    }
});

test("mobile navigation works with the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/");

    const menu = page.locator("nav[aria-label='Primary navigation'] details");
    const summary = menu.locator("summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveJSProperty("open", true);

    await page.keyboard.press("Tab");
    const focusIsInsideMenu = await menu.locator("a").evaluateAll((links) =>
        links.some((link) => link === document.activeElement),
    );
    expect(focusIsInsideMenu).toBe(true);

    const submenuToggle = menu.locator("[data-submenu-toggle]").first();
    await submenuToggle.focus();
    await page.keyboard.press("Enter");
    await expect(submenuToggle).toHaveAttribute("aria-expanded", "true");
    await expect(menu.locator("ul.mobile-submenu").first()).toBeVisible();
    await expectNoAxeViolations(page);

    await page.keyboard.press("Enter");
    await expect(submenuToggle).toHaveAttribute("aria-expanded", "false");
    await menu.locator("a").first().focus();
    await page.keyboard.press("Shift+Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveJSProperty("open", false);
});

test("search opens, receives focus, and closes with the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/");

    const dialog = page.getByRole("dialog", { name: "Search" });
    const trigger = page.getByRole("button", { name: /Search pages, people, projects, and publications/ });
    const input = page.getByRole("searchbox");

    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await expectNoAxeViolations(page);

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();

    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
});
