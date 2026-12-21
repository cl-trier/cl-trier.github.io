import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { prettifyName, ROUTES } from "@lib/content";
import { feedContent, feedOptions } from "@lib/feed";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
    const publications = await getCollection("publications");
    const names = new Map((await getCollection("persons")).map((person) => [person.id, person.data.name]));
    const items = publications.map((publication) => {
        return {
            title: publication.data.title,
            link: publication.data.link ?? new URL(`${ROUTES.publications}#publication-${publication.id}`, site).toString(),
            description: `${publication.data.authors.map((author) => names.get(author) ?? prettifyName(author)).join(", ")} - ${publication.data.venue}`,
            // UTC, so the date does not depend on the time zone of the build machine
            pubDate: new Date(Date.UTC(publication.data.year, 0, 1)),
            content: feedContent(publication.body),
        };
    });

    return rss({
        title: "Publications | Computational Linguistics Trier",
        description: "Publications by the Computational Linguistics department at Trier University.",
        site: site!,
        items,
        ...feedOptions(site, "/rss/publications.xml"),
    });
};
