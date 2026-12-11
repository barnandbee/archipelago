/// <reference types="vitest/config" />
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const MIME: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png' };

// Vite never inlines <link rel="icon"> files, so the single-file build would
// point at icons that aren't there. Swap them for data URIs before Vite looks.
function inlineIcons(): Plugin {
  return {
    name: 'inline-icons',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(/(<link rel="(?:icon|apple-touch-icon)"[^>]*href=")\.\/(src\/icons\/[^"]+)"/g, (_, start, path) => {
          const data = readFileSync(new URL(`./${path}`, import.meta.url)).toString('base64');
          return `${start}data:${MIME[extname(path)]};base64,${data}"`;
        }),
    },
  };
}

// `npm run build` makes a normal static site in dist/.
// `npm run build:single` inlines everything into one HTML file in dist-single/,
// which is what gets published as a shareable page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [inlineIcons(), viteSingleFile()] : [],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}));
