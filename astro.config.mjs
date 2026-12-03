// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';

import { quickNavDividers } from './src/lib/quick-nav';


// https://astro.build/config
export default defineConfig({
  site: 'https://cl-trier.github.io',
  integrations: [mdx()],

  markdown: {
    // also applies to .mdx (the mdx integration extends the markdown config)
    processor: satteri({ hastPlugins: [quickNavDividers()] }),
  },

  vite: {
    plugins: [tailwindcss()],
  },
});
