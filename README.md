# CrownHub

**Where Beauty Meets Opportunity.** Vote. Crown. Celebrate.

CrownHub is a platform for pageant and festival events. It covers event discovery, contestant registration, M-Pesa ticket sales, paid voting, and an organizer dashboard.

**Live site:** [crownhub.co.ke](https://crownhub.co.ke/)

## Features

- Public event discovery with Events, Tickets, Contestants, and My Tickets pages
- Homepage leaderboard showing the leading contestant in each category, ranked by votes
- Contestant registration from each event page
- M-Pesa (Daraja STK Push) payments for tickets and votes
- QR tickets with private recovery codes
- Shared organizer workspace for events, categories, contestants, and payments

## Tech stack

Next.js 16 (App Router), React, TypeScript, Tailwind CSS, Supabase, Safaricom Daraja.

## Getting started

**Requirements:** Node.js 26 LTS or newer, a Supabase project, and a Daraja app.

```bash
npm ci
cp .env.example .env.local   # Windows: Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

Set these in `.env.local` and in the deployment provider for production. Never commit real values.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase key |
| `SUPABASE_SECRET_KEY` | Server-only Supabase key |
| `ADMIN_EMAILS` | Comma-separated admin emails (`ADMIN_EMAIL` also works) |
| `DARAJA_ENV` | `sandbox` or `production` |
| `DARAJA_CONSUMER_KEY` / `DARAJA_CONSUMER_SECRET` | Daraja app credentials |
| `DARAJA_PASSKEY` | Daraja passkey |
| `DARAJA_BUSINESS_SHORTCODE` | PayBill or Buy Goods business/store shortcode |
| `DARAJA_SHORTCODE` | PayBill or Buy Goods Till number |
| `DARAJA_TRANSACTION_TYPE` | `CustomerPayBillOnline` or `CustomerBuyGoodsOnline` |
| `DARAJA_CALLBACK_URL` | Public HTTPS callback ending in `/api/payments/daraja/callback` |
| `TICKET_RECOVERY_TOKEN_TTL_DAYS` | Optional recovery-code expiry (`0` = never) |

For PayBill, use the same number for both shortcode variables. For Buy Goods, use the business/store number for `DARAJA_BUSINESS_SHORTCODE` and the Till number for `DARAJA_SHORTCODE`.

## Database setup

1. In **Supabase -> SQL Editor**, run `supabase/setup.sql` once on a new project.
2. Run the migrations in `supabase/migrations/` in order.
3. Create organizer and admin users under **Authentication -> Users**.

On an existing project, run only the migrations. `setup.sql` is intended for empty projects.

## Payments (Daraja)

1. The server validates the request and sends an STK Push.
2. The customer approves the prompt on their phone.
3. Safaricom calls the callback URL with the result.
4. The callback checks the reference, amount, phone, and Daraja status.
5. `fulfil_transaction` issues tickets or counts votes only after verified success.

An accepted STK Push is not proof of payment. Transactions stay pending until the callback is verified.

For local callback testing, use a public HTTPS tunnel and set `DARAJA_CALLBACK_URL` to its callback route. Production should use a stable HTTPS deployment URL.

## Roles

- **Public visitors** can browse events, register as contestants, buy tickets, vote, and recover tickets with a recovery code.
- **Organizers** (any authenticated user) share one workspace for events, categories, contestants, and payments.
- **Admins** (emails in `ADMIN_EMAILS`) get the full admin dashboard.

Events with categories, contestants, payments, or tickets cannot be deleted. Set them to `draft` instead. An Auth user cannot be deleted while events reference them as `organizer_id`.

## Deployment (Vercel)

1. Connect the repository and deploy the `main` branch.
2. Add all environment variables under **Settings -> Environment Variables**.
3. Set `DARAJA_CALLBACK_URL` to the production HTTPS callback URL.
4. Redeploy after any variable change.

## Scripts

```bash
npm test        # run tests
npm run lint    # lint
npm run build   # production build
```

## Project structure

```text
app/                  Pages and API routes
components/           Shared UI and checkout components
lib/                  Auth, Supabase, Daraja, and validation logic
supabase/             setup.sql and migrations
tests/                Test suite
```

## Security

- Keep `.env.local` and all credentials out of Git.
- Never expose `SUPABASE_SECRET_KEY`, the Daraja consumer secret, or the passkey to the browser.
- Create organizer accounts manually in Supabase when appropriate.
- Rotate any credential that has been shared or committed.

## Status

In active development.
