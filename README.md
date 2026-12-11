# CrownHub

**Where Beauty Meets Opportunity.** Vote. Crown. Celebrate.

CrownHub is an existing Next.js 16 App Router application for pageant events, contestant registration, ticketing, and paid voting. It uses TypeScript, Supabase, Tailwind CSS, and QR codes.

## Local setup

Use Node.js 26 LTS or newer. From the project directory, install dependencies and create your private local environment file:

```powershell
node --version
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Edit `.env.local` with your Supabase project values and Daraja sandbox credentials. For a new Supabase project, run [`supabase/setup.sql`](supabase/setup.sql) in **Supabase Dashboard → SQL Editor** before expecting event data to load. The script creates the app tables, row-level access policies, public `images` bucket, and `fulfil_transaction` function. It is intended for a new/empty project; review it before running against a database containing app tables or live data.

Create the admin and organizer accounts in Supabase **Authentication → Users**. Set `ADMIN_EMAIL` to the admin account's exact email. Organizers need their own authenticated account; their events are scoped to their auth user ID.

Start the app with:

```powershell
npm run dev
```

Open `http://localhost:3000`. The public header has separate **Events**, **Tickets**, and **Voting** buttons. The organizer button opens sign in. Run `npm test`, `npm run lint`, and `npm run build` to check the project.

Contestants register from an event's registration link. Registration endpoints use the App Router `route.ts` convention and save entries for organizer review.

## Supabase

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for browser-safe reads. Set `SUPABASE_SECRET_KEY` only in the server environment for server-side operations. Never add a `NEXT_PUBLIC_` prefix to the secret key or commit real credentials. Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` names remain supported for older deployments.

The app uses the `events`, `contest_categories`, `contestants`, `transactions`, and `tickets` tables, the public `images` Storage bucket, and the `fulfil_transaction` RPC defined in `supabase/setup.sql`.

The email configured by `ADMIN_EMAIL` is the full-access administrator. Other authenticated Supabase users use the organizer workspace and can create, edit, publish, and manage only events whose `organizer_id` is their auth user ID. They can add and edit contestant categories, review contestants, and inspect payment activity. Event deletion is available when the event has no contestants, categories, payments, or tickets; events with operational records must be set to draft to preserve those records. Organizer data requests use the user's cookie-authenticated Supabase client so existing RLS policies remain active. The deployed RLS policies must allow organizers to read and manage their own events and related records; those policies are not defined in this repository and must be verified in the deployed project.

The SQL setup script creates organizer-scoped upload and delete policies for event posters and contestant photos. Public image downloads use the public bucket URL; Storage still enforces organizer ownership for uploads and deletes.

## Daraja sandbox

1. Create or sign in to an account at the [Safaricom Daraja developer portal](https://developer.safaricom.co.ke/).
2. Create a sandbox app and enable the M-Pesa Express (Lipa Na M-Pesa Online) API for it.
3. Copy the sandbox consumer key and consumer secret into `DARAJA_CONSUMER_KEY` and `DARAJA_CONSUMER_SECRET`.
4. Use the sandbox shortcode and passkey supplied for the sandbox app in `DARAJA_SHORTCODE` and `DARAJA_PASSKEY`.
5. Set `DARAJA_ENV=sandbox`. Set `DARAJA_TRANSACTION_TYPE=CustomerPayBillOnline` for a PayBill or `CustomerBuyGoodsOnline` for a Till. For Buy Goods, `DARAJA_SHORTCODE` is the Till and `DARAJA_BUSINESS_SHORTCODE` is the business/store shortcode when Safaricom supplies a different one. Start the app with `npm run dev`, then expose local port 3000 through a public HTTPS tunnel (for example, run `ngrok http 3000` in another terminal). Copy the tunnel's current `https://...` forwarding address and set `DARAJA_CALLBACK_URL` to that address plus `/api/payments/daraja/callback` (for example, `https://example.ngrok-free.app/api/payments/daraja/callback`). Do not use `localhost`, a made-up URL, or the port-forwarding link unless it is public and reachable by Safaricom. Restart `npm run dev` after changing `.env.local`; tunnel URLs can change when restarted.
6. Use a Daraja-supported sandbox test MSISDN. The checkout accepts Kenyan numbers with `07...`, `01...`, or `254...` prefixes and normalizes them to `254...` for Daraja. If entering a number directly in a Daraja tool, use the `254...` form. Test accepted, cancelled, failed, delayed, and duplicate callback cases, then check the transaction and ticket/vote records.

The server gets an OAuth token, submits an STK Push request using the configured PayBill/Till transaction type, records the returned `CheckoutRequestID` in the existing `transactions.provider_ref`, and waits for the callback. A successful callback is checked against the transaction amount, phone, and stored checkout reference; checkout status is queried with Daraja before calling `fulfil_transaction`. STK Push acceptance alone is not a payment success. Daraja rejection details are logged server-side to help diagnose shortcode, transaction type, callback URL, or credential configuration.

## Ticket recovery

Ticket checkout creates a 256-bit recovery code in the browser using Web Crypto. The server stores only its SHA-256 hash in `ticket_recovery_credentials`; the raw code is returned only to the checkout that supplied it, shown for copying/saving, and is never stored in local or session storage. Customers can use the code on `/my-tickets`. The payment status endpoint returns status only; ticket codes are returned only after a valid recovery code is checked and the completed transaction has exactly its purchased quantity of distinct, non-empty ticket codes.

`TICKET_RECOVERY_TOKEN_TTL_DAYS` controls recovery-code expiry. The default is `0` (no expiry); set a positive whole number to expire codes that many days after checkout. Expiring/revoking a recovery code does not invalidate existing ticket records or change ticket redemption. The recovery credential and rate-limit tables have RLS enabled, no `anon` or `authenticated` policies, and explicit access only for `service_role` server code.

Recovery is rate-limited persistently by both source IP (60 attempts) and source-plus-code (30 attempts) per 15-minute window. Client IP is read from `x-forwarded-for` only when the Vercel runtime sets its system `VERCEL=1` flag; Vercel documents this header as overwritten at its edge to prevent spoofing ([request headers](https://vercel.com/docs/headers/request-headers), [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)). Outside Vercel, requests share a conservative unknown-source bucket rather than trusting caller-provided IP headers. Rate-limit scope values are HMACed with the server-only Supabase service-role key; raw IPs and recovery codes are not stored in the rate-limit table.

Apply `supabase/migrations/20261209000100_ticket_recovery.sql` manually before enabling ticket checkout with recovery codes. This repository does not execute the migration. Existing tickets are preserved, but purchases created before recovery credentials existed cannot be recovered through `/my-tickets`; customers who did not save their QR codes need organizer assistance. The configured expiry default is non-expiring, so no scheduled token cleanup is required. Old rate-limit identity rows are pruned opportunistically by the database function.

Do not set `DARAJA_ENV=production` until Safaricom has approved production credentials and the production shortcode/passkey and HTTPS callback have been configured and tested. Production credentials are not included in this repository.

## Current integration limits

- `supabase/setup.sql` defines the initial schema and atomic, repeat-safe `fulfil_transaction(p_tx, p_receipt)` function. Run it in a new Supabase project before testing purchases.
- The public registration page uses default guidance and reads each event's configured categories. The deployed category and registration columns must match the schema expected by the app.
- Daraja credentials are stored only in the ignored local `.env.local`. Sandbox callbacks still require a publicly reachable HTTPS callback URL.
- There is no Cour Fest seed or event record in this repository. Events are stored in the connected Supabase project; remove any existing Cour Fest record from the organizer Events page if it is still present there. The app intentionally preserves events with ticket, payment, contestant, or category records instead of cascading destructive deletes.
