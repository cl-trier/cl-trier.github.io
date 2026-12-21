import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const root = process.cwd();
const errors = [];

const list = (directory) => fs.existsSync(directory)
    ? fs.readdirSync(directory).filter((name) => /\.(md|mdx)$/.test(name)).map((name) => path.join(directory, name))
    : [];

const listAll = (directory) => fs.existsSync(directory)
    ? fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return listAll(file);
        return /\.(md|mdx)$/.test(entry.name) ? [file] : [];
    })
    : [];

const parseFrontmatter = (file) => {
    const source = fs.readFileSync(file, "utf8");
    const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return {};
    return yaml.load(match[1]) ?? {};
};

const validateCollection = (directory, required, kind) => {
    const files = list(directory);
    const ids = new Set();
    for (const file of files) {
        const id = path.basename(file).replace(/\.(md|mdx)$/, "");
        if (ids.has(id)) errors.push(`${kind}: duplicate id "${id}"`);
        ids.add(id);

        const data = parseFrontmatter(file);
        for (const key of required) {
            if (data[key] === undefined || data[key] === null || data[key] === "") {
                errors.push(`${kind}/${id}: missing required field "${key}"`);
            }
        }
    }
    return ids;
};

const personIds = validateCollection(path.join(root, "src/content/persons"), ["name", "position"], "person");
const projectIds = validateCollection(path.join(root, "src/content/projects"), ["title", "shortTitle", "funding", "duration", "contact"], "project");
const publicationIds = validateCollection(path.join(root, "src/content/publications"), ["title", "authors", "venue", "year"], "publication");

for (const file of list(path.join(root, "src/content/projects"))) {
    const data = parseFrontmatter(file);
    const id = path.basename(file).replace(/\.(md|mdx)$/, "");
    if (data.contact && !personIds.has(String(data.contact))) {
        errors.push(`project/${id}: unknown contact "${data.contact}"`);
    }
    for (const person of data.involved ?? []) {
        if (!personIds.has(String(person))) errors.push(`project/${id}: unknown involved person "${person}"`);
    }
    if (data.logo) {
        const logo = path.join(path.dirname(file), data.logo);
        if (!fs.existsSync(logo)) errors.push(`project/${id}: missing logo "${data.logo}"`);
    }
}

for (const file of list(path.join(root, "src/content/publications"))) {
    const data = parseFrontmatter(file);
    const id = path.basename(file).replace(/\.(md|mdx)$/, "");
    if (data.project && !projectIds.has(String(data.project))) {
        errors.push(`publication/${id}: unknown project "${data.project}"`);
    }
    if (!Number.isInteger(data.year) || data.year < 1900 || data.year > 2100) {
        errors.push(`publication/${id}: invalid year "${data.year}"`);
    }
}

for (const file of list(path.join(root, "src/content/persons"))) {
    const data = parseFrontmatter(file);
    const id = path.basename(file).replace(/\.(md|mdx)$/, "");
    if (data.image) {
        const image = path.join(path.dirname(file), data.image);
        if (!fs.existsSync(image)) errors.push(`person/${id}: missing image "${data.image}"`);
    }
    for (const link of data.links ?? []) {
        if (!link.label || !link.url) errors.push(`person/${id}: link requires label and url`);
    }
}

const isHttpUrl = (value) => {
    try {
        return ["http:", "https:"].includes(new URL(String(value)).protocol);
    } catch {
        return false;
    }
};

const editDistance = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        let previous = row[0];
        row[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const current = row[j];
            row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
            previous = current;
        }
    }
    return row[b.length];
};

const validateResources = (kind, id, resources) => {
    if (resources === undefined) return;
    if (!Array.isArray(resources)) {
        errors.push(`${kind}/${id}: resources must be a list`);
        return;
    }
    for (const resource of resources) {
        if (!["paper", "dataset", "code", "project", "other"].includes(resource?.type)) {
            errors.push(`${kind}/${id}: resource type "${resource?.type}" is not one of paper, dataset, code, project, other`);
        }
        if (!resource?.label) errors.push(`${kind}/${id}: resource requires a label`);
        if (!isHttpUrl(resource?.url)) errors.push(`${kind}/${id}: resource url "${resource?.url}" is not a valid http(s) URL`);
    }
};

const validateTopics = (kind, id, topics) => {
    if (topics === undefined) return;
    if (!Array.isArray(topics) || topics.some((topic) => typeof topic !== "string" || !topic.trim())) {
        errors.push(`${kind}/${id}: topics must be a list of non-empty strings`);
    }
};

for (const file of listAll(path.join(root, "src/content/pages"))) {
    const data = parseFrontmatter(file);
    const id = path.relative(path.join(root, "src/content/pages"), file).replace(/\.(md|mdx)$/, "");
    for (const key of ["menuLabel", "metaTitle"]) {
        if (!data[key]) errors.push(`page/${id}: missing required field "${key}"`);
    }
    if (data.lang !== undefined && !/^[a-z]{2}(-[A-Z]{2})?$/.test(String(data.lang))) {
        errors.push(`page/${id}: invalid lang "${data.lang}" (expected e.g. "de")`);
    }
}

for (const file of list(path.join(root, "src/content/projects"))) {
    const data = parseFrontmatter(file);
    const id = path.basename(file).replace(/\.(md|mdx)$/, "");
    const start = new Date(data.duration?.start);
    const end = data.duration?.end === undefined ? undefined : new Date(data.duration.end);
    if (Number.isNaN(start.getTime())) errors.push(`project/${id}: invalid duration.start "${data.duration?.start}"`);
    else if (end && !(end >= start)) errors.push(`project/${id}: duration.end is before duration.start`);
    validateTopics("project", id, data.topics);
    validateResources("project", id, data.resources);
}

for (const file of list(path.join(root, "src/content/publications"))) {
    const data = parseFrontmatter(file);
    const id = path.basename(file).replace(/\.(md|mdx)$/, "");
    if (data.link !== undefined && !isHttpUrl(data.link)) errors.push(`publication/${id}: link "${data.link}" is not a valid http(s) URL`);
    const yearPrefix = id.match(/^(\d{4})--/)?.[1];
    if (yearPrefix && Number(yearPrefix) !== data.year) {
        errors.push(`publication/${id}: file name year ${yearPrefix} does not match year ${data.year}`);
    }
    validateTopics("publication", id, data.topics);
    validateResources("publication", id, data.resources);
    // authors without a profile are plain names; one that is almost a person id is most likely a typo
    for (const author of data.authors ?? []) {
        if (personIds.has(author)) continue;
        const close = [...personIds].find((person) => editDistance(String(author), person) <= 2);
        if (close) errors.push(`publication/${id}: author "${author}" is not a person id, did you mean "${close}"?`);
    }
}

if (errors.length) {
    console.error(`Content validation failed (${errors.length}):`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
}

console.log(`Content validated: ${personIds.size} people, ${projectIds.size} projects, ${publicationIds.size} publications.`);
