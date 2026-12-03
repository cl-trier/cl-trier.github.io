// build-time half of src/components/QuickNav.astro: a Sätteri hast plugin (registered in astro.config.mjs)
// that records where the top-level <hr> elements (markdown `---`) of a page sit between its headings

// frontmatter key the dividers are stored under: render(entry).remarkPluginFrontmatter[QUICK_NAV_DIVIDERS]
export const QUICK_NAV_DIVIDERS = "quickNavDividers";

const HEADINGS = ["h1", "h2", "h3", "h4", "h5", "h6"];

interface Element {
    tagName: string;
}

interface Context {
    data: { astro?: { frontmatter: Record<string, unknown> } };
    parent(node: Element): { type: string } | undefined;
}

// stores one number per top-level <hr>: the count of headings (all levels) before it, i.e. the index in
// render(entry).headings of the first heading after it; both lists are collected by visiting the same
// elements in the same document order (see createHeadingIdsPlugin in @astrojs/markdown-satteri)
export function quickNavDividers() {
    // factory: called once per document, so the counters start fresh
    return () => {
        let headings = 0;
        const dividers: number[] = [];

        return {
            name: "quick-nav-dividers",
            element: {
                filter: [...HEADINGS, "hr"],
                visit(node: Element, ctx: Context) {
                    if (node.tagName !== "hr") headings++;
                    else if (ctx.parent(node)?.type === "root") dividers.push(headings);
                },
            },
            after(_root: unknown, ctx: Context) {
                if (ctx.data.astro) ctx.data.astro.frontmatter[QUICK_NAV_DIVIDERS] = dividers;
            },
        };
    };
}
