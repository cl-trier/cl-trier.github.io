// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';

import { draftPaths } from './src/lib/drafts';
import { externalLinks } from './src/lib/external-links';
import { quickNavDividers } from './src/lib/quick-nav';

const drafts = draftPaths('./src/content/pages');

// https://astro.build/config
export default defineConfig({
  site: 'https://cl-trier.github.io',
  integrations: [mdx(), sitemap({ filter: (page) => !drafts.has(new URL(page).pathname) })],

  markdown: {
    // also applies to .mdx (the mdx integration extends the markdown config)
    processor: satteri({ hastPlugins: [quickNavDividers(), externalLinks()] }),
  },

  vite: {
    plugins: [tailwindcss()],
  },
});
