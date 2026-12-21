import type { CollectionEntry } from "astro:content";

export const isFlagshipVenue = (venue: string) =>
    /^(?:ACL|EMNLP|NAACL|EACL|AACL|COLING)$/i.test(venue.trim());

export function comparePublicationPriority(
    a: CollectionEntry<"publications">,
    b: CollectionEntry<"publications">,
    teamIds: Set<string>,
    prioritizeFirstAuthor = false,
    firstAuthorUses = new Map<string, number>(),
) {
    const teamAuthorCount = (publication: CollectionEntry<"publications">) =>
        new Set(publication.data.authors.filter((id) => teamIds.has(id))).size;
    const firstAuthorIsOnTeam = (publication: CollectionEntry<"publications">) =>
        teamIds.has(publication.data.authors[0] ?? "");
    const firstAuthorUseCount = (publication: CollectionEntry<"publications">) =>
        firstAuthorUses.get(publication.data.authors[0] ?? "") ?? 0;

    return Number(isFlagshipVenue(b.data.venue)) - Number(isFlagshipVenue(a.data.venue)) ||
        (prioritizeFirstAuthor
            ? Number(firstAuthorIsOnTeam(b)) - Number(firstAuthorIsOnTeam(a))
            : 0) ||
        (prioritizeFirstAuthor
            ? firstAuthorUseCount(a) - firstAuthorUseCount(b)
            : 0) ||
        teamAuthorCount(b) - teamAuthorCount(a) ||
        b.data.year - a.data.year ||
        a.data.title.localeCompare(b.data.title);
}

export function prioritizePublications(
    publications: CollectionEntry<"publications">[],
    teamIds: Set<string>,
    prioritizeFirstAuthor = false,
) {
    if (!prioritizeFirstAuthor) {
        return [...publications].sort((a, b) =>
            comparePublicationPriority(a, b, teamIds));
    }

    const remaining = [...publications];
    const ordered: CollectionEntry<"publications">[] = [];
    const firstAuthorUses = new Map<string, number>();

    while (remaining.length > 0) {
        remaining.sort((a, b) =>
            comparePublicationPriority(a, b, teamIds, true, firstAuthorUses));
        const next = remaining.shift();
        if (!next) break;
        ordered.push(next);
        const firstAuthor = next.data.authors[0] ?? "";
        firstAuthorUses.set(firstAuthor, (firstAuthorUses.get(firstAuthor) ?? 0) + 1);
    }

    return ordered;
}
