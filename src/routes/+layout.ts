// Single-page app: no server rendering, so the whole app can deploy as static files
// (Cloudflare Pages, GitHub Pages, Vercel static) with the 200.html fallback.
export const ssr = false;
export const prerender = true;
