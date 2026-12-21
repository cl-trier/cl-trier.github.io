import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { personHref } from "@lib/content";
import { feedContent, feedOptions } from "@lib/feed";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
    const persons = await getCollection("persons");

    // no pubDate: people have no publication date, and the build date would mark every item as new on every deploy
    const items = persons.map((person) => {
        return {
            title: person.data.name,
            link: new URL(personHref(person.id), site).toString(),
            description: person.data.position,
            content: feedContent(person.body),
        };
    });

    return rss({
        title: "People | Computational Linguistics Trier",
        description: "People at the Computational Linguistics department at Trier University.",
        site: site!,
        items,
        ...feedOptions(site, "/rss/people.xml"),
    });
};
