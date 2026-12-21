import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { personHref } from "@lib/content";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
    const persons = await getCollection("persons");
    const buildDate = new Date();

    const items = persons.map((person) => {
        return {
            title: person.data.name,
            link: new URL(personHref(person.id), site).toString(),
            description: person.data.position,
            pubDate: buildDate,
            content: person.body,
        };
    });

    return rss({
        title: "People | Computational Linguistics Trier",
        description: "People at the Computational Linguistics department at Trier University.",
        site: site!,
        items,
        customData: "<language>en-us</language>",
    });
};
