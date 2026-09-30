# Security notes

MKeja handles money, home access and personal data. This is how each risk is handled and what is still on you before launch.

## Data access

- Row-level security is on for every table. Tenants see their own home, bills and passes. Homeowners see the units they own and those tenants' names. Operators see the estates of their own company. Outsiders and anonymous visitors see only live marketplace listings.
- People can edit only their name and phone. Roles and company membership are protected by column privileges, so a signed-in user cannot promote themselves. This was tested against PostgreSQL.
- Anything that changes status or money runs through `SECURITY DEFINER` functions that check the caller. Examples: listing a unit, deciding at the gate, advancing repairs, creating orders and matching payments.
- The service-role key (`SUPABASE_SECRET_KEY`) is imported only by server files marked `server-only`. The server uses it for verified payment results, the daily job and seeding, and nothing else.

## Payments

- The amount charged always comes from the invoice in the database, never from the browser.
- Daraja callbacks are not signed. Four things protect them:
  1. The URL carries a 64-character secret, compared in constant time.
  2. Only a `CheckoutRequestID` the server created is accepted.
  3. Every success is re-confirmed with Safaricom's status API before money is recorded.
  4. `settlePayment` only acts on payments still pending, and M-Pesa receipt numbers are unique, so replays do nothing.
- Underpayments are never marked as paid. They go to the operator's matching list.
- Optional extra: allow only Safaricom's published callback IP ranges at your firewall or CDN.

## Access to homes

- Gate codes are four random digits, unique among active passes in an estate. Four digits can be guessed, so only operator staff can call the verify endpoint, and it is rate-limited per guard. QR tokens are 192-bit random values and are the better option at the gate.
- A pass lasts at most three days, and a resident can hold at most 20 active passes.

## Keja and AI

- Keja receives only the signed-in person's own data, loaded under their permissions.
- Its reply is forced through a tool with fixed screens, so it cannot trigger actions by itself; the person taps any button.
- The prompts tell the model to treat that data and the question as information, not instructions.

## Web

- Standard security headers are set in `next.config.mjs`: HSTS, frame denial, no MIME sniffing and a strict referrer policy.
- Consider adding a Content-Security-Policy once third-party scripts are settled.
- Sign-in callbacks only redirect to same-site paths.
- Inputs are validated with Zod on every route. Errors shown to people never include stack traces.

## Before launch

- **Kenya Data Protection Act 2019:** register with the Office of the Data Protection Commissioner, publish a privacy notice, and set retention periods for IDs, payslips and gate logs. Documents are stored in a private bucket under each person's own folder.
- **Rate limiting:** move it to Redis if you run more than one server instance.
- **Operational hygiene:** turn on Supabase point-in-time recovery, rotate the M-Pesa and Supabase secrets, and keep `MPESA_CALLBACK_SECRET` out of logs.
- **Penetration test:** get one done, focused on the payment callbacks and the gate endpoints.
