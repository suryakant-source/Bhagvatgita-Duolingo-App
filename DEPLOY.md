# Deploying Gita Yoga (Supabase + Cloudflare Pages)

The app is a static single-page app: `npm run build` outputs plain files to `build/`.
The backend is Supabase (auth + progress sync). Total setup is about 15 minutes, once.

## 1. Supabase (backend database + auth)

1. Create a free project at https://supabase.com (any region close to you, e.g. Mumbai).
2. Open **SQL Editor → New query**, paste the whole contents of `supabase/schema.sql`, **Run**.
   This creates the `progress` and `profiles` tables with row-level security
   (each signed-in user can only read/write their own rows).
3. Go to **Authentication → Sign In / Providers** and make sure **Email** is enabled
   (it is by default; magic-link sign-in needs no extra keys).
4. Under **Authentication → URL Configuration**, set **Site URL** to your app's URL
   (e.g. `https://gita-yoga.pages.dev`) and add it to **Redirect URLs**.
5. Go to **Settings → API** and copy:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **anon public** key (safe to expose in the frontend; RLS protects the data)

## 2. Cloudflare Pages (hosting, deployed straight from GitHub)

1. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**,
   pick `ORM-git/Bhagvatgita-Duolingo-App`.
2. Build settings:
   - Framework preset: **SvelteKit** (or None)
   - Build command: `npm run build`
   - Build output directory: `build`
   - Environment variable `NODE_VERSION` = `22`
3. Add the two environment variables (Production):
   - `PUBLIC_SUPABASE_URL` = your Project URL
   - `PUBLIC_SUPABASE_ANON_KEY` = your anon public key
4. **Save and Deploy.** Every push to `main` redeploys automatically.
   (Client-side routes like `/lesson/bg-2-47` work out of the box: Pages falls back to the
   root `index.html` when no static file matches, and this app has no top-level `404.html`.)
5. Optional: **Custom domains** in the Pages project to attach your own domain
   (free SSL, DNS stays on Cloudflare).

Without the two env vars the app still deploys and works fully — progress just stays
on the device (localStorage) until Supabase is connected.

## Local development

```bash
npm install
cp .env.example .env   # fill in your Supabase values (optional)
npm run dev
```

Type-check: `npm run check` · Build: `npm run build` · CI runs both on every push.
