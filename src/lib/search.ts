// search primitives, shared by the build (src/components/Search.astro, src/components/PageCard.astro) and the browser
// matching follows https://github.com/simon-muenker/simon-muenker.github.io (src/common/search.ts):
// accent- and case-insensitive (also for umlaut spellings: "muenker" finds "Münker"), every term of the query must occur
// somewhere in the item; matches in the title rank first

// searchable content types (collection names) and their labels, in default display order
export const SEARCH_TYPES = {
    pages: "Pages",
    persons: "People",
    projects: "Projects",
    publications: "Publications",
} as const;

export type SearchType = keyof typeof SEARCH_TYPES;

export type Range = [start: number, end: number];

export const canonicalTopics = (topics: string[]) =>
    [...new Set(topics.map((topic) => {
        const slug = topic.trim().toLowerCase().replace(/\s+/g, "-");
        return slug === "explainable-ai" ? "interpretability" : slug;
    }))];

export const formatTopic = (topic: string) => topic.replaceAll("-", " ").toLowerCase();

// "plain" drops accents (ü → u), "expanded" spells German umlauts out (ü → ue); both turn ß into ss
type Fold = "plain" | "expanded";

const UMLAUTS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue" };

// folds per character, so every folded character maps back to its source range [start, end)
function foldWithOffsets(value: string, fold: Fold) {
    let text = "";
    const starts: number[] = [];
    const ends: number[] = [];
    let index = 0;

    for (const char of value) {
        const lower = char.toLowerCase();
        const folded = (fold === "expanded" && UMLAUTS[lower]) ||
            // src: https://stackoverflow.com/questions/990904/remove-accents-diacritics-in-a-string-in-javascript#answer-37511463
            char.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replaceAll("ß", "ss");
        text += folded;
        for (let i = 0; i < folded.length; i++) {
            starts.push(index);
            ends.push(index + char.length);
        }
        index += char.length;
    }

    return { text, starts, ends };
}

// lowercase, without accents: "Münker" → "munker"
export const normalize = (value: string) => foldWithOffsets(value, "plain").text;

// lowercase, umlauts spelled out: "Münker" → "muenker"
export const expand = (value: string) => foldWithOffsets(value, "expanded").text;

// a search term in both foldings, so "muenker", "münker" and "munker" all find "Münker"
export interface Term {
    plain: string;
    expanded: string;
}

// text in both foldings, as matched against terms
export interface SearchText {
    plain: string;
    expanded: string;
}

export const toSearchText = (value: string): SearchText => ({ plain: normalize(value), expanded: expand(value) });

// unique terms of a search phrase
export const getSearchTerms = (phrase: string): Term[] => {
    const terms = new Map<string, Term>();
    for (const word of phrase.replace(/[,.-]/g, " ").split(/\s+/).filter(Boolean)) {
        const term = { plain: normalize(word), expanded: expand(word) };
        terms.set(`${term.plain} ${term.expanded}`, term);
    }
    return [...terms.values()];
};

// terms up to this length only match at the start of a word, so "ai" does not match every "explain"
const WORD_START_MAX = 2;

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

// start indices of a term in a folded text
function* occurrences(text: string, term: string): Generator<number> {
    if (!term) return;
    const wordStartOnly = term.length <= WORD_START_MAX;
    for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + 1)) {
        if (!wordStartOnly || !isWordChar(text[i - 1])) yield i;
    }
}

const occursIn = (text: string, term: string) => !occurrences(text, term).next().done;

const occursAtWordStart = (text: string, term: string) => {
    for (const i of occurrences(text, term)) if (!isWordChar(text[i - 1])) return true;
    return false;
};

const termIn = (text: SearchText, term: Term) =>
    occursIn(text.plain, term.plain) || occursIn(text.expanded, term.expanded);

const termAtWordStartIn = (text: SearchText, term: Term) =>
    occursAtWordStart(text.plain, term.plain) || occursAtWordStart(text.expanded, term.expanded);

// whether every term occurs in the text
export const matchesAll = (text: SearchText, terms: Term[]) => terms.every((term) => termIn(text, term));

// relevance of a matching item, higher is better: hits in the title count most, then hits at the start of a word
export const scoreMatch = (title: SearchText, text: SearchText, terms: Term[]) =>
    terms.reduce((score, term) => {
        if (termAtWordStartIn(title, term)) {
            const first = title.plain.startsWith(term.plain) || title.expanded.startsWith(term.expanded);
            return score + (first ? 6 : 5);
        }
        if (termIn(title, term)) return score + 3;
        return score + (termAtWordStartIn(text, term) ? 1 : 0.5);
    }, 0);

// source ranges of all term occurrences in a text, sorted and merged
export function findMatches(text: string, terms: Term[]): Range[] {
    const ranges: Range[] = [];

    for (const fold of ["plain", "expanded"] as const) {
        const { text: folded, starts, ends } = foldWithOffsets(text, fold);
        for (const term of terms) {
            for (const i of occurrences(folded, term[fold])) {
                ranges.push([starts[i], ends[i + term[fold].length - 1]]);
            }
        }
    }

    return ranges
        .sort((a, b) => a[0] - b[0])
        .reduce<Range[]>((merged, [start, end]) => {
            const last = merged.at(-1);
            if (last && start <= last[1]) last[1] = Math.max(last[1], end);
            else merged.push([start, end]);
            return merged;
        }, []);
}

// props of mdx components that carry no readable text
const NON_TEXT_PROP = /^(?:id|class|className|style|src|href|url|target|rel)$|(?:Href|Url|Src)$/;

// a tag, whose quoted attribute values may contain ">"
const TAG = String.raw`(?:"[^"]*"|'[^']*'|[^>"'])*>`;

// readable text of a markdown/mdx body: without mdx statements, tags, and markdown syntax
export const markdownToText = (markdown: string) =>
    markdown
        .replace(/^(import|export)\s.*$/gm, " ")            // mdx imports/exports
        .replace(/<(https?:\/\/[^\s>]+)>/g, "$1")           // autolinks → url
        .replace(new RegExp(`<[A-Z]${TAG}`, "g"), (tag) =>  // mdx components → their text props
            ` ${[...tag.matchAll(/(?:([A-Za-z_][\w-]*)\s*[:=]\s*)?"([^"]*)"/g)]
                .filter(([, key]) => !(key && NON_TEXT_PROP.test(key)))
                .map(([, , value]) => value)
                .join(" ")} `)
        .replace(new RegExp(`</?[A-Za-z]${TAG}`, "g"), " ") // html tags
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")          // images and links → their text
        .replace(/^[ \t]*[|:*_-][|:*_ \t-]*$/gm, " ")       // horizontal rules, table delimiter rows
        .replace(/^[ \t]*(#{1,6}|[-*+]|\d+\.|>)[ \t]+/gm, "") // headings, list items, quotes
        .replace(/[*`]/g, "")                               // emphasis, code
        .replace(/\|/g, " ")                                // table cells
        .replace(/\s+/g, " ")
        .trim();
