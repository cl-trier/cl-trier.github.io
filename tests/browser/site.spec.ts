import { readdirSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { isFlagshipVenue } from "../../src/lib/publications";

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

test("flagship venue preference excludes LREC and workshops", () => {
    expect(isFlagshipVenue(" EMNLP ")).toBe(true);
    expect(isFlagshipVenue("ACL")).toBe(true);
    expect(isFlagshipVenue("COLING")).toBe(true);
    expect(isFlagshipVenue("LREC")).toBe(false);
    expect(isFlagshipVenue("LREC-COLING")).toBe(false);
    expect(isFlagshipVenue("WNUT @ EMNLP")).toBe(false);
    expect(isFlagshipVenue("Findings of EMNLP")).toBe(false);
});

async function expectNoAxeViolations(page: Page) {
    const results = await new AxeBuilder({ page }).withTags(accessibilityTags)
        .options({ rules: { "target-size": { enabled: true } } }) // WCAG 2.2, off by default in axe
        .analyze();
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

test("KONVENS landing page shows the proposal deadline below the parrot", async ({ page }) => {
    await page.clock.setFixedTime("2027-01-24T23:59:30+01:00");
    await page.goto("/konvens-2027/");

    const banner = page.locator("[data-banner]:visible");
    await expect(banner).toHaveCount(1);
    await expect(banner.getByRole("heading", { name: "Workshop, Tutorial & Shared Task Proposals" })).toBeVisible();
    await expect(banner.locator("time")).toHaveAttribute("datetime", "2027-01-24T23:59:00+01:00");
    await expect(banner.getByRole("link")).toHaveCount(1);
    await expect(banner.getByRole("link", { name: "Read the call" })).toHaveAttribute(
        "href",
        "/konvens-2027/calls/",
    );

    const parrotPrecedesBanner = await page.evaluate(() => {
        const banner = document.querySelector("[data-konvens-notice]:not([hidden]) [data-banner]");
        const parrot = document.querySelector("[data-ascii-parrot]");
        return !!banner && !!parrot && Boolean(parrot.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(parrotPrecedesBanner).toBe(true);

    await expect(page.getByRole("heading", { name: "Practical information" })).toBeVisible();
    await expect(page.getByText("Exact venue and accessibility", { exact: false })).toBeVisible();
    await expect(page.getByText("Travel and accommodation", { exact: false })).toBeVisible();
});

test("KONVENS banner moves on to the next date when a deadline has passed", async ({ page }) => {
    const banner = page.locator("[data-banner]:visible");
    for (const [now, datetime, href] of [
        ["2027-01-25T00:00:00+01:00", "2027-04-25T23:59:00+02:00", "/konvens-2027/dates/"],
        ["2027-04-26T00:00:00+02:00", "2027-09-09T23:59:00+02:00", "/konvens-2027/dates/"],
    ]) {
        await page.clock.setFixedTime(now);
        await page.goto("/konvens-2027/");
        await expect(banner.locator("time")).toHaveAttribute("datetime", datetime);
        await expect(banner.getByRole("link")).toHaveAttribute("href", href);
    }
    await page.clock.setFixedTime("2027-09-10T00:00:00+02:00");
    await page.goto("/konvens-2027/");
    await expect(banner).toHaveCount(0);
});

test("KONVENS calls page links to the practical-information section", async ({ page }) => {
    await page.goto("/konvens-2027/calls/");

    await expect(page.getByRole("link", { name: "Practical information" })).toHaveAttribute(
        "href",
        "/konvens-2027/#practical-information",
    );
    await page.goto("/konvens-2027/");
    await expect(page.locator("#practical-information")).toHaveCount(1);
});

test("primary navigation is section-specific only where enabled", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/konvens-2027/");

    const konvensNav = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(konvensNav.getByRole("link", { name: "Calls for Participation" })).toBeVisible();
    await expect(konvensNav.getByRole("link", { name: "Projects", exact: true })).toHaveCount(0);
    await expect(konvensNav.getByRole("link", { name: "People", exact: true })).toHaveCount(0);
    await expect(konvensNav.getByRole("link", { name: "Publications", exact: true })).toHaveCount(0);

    for (const route of ["/", "/projects/", "/people/", "/publications/"]) {
        await page.goto(route);

        const siteNav = page.getByRole("navigation", { name: "Primary navigation" });
        await expect(siteNav.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
        await expect(siteNav.getByRole("link", { name: "People", exact: true })).toBeVisible();
        await expect(siteNav.getByRole("link", { name: "Publications", exact: true })).toBeVisible();
        await expect(siteNav.getByRole("link", { name: "KONVENS 2027", exact: true })).toBeVisible();
    }
});

test("homepage shows all people and prioritizes team publications", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByText(/We study how language is used in digital spaces/)).toBeVisible();
    await expect(page.getByText(/currently in development/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Browse all projects →" })).toHaveAttribute("href", "/projects/");
    await expect(page.getByRole("heading", { name: "People", level: 2 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Meet all people →" })).toHaveAttribute("href", "/people/");
    await expect(page.getByRole("link", { name: "Browse all publications →" })).toHaveAttribute("href", "/publications/");
    await expect(page.locator("main article[id^='project-']")).toHaveCount(3);
    await expect(page.locator("main article[id^='person-']")).toHaveCount(8);
    await expect(page.locator("main article[id^='person-'] ul[aria-label='Person keywords']")).toHaveCount(8);
    await expect(page.getByText(/where she studies narratives in Chinese communication/)).toHaveCount(0);
    await expect(page.locator("main article[id^='publication-']")).toHaveCount(4);
    expect(await page.locator("main article[id^='publication-']").evaluateAll((cards) => cards.map((card) => card.id))).toEqual([
        "publication-2026--dont-trust-generative-agents",
        "publication-2025--fingerprinting-llms",
        "publication-2026--unsampled-truth",
        "publication-2024--invbert",
    ]);
});

test("publications overview prioritizes team work within each year", async ({ page }) => {
    await page.goto("/publications/");

    const years = await page.locator("main section").filter({ has: page.locator("article[id^='publication-']") })
        .evaluateAll((sections) => sections.map((section) => ({
            year: section.querySelector("h3")?.textContent?.trim(),
            publications: [...section.querySelectorAll("article[id^='publication-']")].map(({ id }) => id),
        })));

    expect(years.map(({ year }) => year)).toEqual(["2026", "2025", "2024"]);
    expect(years[0].publications[0]).toBe("publication-2026--dont-trust-generative-agents");
    expect(years[0].publications[1]).toBe("publication-2026--unsampled-truth");
    expect(years[0].publications[2]).toBe("publication-2026--discourse-structural-noise");
    expect(years[0].publications.indexOf("publication-2026--guardrail-vulnerabilities"))
        .toBeLessThan(years[0].publications.indexOf("publication-2026--automated-discussion-quality"));
    expect(years[1].publications[0]).toBe("publication-2025--fingerprinting-llms");
});

test("homepage people form two columns on desktop and one on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");

    const positions = await page.locator("main article[id^='person-']").evaluateAll((cards) =>
        cards.map((card) => {
            const rect = card.getBoundingClientRect();
            return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        }),
    );
    expect(positions).toHaveLength(8);
    expect(new Set(positions.map(({ left }) => left)).size).toBe(2);
    expect(new Set(positions.map(({ top }) => top)).size).toBe(4);
    expect(positions[1].left - positions[0].right).toBeGreaterThanOrEqual(32);
    expect(positions[2].top - Math.max(positions[0].bottom, positions[1].bottom)).toBeGreaterThanOrEqual(40);

    await page.setViewportSize({ width: 375, height: 900 });
    const mobileColumns = await page.locator("main article[id^='person-']").evaluateAll((cards) =>
        new Set(cards.map((card) => card.getBoundingClientRect().left)).size,
    );
    expect(mobileColumns).toBe(1);
});

test("people overview shows each person's projects and keywords", async ({ page }) => {
    await page.goto("/people/");

    await expect(page.locator("main article[id^='person-'] ul[aria-label='Person keywords']")).toHaveCount(8);
    await expect(page.locator("#person-achim-rettinger ul[aria-label='Person projects'] a")).toHaveCount(3);
    await expect(page.locator("#person-simon-muenker ul[aria-label='Person projects']")).toContainText("TWON");
    await expect(page.locator("#person-christoph-hau ul[aria-label='Person projects']")).toContainText("kuKI");
});

test("portraits and logos link to the page of their person or project, except on that page", async ({ page }) => {
    for (const route of ["/", "/people/", "/projects/"]) {
        await page.goto(route);
        const cards = page.locator("main article:is([id^='person-'], [id^='project-']):has(img)");
        expect(await cards.count()).toBeGreaterThan(0);
        for (const card of await cards.all()) {
            const target = await card.getByRole("heading").getByRole("link").getAttribute("href");
            await expect(card.locator("a:has(img)")).toHaveAttribute("href", target!);
        }
    }

    await page.goto("/");
    await page.locator("#project-2023--twon img").click();
    await expect(page).toHaveURL(/\/projects\/2023--twon\/$/);
    await expect(page.locator("#project-2023--twon img")).toBeVisible();
    await expect(page.locator("#project-2023--twon a:has(img)")).toHaveCount(0);

    await page.goto("/people/");
    await page.locator("#person-simon-muenker img").click();
    await expect(page).toHaveURL(/\/people\/simon-muenker\/$/);
    await expect(page.locator("#person-simon-muenker img")).toBeVisible();
    await expect(page.locator("#person-simon-muenker a:has(img)")).toHaveCount(0);
});

test("homepage people show text beside portraits on desktop and mobile", async ({ page }) => {
    for (const width of [1280, 375, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        const cards = page.locator("main article[id^='person-']");
        for (const card of await cards.all()) {
            const image = await card.locator("img").boundingBox();
            const header = await card.locator("header").boundingBox();
            const keywords = await card.locator("ul[aria-label='Person keywords']").boundingBox();
            expect(image).not.toBeNull();
            expect(header).not.toBeNull();
            expect(keywords).not.toBeNull();
            expect(header!.x).toBeGreaterThanOrEqual(image!.x + image!.width);
            expect(header!.y).toBeLessThan(image!.y + image!.height);
            expect(keywords!.x).toBeGreaterThanOrEqual(image!.x + image!.width);
            expect(keywords!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
        }
        const layout = await page.evaluate(() => ({
            width: document.documentElement.clientWidth,
            content: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        }));
        expect(layout.content).toBeLessThanOrEqual(layout.width);
    }
});

test("people overview shows names beside portraits on phones", async ({ page }) => {
    for (const width of [375, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/people/");
        for (const card of await page.locator("main article[id^='person-']").all()) {
            const image = (await card.locator("img").boundingBox())!;
            const header = (await card.locator("header").boundingBox())!;
            const text = (await card.locator(".prose").boundingBox())!;
            expect(header.x).toBeGreaterThanOrEqual(image.x + image.width);
            expect(header.y).toBeLessThan(image.y + image.height);
            expect(text.x).toBe(image.x);
            expect(text.y).toBeGreaterThanOrEqual(image.y + image.height);
        }
    }
});

test("people show links and tags below the name on phones and below the portrait on desktop", async ({ page }) => {
    for (const route of ["/people/", "/people/simon-muenker/"]) {
        for (const width of [320, 375, 640, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(route);
            for (const card of await page.locator("main article[id^='person-']").all()) {
                const image = (await card.locator("img").boundingBox())!;
                const header = (await card.locator("header").boundingBox())!;
                const keywords = (await card.locator("ul[aria-label='Person keywords']").boundingBox())!;
                const text = (await card.locator(".prose").boundingBox())!;
                const links = (await card.locator("ul[aria-label='Person links']").boundingBox())!;
                expect(links.x).toBe(keywords.x);
                expect(keywords.y).toBeGreaterThanOrEqual(links.y + links.height + 16);
                const projects = card.locator("ul[aria-label='Person projects']");
                if (await projects.count()) expect((await projects.boundingBox())!.y).toBeGreaterThanOrEqual(links.y + links.height + 16);
                if (width < 640) {
                    expect(keywords.x).toBe(header.x);
                    expect(links.y).toBeGreaterThanOrEqual(header.y + header.height);
                    expect(text.x).toBe(image.x);
                    expect(text.y).toBeGreaterThanOrEqual(keywords.y + keywords.height);
                } else {
                    expect(keywords.x).toBe(image.x);
                    expect(links.y).toBeGreaterThanOrEqual(image.y + image.height);
                    expect(keywords.x + keywords.width).toBeLessThanOrEqual(image.x + image.width);
                    expect(text.x).toBe(header.x);
                    // the text follows the name directly, whatever the height of the portrait
                    expect(text.y - header.y - header.height).toBeLessThanOrEqual(24);
                }
            }
        }
    }
});

test("project pages have the full project name as their only title", async ({ page }) => {
    for (const [id, title] of [
        ["2023--twon", "TWin of Online Social Networks"],
        ["2026--emosci", "Exploring the Interplay between Emotions and Distortion in Informal Science Discourse"],
        ["2026--kuki", "AI Assistance for a Disinformation-Resilient Multilingual Society"],
    ]) {
        await page.goto(`/projects/${id}/`);
        await expect(page.locator("main h1")).toHaveText([title]);
        await expect(page.locator(`#project-${id}`).getByRole("heading")).toHaveCount(1);
    }
});

test("projects on upright phones are one column with the logo in a box as wide as the logo", async ({ page }) => {
    for (const width of [479, 375, 320]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of ["/", "/projects/", "/projects/2023--twon/"]) {
            await page.goto(route);
            const cards = await page.locator("main article[id^='project-']").all();
            expect(cards.length).toBeGreaterThan(0);
            for (const card of cards) {
                const image = card.locator("img");
                await image.scrollIntoViewIfNeeded();
                await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
                const ratio = await image.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
                const outer = (await card.boundingBox())!;
                const box = (await card.locator("[data-project-logo]").boundingBox())!;
                const logo = (await image.boundingBox())!;
                const header = (await card.locator("header").boundingBox())!;
                expect(Math.abs(logo.width - logo.height * ratio)).toBeLessThan(2);
                expect(Math.abs(box.width - logo.width - 34)).toBeLessThan(1); // padding and border
                expect(header.x).toBe(outer.x);
                expect(header.y).toBeGreaterThanOrEqual(box.y + box.height);
            }
        }
    }
});

test("organizer logos in one column on phones have a box as wide as the logo", async ({ page }) => {
    for (const width of [639, 375, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/konvens-2027/organizers/");
        for (const name of ["Trier University", "University of Luxembourg"]) {
            const box = page.locator("[data-organizer-logo]").filter({ has: page.locator(`img[alt="Logo of ${name}"]`) });
            const image = box.locator("img");
            await image.scrollIntoViewIfNeeded();
            await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
            const ratio = await image.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
            const logo = (await image.boundingBox())!;
            const outer = (await box.boundingBox())!;
            expect(Math.abs(logo.width - logo.height * ratio)).toBeLessThan(2);
            expect(Math.abs(outer.width - logo.width - 34)).toBeLessThan(1); // padding and border
            expect(Math.abs(outer.x + outer.width / 2 - width / 2)).toBeLessThan(1); // centered
        }
    }
});

test("projects show the logo centered beside title and topics and the text below over the full width", async ({ page }) => {
    for (const width of [1280, 640, 480]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of ["/", "/projects/", "/projects/2023--twon/"]) {
            await page.goto(route);
            const cards = await page.locator("main article[id^='project-']").all();
            expect(cards.length).toBeGreaterThan(0);
            for (const card of cards) {
                const outer = (await card.boundingBox())!;
                const logo = (await card.locator("img").boundingBox())!;
                const header = (await card.locator("header").boundingBox())!;
                const topics = (await card.locator("ul[aria-label='Project topics']").boundingBox())!;
                const text = (await card.locator(".prose").boundingBox())!;
                if (width >= 640) expect(logo.width).toBe(192);
                else expect(Math.abs(logo.width - outer.width * 0.3)).toBeLessThan(1);
                expect(header.x).toBeGreaterThan(logo.x + logo.width);
                expect(topics.x).toBe(header.x);
                expect(topics.y).toBeGreaterThanOrEqual(header.y + header.height);
                const middle = (Math.min(logo.y, header.y) + Math.max(logo.y + logo.height, topics.y + topics.height)) / 2;
                expect(Math.abs(logo.y + logo.height / 2 - middle)).toBeLessThan(2);
                expect(text.y).toBeGreaterThanOrEqual(topics.y + topics.height);
                expect(text.x).toBe(outer.x);
                expect(text.width).toBe(outer.width);
            }
        }
    }
});

test("topic tags are lowercase and include all topics with merged labels", async ({ page }) => {
    for (const route of ["/", "/projects/", "/publications/"]) {
        await page.goto(route);
        const tags = await page.locator("main ul[aria-label='Person keywords'] li, main ul[aria-label='Project topics'] li, main ul[aria-label='Publication topics'] li").allTextContents();
        expect(tags.length).toBeGreaterThan(0);
        for (const tag of tags) {
            expect(tag).toBe(tag.toLowerCase());
            expect(tag).not.toBe("explainable ai");
        }
    }

    await page.goto("/");
    await page.getByRole("button", { name: /^Search site:/ }).click();
    const topic = page.getByLabel("Filter by topic");
    for (const value of ["multilingual-nlp", "psychometrics", "social-simulation"]) {
        await expect(topic.locator(`option[value="${value}"]`)).toHaveCount(1);
    }
    await expect(topic.locator('option[value="explainable-ai"]')).toHaveCount(0);
    await expect(topic.locator('option[value="interpretability"]')).toHaveText("interpretability");
    await topic.selectOption("interpretability");
    await expect(page.getByRole("dialog", { name: "Search" }).locator("[data-search-results]")).toContainText("Simon Werner");
});

test("homepage and search use curated person keywords", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("#person-nils-schwager")).toContainText("social simulation");
    await expect(page.locator("#project-2026--emosci")).toContainText("social simulation");
    await expect(page.locator("#person-christoph-hau")).not.toContainText("narrative analysis");
    await expect(page.locator("#person-simon-werner")).not.toContainText("knowledge graphs");

    await page.getByRole("button", { name: /^Search site:/ }).click();
    await page.getByLabel("Filter by topic").selectOption("social-simulation");
    await expect(page.getByRole("dialog", { name: "Search" }).locator("[data-search-results]")).toContainText("Nils Schwager");
    await expect(page.getByRole("dialog", { name: "Search" }).locator("[data-search-results]")).toContainText("EMO-SCI");
});

test("topic links open search with only that topic selected", async ({ page }) => {
    await page.goto("/");

    await page.locator("#person-nils-schwager").getByRole("link", { name: "social simulation" }).click();

    const dialog = page.getByRole("dialog", { name: "Search" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("searchbox")).toHaveValue("");
    await expect(dialog.getByLabel("Filter by topic")).toHaveValue("social-simulation");
    await expect(dialog.getByLabel("Filter by person")).toHaveValue("");
    await expect(dialog.locator("[data-search-results]")).toContainText("Nils Schwager");
    await expect(dialog.locator("[data-search-results]")).toContainText("EMO-SCI");
    await expect(page).toHaveURL(/\?topic=social-simulation$/);
});

test("topic filter shows only the people with that topic as a keyword", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Search site:/ }).click();

    const dialog = page.getByRole("dialog", { name: "Search" });
    const topic = dialog.getByLabel("Filter by topic");
    const people = dialog.locator("[data-search-results] [data-search-item]")
        .filter({ has: page.locator("ul[aria-label='Person keywords']") })
        .getByRole("heading");

    // their projects and publications have more topics, e.g. Achim Rettinger's project kuK has multilingual nlp
    for (const [value, names] of [
        ["multilingual-nlp", ["Anastasia Zhiling Dong", "Christoph Hau"]],
        ["narrative-analysis", ["Anastasia Zhiling Dong", "Raghvi Baloni"]],
        ["social-simulation", ["Achim Rettinger", "Nils Schwager", "Simon Münker"]],
    ] as const) {
        await topic.selectOption(value);
        await expect(people).toHaveCount(names.length);
        expect((await people.allTextContents()).map((name) => name.trim()).sort()).toEqual([...names]);
    }
});

test("topic query opens search with the topic selected", async ({ page }) => {
    await page.goto("/?topic=interpretability");

    const dialog = page.getByRole("dialog", { name: "Search" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Filter by topic")).toHaveValue("interpretability");
    await expect(dialog.locator("[data-search-results]")).toContainText("Simon Werner");
});

test("KONVENS about page shows the highlighted venue in a banner", async ({ page }) => {
    await page.goto("/konvens-2027/about/");

    const banner = page.locator("[data-banner]");
    await expect(banner.getByRole("heading", { name: "JLCL", level: 3 })).toBeVisible();
    await expect(banner.getByRole("link", { name: "JLCL" })).toHaveAttribute("href", "https://jlcl.org/");
    await expect(banner.getByRole("link", { name: "ACL Anthology" })).toHaveAttribute(
        "href",
        "https://aclanthology.org/venues/jlcl/",
    );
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

test("a skip link leads past the navigation", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("main")))).toBe(true);

    await page.goto("/legal/impressum/");
    await expect(page.locator("[data-skip-link]")).toHaveText("Zum Inhalt springen");
});

test("desktop sub menus close with Escape and open again", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    const dropdown = page.locator('[data-nav-dropdown="true"]').first();
    const parent = dropdown.locator("a").first();
    const submenu = dropdown.locator("ul");

    await parent.hover();
    await expect(submenu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(submenu).toBeHidden();
    await page.mouse.move(5, 700);
    await parent.hover();
    await expect(submenu).toBeVisible();
    await page.mouse.move(5, 700);
    await expect(submenu).toBeHidden();

    await parent.focus();
    await page.keyboard.press("Tab");
    await expect(submenu.locator("a").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(submenu).toBeHidden();
    await expect(parent).toBeFocused();
    // the closed menu is skipped, and opens again once the focus returns
    await page.keyboard.press("Tab");
    await expect(submenu).toBeHidden();
    await page.keyboard.press("Shift+Tab");
    await expect(submenu).toBeVisible();
});

test("scrolling is only animated without a reduced-motion preference", async ({ page }) => {
    const behavior = () => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    expect(await behavior()).toBe("smooth");
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await behavior()).toBe("auto");
});

test("mobile navigation works with the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/");

    const menu = page.locator("[data-mobile-menu]");
    const toggle = menu.locator("[data-mobile-menu-toggle]");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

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
    await expect(toggle).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("primary navbar keeps a consistent height across pages", async ({ page }) => {
    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const heights = [];
        for (const route of ["/", "/konvens-2027/calls/"]) {
            await page.goto(route);
            heights.push((await page.getByRole("navigation", { name: "Primary navigation" }).boundingBox())?.height);
        }
        expect(heights).toEqual([56, 56]);
    }
});

test("mobile navigation dismisses from its backdrop, links, and Escape", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/");

    const menu = page.locator("[data-mobile-menu]");
    const toggle = menu.locator("[data-mobile-menu-toggle]");
    const backdrop = page.locator("[data-site-backdrop]");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(backdrop).toBeVisible();
    await expect(menu.locator("#mobile-menu")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/overflow-hidden/);
    const navRow = page.locator("nav > div").first();
    expect(await navRow.evaluate((row) => {
        const rect = row.getBoundingClientRect();
        return row.contains(document.elementFromPoint(rect.left + 4, rect.top + 4));
    })).toBe(true);
    const panelBox = await menu.locator("#mobile-menu").boundingBox();
    const backdropBox = await backdrop.boundingBox();
    expect(panelBox?.x).toBe(0);
    expect(panelBox?.width).toBe(375);
    expect(backdropBox?.y).toBeCloseTo((panelBox?.y ?? 0) + (panelBox?.height ?? 0), 0);

    await backdrop.click({ position: { x: 8, y: 200 } });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(menu.locator("#mobile-menu")).toBeHidden();
    await expect(page.locator("html")).not.toHaveClass(/overflow-hidden/);

    await toggle.click();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    await page.goto("/konvens-2027/calls/");
    const search = page.locator("[data-search-open]").first();
    const searchPosition = await search.boundingBox();
    await page.locator("[data-mobile-menu-toggle]").click();
    expect((await search.boundingBox())?.x).toBe(searchPosition?.x);
    await search.click();
    await expect(page.locator("[data-mobile-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
    const searchDialog = page.getByRole("dialog", { name: "Search" });
    await expect(searchDialog).toBeVisible();
    const searchDialogBox = await searchDialog.boundingBox();
    const searchBackdropBox = await backdrop.boundingBox();
    expect(searchDialogBox?.x).toBe(0);
    expect(searchDialogBox?.width).toBe(375);
    expect(searchBackdropBox?.y).toBeCloseTo(
        (searchDialogBox?.y ?? 0) + (searchDialogBox?.height ?? 0),
        0,
    );
    // below the dialog, so a click there reaches the backdrop of the modal dialog
    const outsideY = (searchDialogBox?.y ?? 0) + (searchDialogBox?.height ?? 0) + 40;

    // the page behind a modal dialog is inert: clicking the menu button only closes the search
    await page.mouse.click(8, outsideY);
    await expect(searchDialog).toBeHidden();
    await expect(page.locator("[data-mobile-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
    await page.locator("[data-mobile-menu-toggle]").click();
    await expect(page.locator("[data-mobile-menu-toggle]")).toHaveAttribute("aria-expanded", "true");
    await search.click();
    await expect(searchDialog).toBeVisible();
    await expect(page.locator("[data-mobile-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
    await page.mouse.click(8, outsideY);
    await expect(searchDialog).toBeHidden();

    await page.locator("[data-mobile-menu-toggle]").click();
    await page.getByRole("link", { name: "Calls for Participation", exact: true }).click();
    await expect(page.locator("[data-mobile-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
});

test("search opens, receives focus, and closes with the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/");

    const dialog = page.getByRole("dialog", { name: "Search" });
    const trigger = page.getByRole("button", { name: /^Search site:/ });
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

test("desktop search backdrop covers the side gutters", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/konvens-2027/calls/");

    await page.locator("[data-search-open]").click();
    const dialog = page.getByRole("dialog", { name: "Search" });
    const backdrop = page.locator("[data-site-backdrop]");
    const dialogBox = await dialog.boundingBox();
    const backdropBox = await backdrop.boundingBox();

    expect(dialogBox?.x).toBeGreaterThan(0);
    expect(backdropBox?.x).toBe(0);
    expect(backdropBox?.width).toBe(1280);
    const navBox = await page.getByRole("navigation", { name: "Primary navigation" }).boundingBox();
    const navBottom = (navBox?.y ?? 0) + (navBox?.height ?? 0);
    // the clear band above the backdrop is centered on the navbar
    expect(backdropBox?.y).toBeCloseTo(navBottom + (navBox?.y ?? 0), 0);
    // the dialog is a tray joined to the navbar band, with the card inset 32px from the sides and bottom
    expect(dialogBox?.y).toBeCloseTo(backdropBox?.y ?? 0, 0);
    const cardBox = await dialog.locator("> div").first().boundingBox();
    expect((cardBox?.x ?? 0) - (dialogBox?.x ?? 0)).toBe(32);
    expect((dialogBox?.x ?? 0) + (dialogBox?.width ?? 0) - ((cardBox?.x ?? 0) + (cardBox?.width ?? 0))).toBe(32);
    expect((dialogBox?.y ?? 0) + (dialogBox?.height ?? 0) - ((cardBox?.y ?? 0) + (cardBox?.height ?? 0))).toBe(32);
    expect((cardBox?.y ?? 0) - ((navBox?.y ?? 0) + (navBox?.height ?? 0))).toBe(32);

    // the backdrop of a modal dialog receives the click, not the page element below it
    await page.mouse.click(8, (backdropBox?.y ?? 0) + 20);
    await expect(dialog).toBeHidden();
});

test("search filters publications by year, person, project, and topic", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Search site:/ }).click();

    const dialog = page.getByRole("dialog", { name: "Search" });
    const input = page.getByRole("searchbox");
    const results = dialog.locator("[data-search-results]");

    await input.fill("empirical realism");
    await dialog.getByLabel("Filter by publication year").selectOption("2026");
    await dialog.getByLabel("Filter by person").selectOption("simon-muenker");
    await dialog.getByLabel("Filter by project").selectOption("2023--twon");
    await dialog.getByLabel("Filter by topic").selectOption("social-simulation");

    await expect(results.getByText(/Don't Trust Generative Agents to Mimic Communication/)).toBeVisible();
    await expect(dialog.getByRole("status")).toContainText("1 result");

    await dialog.getByLabel("Filter by project").selectOption("2026--emosci");
    await expect(results.locator("[data-search-group]")).toHaveCount(0);
    await expect(dialog.getByRole("status")).toContainText("No results");

    await dialog.getByRole("button", { name: "Clear search and filters" }).click();
    await expect(dialog.getByLabel("Filter by project")).toHaveValue("");
    await expect(input).toHaveValue("");
});

test("closing search clears its URL state", async ({ page }) => {
    await page.goto("/?q=empirical&topic=social-simulation");

    const dialog = page.getByRole("dialog", { name: "Search" });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: /close/ }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page).toHaveURL("/");

    await page.reload();
    await expect(dialog).not.toBeVisible();
    await page.getByRole("button", { name: /^Search site:/ }).click();
    await expect(dialog.getByRole("searchbox")).toHaveValue("");
    await expect(dialog.getByLabel("Filter by topic")).toHaveValue("");
});

test("search result count scrolls with the results", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await page.getByRole("button", { name: /^Search site:/ }).click();

    const dialog = page.getByRole("dialog", { name: "Search" });
    const results = dialog.locator("[data-search-results]");
    const status = dialog.getByRole("status");
    await dialog.getByRole("searchbox").fill("e");
    await expect(status).toContainText(/\d+ results?/);
    await results.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
    });

    const isScrolledOut = await status.evaluate((element) => {
        const results = element.closest("[data-search-results]");
        return results !== null && element.getBoundingClientRect().bottom <= results.getBoundingClientRect().top;
    });
    expect(isScrolledOut).toBe(true);
});

test("person and project pages have a divider before every category", async ({ page }) => {
    // empty categories are left out together with their divider
    for (const index of ["/people/", "/projects/"]) {
        await page.goto(index);
        const routes = await page.locator(`main a[href^="${index}"]`).evaluateAll((links) =>
            [...new Set(links.map((link) => link.getAttribute("href")!))].filter((href) => !href.includes("#")));
        expect(routes.length).toBeGreaterThan(0);
        for (const route of routes) {
            await page.goto(route);
            const headings = await page.locator("main article > h2").count();
            await expect(page.locator("main article > hr"), route).toHaveCount(headings);
            await expect(page.locator("main article > hr + h2"), route).toHaveCount(headings);
        }
    }
});

test("people and project overviews divide their items like the prose divider", async ({ page }) => {
    await page.goto("/");
    const divider = await page.locator("main hr:visible").first().evaluate((hr) => {
        const { borderTopWidth, borderTopColor, marginTop, marginBottom } = getComputedStyle(hr);
        return [borderTopWidth, borderTopColor, marginTop, marginBottom];
    });
    for (const route of ["/people/", "/projects/"]) {
        await page.goto(route);
        const items = await page.locator("main article > ul > li").evaluateAll((elements) => elements.map((li) => {
            const { borderTopWidth, borderBottomWidth, borderBottomColor, paddingTop, paddingBottom } = getComputedStyle(li);
            return { borderTopWidth, borderBottomWidth, borderBottomColor, paddingTop, paddingBottom };
        }));
        expect(items.length).toBeGreaterThan(1);
        for (const [index, item] of items.entries()) {
            expect(item.borderTopWidth).toBe("0px");
            const next = items[index + 1];
            if (next) {
                expect([item.borderBottomWidth, item.borderBottomColor, item.paddingBottom, next.paddingTop]).toEqual(divider);
            } else {
                expect([item.borderBottomWidth, item.paddingBottom]).toEqual(["0px", "0px"]);
            }
        }
        expect(items[0].paddingTop).toBe("0px");
    }
});

test("people and project overviews link every item in pills above the divider", async ({ page }) => {
    for (const route of ["/people/", "/projects/"]) {
        await page.goto(route);
        await expect(page.locator("main article > h1 + nav[data-item-nav] + hr + ul"), route).toHaveCount(1);
        const cards = await page.locator("main article > ul > li > article").evaluateAll((elements) => elements.map(({ id }) => `#${id}`));
        const pills = page.locator("[data-item-nav] a");
        expect(await pills.evaluateAll((links) => links.map((link) => link.getAttribute("href")))).toEqual(cards);
        await pills.last().click();
        await expect(page.locator(cards.at(-1)!)).toBeInViewport();
    }
});
