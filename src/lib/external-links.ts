// outgoing links open in a new tab: components set target={linkTarget(url)} on links that come from content
// records, and the Sätteri hast plugin below (registered in astro.config.mjs) covers the links in Markdown/MDX text

const SITE_HOST = "cl-trier.github.io";

// "_blank" for web addresses on other hosts; undefined (no attribute) for internal, mailto: and other links
export function linkTarget(href: unknown): "_blank" | undefined {
    if (typeof href !== "string" || !/^(https?:)?\/\//i.test(href)) return undefined;
    return URL.parse(href, `https://${SITE_HOST}`)?.host === SITE_HOST ? undefined : "_blank";
}

interface Element {
    properties: Record<string, unknown>;
}

interface JsxElement {
    attributes: { type: string; name?: string; value?: unknown }[];
}

interface Context {
    setProperty(node: object, key: string, value: unknown): void;
    setAttribute(node: object, name: string, value: unknown): void;
}

// an <a> written as a tag in .mdx keeps its own target, if it has one
const jsxLink = {
    filter: ["a"],
    visit(node: JsxElement, ctx: Context) {
        const attribute = (name: string) => node.attributes.find((entry) => entry.name === name);
        const target = linkTarget(attribute("href")?.value);
        if (target && !attribute("target")) ctx.setAttribute(node, "target", target);
    },
};

export function externalLinks() {
    return {
        name: "external-links",
        element: {
            filter: ["a"],
            visit(node: Element, ctx: Context) {
                const target = linkTarget(node.properties.href);
                if (target && !node.properties.target) ctx.setProperty(node, "target", target);
            },
        },
        mdxJsxFlowElement: jsxLink,
        mdxJsxTextElement: jsxLink,
    };
}
