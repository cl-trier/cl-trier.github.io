import { parseFrontmatter } from "astro/markdown";
import { z } from "astro/zod";

const keywordsSchema = z.array(z.string()).default([]);

export function withPersonKeywords<T extends { data: { keywords?: string[] } }>(person: T, source: string) {
    const keywords = keywordsSchema.parse(parseFrontmatter(source).frontmatter.keywords);
    return { ...person, data: { ...person.data, keywords } };
}
