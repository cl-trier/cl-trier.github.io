import { defineCollection, reference } from 'astro:content';

import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const collections = {
    pages: defineCollection({
        loader: glob({ base: './src/content/pages', pattern: '**/*.{md,mdx}' }),
        schema: z.strictObject({
            menuLabel: z.string(),
            metaTitle: z.string(),
            metaDescription: z.string().default(""),
            lang: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/).default("en"), // language of the page, e.g. "de"
            navIndexed: z.boolean().default(true),
            navSeparated: z.boolean().default(false), // shown on the right of the main menu, after a divider
            navSection: z.boolean().default(false), // replace the primary navigation while inside this page's section
            navPrimary: z.boolean().default(true), // include this page in the site-wide primary navigation
            draft: z.boolean().default(false), // reachable by link only: not in the menu or the search, not indexed by search engines
        }),
    }),

    // meta: image, name, position, links, keywords | content: person introduction
    persons: defineCollection({
        loader: glob({ base: './src/content/persons', pattern: '**/*.{md,mdx}' }),
        schema: ({ image }) => z.strictObject({
            name: z.string(),
            position: z.string(),
            image: image().optional(),
            links: z.array(z.strictObject({
                label: z.string(),
                url: z.string(),
            })).default([]),
            keywords: z.array(z.string()).default([]),
        }),
    }),

    // meta: logo, title, shortTitle, funding, duration, contact (person), involved (persons), topics, resources | content: project description
    projects: defineCollection({
        loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
        schema: ({ image }) => z.strictObject({
            title: z.string(),
            shortTitle: z.string(),
            logo: image().optional(),
            funding: z.string(),
            duration: z.strictObject({
                start: z.coerce.date(),
                end: z.coerce.date().optional(),   // omit for ongoing projects
            }),
            contact: reference('persons'),
            involved: z.array(reference('persons')).default([]),
            topics: z.array(z.string()).default([]),
            resources: z.array(z.strictObject({
                type: z.enum(["paper", "dataset", "code", "project", "other"]),
                label: z.string(),
                url: z.url(),
            })).default([]),
        }),
    }),

    // meta: title, authors (person ids link to profiles; other entries are shown as plain names), venue, year, link, project, topics, resources | content: abstract
    publications: defineCollection({
        loader: glob({ base: './src/content/publications', pattern: '**/*.{md,mdx}' }),
        schema: z.strictObject({
            title: z.string(),
            authors: z.array(z.string()).default([]),
            venue: z.string(),
            year: z.number().int(),
            link: z.string().optional(),
            project: reference('projects').optional(),
            topics: z.array(z.string()).default([]),
            resources: z.array(z.strictObject({
                type: z.enum(["paper", "dataset", "code", "project", "other"]),
                label: z.string(),
                url: z.url(),
            })).default([]),
        }),
    }),
};
