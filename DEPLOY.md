# Vercel deployment

> **Reconstructed deployment guide:** this is based on the current source tree and is not recovered original documentation. No production Vercel URL has been verified or recorded.

## Architecture

Vercel serves the React Router frontend as a static single-page app. The PHP API and MySQL/MariaDB database must run on a separate publicly reachable host. PHP files under `backend/api/` are not PHP functions or routes hosted by Vercel's static frontend deployment; do not configure the frontend to call `localhost` in production.

The React Router build uses SPA mode and outputs static files to `frontend/build/client`. `frontend/vercel.json` sets that output directory and rewrites browser routes to `index.html`, so routes such as `/display` and `/admin/login` work on direct visits and reloads.

## Configure the Vercel project

1. Import this GitHub repository into Vercel and set **Root Directory** to `frontend`.
2. Set the build command to `npm run build` and output directory to `build/client`. `frontend/vercel.json` includes both settings. Use `npm ci` as the install command.
3. Add this environment variable to each Vercel environment that should use the hosted API:

   ```text
   VITE_API_BASE_URL=https://<your-php-host>/backend/api
   ```

   Replace the example hostname with the real HTTPS API origin and do not add a trailing slash. This is a build-time frontend setting, so redeploy after changing it. It is not a place for secrets.
4. Configure the PHP host's environment with its database connection values. Set `QUEUELESS_ALLOWED_ORIGINS` to the exact Vercel frontend origin(s), comma-separated and without paths or a trailing slash:

   ```text
   QUEUELESS_ALLOWED_ORIGINS=https://<your-production-project>.vercel.app
   ```

   Add any preview origins that need API access. Do not use `*`. Keep the API on HTTPS so browser session cookies can be used for administrator requests.
5. In Vercel, verify the production branch. Vercel will build and deploy pushes to that branch; pushes to other connected branches can create preview deployments.

The examples above are placeholders, not actual deployment URLs. No `live-vercel-url.txt` or `live-website-url.txt` is created until a real deployment URL has been confirmed.

## Validate locally

From the repository root, run:

```powershell
Set-Location C:\Projects\queueless\frontend
npm.cmd ci
npm.cmd run typecheck
npm.cmd run build
```

For browser testing with live API features, start the PHP server from a second terminal at the repository root:

```powershell
Set-Location C:\Projects\queueless
php -S 127.0.0.1:8001 -t C:\Projects\queueless
```

Then start Vite in the frontend terminal with `npm.cmd run dev` and open `http://localhost:5173/` in Chrome. Local API requests use the Vite proxy to `http://127.0.0.1:8001`; set `VITE_BACKEND_ORIGIN` in `frontend/.env` only if the local PHP server uses another address. For Vercel, host PHP separately and set `VITE_API_BASE_URL` to that public API URL.

## Push to GitHub for auto-deploy

After connecting the GitHub repository to Vercel and setting its production branch, commit and push changes from the repository root:

```powershell
git add README.md HOW_TO_RUN.md DEPLOY.md package.json frontend\README.md frontend\.env.example frontend\vite.config.ts frontend\app\context\QueueContext.tsx frontend\app\routes\admin-login.tsx
git add -u -- app.tsx package-lock.json
git commit -m "Fix local PHP API proxy and admin login errors"
git push origin main
```

The current checkout is on `main`; confirm that `main` is selected as the Vercel Production Branch. Pushing it triggers a production deployment; pushes to other configured branches normally create previews.
