# Deployment

The game is a static site: `npm run build` produces `dist/` containing `index.html` (with the CSP
meta tag), hashed assets, `sw.js`, the manifest, icons, `_headers` and `robots.txt`. There is no
server, database, secret or API key.

**Live site (GitHub Pages):** <https://a3659718.github.io/Zombie-Rush/>
Repository: <https://github.com/a3659718/Zombie-Rush>

## GitHub Pages (current setup)

`.github/workflows/pages.yml` runs on every push to `main`:
lint → typecheck → tests → `npm run build` (with `BASE_PATH=/Zombie-Rush/`) → deploy to Pages.
It needs **no secrets**.

### One-time setup

1. Open the repository on GitHub, then **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to **Actions → Deploy to GitHub Pages → Run workflow**, or push any commit to `main`.
4. After the run turns green (about 2–3 minutes), the game is live at
   `https://a3659718.github.io/Zombie-Rush/`.

If step 3 fails with "Pages site not found" / `Get Pages site failed`, step 2 hasn't been done yet.
Do it, then re-run the workflow.

### Notes

- The base path is `/Zombie-Rush/`. It must match the repository name (case-sensitive). If you
  rename the repository, change `BASE_PATH` in `pages.yml`, and the `og:url` / `og:image` URLs in
  `index.html`.
- The service worker is scoped to `/Zombie-Rush/`, so offline play and installing as an app work
  on the subpath. This was verified locally with a `/Zombie-Rush/` build: the service worker
  registered, and the game reloaded and played offline.
- GitHub Pages ignores `public/_headers`. Security still comes from the CSP meta tag in
  `index.html`. Caching: Pages serves files with a short cache lifetime, and the service worker
  handles offline use and updates.
- Pull requests run `ci.yml` (lint, typecheck, tests, build, E2E) and do not deploy.

### Local build that matches production

```powershell
$env:BASE_PATH="/Zombie-Rush/"; npm run build; npm run preview
```

Then open `http://localhost:4173/Zombie-Rush/`. Close the terminal afterwards, or remove the
variable with `Remove-Item Env:BASE_PATH`, so other builds use the default relative base again.

## After deploying – checklist

- [ ] The main menu loads on desktop and on a phone (portrait and landscape).
- [ ] Play a full match; the result screen appears and coins are kept after a reload.
- [ ] Install as an app (Chrome → Install, iOS Safari → Share → Add to Home Screen).
- [ ] Turn on airplane mode and reopen: the game loads and plays offline.
- [ ] Push a new version: the "update available" banner appears; accepting it reloads into the new version.
- [ ] Run `.../Zombie-Rush/?bench` on real phones and record the results in docs/PERFORMANCE.md.
- [ ] DevTools → Console shows no CSP violations.

## Rollback

Revert the commit on `main` (`git revert <sha>` and push), or re-run an older successful
**Deploy to GitHub Pages** run from the Actions tab. The service worker cache is versioned per
build and updates are confirmed by the player, so installed clients move over safely.

## Alternative hosts

`dist/` works on any static host because the default build uses relative paths (`base: './'`):

- **Cloudflare Pages:** build command `npm run build`, output `dist`, `NODE_VERSION=22` (22.13+).
  `public/_headers` is honoured there, adding long-lived asset caching and security headers.
  Manual upload: `npx wrangler pages deploy dist --project-name zombie-rush-180`.
- **Netlify / Vercel (static) / S3 / nginx:** upload `dist/`. Serve `index.html` and `sw.js` with
  `Cache-Control: no-cache`.
