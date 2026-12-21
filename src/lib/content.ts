import { getCollection } from "astro:content";
import { withPersonKeywords } from "./person-keywords";

const personSources = import.meta.glob<string>("/src/content/persons/**/*.{md,mdx}", {
    eager: true,
    query: "?raw",
    import: "default",
});

// single source of truth for collection routes (see src/pages/projects, src/pages/people)
export const ROUTES = {
    projects: "/projects/",
    people: "/people/",
    publications: "/publications/",
};

export const pageHref = (id: string) => (id === "index" ? "/" : `/${id}/`);
export const projectHref = (id: string) => `${ROUTES.projects}${id}/`;
export const personHref = (id: string) => `${ROUTES.people}${id}/`;

// display name of an author without a profile: slugs like "jane-doe" become "Jane Doe"
export const prettifyName = (s: string) =>
    /\s/.test(s) ? s : s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

// pages, in content order
export const getPages = () => getCollection("pages");

// projects, newest first; optionally only those a person is contact of or involved in
export async function getProjects(person?: string) {
    const projects = await getCollection("projects", ({ data }) =>
        person
            ? data.contact.id === person || data.involved.some((p) => p.id === person)
            : true
    );
    return projects.sort((a, b) => b.data.duration.start.getTime() - a.data.duration.start.getTime());
}

// persons, alphabetically; or in the given order of ids
export async function getPersons(ids?: string[]) {
    const persons = (await getCollection("persons")).map((person) => {
        const source = person.filePath && personSources[`/${person.filePath}`];
        if (source === undefined) {
            throw new Error(`Missing source file for person "${person.id}" (${person.filePath ?? "no file path"})`);
        }
        return withPersonKeywords(person, source);
    });
    return ids
        ? ids.flatMap((id) => persons.filter((p) => p.id === id))
        : persons.sort((a, b) => a.data.name.localeCompare(b.data.name));
}

// publications, newest first then by title; optionally only those of an author and/or a project
export async function getPublications(author?: string, project?: string) {
    const publications = await getCollection("publications", ({ data }) =>
        (!author || data.authors.includes(author)) &&
        (!project || data.project?.id === project)
    );
    return publications.sort((a, b) => b.data.year - a.data.year || a.data.title.localeCompare(b.data.title));
}
