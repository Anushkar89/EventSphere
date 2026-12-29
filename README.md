# EventSphere

Full-stack Event Registration and Management Platform built with **React + Vite**, **Node.js + Express**, and **PostgreSQL**.

## Roles
- **PARTICIPANT** — discover events, register/waitlist, view QR passes, download PDF tickets, add `.ics` calendar invites, manage profile & notifications.
- **ORGANIZER** — create/edit/publish/unpublish/cancel/delete events, upload poster images, assign check-in volunteers, track registrations & attendance, view analytics, export CSV/PDF reports.
- **VOLUNTEER** — access only assigned events, scan QR passes via device camera, perform manual registration ID verification, view recent check-ins.
- **ADMIN** — platform overview & analytics, user management (activate/deactivate/role updates with lockout safeguards), event administration, audit logs.

## Project Structure
- `backend/` — Express 5 API, PostgreSQL pool (`pg`), JWT auth, bcrypt hashing, QR/PDF generation, multer uploads, nodemailer SMTP, helmet, rate limiting.
- `frontend/` — React 19 + Vite 8 SPA with route-level code splitting, Recharts analytics, and `html5-qrcode` camera scanner.

## Local Setup

### 1. Database (PostgreSQL 13+)
Create a database named `eventsphere`, then run:
```bash
psql -U postgres -d eventsphere -f backend/src/database/schema.sql
```
Incremental migrations are stored in `backend/src/database/migrations/` (each with `.down.sql` where applicable):
- `001_add_event_location_and_poster.sql`
- `002_add_pass_token_ciphertext.sql`
- `003_create_event_volunteers.sql`
- `004_stage7_stage8_features.sql`

### 2. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Generate strong secrets for `JWT_SECRET` and `PASS_ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Verify health: `GET http://localhost:5000/api/health`

### 3. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
In development, Vite proxies `/api` to `http://localhost:5000`. Leave `VITE_API_URL` blank locally.

## Provisioning the First Admin Account
Public registration intentionally blocks `ADMIN`. Promote an existing registered user via PostgreSQL:
```sql
UPDATE users SET role = 'ADMIN' WHERE LOWER(email) = 'admin@example.com';
```

## API Summary
- **Health:** `GET /api/health`
- **Auth & Profile:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `PATCH /api/auth/password`
- **Events:** `GET /api/events` (supports `search`, `category`, `location`, `dateFrom`, `dateTo`, `sort`, `page`, `limit`), `GET /api/events/recommendations`, `GET /api/events/mine`, `GET /api/events/analytics/overview`, `GET /api/events/:id`, `GET /api/events/:id/calendar.ics`, `POST /api/events`, `PUT /api/events/:id`, `PATCH /api/events/:id/{publish,unpublish,cancel}`, `DELETE /api/events/:id`, `POST /api/events/:id/poster`, `DELETE /api/events/:id/poster`, `GET /api/uploads/posters/:filename`
- **Registrations & Waitlist:** `POST /api/registrations`, `GET /api/registrations/mine`, `GET /api/registrations/:id`, `PATCH /api/registrations/:id/cancel`, `GET /api/events/:id/registrations`
- **Passes & Tickets:** `POST /api/passes/generate`, `GET /api/passes/mine`, `GET /api/passes/:id`, `GET /api/passes/:id/ticket`, `POST /api/passes/validate`
- **Attendance & Volunteers:** `GET /api/attendance/assigned-events`, `GET /api/attendance/lookup`, `GET /api/attendance/recent`, `POST /api/attendance/check-in`, `POST /api/attendance/manual-check-in`, `GET /api/events/:id/attendance`, `GET /api/events/:id/attendance/export/{csv,pdf}`, `GET/POST /api/events/:id/volunteers`, `DELETE /api/events/:id/volunteers/:volunteerId`
- **Admin:** `GET /api/admin/overview`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/audit-logs`
- **Notifications:** `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`

## Deployment Guide

### Backend (Render)
Use the included `render.yaml` Blueprint. Set `DATABASE_URL` (with `PGSSL=true`), `CORS_ORIGIN` (your Vercel URL), `APP_BASE_URL`, and optional `SMTP_*` variables. Run `schema.sql` against the production PostgreSQL database before first traffic.

**Storage Note:** Local poster uploads are written to `backend/uploads/posters` (or `UPLOADS_DIR`). On ephemeral containers like Render free tier, attach a persistent disk at `UPLOADS_DIR` or switch `uploadService.js` to S3/Cloudinary/R2 for durable media storage.

### Frontend (Vercel)
Deploy `frontend/` with the included `vercel.json` (SPA rewrites + security headers). Set `VITE_API_URL=https://<your-render-service>.onrender.com/api`.

### Backups
Schedule regular PostgreSQL backups (`pg_dump`) and test restoration periodically. Never commit `.env` files or secrets to source control.
