import type { APIRoute } from "astro";

const getRobotsTxt = (sitemapURL: URL) => `User-agent: *
Allow: /

Sitemap: ${sitemapURL.href}
RSS: ${new URL("rss/people.xml", sitemapURL).href}
RSS: ${new URL("rss/projects.xml", sitemapURL).href}
RSS: ${new URL("rss/publications.xml", sitemapURL).href}
`;

export const GET: APIRoute = ({ site }) => {
    const sitemapURL = new URL("sitemap-index.xml", site);
    return new Response(getRobotsTxt(sitemapURL));
};
