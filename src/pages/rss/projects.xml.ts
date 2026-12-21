import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { projectHref } from "@lib/content";
import { feedContent, feedOptions } from "@lib/feed";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
    const projects = await getCollection("projects");
    const items = projects.map((project) => {
        return {
            title: project.data.title,
            link: new URL(projectHref(project.id), site).toString(),
            description: `${project.data.shortTitle} - ${project.data.funding}`,
            pubDate: project.data.duration.start,
            content: feedContent(project.body),
        };
    });

    return rss({
        title: "Projects | Computational Linguistics Trier",
        description: "Research projects at the Computational Linguistics department at Trier University.",
        site: site!,
        items,
        ...feedOptions(site, "/rss/projects.xml"),
    });
};
