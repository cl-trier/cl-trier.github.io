import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import { Resvg } from "@resvg/resvg-js";

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
    const pages = await getCollection("pages");
    const persons = await getCollection("persons");
    const projects = await getCollection("projects");

    return [
        { params: { slug: "index" }, props: { title: "Computational Linguistics Trier" } },
        { params: { slug: "people" }, props: { title: "People" } },
        { params: { slug: "projects" }, props: { title: "Projects" } },
        { params: { slug: "publications" }, props: { title: "Publications" } },
        ...pages.filter((page) => page.id !== "index").map((page) => ({
            params: { slug: page.id },
            props: { title: page.data.metaTitle },
        })),
        ...persons.map((person) => ({
            params: { slug: `people/${person.id}` },
            props: { title: person.data.name },
        })),
        ...projects.map((project) => ({
            params: { slug: `projects/${project.id}` },
            props: { title: project.data.title },
        })),
    ];
};

const escapeXml = (value: string) => value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const wrap = (value: string, limit = 34) => {
    const words = value.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
        if (`${line} ${word}`.trim().length > limit && line) {
            lines.push(line);
            line = word;
        } else {
            line = `${line} ${word}`.trim();
        }
    }
    if (line) lines.push(line);
    return lines.slice(0, 4);
};

export const GET: APIRoute = ({ props }) => {
    const title = String((props as { title: string }).title);
    const lines = wrap(title);
    const text = lines.map((line, index) =>
        `<text x="80" y="${298 + index * 68}" fill="#0f172a" font-size="56" font-weight="700" font-family="sans-serif">${escapeXml(line)}</text>`
    ).join("");
    const svg = `
        <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
            <rect width="1200" height="630" fill="#f8fafc"/>
            <rect x="0" y="0" width="24" height="630" fill="#0891b2"/>
            <text x="80" y="110" fill="#0891b2" font-size="30" font-weight="700" font-family="sans-serif">COMPUTATIONAL LINGUISTICS TRIER</text>
            ${text}
            <text x="80" y="590" fill="#64748b" font-size="24" font-family="sans-serif">cl-trier.github.io</text>
        </svg>`;
    const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
    });
};
