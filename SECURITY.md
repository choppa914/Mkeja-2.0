# Security notes

MKeja handles money, home access and personal data. This is how each risk is handled and what is still on you before launch.

## Data access

- Row-level security is on for every table. Tenants see their own home, bills and passes. Homeowners see the units they own and those tenants' names. Operators see the estates of their own company. Caretakers see the homes, reports, messages, repairs and gate log of the estates they are posted to, and nothing about money, leases or sales. Outsiders and anonymous visitors see only live marketplace listings.
- People can edit only their name and phone. Roles and company membership are protected by column privileges, so a signed-in user cannot promote themselves. This was tested against PostgreSQL.
- Anything that changes status or money runs through `SECURITY DEFINER` functions that check the caller. Examples: listing a unit, deciding at the gate, advancing repairs, creating orders, matching payments, charging and waiving penalties, moving a sale on and posting to a resident's conversation.
- The service-role key (`SUPABASE_SECRET_KEY`) is imported only by server files marked `server-only`. The server uses it for verified payment results, the daily job and seeding, and nothing else.

## Penalties

- A penalty can only come from a rule in `penalty_rules`, and the charge saves a copy of that rule as it stood, so changing a rule later never rewrites an old charge.
- Every penalty carries its evidence: the facts the office checked, the arithmetic, and the invoices or reports it came from. The tenant reads the same record on their invoice as the office wrote. `raise_penalty` refuses a charge with no amount and no rule.
- Only an operator can charge, waive or uphold. Only the person charged can dispute, and a dispute needs a written reason. Waiving needs a written reason too, because the tenant sees it.
- Late rent and late service charge are applied by `apply_late_penalties()` from the nightly job, running as the service role. Execute is revoked from `authenticated`, so nobody can charge a month of penalties by calling an API.
- A penalty joins the home's open bill as an `invoice_lines` row; a trigger keeps `invoices.amount_kes` equal to the sum of its lines, so a total can never drift from what it is made of. Waiving a penalty on a bill that was already paid issues a credit line on the next bill rather than silently rewriting history.

## Reports and messages

- A resident can only report something for a home they rent or own, and the estate is taken from that home rather than from the request.
- "Don't show my name" hides the reporter from the estate screens. It is pseudonymity, not anonymity: the office can still identify the reporter in the database, which is what lets them answer, and what a harassment report needs. Say so in your privacy notice.
- Staff notes can be marked internal and the reporter's policy does not return them. Closing a report needs a written reason, which the resident sees.
- Only the operator can dismiss a report with no action; a caretaker can acknowledge, investigate and resolve.

## Sales

- Booking fees, deposits and balances are ordinary invoices with a `deal_id`, so they go through the same M-Pesa, eTIMS and matching paths as rent, with the same protections.
- The two paid stages of a deal are not clickable. `advance_deal` refuses `booking_paid` or `deposit_paid` until a paid invoice of that kind exists, and refuses `completed` until the full price is in, so the pipeline can never claim money that never arrived.
- `raise_deal_invoice` refuses to bill more than the agreed price, or to raise the same bill twice. Cancelling a deal voids its unpaid bills and puts the property back on the market.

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

- **Kenya Data Protection Act 2019:** register with the Office of the Data Protection Commissioner, publish a privacy notice, and set retention periods for IDs, payslips, gate logs, incident reports and caretaker conversations. Documents and incident photos are stored in private buckets under each person's own folder; estate staff can read the whole `evidence` bucket, which your notice should say.
- **The /demo page:** `/demo` signs in as one of the seeded accounts. It grants nothing on its own, but if `NEXT_PUBLIC_DEMO_PASSWORD` is set the cards sign in with one tap, so leave it unset on anything reachable from the internet, and do not seed demonstration accounts into a database that holds real people.
- **Rate limiting:** move it to Redis if you run more than one server instance.
- **Operational hygiene:** turn on Supabase point-in-time recovery, rotate the M-Pesa and Supabase secrets, and keep `MPESA_CALLBACK_SECRET` out of logs.
- **Penetration test:** get one done, focused on the payment callbacks and the gate endpoints.
