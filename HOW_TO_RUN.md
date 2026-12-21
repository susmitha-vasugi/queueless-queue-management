# How to Run Queueless

Queueless is a full-stack queue management system consisting of:
- **Frontend:** React + React Router + TypeScript + Vite (`frontend/`)
- **Backend:** PHP 8+ REST/JSON API with PDO (`backend/api/`)
- **Database:** MySQL / MariaDB via XAMPP (`database/schema.sql`)

---

## Architecture & Connection Flow

1. **Development mode (recommended):**
   - **MySQL** runs on `127.0.0.1:3306` serving `queueless_db`.
   - **PHP built-in server** listens on port `8001` with document root `C:\Projects\queueless`.
   - **Vite / React Router dev server** runs at port `5173`. The frontend derives the API hostname from the browser URL, so laptop and mobile devices on the same Wi-Fi can use the same setup. PHP allows credentialed CORS from same-host development origins so admin session cookies (`PHPSESSID`) work.
2. **Production build mode:**
   - Building `frontend/` (`npm run build`) generates `frontend/build/client` and `frontend/build/server/index.js`.
   - Running `npm run start` serves the React Router app on port `3000`; it communicates with PHP on port `8001` using the browser's hostname.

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
   C:\xampp\php\php.exe -S 0.0.0.0:8001 -t C:\Projects\queueless
   ```
   *(If `php` is on your system `PATH`, run `php -S 0.0.0.0:8001 -t C:\Projects\queueless` instead. Keep this terminal open. Binding to `0.0.0.0` is required for mobile devices on your Wi-Fi. Port `8001` avoids an unrelated server already using port `8000`.)*

3. **Verify the backend & database connection:**
   Open `http://localhost:8001/backend/api/public_display.php` in your browser or run:
   ```powershell
   Invoke-RestMethod http://localhost:8001/backend/api/public_display.php
   ```
   You should see JSON with `"success": true`.

---

## Step 3: Install & Start the React Frontend

1. **Check `frontend/.env`:** Do not set `VITE_API_BASE_URL` for local development. The frontend builds the PHP API URL from the hostname used to open the page and uses port `8001`. `VITE_BACKEND_ORIGIN` only configures Vite's optional `/backend` proxy.

2. **Install dependencies** (first time only):
   ```powershell
   Set-Location c:\Projects\queueless\frontend
   npm.cmd install
   ```
   > **Windows PowerShell note:** If `npm` fails with `running scripts is disabled on this system` (`npm.ps1` ExecutionPolicy error), use `npm.cmd` instead (e.g., `npm.cmd install`, `npm.cmd run dev`).

3. **Start the frontend development server:**
   ```powershell
   Set-Location c:\Projects\queueless\frontend
   npm.cmd run dev
   ```
   Open `http://localhost:5173/` on the laptop. For mobile testing, use `http://<laptop-LAN-IP>:5173/` from a phone on the same Wi-Fi (find the laptop IP with `ipconfig`). Allow PHP and Node through Windows Firewall if prompted.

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

To test the production SSR build:

1. Build and start the React Router server:
   ```powershell
   Set-Location c:\Projects\queueless\frontend
   npm.cmd run build
   npm.cmd run start
   ```
3. Keep MySQL (`3306`) and PHP (`:8001`) running, then open `http://localhost:3000/` (or `http://<laptop-LAN-IP>:3000/` on a phone).
   *(The frontend API hostname follows the page URL; PHP allows credentialed same-host requests for admin session cookies.)*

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
  Stop the existing process on that port. If you change PHP's port, update the API URL in `frontend/app/context/QueueContext.tsx` and allow the frontend origin in `backend/config/config.php`.
