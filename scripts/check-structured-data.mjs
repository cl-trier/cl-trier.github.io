import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const distDirectory = "dist";
const entityTypes = new Set(["Person", "ResearchProject", "ScholarlyArticle"]);

async function htmlFiles(directory) {
    const files = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await htmlFiles(path));
        } else if (entry.name === "index.html" || entry.name === "404.html") {
            files.push(path);
        }
    }
    return files;
}

function routeFromFile(file) {
    const path = relative(distDirectory, file).replaceAll("\\", "/");
    if (path === "index.html") return "/";
    if (path === "404.html") return "/404.html";
    return `/${path.replace(/\/index\.html$/, "/")}`;
}

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

for (const file of await htmlFiles(distDirectory)) {
    const route = routeFromFile(file);
    const html = await readFile(file, "utf8");
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert(blocks.length === 1, `${route}: expected one JSON-LD block, found ${blocks.length}`);

    const data = JSON.parse(blocks[0][1]);
    const graph = data["@graph"];
    assert(data["@context"] === "https://schema.org", `${route}: missing Schema.org context`);
    assert(Array.isArray(graph), `${route}: expected an @graph`);

    const types = graph.map((entity) => entity["@type"]);
    assert(types.filter((type) => type === "WebSite").length === 1, `${route}: expected one WebSite`);
    assert(types.filter((type) => type === "Organization").length === 1, `${route}: expected one Organization`);
    assert(types.filter((type) => type === "WebPage" || type === "ProfilePage" || type === "CollectionPage").length === 1,
        `${route}: expected one page entity`);

    const people = types.filter((type) => type === "Person").length;
    const projects = types.filter((type) => type === "ResearchProject").length;
    const publications = types.filter((type) => type === "ScholarlyArticle").length;
    const isPersonDetail = /^\/people\/[^/]+\/$/.test(route);
    const isProjectDetail = /^\/projects\/[^/]+\/$/.test(route);

    if (route === "/people/") {
        assert(people > 0 && projects === 0 && publications === 0,
            `${route}: collection must contain people only`);
    } else if (route === "/projects/") {
        assert(projects > 0 && people === 0 && publications === 0,
            `${route}: collection must contain projects only`);
    } else if (route === "/publications/") {
        assert(publications > 0 && people === 0 && projects === 0,
            `${route}: collection must contain publications only`);
    } else if (isPersonDetail) {
        assert(people === 1, `${route}: profile must contain exactly its Person entity`);
        const page = graph.find((entity) => entity["@type"] === "ProfilePage");
        assert(page?.mainEntity?.["@id"] === graph.find((entity) => entity["@type"] === "Person")?.["@id"],
            `${route}: profile mainEntity must reference its Person`);
    } else if (isProjectDetail) {
        assert(projects === 1, `${route}: detail must contain exactly its ResearchProject entity`);
        const page = graph.find((entity) => ["WebPage", "ProfilePage", "CollectionPage"].includes(entity["@type"]));
        assert(page?.mainEntity?.["@id"] === graph.find((entity) => entity["@type"] === "ResearchProject")?.["@id"],
            `${route}: page mainEntity must reference its ResearchProject`);
    } else {
        assert(graph.every((entity) => !entityTypes.has(entity["@type"])),
            `${route}: non-content page must not repeat collection entities`);
    }
}

console.log("Structured data is scoped to each generated page.");
