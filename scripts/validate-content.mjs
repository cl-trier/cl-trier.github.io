import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const root = process.cwd();
const errors = [];

const list = (directory) => fs.existsSync(directory)
    ? fs.readdirSync(directory).filter((name) => /\.(md|mdx)$/.test(name)).map((name) => path.join(directory, name))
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

if (errors.length) {
    console.error(`Content validation failed (${errors.length}):`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
}

console.log(`Content validated: ${personIds.size} people, ${projectIds.size} projects, ${publicationIds.size} publications.`);
