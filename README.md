# Queueless – Queue Management System

## 1. Project Title

**Queueless – Queue Management System**

## 2. Project Overview

Queueless is a web-based queue management system designed to make service queues easier to use and manage. Its React frontend lets visitors register for a service and receive a digital queue token. Visitor registration, token confirmation, public queue display, and authenticated admin queue management use PHP APIs backed by MySQL.

## 3. Project Objectives

- Reduce the need for visitors to wait in physical lines.
- Provide visitors with a clear digital token and queue information.
- Help administrators organize and monitor service queues.
- Build the project in phases, beginning with the frontend.

## 4. Key Features

- Visitor Registration
- Digital Token Generation
- Token Confirmation
- Visitor Token Cancellation
- Public Queue Display
- Admin Login
- Admin Dashboard
- Token Management
- Queue Control
- Closed Token Editing

The project contains React frontend screens and PHP API endpoints for these features. Visitor, public-display, dashboard, token-management, and queue-control flows use the database-backed APIs.

## 5. Project Modules

- **Visitor Registration:** Collects a visitor's details and selected service.
- **Digital Token Generation:** Assigns a queue token to a registered visitor.
- **Token Confirmation:** Presents the visitor's token and related queue information.
- **Public Queue Display:** Shows queue progress for visitors.
- **Admin Login:** Provides an entry point for administrators.
- **Admin Dashboard:** Summarizes queue activity for administrators.
- **Token Management:** Supports reviewing and finding queue tokens.
- **Queue Control:** Supports managing the order and progress of the queue.
- **Closed Token Editing:** Provides a screen for updating details associated with a closed token.

## 6. Technology Stack

- **Frontend:** React, Vite, and CSS
- **Backend:** PHP with PDO
- **Database:** MySQL (local development with XAMPP)
- **API style:** PHP endpoints returning JSON
- **Project type:** Web-based Queue Management System

## 7. Project Folder Structure

The project uses the following existing folders and files:

```text
Queueless/
├── backend/
│   ├── api/
│   │   ├── admin_auth.php
│   │   ├── cancel_token.php
│   │   ├── dashboard_stats.php
│   │   ├── edit_closed_token.php
│   │   ├── generate_token.php
│   │   ├── get_token_status.php
│   │   ├── manage_tokens.php
│   │   ├── public_display.php
│   │   ├── queue_control.php
│   │   └── register_visitor.php
│   └── config/
│       ├── config.php
│       └── db.php
├── database/
│   ├── schema.sql
│   └── migrations/
│       └── 20261209_add_cancelled_token_status.sql
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   ├── main.jsx
│   │   └── store.js
│   ├── index.html
│   ├── register.html
│   ├── token-confirmation.html
│   ├── public-display.html
│   ├── admin-login.html
│   ├── admin-dashboard.html
│   ├── token-management.html
│   ├── queue-control.html
│   ├── closed-token-edit.html
│   └── assets/
│       └── css/
│           └── style.css
├── documentation/
│   └── README.md
└── README.md
```

## 8. How to Run the Frontend and Backend

### A. Prepare the database with XAMPP

1. Start the existing local MySQL service (the configured connection is `127.0.0.1:3306`).
2. The configured database name is `queueless_db`. Do not import `database/schema.sql` if this database already exists: importing the schema can add tables and seed services/admin data. Import it only when setting up a new database. For an existing database, apply `database/migrations/20261209_add_cancelled_token_status.sql` to enable the cancellation status.

### B. Install and build the React frontend

1. Install Node.js and npm if they are not already installed.
2. In a terminal, move to the frontend folder and install dependencies:
   ```powershell
   Set-Location C:\Projects\queueless\frontend
   npm install
   ```
3. Build the React pages:
   ```powershell
   npm run build
   ```
   The production files are written to `frontend/dist/`.

### C. Configure and run the PHP backend

1. In VS Code, open **Terminal** → **New Terminal**. Make sure the terminal is at the project root (`C:\Projects\queueless`).
2. The database connection defaults are host `127.0.0.1`, port `3306`, database `queueless_db`, user `root`, and an empty password. To use a file, copy `backend/.env.example` to `backend/.env` or create a project-root `.env` and set `QUEUELESS_DB_HOST`, `QUEUELESS_DB_PORT`, `QUEUELESS_DB_NAME`, `QUEUELESS_DB_USER`, and `QUEUELESS_DB_PASS`. The backend reads the project-root file first and then `backend/.env`; values already set in the PHP process environment take precedence. Alternatively, set variables in the same terminal before starting PHP:
   **Command Prompt (CMD):**
   ```cmd
   set "QUEUELESS_DB_PASS=your-local-MySQL-password"
   ```
   **PowerShell:**
   ```powershell
   $env:QUEUELESS_DB_PASS = "your-local-MySQL-password"
   ```
   Set any other connection value the same way, replacing `PASS` with `HOST`, `PORT`, `NAME`, or `USER`. Leave `QUEUELESS_DB_PASS` unset if the account has an empty password. Do not put your real password in a public repository.
3. Start PHP's local development server so it is reachable from the laptop and mobile devices on the same Wi-Fi:
   ```powershell
   C:\xampp\php\php.exe -S 0.0.0.0:8001 -t C:\Projects\queueless
   ```
   If `php` is already on your PATH, use `php -S 0.0.0.0:8001 -t C:\Projects\queueless`. Keep this terminal open while testing. Port `8001` avoids the unrelated local server on port `8000`.
4. The backend API is available at `http://localhost:8001/backend/api/`. During Vite development, the frontend calls `/backend/api` through Vite's local proxy.

### D. Open and test the application

Start the React frontend separately by following the Vite instructions below. The visitor registration, token status, and public queue display use the PHP APIs and require a running MySQL service and the existing `queueless_db` database.

For frontend development with Vite hot reload, keep the PHP server running on port `8001`, open a second terminal in `frontend/`, run `npm.cmd install` once and then `npm.cmd run dev`, and visit `http://localhost:5173/`. On a phone connected to the same Wi-Fi, visit `http://<laptop-LAN-IP>:5173/` (find the IP using `ipconfig`). Allow PHP and Node through Windows Firewall if prompted. For Vercel deployment, set `VITE_API_BASE_URL` and PHP's `QUEUELESS_ALLOWED_ORIGINS` as described in [HOW_TO_RUN.md](./HOW_TO_RUN.md#deploying-the-frontend-to-vercel).

The registration endpoint accepts a JSON `POST` with `service`, `visitor_name`, and `mobile`. The public display endpoint accepts `GET`; token status accepts `GET` with `token_id`. Admin and queue-management endpoints require an authenticated admin session and use live database records.

The token confirmation screen can refresh token/queue status and cancel a waiting token. Cancellation uses `POST cancel_token.php` with `token_id` and the registered `mobile`; the endpoint verifies both and rejects tokens that are no longer waiting.

## 9. Current Development Status

The project is in **Phase 2 – Core Development**. All frontend pages are rendered with React and built with Vite. The PHP API files and MySQL schema are in place. Configure the local database connection and ensure `queueless_db` exists before registering visitors. Visitor registration, token confirmation, public queue display, and admin queue management use the database-backed APIs.

## 10. Future Enhancements

- Add end-to-end testing for frontend and API workflows.
- Add real-time queue updates.
- Prepare deployment configuration and production security settings.

## 11. Project Team

- **Project name:** Queueless – Queue Management System
- **Project ID:** PRJ-02
- **Team:** Queueless project team

## Project Schedule

- **Project phase:** Phase 2 – Core Development
- **Start date:** 07 December 2026
- **End date:** 31 December 2026
- ## Project Demo Video

Watch the Queueless Queue Management System Demo:
[Click here to watch the video](https://youtu.be/zJ_u9nWR180)
