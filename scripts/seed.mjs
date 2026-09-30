/**
 * Seeds a fresh Supabase project with demo people and data that match the app's sample screens.
 *
 *   node --env-file=.env.local scripts/seed.mjs
 *
 * Creates five sign-ins (password from SEED_PASSWORD, or the default printed at the end):
 *   faith@mkeja.test  tenant in Kilimani Heights B-04, also sells on the marketplace
 *   grace@mkeja.test  homeowner with three rentals (A-12, C-09, G-02)
 *   ops@mkeja.test    estate operator for all three estates
 *   john@mkeja.test   shopper
 *   kevin@mkeja.test  tenant in Grace's A-12
 *
 * Use it on development projects only. It refuses to run twice.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (for example with --env-file=.env.local).");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const PASSWORD = process.env.SEED_PASSWORD || "mkeja-demo-2026";

const must = ({ data, error }, what) => {
  if (error) { console.error(`Failed: ${what}:`, error.message); process.exit(1); }
  return data;
};

const { data: existing } = await db.from("orgs").select("id").eq("name", "IHS Estate Management").maybeSingle();
if (existing) { console.log("Already seeded. Reset the database to seed again."); process.exit(0); }

// ---------------------------------------------------------------- people
async function person(email, full_name, phone, roles, org_id = null) {
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name } });
  if (error) { console.error(`Could not create ${email}:`, error.message); process.exit(1); }
  const id = data.user.id;
  must(await db.from("profiles").update({ full_name, phone, roles, org_id }).eq("id", id), `profile ${email}`);
  return id;
}

const org = must(await db.from("orgs").insert({ name: "IHS Estate Management" }).select("id").single(), "org").id;
const faith = await person("faith@mkeja.test", "Faith Adhiambo", "254712345678", ["tenant", "shopper"]);
const grace = await person("grace@mkeja.test", "Grace Njoroge", "254722111222", ["homeowner", "shopper"]);
const ops = await person("ops@mkeja.test", "Estate Office", "254733000111", ["operator"], org);
const john = await person("john@mkeja.test", "John Mutua", "254701555666", ["shopper"]);
const kevin = await person("kevin@mkeja.test", "Kevin Otieno", "254711222333", ["tenant"]);

// ---------------------------------------------------------------- estates and homes
const estates = must(await db.from("estates").insert([
  { org_id: org, name: "Kilimani Heights", area: "Kilimani" },
  { org_id: org, name: "Riverside Gardens", area: "Riverside" },
  { org_id: org, name: "Ngong View", area: "Ngong Road" },
]).select("id, name"), "estates");
const E = Object.fromEntries(estates.map((e) => [e.name, e.id]));

const special = {
  "Kilimani Heights:B-04": { rent_kes: 45000, beds: "2 bed" },
  "Kilimani Heights:A-12": { rent_kes: 38000, beds: "1 bed", owner_id: grace, value_kes: 6200000, bought_kes: 5400000 },
  "Riverside Gardens:C-09": { rent_kes: 62000, beds: "3 bed", owner_id: grace, value_kes: 12800000, bought_kes: 11000000 },
  "Ngong View:G-02": { rent_kes: 32000, beds: "1 bed", owner_id: grace, value_kes: 6200000, bought_kes: 5900000, status: "vacant" },
};
const rows = [];
for (const [name, id] of Object.entries(E)) {
  const codes = new Set(Object.keys(special).filter((k) => k.startsWith(name)).map((k) => k.split(":")[1]));
  for (const f of ["A", "B", "C", "D"]) for (const n of [1, 2, 3, 5]) codes.add(`${f}-${String(n).padStart(2, "0")}`);
  for (const code of codes) {
    const s = special[`${name}:${code}`] ?? {};
    const vacant = s.status === "vacant" || (!s.rent_kes && Math.random() < 0.08);
    rows.push({
      estate_id: id, estate_name: name, code, beds: s.beds ?? "2 bed",
      rent_kes: s.rent_kes ?? 35000 + Math.round(Math.random() * 6) * 2500,
      status: vacant ? "vacant" : "occupied", owner_id: s.owner_id ?? null,
      value_kes: s.value_kes ?? null, bought_kes: s.bought_kes ?? null,
      vacant_since: vacant ? new Date(Date.now() - 18 * 864e5).toISOString() : null,
    });
  }
}
const units = must(await db.from("units").insert(rows).select("id, code, estate_name, status, rent_kes"), "units");
const U = (estate, code) => units.find((u) => u.estate_name === estate && u.code === code);

// ---------------------------------------------------------------- leases and rent
const today = new Date();
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const thisMonth = `${ym(today)}-01`;
const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
const nextMonth = `${ym(next)}-01`;
const monthName = (iso) => new Date(iso).toLocaleString("en-GB", { month: "long" });

const b04 = U("Kilimani Heights", "B-04"), a12 = U("Kilimani Heights", "A-12"), c09 = U("Riverside Gardens", "C-09");
must(await db.from("leases").insert([
  { unit_id: b04.id, tenant_id: faith, starts_on: "2024-03-01", ends_on: "2027-02-28", rent_kes: 45000, deposit_kes: 90000 },
  { unit_id: a12.id, tenant_id: kevin, starts_on: "2025-07-01", ends_on: "2027-06-30", rent_kes: 38000, deposit_kes: 76000 },
]), "leases");

const invoices = [];
for (const u of units.filter((x) => x.status === "occupied")) {
  const payer = u.id === b04.id ? faith : u.id === a12.id ? kevin : null;
  const late = u.id !== b04.id && Math.random() < 0.15;
  invoices.push({
    unit_id: u.id, payer_id: payer, kind: "rent", period: thisMonth, description: `${monthName(thisMonth)} rent`,
    amount_kes: u.rent_kes, due_on: `${ym(today)}-05`, status: late ? "unpaid" : "paid",
    paid_at: late ? null : new Date(today.getFullYear(), today.getMonth(), 3).toISOString(),
  });
}
// Faith's next bill, which the Pay button in the app charges.
invoices.push({ unit_id: b04.id, payer_id: faith, kind: "rent", period: nextMonth, description: `${monthName(nextMonth)} rent`, amount_kes: 45000, due_on: `${ym(next)}-05` });
// Grace's quarterly service charge, which goes through eTIMS.
invoices.push({ unit_id: c09.id, payer_id: grace, kind: "service_charge", period: nextMonth, description: "Q4 service charge", amount_kes: 18000, due_on: `${ym(next)}-05`, etims_required: true });
must(await db.from("invoices").insert(invoices), "invoices");

// A paybill payment whose account number needs an operator to match it.
must(await db.from("payments").insert({ amount_kes: 38000, phone: "254733•••102", bill_ref: "A11", mpesa_receipt: "SJK7P1M3DE", status: "unmatched", result_desc: "Waiting for an operator to match it" }), "payment");

// ---------------------------------------------------------------- estate work
const vendors = must(await db.from("vendors").insert([
  { org_id: org, name: "David Kamau", trade: "Plumbing", rating: 4.8, phone: "254700100200" },
  { org_id: org, name: "Peter Mwangi", trade: "Electrical", rating: 4.6, phone: "254700300400" },
  { org_id: org, name: "Sparkle Cleaners", trade: "Cleaning", rating: 4.4 },
]).select("id, name"), "vendors");
must(await db.from("repairs").insert([
  { unit_id: b04.id, reporter_id: faith, description: "Bedroom socket sparks when used", stage: "assigned", vendor_id: vendors[1].id },
  { unit_id: U("Riverside Gardens", "B-02").id, description: "Borehole pump is losing pressure", stage: "requested" },
  { unit_id: U("Ngong View", "A-01").id, description: "Stairwell lights out on the 3rd floor", stage: "in_progress", vendor_id: vendors[1].id },
]), "repairs");

must(await db.from("units").update({ status: "listed", listed_at: new Date().toISOString() }).eq("id", U("Ngong View", "G-02").id), "listing G-02");
must(await db.from("applications").insert([
  { unit_id: U("Ngong View", "G-02").id, applicant_name: "Wambui Kariuki", score: 84, stage: "screening", note: "Can move in on the 15th" },
  { unit_id: U("Ngong View", "G-02").id, applicant_name: "Amina Hassan", score: 88, stage: "new", note: "Payslip and ID checked" },
  { unit_id: U("Ngong View", "G-02").id, applicant_name: "Brian Otieno", score: 71, stage: "new", note: "Rent would be 42% of income" },
]), "applications");

// ---------------------------------------------------------------- visitors
must(await db.from("gate_events").insert({ unit_id: b04.id, name: "Glovo rider", kind: "Delivery" }), "gate event");

// ---------------------------------------------------------------- marketplace
must(await db.from("listings").insert([
  { seller_id: faith, seller_name: "Faith A.", title: "5-seater sofa", price_kes: 18000, category: "furniture", condition: "Good", area: "Kilimani Heights" },
  { seller_id: faith, seller_name: "Faith A.", title: "Study desk", price_kes: 8000, category: "furniture", condition: "Like new", area: "Kilimani Heights" },
  { seller_id: grace, seller_name: "Grace N.", title: "Samsung 43-inch TV", price_kes: 24000, category: "electronics", condition: "Good", area: "Riverside Gardens" },
  { seller_id: grace, seller_name: "Grace N.", title: "Ramtons microwave", price_kes: 6500, category: "appliances", condition: "Good", area: "Riverside Gardens" },
  { seller_id: kevin, seller_name: "Kevin O.", title: "Queen bed with mattress", price_kes: 22000, category: "furniture", condition: "Fair", area: "Kilimani Heights" },
]), "listings");

console.log(`Seeded ${units.length} homes across 3 estates.`);
console.log(`Sign in with any of faith@, grace@, ops@, john@ or kevin@mkeja.test and password: ${PASSWORD}`);
void john; void ops;
