import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("person profiles lead with identity on mobile and become a desktop profile layout", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/people/simon-muenker/");

    const profile = page.locator("main article[id^='person-']");
    const heading = profile.getByRole("heading", { level: 1 });
    const portrait = profile.getByRole("img", { name: /Portrait of/ });
    const portraitElement = await portrait.elementHandle();
    const identityPrecedesPortrait = await heading.evaluate((identity, image) =>
        Boolean(identity.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING),
    portraitElement);
    const mobileLayout = await Promise.all([
        heading.boundingBox(),
        portrait.boundingBox(),
        heading.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
    ]);

    expect(identityPrecedesPortrait).toBe(true);
    expect(mobileLayout[0]!.y).toBeLessThan(mobileLayout[1]!.y);
    expect(mobileLayout[2]).toBeGreaterThanOrEqual(30);
    expect(mobileLayout[2]).toBeLessThanOrEqual(36);

    await page.setViewportSize({ width: 1280, height: 900 });
    const desktopHeading = await heading.boundingBox();
    const desktopPortrait = await portrait.boundingBox();
    expect(desktopPortrait!.x).toBeLessThan(desktopHeading!.x);
    expect(Math.abs(desktopPortrait!.y - desktopHeading!.y)).toBeLessThan(8);
});

test("QuickNav stays available on a long route and provides a return to top", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/konvens-2027/calls/");

    const quickNav = page.locator("[data-quick-nav]");
    await page.locator("#submission").scrollIntoViewIfNeeded();
    await expect(quickNav).toBeInViewport();
    await expect(quickNav.locator("summary")).toBeVisible();
    await expect(quickNav.getByRole("link", { name: "Return to the top of the page" })).toBeVisible();

    await quickNav.getByRole("link", { name: "Return to the top of the page" }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(200);

    await quickNav.locator("summary").click();
    await expect(quickNav.getByRole("navigation", { name: "on this page" })).toBeVisible();

    await quickNav.getByRole("navigation", { name: "on this page" })
        .getByRole("link", { name: "Submission", exact: true })
        .click();
    await expect(quickNav.locator("details")).not.toHaveAttribute("open");
});

test("404 offers search-first and direct recovery routes", async ({ page }) => {
    await page.goto("/404.html");

    await expect(page.getByRole("heading", { name: "Start with search" })).toBeVisible();
    await page.getByRole("button", { name: "Search the site" }).click();
    await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
    await expect(page.getByRole("searchbox")).toBeFocused();
    await page.getByRole("button", { name: /close/ }).click();

    const destinations = page.getByRole("region", { name: "Or go directly to" });
    for (const [name, href] of [
        ["Projects", "/projects/"],
        ["People", "/people/"],
        ["Publications", "/publications/"],
        ["KONVENS 2027", "/konvens-2027/"],
    ]) {
        await expect(destinations.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    }
});

test("PAGE UX routes have no accessibility violations on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });

    for (const route of ["/people/simon-muenker/", "/konvens-2027/calls/", "/404.html"]) {
        await page.goto(route);
        const results = await new AxeBuilder({ page })
            .include("main")
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
            .analyze();
        expect(results.violations, `${route}: ${JSON.stringify(results.violations, null, 2)}`).toEqual([]);
    }
});
