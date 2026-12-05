# Deployment

The game is a static site: `npm run build` produces `dist/`, which contains `index.html` (with the CSP
meta tag), hashed assets, `sw.js`, the manifest, icons, `_headers` and `robots.txt`. There is no
server, database, secret or API key.

> **Status:** not deployed. No hosting account was connected during development, so no public URL
> exists yet. Everything below is ready to use; follow one of the options.

## Option A – Cloudflare Pages via GitHub Actions (recommended)

The workflow `.github/workflows/deploy.yml` builds, tests and deploys on every push to `main`.

1. The code lives at <https://github.com/a3659718/Zombie-Rush>.
2. In Cloudflare: **Workers & Pages → Create → Pages → Direct Upload**, and name the project
   `zombie-rush-180`. (The project only has to exist; the workflow uploads to it.)
3. Create an API token: **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"**
   template, or a custom token with _Account · Cloudflare Pages · Edit_.
4. In GitHub, go to **Settings → Secrets and variables → Actions** and add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 3
   - `CLOUDFLARE_ACCOUNT_ID`: shown in the Cloudflare dashboard sidebar
5. Push to `main`, or run the workflow manually (_Actions → Deploy to Cloudflare Pages → Run workflow_). Until the secrets exist, the workflow still builds and tests but skips the deploy step.
   The site appears at `https://zombie-rush-180.pages.dev`.

Pull requests run `ci.yml` (lint, typecheck, unit/integration tests, build, E2E) without deploying.

## Option B – Cloudflare Pages Git integration (no Actions)

Workers & Pages → Create → Pages → **Connect to Git**, then select the repository:

| Setting                | Value                                  |
| ---------------------- | -------------------------------------- |
| Framework preset       | None (or Vite)                         |
| Build command          | `npm run build`                        |
| Build output directory | `dist`                                 |
| Environment variable   | `NODE_VERSION` = `22` (22.13 or newer) |

`public/_headers` is copied into `dist/` and applied by Pages (long-lived caching for hashed
assets, `no-cache` for `index.html`, `sw.js` and the manifest, and security headers).

## Option C – Manual upload with Wrangler

```powershell
npm ci
npm run build
npx wrangler pages deploy dist --project-name zombie-rush-180
```

`wrangler` asks you to log in through the browser the first time.

## Option D – GitHub Pages or any static host

The build uses relative paths (`base: './'`), so `dist/` works from a sub-path. For GitHub Pages
under `/zombie-rush-180/` you can also set the base explicitly:

```powershell
$env:BASE_PATH="/zombie-rush-180/"; npm run build
```

Upload `dist/` with any static host (Netlify, Vercel static, S3 + CloudFront, nginx). On hosts
that ignore `_headers`, set these yourself: `Cache-Control: no-cache` for `index.html` and `sw.js`.

## After deploying – checklist

- [ ] Main menu loads on desktop and on a phone (portrait and landscape).
- [ ] Play a full match; the result screen appears and coins are saved after a reload.
- [ ] Install as an app (Chrome → Install, iOS Safari → Share → Add to Home Screen).
- [ ] Turn on airplane mode and reopen: the game loads and plays offline.
- [ ] Deploy a new version: the "update available" banner appears; accepting it reloads into the new version.
- [ ] Run `/?bench` on real phones and record the results in docs/PERFORMANCE.md.
- [ ] DevTools → Console shows no CSP violations.

## Rollback

Cloudflare Pages keeps every deployment: **Deployments → … → Rollback to this deployment**.
Because the service worker cache is versioned per build and the update is player-confirmed,
rolling back is safe for installed clients too.
