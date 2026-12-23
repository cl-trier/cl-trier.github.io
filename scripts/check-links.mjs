import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
if (!fs.existsSync(dist)) {
    console.error("dist directory missing. Run npm run build first.");
    process.exit(1);
}

const htmlFiles = [];
const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (entry.isFile() && entry.name.endsWith(".html")) htmlFiles.push(file);
    }
};
walk(dist);

const SITE = "https://cl-trier.github.io";
const isFile = (resolved) => fs.existsSync(resolved) || fs.existsSync(`${resolved}/index.html`) || fs.existsSync(`${resolved}.html`);

const missing = new Set();
for (const file of htmlFiles) {
    const html = fs.readFileSync(file, "utf8");
    // preview images and canonical URLs are absolute URLs of this site, which have to exist in the build as well
    const absolute = [
        ...html.matchAll(/<meta (?:property|name)="(?:og:image|og:url|twitter:image)" content="([^"]*)"/g),
        ...html.matchAll(/<link rel="canonical" href="([^"]*)"/g),
    ].map((match) => match[1]);
    for (const reference of absolute) {
        if (!reference.startsWith(`${SITE}/`)) {
            missing.add(`${path.relative(dist, file)} -> ${reference} (not an URL of ${SITE})`);
        } else if (!isFile(path.join(dist, reference.slice(SITE.length).split(/[?#]/, 1)[0]))) {
            missing.add(`${path.relative(dist, file)} -> ${reference}`);
        }
    }

    const references = [...html.matchAll(/(?:href|src)="([^"#?][^"]*)"/g)].map((match) => match[1]);
    for (const reference of references) {
        if (/^(?:https?:|mailto:|tel:|data:|javascript:)/.test(reference)) continue;
        const clean = reference.split(/[?#]/, 1)[0].replace(/^\.\//, "");
        const resolved = clean.startsWith("/")
            ? path.join(dist, clean)
            : path.resolve(path.dirname(file), clean);
        if (isFile(resolved)) {
            // GitHub Pages answers a page URL without its trailing slash with a redirect
            if (!clean.endsWith("/") && fs.statSync(resolved, { throwIfNoEntry: false })?.isDirectory()) {
                missing.add(`${path.relative(dist, file)} -> ${reference} (add a trailing slash)`);
            }
            continue;
        }
        missing.add(`${path.relative(dist, file)} -> ${reference}`);
    }
}

if (missing.size) {
    console.error(`Broken internal links/assets (${missing.size}):`);
    for (const item of [...missing].sort()) console.error(`- ${item}`);
    process.exit(1);
}
console.log(`Link check passed: ${htmlFiles.length} HTML files.`);
