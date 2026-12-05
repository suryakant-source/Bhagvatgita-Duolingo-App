import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		prerender: {
			// SPA mode: dynamic routes ([lessonId]) are served by the 200.html fallback, not prerendered
			handleUnseenRoutes: 'ignore'
		},
		// Static SPA: every route prerenders to the same shell; the fallback serves client-side routes.
		// Deploys on Cloudflare Pages (build: `npm run build`, output: `build`) — see DEPLOY.md.
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '200.html',
			precompress: false,
			strict: true
		})
	}
};

export default config;
