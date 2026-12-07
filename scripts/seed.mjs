/**
 * Seeds a fresh Supabase project with demo people and data that match the app's sample screens.
 *
 *   node --env-file=.env.local scripts/seed.mjs
 *
 * Creates six sign-ins (password from SEED_PASSWORD, or the default printed at the end):
 *   faith@mkeja.test  tenant in Kilimani Heights B-04, also sells on the marketplace
 *   grace@mkeja.test  homeowner with three rentals (A-12, C-09, G-02)
 *   ops@mkeja.test    estate operator for all three estates
 *   musa@mkeja.test   caretaker at Kilimani Heights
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
  if (error) {
    console.error(`Failed: ${what}:`, error.message);
    process.exit(1);
  }
  return data;
};

const { data: existing } = await db.from("orgs").select("id").eq("name", "IHS Estate Management").maybeSingle();
if (existing) {
  console.log("Already seeded. Reset the database to seed again.");
  process.exit(0);
}

// ---------------------------------------------------------------- people
async function person(email, full_name, phone, roles, org_id = null) {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error) {
    console.error(`Could not create ${email}:`, error.message);
    process.exit(1);
  }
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
const musa = await person("musa@mkeja.test", "Musa Kariuki", "254725118904", ["caretaker"]);

// ---------------------------------------------------------------- estates and homes
const estates = must(
  await db
    .from("estates")
    .insert([
      { org_id: org, name: "Kilimani Heights", area: "Kilimani" },
      { org_id: org, name: "Riverside Gardens", area: "Riverside" },
      { org_id: org, name: "Ngong View", area: "Ngong Road" },
    ])
    .select("id, name"),
  "estates"
);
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
  for (const f of ["A", "B", "C", "D"]) {
    for (const n of [1, 2, 3, 5]) codes.add(`${f}-${String(n).padStart(2, "0")}`);
  }
  for (const code of codes) {
    const s = special[`${name}:${code}`] ?? {};
    const vacant = s.status === "vacant" || (!s.rent_kes && Math.random() < 0.08);
    rows.push({
      estate_id: id,
      estate_name: name,
      code,
      beds: s.beds ?? "2 bed",
      rent_kes: s.rent_kes ?? 35000 + Math.round(Math.random() * 6) * 2500,
      status: vacant ? "vacant" : "occupied",
      owner_id: s.owner_id ?? null,
      value_kes: s.value_kes ?? null,
      bought_kes: s.bought_kes ?? null,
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

const b04 = U("Kilimani Heights", "B-04");
const a12 = U("Kilimani Heights", "A-12");
const c09 = U("Riverside Gardens", "C-09");
must(
  await db.from("leases").insert([
    { unit_id: b04.id, tenant_id: faith, starts_on: "2024-03-01", ends_on: "2027-02-28", rent_kes: 45000, deposit_kes: 90000 },
    { unit_id: a12.id, tenant_id: kevin, starts_on: "2025-07-01", ends_on: "2027-06-30", rent_kes: 38000, deposit_kes: 76000 },
  ]),
  "leases"
);

const invoices = [];
for (const u of units.filter((x) => x.status === "occupied")) {
  const payer = u.id === b04.id ? faith : u.id === a12.id ? kevin : null;
  const late = u.id !== b04.id && Math.random() < 0.15;
  invoices.push({
    unit_id: u.id,
    payer_id: payer,
    kind: "rent",
    period: thisMonth,
    description: `${monthName(thisMonth)} rent`,
    amount_kes: u.rent_kes,
    due_on: `${ym(today)}-05`,
    status: late ? "unpaid" : "paid",
    paid_at: late ? null : new Date(today.getFullYear(), today.getMonth(), 3).toISOString(),
    etims_required: false,
  });
}
// Faith's next bill, which the Pay button in the app charges.
invoices.push({
  unit_id: b04.id,
  payer_id: faith,
  kind: "rent",
  period: nextMonth,
  description: `${monthName(nextMonth)} rent`,
  amount_kes: 45000,
  due_on: `${ym(next)}-05`,
  status: "unpaid",
  paid_at: null,
  etims_required: false,
});
// Grace's quarterly service charge, which goes through eTIMS.
invoices.push({
  unit_id: c09.id,
  payer_id: grace,
  kind: "service_charge",
  period: nextMonth,
  description: "Q4 service charge",
  amount_kes: 18000,
  due_on: `${ym(next)}-05`,
  status: "unpaid",
  paid_at: null,
  etims_required: true,
});
must(await db.from("invoices").insert(invoices), "invoices");

// A paybill payment whose account number needs an operator to match it.
must(
  await db.from("payments").insert({
    amount_kes: 38000,
    phone: "254733•••102",
    bill_ref: "A11",
    mpesa_receipt: "SJK7P1M3DE",
    status: "unmatched",
    result_desc: "Waiting for an operator to match it",
  }),
  "payment"
);

// ---------------------------------------------------------------- estate work
const vendors = must(
  await db
    .from("vendors")
    .insert([
      { org_id: org, name: "David Kamau", trade: "Plumbing", rating: 4.8, phone: "254700100200" },
      { org_id: org, name: "Peter Mwangi", trade: "Electrical", rating: 4.6, phone: "254700300400" },
      { org_id: org, name: "Sparkle Cleaners", trade: "Cleaning", rating: 4.4, phone: null },
    ])
    .select("id, name"),
  "vendors"
);
must(
  await db.from("repairs").insert([
    { unit_id: b04.id, reporter_id: faith, description: "Bedroom socket sparks when used", stage: "assigned", vendor_id: vendors[1].id },
    { unit_id: U("Riverside Gardens", "B-02").id, reporter_id: null, description: "Borehole pump is losing pressure", stage: "requested", vendor_id: null },
    { unit_id: U("Ngong View", "A-01").id, reporter_id: null, description: "Stairwell lights out on the 3rd floor", stage: "in_progress", vendor_id: vendors[1].id },
  ]),
  "repairs"
);

must(
  await db.from("units").update({ status: "listed", listed_at: new Date().toISOString() }).eq("id", U("Ngong View", "G-02").id),
  "listing G-02"
);
must(
  await db.from("applications").insert([
    { unit_id: U("Ngong View", "G-02").id, applicant_name: "Wambui Kariuki", score: 84, stage: "screening", note: "Can move in on the 15th" },
    { unit_id: U("Ngong View", "G-02").id, applicant_name: "Amina Hassan", score: 88, stage: "new", note: "Payslip and ID checked" },
    { unit_id: U("Ngong View", "G-02").id, applicant_name: "Brian Otieno", score: 71, stage: "new", note: "Rent would be 42% of income" },
  ]),
  "applications"
);

// ---------------------------------------------------------------- visitors
must(await db.from("gate_events").insert({ unit_id: b04.id, name: "Glovo rider", kind: "Delivery" }), "gate event");

// ---------------------------------------------------------------- marketplace
must(
  await db.from("listings").insert([
    { seller_id: faith, seller_name: "Faith A.", title: "5-seater sofa", price_kes: 18000, category: "furniture", condition: "Good", area: "Kilimani Heights" },
    { seller_id: faith, seller_name: "Faith A.", title: "Study desk", price_kes: 8000, category: "furniture", condition: "Like new", area: "Kilimani Heights" },
    { seller_id: grace, seller_name: "Grace N.", title: "Samsung 43-inch TV", price_kes: 24000, category: "electronics", condition: "Good", area: "Riverside Gardens" },
    { seller_id: grace, seller_name: "Grace N.", title: "Ramtons microwave", price_kes: 6500, category: "appliances", condition: "Good", area: "Riverside Gardens" },
    { seller_id: kevin, seller_name: "Kevin O.", title: "Queen bed with mattress", price_kes: 22000, category: "furniture", condition: "Fair", area: "Kilimani Heights" },
  ]),
  "listings"
);

// ------------------------------------------------------------- caretakers
const caretakers = must(
  await db
    .from("caretakers")
    .insert([
      {
        estate_id: E["Kilimani Heights"],
        profile_id: musa,
        name: "Musa Kariuki",
        title: "Caretaker",
        phone: "254725118904",
        whatsapp: "254725118904",
        hours: "Monday to Saturday, 7 AM to 7 PM",
        is_primary: true,
      },
      {
        estate_id: E["Kilimani Heights"],
        profile_id: null,
        name: "Night guard, gate B",
        title: "Security",
        phone: "254720447118",
        whatsapp: null,
        hours: "Every night, 7 PM to 7 AM",
        is_primary: false,
      },
      {
        estate_id: E["Riverside Gardens"],
        profile_id: null,
        name: "Joseph Mwangi",
        title: "Caretaker",
        phone: "254726550119",
        whatsapp: "254726550119",
        hours: null,
        is_primary: true,
      },
    ])
    .select("id, estate_id, name"),
  "caretakers"
);
const musaPost = caretakers.find((c) => c.name === "Musa Kariuki");

// ---------------------------------------------------------- penalty rules
must(
  await db.from("penalty_rules").insert([
    {
      org_id: org,
      reason: "late_rent",
      label: "Late rent charge",
      mode: "per_day",
      amount_kes: 500,
      percent: null,
      grace_days: 3,
      cap_kes: 5000,
      detail: "Rent is due on the 5th. After a 3-day grace period, KES 500 a day applies, capped at KES 5,000.",
    },
    {
      org_id: org,
      reason: "late_service_charge",
      label: "Late service charge",
      mode: "percent",
      amount_kes: null,
      percent: 2,
      grace_days: 7,
      cap_kes: null,
      detail: "A service charge still unpaid 7 days after the due date attracts 2% of the bill.",
    },
    {
      org_id: org,
      reason: "noise",
      label: "Quiet hours breach",
      mode: "flat",
      amount_kes: 2000,
      percent: null,
      grace_days: 0,
      cap_kes: null,
      detail: "Quiet hours run from 10 PM to 6 AM. A confirmed breach is KES 2,000, after one written warning.",
    },
    {
      org_id: org,
      reason: "parking",
      label: "Parking in another bay",
      mode: "flat",
      amount_kes: 1000,
      percent: null,
      grace_days: 0,
      cap_kes: null,
      detail: "Using a bay you were not allotted is KES 1,000 per occasion.",
    },
    {
      org_id: org,
      reason: "waste",
      label: "Waste left in common areas",
      mode: "flat",
      amount_kes: 1500,
      percent: null,
      grace_days: 0,
      cap_kes: null,
      detail: "Rubbish left outside the bin store is KES 1,500, plus the cost of clearing it.",
    },
    {
      org_id: org,
      reason: "unauthorised_pet",
      label: "Unregistered pet",
      mode: "flat",
      amount_kes: 3000,
      percent: null,
      grace_days: 14,
      cap_kes: null,
      detail: "A pet kept without registering it is KES 3,000, waived if it is registered within 14 days.",
    },
    {
      org_id: org,
      reason: "bounced_payment",
      label: "Reversed payment",
      mode: "flat",
      amount_kes: 1000,
      percent: null,
      grace_days: 0,
      cap_kes: null,
      detail: "A payment reversed after the estate has receipted it is KES 1,000, to cover the bank charge.",
    },
  ]),
  "penalty rules"
);

// A late-rent penalty on Faith's next bill
const nextRent = must(
  await db.from("invoices").select("id, amount_kes").eq("payer_id", faith).eq("kind", "rent").eq("period", nextMonth).single(),
  "next rent invoice"
);
const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
const sepDue = `${ym(lastMonth)}-05`;
must(
  await db.from("invoice_lines").insert({
    invoice_id: nextRent.id,
    kind: "rent",
    description: `${monthName(nextMonth)} rent`,
    amount_kes: nextRent.amount_kes,
    sort: 0,
  }),
  "rent line"
);
const lateRule = must(
  await db.from("penalty_rules").select("id").eq("org_id", org).eq("reason", "late_rent").single(),
  "late rule"
);
const latePenalty = must(
  await db
    .from("penalties")
    .insert({
      unit_id: b04.id,
      payer_id: faith,
      rule_id: lateRule.id,
      reason: "late_rent",
      amount_kes: 2500,
      base_kes: 45000,
      days_late: 8,
      invoice_id: nextRent.id,
      note: "Late rent charge, 8 days late",
      evidence: {
        rule: {
          label: "Late rent charge",
          detail: "Rent is due on the 5th. After a 3-day grace period, KES 500 a day applies, capped at KES 5,000.",
          mode: "per_day",
          graceDays: 3,
          amountKes: 500,
          percent: null,
          capKes: 5000,
        },
        facts: [
          { label: "Bill", value: `${monthName(sepDue)} rent` },
          { label: "Amount", value: "KES 45,000" },
          { label: "Was due on", value: sepDue },
          { label: "Grace period", value: "3 days" },
          { label: "Days late", value: "8" },
        ],
        computed: "5 days past the 3-day grace period x KES 500 a day",
        raisedBy: "Automatic, from the estate late-payment rule",
      },
    })
    .select("id")
    .single(),
  "late penalty"
).id;
must(
  await db.from("invoice_lines").insert({
    invoice_id: nextRent.id,
    kind: "penalty",
    description: "Late rent charge (8 days late)",
    amount_kes: 2500,
    penalty_id: latePenalty,
    sort: 50,
    evidence: {
      computed: "5 days past the 3-day grace period x KES 500 a day",
      raisedBy: "Automatic, from the estate late-payment rule",
    },
  }),
  "penalty line"
);

// --------------------------------------------------------------- incidents
const noise = must(
  await db
    .from("incidents")
    .insert({
      estate_id: E["Kilimani Heights"],
      unit_id: b04.id,
      reporter_id: faith,
      kind: "noise",
      severity: "medium",
      title: "Loud music from B-07 after midnight",
      recurring: true,
      location: "Block B, third floor",
      about_unit: "B-07",
      description:
        "Third Friday in a row. Music and shouting from the flat above from about 11:40 PM until past 1 AM. Our children have school in the morning.",
      status: "investigating",
      assigned_to: musa,
    })
    .select("id")
    .single(),
  "noise incident"
).id;
must(
  await db.from("incident_updates").insert([
    { incident_id: noise, author_id: faith, author_role: "resident", body: "Reported through the app." },
    { incident_id: noise, author_id: musa, author_role: "caretaker", body: "Seen. The night guard confirmed noise from that floor at 12:30 AM and logged it." },
    {
      incident_id: noise,
      author_id: ops,
      author_role: "operator",
      body: "A first written warning has gone to B-07 under the quiet-hours rule. If it happens again we charge the penalty.",
    },
  ]),
  "noise updates"
);

const light = must(
  await db
    .from("incidents")
    .insert({
      estate_id: E["Kilimani Heights"],
      unit_id: b04.id,
      reporter_id: faith,
      kind: "security",
      severity: "high",
      anonymous: true,
      title: "Stairwell light out on the third floor",
      location: "Block B stairwell",
      description: "The light between the second and third floors has been out for four days. It is completely dark coming home after 7 PM.",
      status: "acknowledged",
      assigned_to: musa,
    })
    .select("id")
    .single(),
  "light incident"
).id;
must(
  await db.from("incident_updates").insert([
    { incident_id: light, author_id: faith, author_role: "resident", body: "Reported through the app." },
    { incident_id: light, author_id: musa, author_role: "caretaker", body: "Seen. An electrician is booked for Wednesday morning." },
  ]),
  "light updates"
);

must(
  await db.from("incidents").insert({
    estate_id: E["Kilimani Heights"],
    unit_id: a12.id,
    reporter_id: kevin,
    kind: "parking",
    severity: "low",
    title: "A car in bay 14 again",
    location: "Basement, bay 14",
    description: "A silver Probox has been in my bay since Thursday evening. Registration KDJ 442X.",
    status: "resolved",
    resolution: "The car belonged to a visitor of C-02. It was moved on Friday morning and the host was reminded of the visitor bays.",
  }),
  "parking incident"
);

// ------------------------------------------------------ talking to a caretaker
const water = must(
  await db
    .from("caretaker_threads")
    .insert({
      estate_id: E["Kilimani Heights"],
      unit_id: b04.id,
      resident_id: faith,
      caretaker_id: musaPost?.id ?? null,
      topic: "water",
      subject: "No water on the third floor since morning",
      status: "answered",
    })
    .select("id")
    .single(),
  "water thread"
).id;
must(
  await db.from("caretaker_messages").insert([
    { thread_id: water, author_id: faith, author_role: "resident", author_name: "Faith Adhiambo", body: "Good morning Musa. We have had no water since about 6 AM. Is the pump off?" },
    {
      thread_id: water,
      author_id: musa,
      author_role: "caretaker",
      author_name: "Musa Kariuki",
      body: "Morning. Yes, the borehole pump tripped overnight. The fundi is here now, water should be back by midday. I will fill the tank on your floor first.",
    },
    {
      thread_id: water,
      author_id: musa,
      author_role: "caretaker",
      author_name: "Musa Kariuki",
      body: "Water is back on all floors. Run your tap for a minute, it may be brown at first.",
    },
  ]),
  "water messages"
);

const bay = must(
  await db
    .from("caretaker_threads")
    .insert({
      estate_id: E["Kilimani Heights"],
      unit_id: b04.id,
      resident_id: faith,
      caretaker_id: musaPost?.id ?? null,
      topic: "parking",
      subject: "Can I get a second parking bay?",
      status: "open",
    })
    .select("id")
    .single(),
  "bay thread"
).id;
must(
  await db.from("caretaker_messages").insert({
    thread_id: bay,
    author_id: faith,
    author_role: "resident",
    author_name: "Faith Adhiambo",
    body: "My brother is staying with us for two months. Is there a spare bay we could rent?",
  }),
  "bay message"
);

// ------------------------------------------------------------------- sales
const props = must(
  await db
    .from("sale_properties")
    .insert([
      {
        org_id: org,
        estate_id: E["Kilimani Heights"],
        name: "Kilimani Heights, B-12",
        kind: "apartment",
        beds: "2 bed",
        area: "Kilimani",
        size_sqm: 96,
        price_kes: 12800000,
        booking_fee_kes: 100000,
        deposit_pct: 10,
        handover_on: `${ym(next)}-01`,
      },
      {
        org_id: org,
        estate_id: E["Riverside Gardens"],
        name: "Riverside Gardens, C-02",
        kind: "maisonette",
        beds: "4 bed",
        area: "Riverside",
        size_sqm: 210,
        price_kes: 28500000,
        booking_fee_kes: 250000,
        deposit_pct: 15,
        handover_on: null,
      },
      {
        org_id: org,
        estate_id: E["Ngong View"],
        name: "Ngong View, plot 17",
        kind: "plot",
        beds: "—",
        area: "Ngong Road",
        size_sqm: 500,
        price_kes: 6500000,
        booking_fee_kes: 50000,
        deposit_pct: 20,
        handover_on: null,
      },
      {
        org_id: org,
        estate_id: E["Riverside Gardens"],
        name: "Riverside Gardens, shop 2",
        kind: "commercial",
        beds: "—",
        area: "Riverside",
        size_sqm: 74,
        price_kes: 9400000,
        booking_fee_kes: 100000,
        deposit_pct: 10,
        handover_on: null,
      },
    ])
    .select("id, name, price_kes, booking_fee_kes, deposit_pct"),
  "sale properties"
);
const P = (name) => props.find((x) => x.name === name);

const dealRows = [
  {
    property: "Kilimani Heights, B-12",
    buyer_name: "Wanjiku Mbatia",
    buyer_phone: "254722884110",
    buyer_email: "wanjiku@example.com",
    source: "referral",
    stage: "deposit_paid",
    note: "Cash buyer, no mortgage. Wants handover before the December holidays.",
    bills: ["booking_fee", "deposit"],
  },
  {
    property: "Riverside Gardens, C-02",
    buyer_name: "Samuel Kiprono",
    buyer_phone: "254733220907",
    buyer_email: null,
    source: "online",
    stage: "reserved",
    note: "Mortgage with Equity, pre-approval letter received.",
    bills: ["booking_fee"],
  },
  {
    property: "Ngong View, plot 17",
    buyer_name: "Amina Hassan",
    buyer_phone: "254701553224",
    buyer_email: "amina@example.com",
    source: "walk_in",
    stage: "viewing",
    note: "Wants to see the title and the survey map before reserving.",
    bills: [],
  },
  {
    property: "Riverside Gardens, shop 2",
    buyer_name: "Joseph Ndirangu",
    buyer_phone: "254711907442",
    buyer_email: null,
    source: "agent",
    stage: "enquiry",
    note: "Looking for retail space for a pharmacy.",
    bills: [],
  },
];
for (const d of dealRows) {
  const p = P(d.property);
  const deal = must(
    await db
      .from("deals")
      .insert({
        org_id: org,
        property_id: p.id,
        agent_id: ops,
        buyer_name: d.buyer_name,
        buyer_phone: d.buyer_phone,
        buyer_email: d.buyer_email ?? null,
        source: d.source,
        stage: d.stage,
        price_kes: p.price_kes,
        booking_fee_kes: p.booking_fee_kes,
        deposit_kes: Math.round((p.price_kes * Number(p.deposit_pct)) / 100),
        note: d.note,
      })
      .select("id")
      .single(),
    `deal ${d.buyer_name}`
  ).id;

  const paidStages = ["booking_paid", "deposit_paid", "agreement", "completed"];
  for (const kind of d.bills) {
    const amount = kind === "booking_fee" ? p.booking_fee_kes : Math.round((p.price_kes * Number(p.deposit_pct)) / 100);
    const settled =
      kind === "booking_fee"
        ? paidStages.includes(d.stage)
        : d.stage === "deposit_paid" || d.stage === "agreement" || d.stage === "completed";
    must(
      await db.from("invoices").insert({
        unit_id: null,
        payer_id: null,
        deal_id: deal,
        kind,
        etims_required: true,
        description: `${kind === "booking_fee" ? "Booking fee" : "Deposit"}, ${p.name}`,
        amount_kes: amount,
        due_on: `${ym(today)}-28`,
        status: settled ? "paid" : "unpaid",
        paid_at: settled ? new Date().toISOString() : null,
      }),
      `${kind} for ${d.buyer_name}`
    );
  }
  must(
    await db.from("deal_events").insert({
      deal_id: deal,
      author_id: ops,
      kind: "stage",
      body: `Enquiry from ${d.buyer_name} opened on ${p.name}.`,
    }),
    "deal event"
  );
  if (paidStages.includes(d.stage) || d.stage === "reserved") {
    must(await db.from("sale_properties").update({ status: "reserved" }).eq("id", p.id), "reserve property");
  }
}

console.log(`Seeded ${units.length} homes across 3 estates, with penalties, reports and a sales pipeline.`);
console.log(`Sign in at /demo, or with faith@, grace@, ops@, musa@, john@ or kevin@mkeja.test and password: ${PASSWORD}`);
void john;