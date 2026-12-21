# Queueless Queue Management

Queueless is a queue management web app with a React Router and TypeScript frontend, a PHP JSON API, and a MySQL/MariaDB database.

## Project layout

- `frontend/` — React Router application, built with Vite
- `backend/api/` — PHP API endpoints
- `backend/config/` — database, CORS, and environment configuration
- `database/` — initial schema and SQL migrations
- `HOW_TO_RUN.md` — local development and database setup
- `DEPLOY.md` — reconstructed Vercel deployment instructions

## Run locally

Requirements: Node.js/npm, PHP 8+ with PDO MySQL, and MySQL/MariaDB.

1. Initialize `queueless_db` with `database/schema.sql` if it does not already exist. For an existing database, apply the migrations that it needs.
2. Configure the PHP backend with `backend/.env.example` as a starting point, then start PHP from the repository root:

   ```powershell
   php -S 127.0.0.1:8001 -t C:\Projects\queueless
   ```

3. In a second terminal, install frontend dependencies and start the frontend from the repository root:

   ```powershell
   Set-Location C:\Projects\queueless
   npm.cmd --prefix frontend ci
   npm.cmd run dev
   ```

   The root `package.json` forwards `dev`, `build`, and `typecheck` to `frontend/`.

4. Open `http://localhost:5173/` in Chrome. The Vite development server proxies `/backend/api` to `http://127.0.0.1:8001`; the database-backed features need the PHP and MySQL services running.

See [HOW_TO_RUN.md](HOW_TO_RUN.md) for detailed setup and troubleshooting.

## Capabilities

- Visitor registration, digital token generation, status lookup, and cancellation
- Public queue display
- Admin sign-in, dashboard, token management, and queue control

## Routes

- `/` — visitor registration and token status
- `/display` — public queue display
- `/admin/login` — administrator sign-in
- `/admin/dashboard` — queue administration

## Demo

[Queueless Queue Management System demo](https://youtu.be/zJ_u9nWR180)

## Deployment

The frontend can be deployed to Vercel as a static single-page app. The PHP API and database must be hosted separately. Follow [DEPLOY.md](DEPLOY.md) for Vercel settings, required environment variables, and push-to-deploy steps.

No live deployment URL is recorded in this repository. Do not treat example hostnames in the deployment notes as real URLs.

## Project documentation

`Queueless_Project_Documentation.pdf` is retained as provided. This README describes the current source layout and does not recreate or claim to reproduce the PDF's contents.
