# How to Run Queueless

Queueless is a full-stack queue management system consisting of:
- **Frontend:** React + React Router + TypeScript + Vite (`frontend/`)
- **Backend:** PHP 8+ REST/JSON API with PDO (`backend/api/`)
- **Database:** MySQL / MariaDB via XAMPP (`database/schema.sql`)

---

## Architecture & Connection Flow

1. **Development mode (recommended):**
   - **MySQL** runs on `127.0.0.1:3306` serving `queueless_db`.
   - **PHP built-in server** listens on `127.0.0.1:8001` with document root `C:\Projects\queueless`.
   - **Vite / React Router dev server** runs at port `5173` and proxies `/backend/api` requests to PHP via `VITE_BACKEND_ORIGIN` (defaults to `http://127.0.0.1:8001`). The browser makes same-origin requests to Vite, including from mobile devices on the same Wi-Fi.
2. **Production build mode:**
   - Building `frontend/` (`npm run build`) generates a static single-page app in `frontend/build/client`.
   - Set `VITE_API_BASE_URL` to the absolute public PHP API URL in the Vercel project before building. Never use `localhost` or a local port for a production deployment.

---

## Prerequisites

- **XAMPP** (provides PHP `C:\xampp\php\php.exe` and MySQL `C:\xampp\mysql\bin\mysqld.exe` / `mysql.exe`), or standalone PHP 8+ (with `pdo_mysql`) and MySQL 8+/MariaDB.
- **Node.js** (v20+ / v22+ / v24+) and **npm**.

---

## Step 1: Start & Set Up the MySQL Database

1. **Start MySQL** (via XAMPP Control Panel → **Start** next to **MySQL**, or from a terminal):
   ```powershell
   C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
   ```
   *(Keep this window open if running from the terminal.)*

2. **Initialize the database (first-time setup only):**
   If `queueless_db` does not exist yet, import `database/schema.sql`:
   ```powershell
   Get-Content c:\Projects\queueless\database\schema.sql | C:\xampp\mysql\bin\mysql.exe -h 127.0.0.1 -u root
   ```
   This creates:
   - Database `queueless_db`
   - Tables: `admin_users`, `services`, `queue_tokens`, `service_counters`
   - Default services: `Student Services`, `Accounts`, `Admissions`, `General Enquiry`
   - Default admin user: `admin`

3. **Apply migrations (if using an older existing database):**
   Ensure the `cancelled` status enum value is present in `queue_tokens`:
   ```powershell
   Get-Content c:\Projects\queueless\database\migrations\20261209_add_cancelled_token_status.sql | C:\xampp\mysql\bin\mysql.exe -h 127.0.0.1 -u root queueless_db
   ```

4. **Optional — Set or reset the MySQL `admin` password:**
   Back up the database first. If your existing `admin_users` table stores plaintext values in a `password` column, verify `QUEUELESS_DB_NAME` in `backend/.env` points to the database you use in phpMyAdmin, then run this one-time migration from the project root:
   ```powershell
   C:\xampp\php\php.exe backend\scripts\migrate_admin_passwords.php
   ```
   It hashes existing passwords into `password_hash` and removes the plaintext column. The API does not accept or store plaintext passwords.

   If you want to set a known password for the database `admin` account (for example `1234` for local testing), generate a bcrypt hash with PHP and update `admin_users`:
   ```powershell
   C:\xampp\php\php.exe -r "echo password_hash('your-password', PASSWORD_DEFAULT);"
   ```
   Then run in MySQL (replacing `<generated-hash>`):
   ```sql
   USE queueless_db;
   UPDATE admin_users SET password_hash = '<generated-hash>' WHERE username = 'admin';
   ```
   The Home Page's **Admin Sign In** authenticates accounts in `admin_users`. If using an email address, store it in the `username` column. Password recovery is manual; use the database password-reset steps above. There is no public account-creation form.

---

## Step 2: Configure & Start the PHP Backend

1. **Database environment configuration (`backend/.env`):**
   If `backend/.env` does not exist, copy `backend/.env.example` to `backend/.env`:
   ```env
   QUEUELESS_DB_HOST=127.0.0.1
   QUEUELESS_DB_PORT=3306
   QUEUELESS_DB_NAME=queueless_db
   QUEUELESS_DB_USER=root
   QUEUELESS_DB_PASS=
   ```
   Update `QUEUELESS_DB_PASS` if your MySQL `root` user has a password.

2. **Start the PHP development server** from the project root (`c:\Projects\queueless`):
   ```powershell
   Set-Location c:\Projects\queueless
   C:\xampp\php\php.exe -S 127.0.0.1:8001 -t C:\Projects\queueless
   ```
   *(If `php` is on your system `PATH`, run `php -S 127.0.0.1:8001 -t C:\Projects\queueless` instead. Keep this terminal open. The PHP server only needs to accept local connections because Vite proxies browser requests to it. Port `8001` avoids an unrelated server already using port `8000`.)*

3. **Verify the backend & database connection:**
   Open `http://127.0.0.1:8001/backend/api/public_display.php` in your browser or run:
   ```powershell
   Invoke-RestMethod http://127.0.0.1:8001/backend/api/public_display.php
   ```
   You should see JSON with `"success": true`.

---

## Step 3: Install & Start the React Frontend

1. **Check `frontend/.env`:** Leave `VITE_API_BASE_URL` unset during local development. Requests use `/backend/api` and Vite proxies them to `VITE_BACKEND_ORIGIN` (default `http://127.0.0.1:8001`). If PHP uses a different local address, set `VITE_BACKEND_ORIGIN` to that origin only (no `/backend/api` path).

2. **Install dependencies** (first time only):
   ```powershell
   Set-Location c:\Projects\queueless\frontend
   npm.cmd install
   ```
   > **Windows PowerShell note:** If `npm` fails with `running scripts is disabled on this system` (`npm.ps1` ExecutionPolicy error), use `npm.cmd` instead (e.g., `npm.cmd install`, `npm.cmd run dev`).

3. **Start the frontend development server from the repository root:**
   ```powershell
   Set-Location C:\Projects\queueless
   npm.cmd run dev
   ```
   The root `package.json` forwards frontend commands to `frontend/`. You can still run `npm.cmd run dev` from `frontend/` directly. Open `http://localhost:5173/` on the laptop. For mobile testing, use `http://<laptop-LAN-IP>:5173/` from a phone on the same Wi-Fi (find the laptop IP with `ipconfig`). Allow Node through Windows Firewall if prompted.

---

## Step 4: Using & Verifying the Application

Once **MySQL**, **PHP (`:8001`)**, and **Frontend (`:5173`)** are all running, open the app on the laptop at `http://localhost:5173/` or on a phone at `http://<laptop-LAN-IP>:5173/`:

| Page | URL | Purpose |
| --- | --- | --- |
| Visitor Home | `http://localhost:5173/` | Register a visitor, switch to **Check status** to look up a token or phone number, or open **Admin Sign In**. Only the active view is shown; token results use live database data and refresh automatically. |
| Public Queue Display | `http://localhost:5173/display` | Live board showing currently serving and waiting tokens (auto-refreshes every 15 seconds). |
| Admin Login | `http://localhost:5173/admin/login` | Sign in against `admin_users` in MySQL (`POST /backend/api/admin_auth.php`). |
| Admin Dashboard | `http://localhost:5173/admin/dashboard` | View live dashboard data, inspect tokens, and use Queue Control to call/serve waiting visitors, close the active token and advance, or skip a waiting token. The control panel shows the active visitor, mobile number, registration time, service start time, and running timer. |

---

## Running a Production Build (Optional)

To check the static production build:

```powershell
Set-Location C:\Projects\queueless\frontend
npm.cmd run typecheck
npm.cmd run build
```

The deployable site is in `frontend/build/client`. Vercel serves it with the SPA route fallback configured in `frontend/vercel.json`. For interactive local development and API proxying, use `npm.cmd run dev` as described above.

---

## Deploying the Frontend to Vercel

The PHP API must be hosted separately at a public HTTPS URL; Vercel static hosting does not run the PHP files in `backend/api/`, and it cannot reach PHP running on your laptop or at `localhost`. The Vercel guide is also available in [DEPLOY.md](DEPLOY.md).

1. In Vercel, set the frontend project's **Root Directory** to `frontend`, build command to `npm run build`, output directory to `build/client`, and install command to `npm ci`. These build and output settings are also in `frontend/vercel.json`. Add this environment variable for each environment you deploy (Production, Preview, or both):
   ```text
   VITE_API_BASE_URL=https://<public-php-host>/backend/api
   ```
   Replace `<public-php-host>` with the HTTPS hostname where the PHP API is deployed. Do not include a trailing slash. Redeploy after changing this build-time variable.
2. On the PHP host, set `QUEUELESS_ALLOWED_ORIGINS` to the exact Vercel frontend origin(s), comma-separated, with no paths or trailing slash. For example:
   ```text
   QUEUELESS_ALLOWED_ORIGINS=https://<your-production-project>.vercel.app
   ```
   This is an example, not a confirmed live URL. Put the real origin in `backend/.env` or the PHP host's environment, then restart PHP. Add each Preview URL that needs access; do not use `*`.
3. Keep the PHP API on HTTPS. CORS allows the listed origins with credentials, and PHP sets `SameSite=None; Secure` session cookies for HTTPS so admin sessions can be sent by the Vercel frontend.

The backend's CORS allowlist is configured in `backend/config/config.php`; its environment-file format is documented in `backend/.env.example`.

After connecting the GitHub repository to Vercel and selecting its production branch, pushes to that branch deploy automatically. This checkout is currently on `main`; from the repository root, push it with:

```powershell
git add README.md HOW_TO_RUN.md DEPLOY.md package.json frontend\README.md frontend\.env.example frontend\vite.config.ts frontend\app\context\QueueContext.tsx frontend\app\routes\admin-login.tsx
git add -u -- app.tsx package-lock.json
git commit -m "Fix local PHP API proxy and admin login errors"
git push origin main
```

No live deployment URL is recorded because one has not been verified. Example hostnames above are placeholders.

---

## Troubleshooting

- **"Unable to connect to the database" / PHP connection refused:**
  Ensure MySQL is running on `127.0.0.1:3306` and credentials in `backend/.env` match your local MySQL server.
- **Visitor cancellation fails:**
  Confirm `database/migrations/20261209_add_cancelled_token_status.sql` has been applied so `queue_tokens.status` includes `'cancelled'`.
- **Admin login fails with "Invalid username or password":**
  Note that `admin / 1234` is only for offline demo mode when the PHP API is down. When connected to MySQL, `admin_auth.php` verifies against the bcrypt `password_hash` stored in `queueless_db.admin_users`. See Step 1.4 to reset the password if needed.
- **PowerShell blocks `npm` (`PSSecurityException`):**
  Run `npm.cmd` instead of `npm` (for example: `npm.cmd run dev`).
- **Port `8001` or `5173` already in use:**
  Stop the existing process on that port or change `VITE_BACKEND_ORIGIN` in `frontend/.env`.
- **Vercel shows `VITE_API_BASE_URL is not set`:**
  Set `VITE_API_BASE_URL` in the Vercel project settings to the public PHP API URL and redeploy.
- **Vercel requests fail with a browser CORS error:**
  Add the exact Vercel origin to `QUEUELESS_ALLOWED_ORIGINS` on the PHP host and restart PHP.
