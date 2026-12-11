# CrownHub

**Where Beauty Meets Opportunity.** Vote. Crown. Celebrate.

CrownHub is a pageant and event platform for publishing events, registering contestants, selling M-Pesa tickets, and collecting paid votes. It is built with Next.js 16 App Router, React, TypeScript, Supabase, Tailwind CSS, and QR codes.

## Features

- Public event discovery with separate Events, Tickets, Voting, and My Tickets navigation.
- Contestant registration from each event page.
- Organizer review and management of events, categories, contestants, and payment activity.
- M-Pesa Daraja STK Push for ticket purchases and votes.
- QR ticket generation and private ticket recovery codes.
- Shared organizer workspace for authenticated organizer accounts.
- Responsive UI with mobile navigation, rounded event cards, warm accents, and hover states.

## Requirements

- Node.js 26 LTS or newer.
- An active Supabase project.
- A Safaricom Daraja application for M-Pesa payments.
- A public HTTPS deployment for production callbacks.

## Local setup

From the project directory:

```powershell
node --version
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Edit `.env.local` with your private Supabase and Daraja values. Never commit `.env.local`, production credentials, Supabase secret keys, or Daraja passkeys.

Start the development server:

```powershell
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

Required Supabase variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-server-only-secret-key
```

The server-only Supabase key must not use a `NEXT_PUBLIC_` prefix. Older deployments may use `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`; the application still supports those legacy names where applicable.

Administrator variables:

```env
ADMIN_EMAIL=admin@example.com
ADMIN_EMAILS=admin@example.com,second-admin@example.com
```

`ADMIN_EMAILS` is optional and accepts comma-separated addresses. `ADMIN_EMAIL` is kept for compatibility. Email matching is case-insensitive.

Daraja variables:

```env
DARAJA_ENV=production
DARAJA_CONSUMER_KEY=your-production-consumer-key
DARAJA_CONSUMER_SECRET=your-production-consumer-secret
DARAJA_PASSKEY=your-production-passkey
DARAJA_BUSINESS_SHORTCODE=your-store-or-head-office-number
DARAJA_SHORTCODE=your-till-number
DARAJA_TRANSACTION_TYPE=CustomerBuyGoodsOnline
DARAJA_CALLBACK_URL=https://your-domain.com/api/payments/daraja/callback
```

For a PayBill, use `CustomerPayBillOnline` and normally use the PayBill number for both shortcode fields. For Buy Goods, `DARAJA_BUSINESS_SHORTCODE` is the Safaricom store or head-office number used as `BusinessShortCode`, while `DARAJA_SHORTCODE` is the customer-facing Till used as `PartyB`.

The current production account uses this mapping:

```env
DARAJA_BUSINESS_SHORTCODE=4104711
DARAJA_SHORTCODE=4946053
DARAJA_TRANSACTION_TYPE=CustomerBuyGoodsOnline
```

The passkey must be the passkey issued for the Daraja production account and its associated business/store shortcode. Do not put real credentials in this README or `.env.example`.

## Supabase database

### New Supabase project

1. Open Supabase Dashboard -> SQL Editor.
2. Run [`supabase/setup.sql`](supabase/setup.sql) once.
3. Run both migrations listed below.
4. Create authenticated users under Authentication -> Users.

`setup.sql` creates the application tables, RLS policies, public `images` Storage bucket, and the atomic `fulfil_transaction` function. It is intended for a new or empty project. Review it before running it against a project containing live data.

### Existing Supabase project

Do not delete existing tables or rows. Run these migrations in SQL Editor:

1. [`supabase/migrations/20261209000100_ticket_recovery.sql`](supabase/migrations/20261209000100_ticket_recovery.sql) creates the private ticket recovery and rate-limit database objects.
2. [`supabase/migrations/20261211000100_transaction_failure_reason.sql`](supabase/migrations/20261211000100_transaction_failure_reason.sql) adds the Daraja failure reason stored for customer-facing diagnostics.

The recovery migration is safe to rerun when its tables already exist. Existing tickets and payment records are preserved.

## Users and permissions

Public visitors do not need an account. They can:

- Browse published events.
- Register as contestants.
- Buy tickets.
- Vote for approved contestants.
- Recover tickets with a saved recovery code.

Any authenticated Supabase user can use the shared organizer workspace. Organizers can create, edit, publish, and manage all events, categories, contestants, and payment activity. The organizer workspace is intentionally shared so accounts do not see separate event dashboards.

Administrator emails receive the full administrator dashboard. All organizer API routes still require a valid authenticated Supabase session before using the server-side Supabase client.

## Event deletion

An event can be deleted only when it has no categories, contestants, payments, or tickets. This protects voting and financial records from destructive deletion. Events with operational records should be edited and set to `draft` instead.

The database also prevents deleting an Auth user while events still reference that user's ID as `organizer_id`. Reassign or archive referenced events before removing an account.

## Daraja payments

The payment flow is:

1. The server loads the event price and validates the phone number and quantity.
2. Daraja OAuth obtains an access token using the server-only credentials.
3. Daraja receives an STK Push request.
4. The customer approves or cancels the prompt on the handset.
5. Safaricom posts the result to `DARAJA_CALLBACK_URL`.
6. The callback verifies the checkout reference, amount, phone, and Daraja status.
7. The `fulfil_transaction` RPC creates tickets or records votes only after verified success.

An STK Push acceptance response is not proof of payment. The transaction remains pending until the callback and status query confirm the result. Daraja result codes and descriptions are stored for failed payments and logged server-side for troubleshooting.

For production, use the deployed HTTPS callback URL, for example:

```env
DARAJA_CALLBACK_URL=https://crownhubticketing.vercel.app/api/payments/daraja/callback
```

Do not use `localhost` as a Safaricom callback. After changing any Daraja variable, restart local development or redeploy Vercel so the new server environment is loaded.

## Ticket recovery

Ticket checkout creates a cryptographically random recovery code in the browser. The server stores only its SHA-256 hash. The raw code is shown during checkout and is not stored in browser storage or the database.

Customers should save the code privately and use it on `/my-tickets`. Ticket QR codes are returned only after the recovery code is verified and the completed transaction contains the expected number of tickets.

Optional expiry configuration:

```env
TICKET_RECOVERY_TOKEN_TTL_DAYS=0
```

`0` or an empty value means no expiry. A positive whole number expires recovery codes after that many days. Recovery attempts are rate-limited in Supabase.

## Vercel deployment

1. Connect the Vercel project to `github.com/n00b01/ticketing`.
2. Use the `main` branch for production deployments.
3. Add all required environment variables under Vercel Project Settings -> Environment Variables.
4. Add Daraja variables to the `Production` environment.
5. Set `DARAJA_CALLBACK_URL` to the stable Vercel or custom-domain URL.
6. Redeploy after changing environment variables.

The production callback must be publicly reachable at:

```text
https://crownhubticketing.vercel.app/api/payments/daraja/callback
```

If Vercel reports `supabaseUrl is required`, `NEXT_PUBLIC_SUPABASE_URL` is missing from the Vercel environment. If the app builds but payment configuration fails, check the Daraja variables in the Production environment and redeploy.

## Verification

Run the project checks before deployment:

```powershell
npm test
npm run lint
npm run build
```

The test suite covers authentication rules, Kenyan phone normalization, contestant validation, ticket recovery, payment callback verification, Daraja request construction, voting deadlines, and transaction fulfillment.

## Project structure

```text
app/                    Next.js pages and API routes
components/             Shared UI and checkout components
lib/                    Auth, Supabase, Daraja, payment, and validation logic
supabase/setup.sql      Initial database schema and policies
supabase/migrations/    Incremental database migrations
tests/                  Node test suite
.env.example             Safe environment variable template
```

## Security notes

- Keep `.env.local` and all production credentials out of Git.
- Never expose `SUPABASE_SECRET_KEY`, Daraja Consumer Secret, or Daraja Passkey to the browser.
- Treat a pending STK Push as unpaid.
- Release tickets and count votes only after verified Daraja success.
- Rotate credentials if they are shared publicly or committed accidentally.

## Current status

The project is configured for deployment on Vercel with production Daraja Buy Goods support, a stable HTTPS callback, shared organizer access, responsive public navigation, QR ticket recovery, and the updated CrownHub UI.
