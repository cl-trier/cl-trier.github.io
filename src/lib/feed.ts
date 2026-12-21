import { markdownToText } from "./search";

// options shared by all feeds: language and the self reference feed readers use to identify a feed
export const feedOptions = (site: URL | undefined, path: string) => ({
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: `<language>en-us</language><atom:link href="${new URL(path, site)}" rel="self" type="application/rss+xml" />`,
});

// readable text of a record's markdown body, or nothing for an empty body
export const feedContent = (body: string | undefined) => markdownToText(body ?? "") || undefined;
