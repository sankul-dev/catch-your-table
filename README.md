# Catch Your Table

Sports venue booking and management platform: players find and book courts, turfs and nets with live availability and online payment; venue owners manage courts, pricing, bookings and earnings; admins run the marketplace.

## Stack

- **Web:** React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router
- **API:** Node.js, Express 5, TypeScript, Zod validation (shared with the browser)
- **Database:** PostgreSQL with Prisma. Double booking is blocked by a database exclusion constraint.
- **Payments:** Razorpay · **Email:** Gmail (SMTP) or Resend · **Hosting:** Vercel
- **Mobile:** Expo (React Native) app for Android and iOS in `mobile/`. See [mobile/README.md](mobile/README.md).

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
3. Add `JWT_SECRET` under Environment Variables, plus any optional keys from `.env.example`. `APP_URL` defaults to the project's production domain on Vercel; set it only when you use a custom domain.
4. Deploy. The build runs migrations and seeds reference data automatically.
5. Sign up on the live site, then make yourself an admin by running `npm run make-admin -- you@example.com` locally with `DATABASE_URL` pointing at the production database.

Without Razorpay keys, set `PAYMENTS_SIMULATED=1` to let bookings complete in test mode. For a demo with sample venues, games and coaches, set `SEED_DEMO=1` and `DEMO_PASSWORD`.

For email, the free option is Gmail: turn on 2-Step Verification, create an app password, and set `SMTP_HOST=smtp.gmail.com`, `SMTP_USER` (your Gmail address) and `SMTP_PASS` (the app password). Once you own a domain, switch to Resend with `RESEND_API_KEY` and `EMAIL_FROM`.

## Features

- **Players:** search venues by city, sport, price and amenities, with a map; live slot availability; book and pay online; cancel with automatic refunds under each venue's policy; reviews after playing; pickup games; coaching requests
- **Venue owners:** venue editor with map location, opening hours, courts, peak and weekend prices, photos; review before going live; calendar with walk-ins and blocked slots; bookings and earnings
- **Coaches:** profile reviewed before going live; accept or decline requests
- **Places to play:** real venues that don't take bookings here yet, from open map data, refreshed daily. See [listings/README.md](listings/README.md)
- **Offline:** the website and app keep a saved copy of venues and places, and refresh when internet returns
- **Admins:** venue and coach review, users, bookings and refunds, commission rate, contact messages

## Project layout

```
api/            Vercel serverless entry for the API
listings/       Real places to play: city list, builder and saved data
mobile/         Expo (React Native) app for players
server/         Express app, routes, services
prisma/         Schema, migrations, seed
shared/         Validation schemas and types used by both web and API
src/            React app (pages, components, lib)
tests/          API integration tests and web unit tests
```
