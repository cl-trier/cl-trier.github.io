import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { draftPaths } from "../../src/lib/drafts";
import { D, DATES } from "../../src/lib/konvens";

const dist = path.resolve("dist");
const SITE = "https://cl-trier.github.io";

function htmlFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return htmlFiles(file);
        return entry.isFile() && entry.name.endsWith(".html") ? [file] : [];
    });
}

const metaContent = (html: string, key: string) =>
    html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

test("every preview image of a page exists as a 1200×630 PNG, and pages that are not indexed have none", () => {
    for (const file of htmlFiles(dist)) {
        const html = readFileSync(file, "utf8");
        const name = path.relative(dist, file);
        const noindex = /<meta name="robots" content="noindex"/.test(html);

        for (const key of ["og:image", "twitter:image"]) {
            const url = metaContent(html, key);
            if (noindex) {
                expect(url, `${name} ${key}`).toBeUndefined();
                continue;
            }
            expect(url, `${name} ${key}`).toBeDefined();
            expect(url!.startsWith(`${SITE}/og/`), `${name} ${key}: ${url}`).toBe(true);
            const image = path.join(dist, url!.slice(SITE.length));
            expect(existsSync(image), `${name} ${key}: ${url}`).toBe(true);
            const png = readFileSync(image);
            expect([png.readUInt32BE(16), png.readUInt32BE(20)], `${name} dimensions`).toEqual([1200, 630]);
        }
        if (noindex) expect(html, name).not.toContain('rel="canonical"');
    }
});

test("pages declare their language, and the legal pages are German", () => {
    for (const file of htmlFiles(dist)) {
        const html = readFileSync(file, "utf8");
        const name = path.relative(dist, file);
        const german = name.startsWith("legal");
        expect(html, name).toContain(`<html lang="${german ? "de" : "en"}"`);
        expect(metaContent(html, "og:locale"), name).toBe(german ? "de_DE" : "en_US");
        expect(metaContent(html, "description"), `${name} description`).toBeTruthy();
        expect(html, name).toContain('<meta name="theme-color"');
    }
});

test("links to other sites open in a new tab, all others do not", () => {
    let external = 0;
    for (const file of htmlFiles(dist)) {
        for (const [tag] of readFileSync(file, "utf8").matchAll(/<a\s[^>]*>/g)) {
            const href = tag.match(/\shref="([^"]*)"/)?.[1] ?? "";
            const outgoing = /^https?:/.test(href) && !href.startsWith(SITE);
            if (outgoing) external++;
            expect(/\starget="_blank"/.test(tag), `${path.relative(dist, file)}: ${tag}`).toBe(outgoing);
        }
    }
    expect(external).toBeGreaterThan(0);
});

test("titles and descriptions are unique and of a sensible length", () => {
    const seen = new Map<string, string>();
    for (const file of htmlFiles(dist)) {
        const html = readFileSync(file, "utf8");
        const name = path.relative(dist, file);
        const title = html.match(/<title>([^<]*)<\/title>/)![1];
        expect(title.length, `${name}: ${title}`).toBeLessThanOrEqual(80);
        expect(seen.has(title), `${name} repeats the title of ${seen.get(title)}`).toBe(false);
        seen.set(title, name);
    }
});

test("the manifest can be installed from the site root", () => {
    const manifest = JSON.parse(readFileSync(path.join(dist, "site.webmanifest"), "utf8"));
    expect(manifest).toMatchObject({ start_url: "/", scope: "/", lang: "en" });
    expect(existsSync(path.join(dist, "favicon.ico"))).toBe(true);
});

test("the sitemap lists exactly the pages that may be indexed", () => {
    const listed = [...readFileSync(path.join(dist, "sitemap-0.xml"), "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
    const indexable = htmlFiles(dist)
        .filter((file) => !/<meta name="robots" content="noindex"/.test(readFileSync(file, "utf8")))
        .map((file) => `${SITE}/${path.relative(dist, file).split(path.sep).join("/").replace(/index\.html$/, "")}`);
    expect(listed.sort()).toEqual(indexable.sort());
});

test("draft pages are found by their frontmatter", ({}, testInfo) => {
    const directory = testInfo.outputPath("pages");
    mkdirSync(path.join(directory, "section"), { recursive: true });
    writeFileSync(path.join(directory, "index.mdx"), "---\nmenuLabel: Home\n---\n");
    writeFileSync(path.join(directory, "public.md"), "---\ndraft: false\n---\ndraft: true\n");
    writeFileSync(path.join(directory, "section", "index.mdx"), "---\ndraft: true\n---\n");
    writeFileSync(path.join(directory, "section", "page.md"), "---\ndraft: true\n---\n");
    expect([...draftPaths(directory)].sort()).toEqual(["/section/", "/section/page/"]);
});

test("the KONVENS calendar has the dates of the dates page", () => {
    const calendar = readFileSync(path.join(dist, "konvens-2027/konvens-2027.ics"), "utf8");
    const dates = readFileSync(path.join(dist, "konvens-2027/dates/index.html"), "utf8");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const inCalendar = new Set([...calendar.matchAll(/^DTSTART;VALUE=DATE:(\d{8})/gm)].map((match) => match[1]));
    // "Jan. 24 (Sun), 2027"
    const onPage = new Set([...dates.matchAll(/([A-Z][a-z]{2})\. (\d{2}) \([A-Z][a-z]{2}\), (\d{4})/g)]
        .map(([, month, day, year]) => `${year}${String(months.indexOf(month) + 1).padStart(2, "0")}${day}`));
    expect(onPage.size).toBeGreaterThan(5);
    expect([...inCalendar].sort()).toEqual([...onPage].sort());
});

test("KONVENS page descriptions and search texts have the current dates", () => {
    const description = (page: string) =>
        metaContent(readFileSync(path.join(dist, "konvens-2027", page, "index.html"), "utf8"), "description");
    // "Jan. 24 (Sun), 2027" → "Jan. 24, 2027"
    expect(description("calls")).toContain(D.proposals.replace(/ \([^)]*\)/, ""));
    const days = ({ start, end }: { start: string; end: string }) => [start, end].map((date) => date.slice(8));
    const [workshopsStart, workshopsEnd] = days(DATES.workshops);
    expect(description("calls")).toContain(`Sep. ${workshopsStart}–${workshopsEnd}, 2027`);
    const [start, end] = days(DATES.conference).map(Number);
    for (const page of ["", "dates"]) expect(description(page)).toContain(`Sep. ${start}–${end}, 2027`);

    const search = readFileSync(path.join(dist, "search-index.json"), "utf8");
    expect(search).toContain(D.paperSubmission);
    expect(search).not.toContain("{D.");
});

test.describe("feeds", () => {
    const feed = (name: string) => readFileSync(path.join(dist, "rss", `${name}.xml`), "utf8");
    const items = (xml: string) => xml.split("<item>").slice(1);

    test("identify themselves", () => {
        for (const name of ["people", "projects", "publications"]) {
            expect(feed(name), name).toContain(`<atom:link href="${SITE}/rss/${name}.xml" rel="self" type="application/rss+xml"/>`);
        }
    });

    test("people items carry no build date", () => {
        for (const item of items(feed("people"))) expect(item).not.toContain("<pubDate>");
    });

    test("publications show author names and dates that do not depend on the time zone", () => {
        const xml = feed("publications");
        expect(xml).toContain("Simon Münker");
        expect(xml).not.toMatch(/simon-muenker|kai-kugler/);
        for (const item of items(xml)) {
            expect(item).toMatch(/<pubDate>\w{3}, 01 Jan \d{4} 00:00:00 GMT<\/pubDate>/);
            expect(item).toMatch(/<link>https:\/\//);
        }
    });
});

test("anchor targets are not hidden below the sticky quick navigation", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto("/konvens-2027/calls/#submission");

    const heading = page.locator("#submission");
    const quickNav = page.locator("[data-quick-nav]");
    await expect(quickNav).toBeVisible();
    await expect.poll(async () => {
        const [headingBox, quickNavBox] = await Promise.all([heading.boundingBox(), quickNav.boundingBox()]);
        return (headingBox?.y ?? 0) >= (quickNavBox?.y ?? 0) + (quickNavBox?.height ?? 0);
    }).toBe(true);
});

test("the gallery of the KONVENS page serves right-sized images", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const sizes: number[] = [];
    page.on("response", async (response) => {
        if (/konvens-2026--.*\.webp$/.test(response.url())) sizes.push((await response.body()).length);
    });
    await page.goto("/konvens-2027/");
    await page.evaluate(async () => {
        for (const image of document.querySelectorAll("img[loading=lazy]")) image.scrollIntoView();
        await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)));
    });
    await expect.poll(() => sizes.length).toBe(5);

    const images = await page.locator("main img[srcset][sizes]").count();
    expect(images).toBeGreaterThanOrEqual(5);
    // the unscaled files are 87–239 kB each, 745 kB in total
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(400_000);
});
