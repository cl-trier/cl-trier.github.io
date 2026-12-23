import fs from "node:fs";
import path from "node:path";
import { parseFrontmatter } from "astro/markdown";

// URL paths of the draft pages, read from the frontmatter: the sitemap is configured in astro.config.mjs,
// where content collections are not available yet
export function draftPaths(directory: string): Set<string> {
    const files = fs.readdirSync(directory, { recursive: true, encoding: "utf8" }).filter((file) => /\.mdx?$/.test(file));
    return new Set(
        files
            .filter((file) => parseFrontmatter(fs.readFileSync(path.join(directory, file), "utf8")).frontmatter.draft === true)
            .map((file) => file.split(path.sep).join("/").replace(/\.mdx?$/, "").replace(/(^|\/)index$/, ""))
            .map((id) => (id ? `/${id}/` : "/")),
    );
}
