import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
    const publications = await getCollection("publications");
    const items = publications.map((publication) => {
        return {
            title: publication.data.title,
            link: publication.data.link,
            description: `${publication.data.authors.join(", ")} - ${publication.data.venue}`,
            pubDate: new Date(publication.data.year, 0, 1),
            content: publication.body,
        };
    });

    return rss({
        title: "Publications | Computational Linguistics Trier",
        description: "Publications by the Computational Linguistics department at Trier University.",
        site: site!,
        items,
        customData: "<language>en-us</language>",
    });
};
