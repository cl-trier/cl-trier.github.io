import fs from "node:fs";
import path from "node:path";

// Non-blocking companion to check-links.mjs: reports unreachable external URLs.
const dist = path.resolve("dist");
if (!fs.existsSync(dist)) {
    console.error("dist directory missing. Run npm run build first.");
    process.exit(1);
}

const TIMEOUT_MS = 15_000;
const CONCURRENCY = 8;
const BOT_BLOCKED = new Set([401, 403, 429, 999]);

const urls = new Map();
const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (entry.isFile() && entry.name.endsWith(".html")) {
            const html = fs.readFileSync(file, "utf8");
            for (const [, href] of html.matchAll(/href="(https?:\/\/[^"#]+)/g)) {
                const url = href.replaceAll("&amp;", "&");
                if (!urls.has(url)) urls.set(url, path.relative(dist, file));
            }
        }
    }
};
walk(dist);

const ignored = (url) => /^https?:\/\/(?:localhost|cl-trier\.github\.io)/.test(url);

async function request(url, method) {
    return fetch(url, {
        method,
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "user-agent": "cl-trier-link-check/1.0 (+https://cl-trier.github.io)" },
    });
}

async function check(url) {
    try {
        let response = await request(url, "HEAD");
        // some servers reject HEAD requests
        if (response.status === 403 || response.status === 405 || response.status === 501) {
            response = await request(url, "GET");
        }
        // bot protection (DOI resolvers, LinkedIn) answers with these; they do not indicate a dead link
        if (response.ok || BOT_BLOCKED.has(response.status)) return undefined;
        return `HTTP ${response.status}`;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const queue = [...urls].filter(([url]) => !ignored(url));
const failures = [];
await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
            const [url, page] = item;
            const problem = await check(url);
            if (problem) failures.push({ url, page, problem });
        }
    }),
);

if (failures.length) {
    console.error(`Unreachable external links (${failures.length}):`);
    for (const { url, page, problem } of failures.sort((a, b) => a.url.localeCompare(b.url))) {
        console.error(`- ${url} (${problem}) first seen in ${page}`);
    }
    process.exit(1);
}
console.log(`External link check passed: ${urls.size} URLs.`);
