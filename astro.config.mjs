import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://schale-emulator.pages.dev',
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    assets: '_astro',
  },
});
