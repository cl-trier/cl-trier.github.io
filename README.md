# Computational Linguistics at Trier University

The department website, <https://cl-trier.github.io/>, is a statically generated [Astro](https://astro.build/) site, published to GitHub Pages. Most pages and research records are maintained as Markdown or MDX in `src/content/`.

## Requirements

- Node.js 24 (the version in `.nvmrc`, which CI uses; Node 22.23.4 or later also works)
- npm 11.11 or later

Install dependencies with `npm ci`.

## Local development

```sh
npm run dev
```

Astro serves the site at <http://localhost:4321/> and reloads content and code changes as they are saved.

Before opening a pull request, run the same check as CI:

```sh
npx playwright install chromium   # once, and after Playwright updates
npm run check
```

This validates content references, runs Astro diagnostics and a production build, checks built HTML for broken or redirecting internal links, assets, preview images and canonical URLs, checks the structured data (JSON-LD) of each page, then runs the browser suite against the local production preview. The suite smoke-tests every generated HTML route, checks for horizontal overflow at 320, 375, 768, 1024 and 1280 CSS pixels, exercises the mobile menu and search with the keyboard, checks page metadata and feeds, and runs axe accessibility checks for each route. Those checks include heading structure, image alternatives, and color contrast.

The dependency audit (`npm audit --audit-level=high`) is not part of `npm run check`, so a newly published advisory cannot break unrelated pull requests. It runs weekly and on pull requests that change `package.json` or `package-lock.json` (`.github/workflows/audit.yml`).

The browser suite only visits the local preview. It does not check the availability of external websites; external-link checks are a separate, non-blocking task (`npm run check:external-links`, scheduled weekly in `.github/workflows/external-links.yml`) because third-party uptime is outside this project's control.

Other useful commands:

| Command | Purpose |
| --- | --- |
| `npm run check:content` | Validate required fields, references, URLs, dates, and likely author-id typos in all content, including pages |
| `npm run build` | Run Astro diagnostics and generate the production site in `dist/` |
| `npm run check:links` | Build the site and check its internal links and assets |
| `npm run check:external-links` | Build the site and check that external URLs respond (also runs weekly in CI and opens an issue on failures) |
| `npm run check:structured-data` | Check the structured data in an existing build (run `npm run build` first) |
| `npm run test:browser` | Build the site and run route, responsive, keyboard, and accessibility browser checks |
| `npm run preview` | Preview the production build locally |

## Editing content

Add or update records in the matching collection directory:

| Content | Location | Required frontmatter |
| --- | --- | --- |
| Site pages | `src/content/pages/` | `menuLabel`, `metaTitle` (`metaDescription` is optional) |
| People | `src/content/persons/` | `name`, `position` |
| Projects | `src/content/projects/` | `title`, `shortTitle`, `funding`, `duration`, `contact` |
| Publications | `src/content/publications/` | `title`, `authors`, `venue`, `year` |

The file name (without `.md` or `.mdx`) is the record ID. Page, person and project IDs are used in their URLs; IDs also connect related content. For example, `src/content/persons/jane-doe.md` creates the person ID `jane-doe`. Person images and project logos are stored alongside their collection records; use paths relative to the record file. Start publication file names with the year (`2026--short-title.md`); the content check fails if it differs from `year`.

Fields that the schema does not define fail the build, so a misspelled optional field is noticed.

Project `contact` and `involved` values, and a publication's optional `project`, must refer to existing record IDs. Publication author values can be person IDs (to link to profiles) or names for co-authors without a profile. Publication `link` is optional.

People can define optional `keywords` to summarize their expertise. The site extracts these directly from each person's frontmatter for the homepage and global topic filter, so the curated list remains authoritative even if Astro's collection cache is stale. Omit the field or use an empty list for no keywords.

Projects and publications can also define `topics` (for example, `synthetic-text` or `multilingual-nlp`) for the global search filters. Their optional `resources` list supports typed links:

```yaml
topics:
  - synthetic-text
resources:
  - type: dataset
    label: Dataset
    url: https://example.org/dataset
```

Resource types are `paper`, `dataset`, `code`, `project`, and `other`. Use verified public URLs; publication `link` and the publication's `project` reference continue to provide its paper and project-page links.

All tags in records are available on cards and in topic filters. Spaces and hyphens are treated equivalently, and `explainable-ai` is grouped under `interpretability`. In the topic filter, people are found by their own `keywords` only, not by the topics of their projects and publications.

The homepage preview and, within each year, the publications page order publications by: exact main-venue names (ACL, EMNLP, NAACL, EACL, AACL, and COLING), first authors with a profile, first authors not already listed above, the number of authors with a profile, then year (`src/lib/publications.ts`). LREC, LREC-COLING, workshop, and Findings labels are not treated as flagship venues.

Page records use their path under `src/content/pages/` as their URL. Pages are English; set `lang: "de"` (or another language code) on a page written in a different language, so browsers, screen readers and search engines treat it correctly. Set `navIndexed: false` to omit a page from navigation (it remains in global search), `navSeparated: true` to place it after the navigation divider, `navSection: true` on a page with child pages to replace the primary navigation while visiting that section, `navPrimary: false` to hide a page from the site-wide primary navigation, or `draft: true` to hide it from navigation and search, mark it `noindex` and leave it out of the sitemap.

The KONVENS 2027 dates are kept in `src/lib/konvens.ts`; the calls and dates pages (as `{D.proposals}` and similar), the banner on the landing page and the calendar file read them from there. The banner switches to the next date in the browser once a deadline has passed. Dates in a page's `metaDescription` are plain text: a test fails when they no longer match.

Outgoing links in Markdown and MDX text, and the external URLs of records and components, open in a new tab (`src/lib/external-links.ts`). To keep a link in the same tab, write it as a tag in an `.mdx` file: `<a href="https://example.org" target="_self">`.

Global site details and footer links are in `src/content/site/config.json`. Collection schemas and defaults are defined in `src/content.config.ts`; shared routes and content helpers are in `src/lib/content.ts`.

The homepage and index routes are composed from Astro components in `src/components/`. The people, projects and publication feeds are generated at `/rss/people.xml`, `/rss/projects.xml` and `/rss/publications.xml`.

## Deployment

GitHub Actions runs `npm run check` for pull requests. A push to `main` runs the validation and production build, then deploys `dist/` to GitHub Pages. The workflow then waits until the site serves the new commit (`/version.txt`) and checks the main pages, feeds and the 404 status.
