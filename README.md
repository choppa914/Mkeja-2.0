# MKeja

Homes, rent, visitors, repairs and a neighbourhood marketplace for Kenyan estates. There are four views: tenant, homeowner (including homeowners who let out several units), IHS estate operator, and shopper. Shoppers can buy from residents without being tenants.

This repository contains:

- **Front end:** Next.js 16 (App Router), React 19 and Tailwind 4.
- **Database and sign-in:** Supabase (Postgres, Auth, Storage).
- **Payments:** Safaricom Daraja (M-Pesa STK push and paybill).
- **Tax invoices:** a KRA eTIMS adapter.
- **Assistant:** Keja, running on the Claude API.

## Run it in two minutes (demo mode)

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no keys configured, the app runs on built-in sample data, every screen works, and the API answers `503`. Use the role menu at the top right to switch between the four views.

## Connect the back end

### 1. Supabase

1. Create a project at supabase.com.
2. Apply the database. Either use the CLI:

   ```bash
   npx supabase link --project-ref <your-ref>
   npx supabase db push
   ```

   Or paste `supabase/migrations/0001_mkeja.sql` into the SQL editor and run it.
3. Copy `.env.example` to `.env.local` and fill in these values from Project settings, API:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
4. In Authentication, URL configuration, add `http://localhost:3000/auth/callback` and your production equivalent as redirect URLs.
5. Optional sign-in methods:
   - **Phone sign-in:** enable the Phone provider and connect an SMS provider.
   - **Google:** enable Google.
6. Seed demo people and data:

   ```bash
   node --env-file=.env.local scripts/seed.mjs
   ```

   Sign in as `faith@mkeja.test` (tenant), `grace@mkeja.test` (homeowner), `ops@mkeja.test` (operator) or `john@mkeja.test` (shopper). The password is printed at the end of the seed.

People who sign up normally start as shoppers. Give someone another role, or attach an operator to their company, from the SQL editor. For example:

```sql
update profiles set roles = '{tenant,shopper}' where id = '<user id>';
update profiles set roles = '{operator}', org_id = '<org id>' where id = '<user id>';
```

Roles are deliberately not editable from the app.

### 2. M-Pesa (Daraja)

1. Create an app at developer.safaricom.co.ke with the M-Pesa Express (STK push) product. Copy the consumer key and secret. For sandbox, use shortcode `174379` and the passkey from the Daraja test credentials page.
2. Set `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY` and a long random `MPESA_CALLBACK_SECRET` (`openssl rand -hex 32`).
3. Safaricom must be able to reach your callback URL over HTTPS. Locally, run a tunnel such as `cloudflared tunnel --url http://localhost:3000` and set `NEXT_PUBLIC_SITE_URL` to the tunnel address.
4. For a till instead of a paybill, set `MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline` and `MPESA_PARTY_B` to the till number.
5. For payments made straight from the M-Pesa menu (C2B), register these two URLs with Daraja's C2B Register URL API:
   - `https://<site>/api/payments/c2b/<MPESA_CALLBACK_SECRET>/validation`
   - `https://<site>/api/payments/c2b/<MPESA_CALLBACK_SECRET>/confirmation`

   Ask residents to use their unit code (for example `B-04`) as the account number. Matching payments settle automatically. Anything else waits under Finance for an operator.

How a payment flows:

1. `POST /api/payments/stk` takes the amount from the invoice in the database and sends the prompt to the phone.
2. The app polls `GET /api/payments/{id}` while the person enters their PIN.
3. Safaricom calls `/api/payments/stk-result/{secret}`.
4. Before recording anything, the server confirms the result with Safaricom's status API.
5. If the callback never arrives, the poll (after 30 seconds) and the daily job ask Safaricom directly.

Callback paths avoid the words "mpesa", "safaricom" and "query" because Daraja rejects URLs that contain them.

Going live needs Safaricom's production approval for your shortcode. Then set `MPESA_ENV=production`.

### 3. KRA eTIMS

`src/lib/etims.ts` issues an eTIMS invoice after a payment for any bill marked `etims_required`. Until `ETIMS_ENABLED=true` it records a local reference (`LOCAL-…`), which is **not a tax invoice**.

To go live:

1. Register an OSCU or VSCU device with KRA and get it certified, directly or through a certified integrator.
2. Map the request fields in `etims.ts` to the specification KRA issues with your device.
3. Set the `ETIMS_*` variables.

The tax type for each kind of bill is in `TAX_BY_KIND`:

| Kind of bill | Treatment in the code |
| --- | --- |
| Residential rent | Exempt |
| Service charge, management fees, utilities | 16% VAT |
| Person-to-person marketplace sales | Non-VAT |

**Confirm these with your tax adviser**, and also how Monthly Rental Income tax should be handled for landlords, before relying on them.

### 4. Keja (Claude API)

Set `ANTHROPIC_API_KEY`. The model is `KEJA_MODEL` (default `claude-sonnet-5`); a smaller model such as `claude-haiku-4-5-20251001` is cheaper for high volume.

Keja only sees the signed-in person's own data, loaded under their permissions. It replies through a fixed tool, so its buttons can only open screens that exist. Repair triage (`/api/repairs/triage`) uses the same key.

### 5. Deploy (Vercel)

1. Import the repository.
2. Add every variable from `.env.example`, with `NEXT_PUBLIC_SITE_URL` set to your domain.
3. Set `CRON_SECRET` to a random string. `vercel.json` runs `/api/cron/daily` at 05:00 UTC (08:00 in Nairobi), and Vercel sends the secret automatically.

The in-memory rate limiter in `src/lib/rate-limit.ts` is per instance. Swap it for Redis (for example Upstash) when you scale out.

## Project layout

```
supabase/migrations/0001_mkeja.sql   tables, row-level security, guarded functions, storage
scripts/seed.mjs                     demo people and data
src/proxy.ts                         session refresh, /app requires sign-in
src/app/app/page.tsx                 loads the person's data, renders the app
src/app/login/                       email, phone code and Google sign-in
src/app/api/…                        route handlers (below)
src/components/MKejaApp.jsx          the UI; demo data when signed out, API when signed in
src/lib/                             Supabase clients, auth, validation, M-Pesa, eTIMS, Keja, bootstrap
```

## API

Every route returns JSON. Errors come back as `{ "error": "message written for the person" }` with a matching status code.

| Method and path | Who | What it does |
| --- | --- | --- |
| `GET /api/bootstrap` | anyone signed in | All data for the person's screens |
| `POST /api/payments/stk` | bill payer | Sends an M-Pesa prompt for an invoice |
| `GET /api/payments/{id}` | payer, operator | Payment status (asks Safaricom if the callback is late) |
| `POST /api/payments/stk-result/{secret}` | Safaricom | STK callback |
| `POST /api/payments/c2b/{secret}/{step}` | Safaricom | Paybill validation and confirmation |
| `POST /api/payments/match` | operator | Match an unmatched payment to a bill |
| `POST /api/visitors`, `DELETE /api/visitors/{id}` | tenant | Create or cancel a gate pass |
| `PATCH /api/gate/events/{id}` | tenant | Let a waiting visitor in or turn them away |
| `POST /api/gate/verify` | operator (gate staff) | Check a 4-digit code or QR token |
| `POST /api/repairs`, `POST /api/repairs/triage` | tenant, homeowner | Report a repair; Keja's assessment |
| `POST /api/repairs/{id}/advance` | operator | Move a repair to the next stage |
| `POST /api/units`, `POST /api/units/{id}/list` | homeowner | Add a unit; list an empty one with IHS leasing |
| `GET /api/listings`, `POST /api/listings` | public; signed in | Browse; sell something |
| `POST /api/orders` | signed in | Reserve an item and create its bill |
| `POST /api/applications/{id}/advance` | operator | Move an applicant along |
| `POST /api/ops/remind` | operator | SMS a rent reminder |
| `POST /api/keja` | signed in | Ask Keja |
| `POST /api/uploads` | signed in | Signed upload URL for photos and documents |
| `GET /api/cron/daily` | Vercel Cron | Late callbacks, expired holds, eTIMS retries, reminders |

## What is live and what is still sample content

When someone signs in, the following read and write real data:

- **Tenants:** home, rent due and payment, visitor passes and gate requests.
- **Homeowners:** the rental portfolio, including adding and listing units, and the service charge payment.
- **Operators:** the work queue, collection figures and estate heatmaps, unmatched payments, leasing applicants and repair work orders.
- **Everyone:** marketplace listings, orders and payments, repair reports with Keja triage, and Keja itself.

These panels still show sample content in live mode and are the next things to connect:

- **Tenant:** rent history and on-time streak, lease document, services catalogue, account details.
- **Homeowner:** the owner-occupier "My home" panel, service charge breakdown, payment history, payout timeline, utility meters.
- **Operator:** finance day chart and allocation bar, transaction list, empty-homes list, vendor stats.
- **Shopper:** delivery tracking detail.
- **Everywhere:** the photo and document upload tiles. The upload API exists; the tiles don't call it yet.
- **Estate map** (`src/components/mkeja/estatemap.jsx`, 3D scene in `estate3d.jsx`, built with Three.js, React Three Fiber, drei and postprocessing): the homeowner's and operator's home screens. Add `?flat=1` to the URL for the lighter SVG version, which is also used automatically where WebGL isn't available. Window colours and arrears pins use live data when signed in; the move-in vans follow the onboarding files below.
- **Onboarding** (`src/components/mkeja/onboarding.jsx`): buyer and tenant vetting, approval and move-in files, on every role's page. They share one in-page store and are not yet saved to the database.

## Checks already run

- The migration was applied to PostgreSQL 16, then row-level security was exercised as a tenant, homeowner, operator, outsider and anonymous visitor. Outsiders see nothing, and tenants cannot change their own roles or mark bills paid.
- `next build` passes with full type checking.
- A browser test covers demo mode on all 23 screens.
- A browser test covers live mode against a mock API: payment prompt and polling, passes, gate decisions, error messages and Keja.
# mkeja
# mkeja
