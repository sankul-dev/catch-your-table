# Catch Your Table

Sports venue booking and management platform: players find and book courts, turfs and nets with live availability and online payment; venue owners manage courts, pricing, bookings and earnings; admins run the marketplace.

## Stack

- **Web:** React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router
- **API:** Node.js, Express 5, TypeScript, Zod validation (shared with the browser)
- **Database:** PostgreSQL with Prisma. Double booking is blocked by a database exclusion constraint.
- **Payments:** Razorpay · **Email:** Resend · **Hosting:** Vercel

## Run locally

```bash
cp .env.example .env        # then set DATABASE_URL and JWT_SECRET
npm install
npm run db:migrate          # create tables
npm run db:seed             # sports and settings (db:seed:demo adds sample venues)
npm run dev                 # web on http://localhost:5173, API on :3001
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Web and API with hot reload |
| `npm test` | API integration tests (needs a Postgres test DB, see `TEST_DATABASE_URL`) and web unit tests |
| `npm run typecheck` | Type-check web and server |
| `npm run build` | Production build |

## Deploy (Vercel)

1. Import the repository in Vercel.
2. Add **Neon Postgres** from the Storage tab (sets `DATABASE_URL`).
3. Add `JWT_SECRET` and `APP_URL` (your site URL) under Environment Variables, plus any optional keys from `.env.example`.
4. Deploy. The build runs migrations and seeds reference data automatically.

## Project layout

```
api/            Vercel serverless entry for the API
server/         Express app, routes, services
prisma/         Schema, migrations, seed
shared/         Validation schemas and types used by both web and API
src/            React app (pages, components, lib)
tests/          API integration tests and web unit tests
```
