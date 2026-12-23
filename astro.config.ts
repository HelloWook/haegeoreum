import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

const site = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:4321');

if (process.env.REQUIRE_LIVE_DATA === '1' && site.includes('localhost')) throw new Error('배포 주소가 없어요. SITE_URL을 넣으세요.');

export default defineConfig({ site, trailingSlash: 'always', integrations: [sitemap({ filter: (page) => !page.endsWith('/offline/') })], devToolbar: { enabled: false } });
