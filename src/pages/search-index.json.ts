import { experimental_AstroContainer as AstroContainer } from "astro/container";
import SearchIndex from "@components/SearchIndex.astro";

export const prerender = true;

export async function GET() {
    const container = await AstroContainer.create();
    const html = await container.renderToString(SearchIndex);

    return Response.json({ html }, {
        headers: { "Cache-Control": "public, max-age=3600" },
    });
}
