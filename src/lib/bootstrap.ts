import "server-only";
import { requireUser, type Role } from "@/lib/auth";
import { daysSince, firstOfMonth, fmtKes, monthYear, monthsLeft, passWhen, relTime, stamp, todayIso } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Rows come from an untyped Supabase client. Run `supabase gen types typescript` to add
// generated types, then replace the `any`s below.

type SB = Awaited<ReturnType<typeof requireUser>>["sb"];
const UI_ROLE: Record<Role, string> = { tenant: "tenant", homeowner: "homeowner", operator: "ihs", caretaker: "caretaker", shopper: "buyer" };
const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);
const shortName = (full: string) => {
  const [first, ...rest] = full.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first || "You";
};

export async function loadBootstrap() {
  const { sb, user, profile } = await requireUser();
  const roles = profile.roles.map((r) => UI_ROLE[r]);
  const has = (r: Role) => profile.roles.includes(r);
  const [tenant, homeowner, ops, care, listings, orders] = await Promise.all([
    has("tenant") ? tenantData(sb, user.id) : null,
    has("homeowner") ? ownerData(sb, user.id) : null,
    has("operator") && profile.org_id ? opsData(sb) : null,
    has("caretaker") ? caretakerData(sb, user.id) : null,
    listingsData(sb, user.id),
    ordersData(sb, user.id),
  ]);
  return {
    demo: false,
    me: { id: user.id, name: profile.full_name, short: shortName(profile.full_name), phone: profile.phone },
    roles,
    role: roles.find((r) => r !== "buyer") ?? "buyer",
    tenant, homeowner, ops, caretaker: care, listings, orders,
  };
}
export type Bootstrap = Awaited<ReturnType<typeof loadBootstrap>>;

async function tenantData(sb: SB, uid: string) {
  const { data: lease } = await sb.from("leases")
    .select("id, unit_id, starts_on, ends_on, rent_kes, deposit_kes, units(code, estate_name, estate_id)")
    .eq("tenant_id", uid).eq("active", true).maybeSingle();
  if (!lease) return null;
  const unit: any = one((lease as any).units);
  const estateId: string | null = unit?.estate_id ?? null;
  const now = new Date().toISOString();
  const [inv, passes, gate, log, bills, pens, incs, care, threads, rules] = await Promise.all([
    sb.from("invoices").select("id, amount_kes, due_on").eq("payer_id", uid).eq("kind", "rent").in("status", ["unpaid", "pending"]).order("due_on").limit(1).maybeSingle(),
    sb.from("visitor_passes").select("id, name, kind, valid_from, valid_to, code").eq("host_id", uid).eq("status", "active").gt("valid_to", now).order("valid_from"),
    sb.from("gate_events").select("id, name, kind, created_at").eq("unit_id", lease.unit_id).eq("status", "waiting").order("created_at", { ascending: false }),
    sb.from("gate_events").select("name, status, decided_at, created_at").eq("unit_id", lease.unit_id).neq("status", "waiting").order("created_at", { ascending: false }).limit(8),
    sb.from("invoices").select("id, kind, description, period, amount_kes, due_on, status, paid_at, etims_receipt, invoice_lines(kind, description, amount_kes)")
      .eq("payer_id", uid).neq("status", "void").order("due_on", { ascending: false, nullsFirst: false }).limit(14),
    sb.from("penalties").select("id, reason, status, amount_kes, days_late, note, resolution, created_at, invoice_id, evidence")
      .eq("payer_id", uid).order("created_at", { ascending: false }).limit(20),
    incidentRows(sb, { reporter: uid }),
    estateId ? sb.from("caretakers").select("id, name, title, phone, whatsapp, hours, is_primary").eq("estate_id", estateId).eq("active", true).order("is_primary", { ascending: false }) : Promise.resolve({ data: [] as any[] }),
    threadRows(sb, { resident: uid }),
    estateId ? sb.from("penalty_rules").select("reason, label, detail, mode, amount_kes, percent, grace_days, cap_kes").eq("active", true).order("reason") : Promise.resolve({ data: [] as any[] }),
  ]);
  return {
    unit: { id: lease.unit_id as string, code: unit?.code as string, estate: unit?.estate_name as string, estateId },
    lease: { startsOn: lease.starts_on, endsOn: lease.ends_on, rent: lease.rent_kes, deposit: lease.deposit_kes },
    rent: inv.data ? { invoiceId: inv.data.id as string, amount: inv.data.amount_kes as number, dueOn: inv.data.due_on as string } : null,
    passes: (passes.data ?? []).map((p: any) => ({ id: p.id, name: p.name, kind: p.kind, when: passWhen(new Date(p.valid_from), new Date(p.valid_to)), code: p.code })),
    gate: (gate.data ?? []).map((g: any) => ({ id: g.id, name: g.name, kind: g.kind, status: "waiting", time: `Arrived ${relTime(new Date(g.created_at))}` })),
    gateLog: (log.data ?? []).map((g: any) => [stamp(new Date(g.decided_at ?? g.created_at)), `${g.name} ${g.status === "admitted" ? "let in" : "turned away"}`, g.status === "admitted" ? "ok" : "neutral"]),
    bills: (bills.data ?? []).map(billRow),
    penalties: (pens.data ?? []).map(penaltyRow),
    incidents: incs,
    caretakers: (care.data ?? []).map((c: any) => ({ id: c.id, name: c.name, title: c.title, phone: c.phone, whatsapp: c.whatsapp, hours: c.hours, primary: c.is_primary })),
    threads,
    rules: (rules.data ?? []).map(ruleRow),
  };
}

/* ------------------------------------------------------------------ penalties */
// A bill and everything on it, in the shape the invoice panel reads.
const billRow = (i: any) => {
  const lines: any[] = i.invoice_lines ?? [];
  const pick = (f: (l: any) => boolean) => lines.filter(f).reduce((s, l) => s + l.amount_kes, 0);
  return {
    id: i.id as string,
    number: `MK-${String(i.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    kind: i.kind as string,
    what: i.description as string,
    period: i.period as string | null,
    amount: i.amount_kes as number,
    dueOn: i.due_on as string | null,
    status: i.status as string,
    paidAt: i.paid_at as string | null,
    etims: i.etims_receipt as string | null,
    penaltyKes: pick((l) => l.kind === "penalty"),
    creditKes: -pick((l) => l.kind === "credit"),
    lines: lines.map((l) => ({ kind: l.kind, description: l.description, amount: l.amount_kes })),
  };
};

const REASON_LABEL: Record<string, string> = {
  late_rent: "Late rent", late_service_charge: "Late service charge", bounced_payment: "Reversed payment",
  noise: "Noise", damage: "Damage", parking: "Parking", waste: "Waste", unauthorised_pet: "Unregistered pet", other: "Other",
};

const penaltyRow = (p: any) => ({
  id: p.id as string,
  reason: p.reason as string,
  label: REASON_LABEL[p.reason] ?? "Penalty",
  status: p.status as string,
  amount: p.amount_kes as number,
  daysLate: p.days_late as number | null,
  note: p.note as string | null,
  resolution: p.resolution as string | null,
  invoiceId: p.invoice_id as string | null,
  when: stamp(new Date(p.created_at)),
  evidence: p.evidence ?? {},
});

const MODE_WORD: Record<string, string> = { flat: "a flat charge", percent: "a share of the bill", per_day: "charged for each day" };
const ruleRow = (r: any) => ({
  reason: r.reason as string,
  label: r.label as string,
  detail: r.detail as string | null,
  mode: r.mode as string,
  how: r.mode === "percent" ? `${r.percent}% of the bill` : r.mode === "per_day" ? `${fmtKes(r.amount_kes)} a day` : fmtKes(r.amount_kes),
  modeWord: MODE_WORD[r.mode] ?? r.mode,
  graceDays: r.grace_days as number,
  capKes: r.cap_kes as number | null,
});

/* ------------------------------------------------------------------ incidents */
const INCIDENT_LABEL: Record<string, string> = {
  noise: "Noise", parking: "Parking", security: "Security", waste: "Waste", water: "Water",
  power: "Power", pets: "Pets", harassment: "Harassment", vandalism: "Vandalism",
  common_area: "Common area", other: "Something else",
};
const INCIDENT_STEP: Record<string, number> = { reported: 0, acknowledged: 1, investigating: 2, resolved: 3, dismissed: 3 };

async function incidentRows(sb: SB, who: { reporter?: string; estates?: string[]; units?: string[] }) {
  let q = sb.from("incidents")
    .select(`id, kind, severity, title, description, location, about_unit, happened_at, recurring, anonymous,
             status, resolution, created_at, updated_at, photo_paths, penalty_id, unit_id, reporter_id,
             units:unit_id (code, estate_name), profiles:reporter_id (full_name),
             incident_updates (id, body, author_role, internal, status_to, created_at)`)
    .order("created_at", { ascending: false })
    .limit(60);
  if (who.reporter) q = q.eq("reporter_id", who.reporter);
  if (who.estates?.length) q = q.in("estate_id", who.estates);
  if (who.units?.length) q = q.in("unit_id", who.units);
  const { data } = await q;
  const staff = !who.reporter;
  return (data ?? []).map((i: any) => {
    const unit: any = one(i.units);
    const reporter: any = one(i.profiles);
    return {
      id: i.id as string,
      ref: `INC-${String(i.id).replace(/-/g, "").slice(0, 4).toUpperCase()}`,
      kind: i.kind as string,
      kindLabel: INCIDENT_LABEL[i.kind] ?? "Something else",
      severity: i.severity as string,
      title: i.title as string,
      description: i.description as string,
      location: i.location as string | null,
      aboutUnit: i.about_unit as string | null,
      when: stamp(new Date(i.happened_at)),
      recurring: !!i.recurring,
      anonymous: !!i.anonymous,
      status: i.status as string,
      step: INCIDENT_STEP[i.status] ?? 0,
      resolution: i.resolution as string | null,
      photos: (i.photo_paths ?? []).length as number,
      penaltyId: i.penalty_id as string | null,
      home: unit ? `${unit.estate_name}, ${unit.code}` : null,
      unitId: i.unit_id as string | null,
      // An anonymous report keeps the reporter's name out of the staff screens.
      reporter: i.anonymous ? "Reported anonymously" : reporter?.full_name ?? "A resident",
      age: relTime(new Date(i.created_at)).replace(" ago", ""),
      updates: (i.incident_updates ?? [])
        .filter((u: any) => staff || !u.internal)
        .sort((a: any, b: any) => a.created_at.localeCompare(b.created_at))
        .map((u: any) => ({ id: u.id, body: u.body, role: u.author_role, internal: !!u.internal, statusTo: u.status_to, when: stamp(new Date(u.created_at)) })),
    };
  });
}

/* ------------------------------------------------------------------ caretaker */
async function threadRows(sb: SB, who: { resident?: string; estates?: string[] }) {
  let q = sb.from("caretaker_threads")
    .select(`id, topic, subject, status, urgent, last_message_at, created_at, unit_id, resident_id,
             units:unit_id (code, estate_name), profiles:resident_id (full_name),
             caretakers:caretaker_id (name, title, phone),
             caretaker_messages (id, body, author_role, author_name, created_at)`)
    .order("last_message_at", { ascending: false })
    .limit(40);
  if (who.resident) q = q.eq("resident_id", who.resident);
  if (who.estates?.length) q = q.in("estate_id", who.estates);
  const { data } = await q;
  return (data ?? []).map((th: any) => {
    const unit: any = one(th.units);
    const resident: any = one(th.profiles);
    const care: any = one(th.caretakers);
    const msgs = (th.caretaker_messages ?? []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
    return {
      id: th.id as string,
      topic: th.topic as string,
      subject: th.subject as string,
      status: th.status as string,
      urgent: !!th.urgent,
      home: unit ? `${unit.estate_name}, ${unit.code}` : null,
      resident: resident?.full_name ?? "A resident",
      caretaker: care ? { name: care.name, title: care.title, phone: care.phone } : null,
      when: stamp(new Date(th.last_message_at)),
      age: relTime(new Date(th.last_message_at)).replace(" ago", ""),
      messages: msgs.map((m: any) => ({ id: m.id, body: m.body, role: m.author_role, who: m.author_name, when: stamp(new Date(m.created_at)) })),
    };
  });
}

async function ownerData(sb: SB, uid: string) {
  const { data: units } = await sb.from("units")
    .select("id, code, estate_name, beds, status, rent_kes, value_kes, bought_kes, vacant_since, leases(starts_on, ends_on, active, profiles(full_name))")
    .eq("owner_id", uid).order("code");
  const list: any[] = units ?? [];
  const ids = list.map((u) => u.id);
  const [rentInv, sc] = await Promise.all([
    ids.length ? sb.from("invoices").select("unit_id, due_on, paid_at, status").in("unit_id", ids).eq("kind", "rent") : Promise.resolve({ data: [] as any[] }),
    sb.from("invoices").select("id, amount_kes, due_on").eq("payer_id", uid).eq("kind", "service_charge").in("status", ["unpaid", "pending"]).order("due_on").limit(1).maybeSingle(),
  ]);
  const invs: any[] = rentInv.data ?? [];
  const [ownPens, ownIncs] = await Promise.all([
    ids.length ? sb.from("penalties").select("id, reason, status, amount_kes, days_late, note, resolution, created_at, invoice_id, evidence, unit_id, units:unit_id (code)").in("unit_id", ids).order("created_at", { ascending: false }).limit(20) : Promise.resolve({ data: [] as any[] }),
    ids.length ? incidentRows(sb, { units: ids }) : Promise.resolve([]),
  ]);
  return {
    penalties: (ownPens.data ?? []).map((p: any) => ({ ...penaltyRow(p), home: one<any>(p.units)?.code ?? "" })),
    incidents: ownIncs,
    units: list.map((u) => {
      const lease: any = (u.leases ?? []).find((l: any) => l.active);
      const paid = invs.filter((i) => i.unit_id === u.id && i.status === "paid");
      const onTime = paid.length ? Math.round((100 * paid.filter((i) => i.paid_at && i.due_on && i.paid_at.slice(0, 10) <= i.due_on).length) / paid.length) : 100;
      // Portfolio maths divides by value. Without a valuation, estimate one at a 6% gross yield and flag it.
      const valued = Number(u.value_kes) > 0;
      const value = valued ? Number(u.value_kes) : Math.round((u.rent_kes * 12) / 0.06);
      return {
        uid: u.id, id: u.code, estate: u.estate_name, beds: u.beds, status: u.status,
        tenant: one<any>(lease?.profiles)?.full_name ?? null,
        since: lease ? monthYear(lease.starts_on) : null,
        rent: u.rent_kes, value, valueEstimated: !valued, bought: Number(u.bought_kes) || value,
        leaseLeft: lease ? monthsLeft(lease.ends_on) : 0, onTime,
        vacantDays: u.status !== "occupied" && u.vacant_since ? daysSince(u.vacant_since) : 0,
      };
    }),
    scInvoice: sc.data ? { invoiceId: sc.data.id as string, amount: sc.data.amount_kes as number, dueOn: sc.data.due_on as string } : null,
  };
}

const APP_STAGE: Record<string, number> = { new: 0, screening: 1, offer: 2, signed: 3 };
const REPAIR_STAGE: Record<string, number> = { requested: 0, assigned: 1, in_progress: 2, done: 3 };

async function opsData(sb: SB) {
  const period = firstOfMonth();
  const today = todayIso();
  const [est, units, rentInv, repairs, apps, unmatched, vendors] = await Promise.all([
    sb.from("estates").select("id, name").order("name"),
    sb.from("units").select("id, code, estate_id, status, rent_kes").not("estate_id", "is", null),
    sb.from("invoices").select("id, unit_id, amount_kes, due_on, status, profiles(full_name)").eq("kind", "rent").eq("period", period),
    sb.from("repairs").select("id, description, stage, created_at, unit_id, vendors(name)").order("created_at", { ascending: false }).limit(60),
    sb.from("applications").select("id, applicant_name, score, stage, note, units(code)").neq("stage", "rejected").order("score", { ascending: false }),
    sb.from("payments").select("id, amount_kes, phone, mpesa_receipt, bill_ref").eq("status", "unmatched").order("created_at", { ascending: false }).limit(20),
    sb.from("vendors").select("id, name, trade, rating"),
  ]);
  const estates: any[] = est.data ?? [];
  const unitList: any[] = units.data ?? [];
  const invs: any[] = rentInv.data ?? [];
  const unitById = new Map(unitList.map((u) => [u.id, u]));
  const estateName = new Map(estates.map((e) => [e.id, e.name]));
  const invByUnit = new Map(invs.map((i) => [i.unit_id, i]));

  const heat = (u: any) => {
    if (u.status !== "occupied") return "vacant";
    const i = invByUnit.get(u.id);
    if (!i || i.status === "void") return "due";
    if (i.status === "paid") return "paid";
    return i.due_on && i.due_on < today ? "late" : "due";
  };

  const late = invs.filter((i) => i.status !== "paid" && i.status !== "void" && i.due_on && i.due_on < today);
  const expected = invs.filter((i) => i.status !== "void").reduce((s, i) => s + i.amount_kes, 0);
  const collected = invs.filter((i) => i.status === "paid").reduce((s, i) => s + i.amount_kes, 0);
  const occupied = unitList.filter((u) => u.status === "occupied").length;
  const openRepairs = (repairs.data ?? []).filter((r: any) => r.stage !== "done");

  const queue = [
    ...late.map((i) => {
      const u = unitById.get(i.unit_id), days = daysSince(i.due_on), name = one<any>(i.profiles)?.full_name ?? "Tenant";
      return {
        id: `inv-${i.id}`, type: "Arrears", sev: days > 30 ? "bad" : "due",
        title: `${u?.code ?? "A home"} is ${days} ${days === 1 ? "day" : "days"} late`,
        sub: `${estateName.get(u?.estate_id) ?? ""}, tenant ${name}`, age: `${days} days`,
        facts: [["Owed", fmtKes(i.amount_kes)], ["Was due", i.due_on], ["Tenant", name], ["Home", u?.code ?? ""]],
        history: [[i.due_on, "Rent fell due", "due"]],
        actions: [["Send a reminder", `Reminder sent to ${name}`, null, { path: "/api/ops/remind", method: "POST", body: { invoiceId: i.id } }]],
      };
    }),
    ...openRepairs.slice(0, 15).map((r: any) => {
      const u = unitById.get(r.unit_id);
      return {
        id: `rep-${r.id}`, type: "Repairs", sev: r.stage === "requested" ? "due" : "ok",
        title: r.description.length > 60 ? r.description.slice(0, 57) + "…" : r.description,
        sub: `${estateName.get(u?.estate_id) ?? ""}${u ? `, ${u.code}` : ""}`, age: relTime(new Date(r.created_at)).replace(" ago", ""),
        facts: [["Stage", r.stage.replace("_", " ")], ["Vendor", one<any>(r.vendors)?.name ?? "Not assigned"], ["Reported", stamp(new Date(r.created_at))], ["Home", u?.code ?? ""]],
        history: [[stamp(new Date(r.created_at)), "Reported by the resident", "info"]],
        actions: [["Move to the next stage", "Repair updated", null, { path: `/api/repairs/${r.id}/advance`, method: "POST" }]],
      };
    }),
    ...unitList.filter((u) => u.status === "listed").map((u) => ({
      id: `lst-${u.id}`, type: "Leasing", sev: "ai", title: `An owner listed ${u.code}`,
      sub: `${estateName.get(u.estate_id) ?? ""}, asking ${fmtKes(u.rent_kes)}`, age: "Listed",
      facts: [["Asking rent", fmtKes(u.rent_kes)], ["Home", u.code]], history: [],
      actions: [["Open in leasing", "", "leasing"]],
    })),
  ];

  const estateIds = estates.map((e) => e.id as string);
  const [opsIncidents, opsPens, opsThreads, sales, opsRules] = await Promise.all([
    estateIds.length ? incidentRows(sb, { estates: estateIds }) : Promise.resolve([]),
    sb.from("penalties").select("id, reason, status, amount_kes, days_late, note, resolution, created_at, invoice_id, evidence, unit_id, units:unit_id (code, estate_name), profiles:payer_id (full_name)")
      .order("created_at", { ascending: false }).limit(40),
    estateIds.length ? threadRows(sb, { estates: estateIds }) : Promise.resolve([]),
    salesData(sb),
    sb.from("penalty_rules").select("reason, label, detail, mode, amount_kes, percent, grace_days, cap_kes").eq("active", true).order("reason"),
  ]);

  // Reports and disputed penalties belong in the same queue as arrears and
  // repairs: they are all things one person has to decide today.
  const SEV: Record<string, string> = { high: "bad", medium: "due", low: "ok" };
  const queueExtra = [
    ...opsIncidents
      .filter((i) => i.status === "reported" || i.status === "acknowledged")
      .slice(0, 12)
      .map((i) => ({
        id: `inc-${i.id}`, type: "Reports", sev: SEV[i.severity] ?? "due",
        title: i.title, sub: `${i.kindLabel}${i.home ? `, ${i.home}` : ""}`, age: i.age,
        facts: [
          ["Kind", i.kindLabel], ["How serious", i.severity], ["Happened", i.when],
          ["Reported by", i.reporter],
        ] as [string, string][],
        note: i.recurring ? "The resident says this keeps happening, so a warning on its own is unlikely to fix it." : undefined,
        history: [[i.when, i.description.slice(0, 160), "info"]] as [string, string, string][],
        actions: [
          ["Look into it", "Report marked as being looked into", null, { path: `/api/incidents/${i.id}`, method: "PATCH", body: { status: "investigating" } }],
          ["Open reports", "", "reports"],
        ],
      })),
    ...(opsPens.data ?? [])
      .filter((p: any) => p.status === "disputed")
      .map((p: any) => {
        const home = one<any>(p.units)?.code ?? "";
        const who = one<any>(p.profiles)?.full_name ?? "A resident";
        return {
          id: `pen-${p.id}`, type: "Penalties", sev: "due",
          title: `${who} disputes a ${fmtKes(p.amount_kes)} penalty`,
          sub: `${REASON_LABEL[p.reason] ?? "Penalty"}${home ? `, ${home}` : ""}`,
          age: relTime(new Date(p.created_at)).replace(" ago", ""),
          facts: [
            ["Charge", fmtKes(p.amount_kes)], ["Reason", REASON_LABEL[p.reason] ?? "Penalty"],
            ["Charged on", stamp(new Date(p.created_at))], ["Home", home],
          ] as [string, string][],
          note: p.evidence?.dispute?.reason ? `Their answer: ${p.evidence.dispute.reason}` : undefined,
          history: [[p.evidence?.raisedOn ?? stamp(new Date(p.created_at)), p.evidence?.computed ?? "Penalty charged", "due"]] as [string, string, string][],
          actions: [["Open penalties", "", "penalties"]],
        };
      }),
  ];

  const unpaidByCode = new Map(invs.filter((i) => i.status === "unpaid").map((i) => [unitById.get(i.unit_id)?.code?.toUpperCase(), i.id]));
  return {
    incidents: opsIncidents,
    threads: opsThreads,
    sales,
    rules: (opsRules.data ?? []).map(ruleRow),
    penalties: (opsPens.data ?? []).map((p: any) => ({
      ...penaltyRow(p),
      home: one<any>(p.units)?.code ?? "",
      estate: one<any>(p.units)?.estate_name ?? "",
      who: one<any>(p.profiles)?.full_name ?? "A resident",
    })),
    estateOptions: estates.map((e) => ({ id: e.id, name: e.name })),
    units: unitList.map((u) => ({ id: u.id, code: u.code, estate: estateName.get(u.estate_id) ?? "", status: u.status })),
    summary: {
      collectedKes: collected, expectedKes: expected, pct: expected ? Math.round((collected / expected) * 100) : 0,
      behindKes: late.reduce((s, i) => s + i.amount_kes, 0), behindHomes: late.length,
      letPct: unitList.length ? Math.round((occupied / unitList.length) * 100) : 0, openRepairs: openRepairs.length,
      homes: unitList.length, estates: estates.length,
    },
    estates: estates.map((e) => ({ name: e.name, units: unitList.filter((u) => u.estate_id === e.id).map(heat) })),
    queue: [...queueExtra, ...queue],
    unmatched: (unmatched.data ?? []).map((p: any) => {
      const guess = (p.bill_ref ?? "").toUpperCase();
      return { id: p.id, ref: p.mpesa_receipt ?? "", amt: p.amount_kes, from: p.phone ?? "Unknown", guess: unpaidByCode.has(guess) ? guess : "?", invoiceId: unpaidByCode.get(guess) ?? null };
    }),
    applications: (apps.data ?? []).map((a: any) => ({ id: a.id, n: a.applicant_name, u: one<any>(a.units)?.code ?? "", s: a.score ?? 0, st: APP_STAGE[a.stage] ?? 0, note: a.note ?? "" })),
    workOrders: (repairs.data ?? []).map((r: any) => {
      const u = unitById.get(r.unit_id);
      return { id: r.id, ref: r.id.slice(0, 6).toUpperCase(), t: r.description.slice(0, 60), where: `${estateName.get(u?.estate_id) ?? ""}${u ? `, ${u.code}` : ""}`, who: one<any>(r.vendors)?.name ?? "Unassigned", st: REPAIR_STAGE[r.stage] ?? 0, age: relTime(new Date(r.created_at)).replace(" ago", "") };
    }),
    vendors: (vendors.data ?? []).map((v: any) => [v.name, v.trade, String(v.rating ?? "–"), 0]),
  };
}

async function listingsData(sb: SB, uid: string) {
  const { data } = await sb.from("listings").select("id, seller_id, seller_name, title, price_kes, category, condition, area, views, saves, status")
    .or(`status.eq.live,seller_id.eq.${uid}`).neq("status", "removed").order("created_at", { ascending: false }).limit(60);
  return (data ?? []).map((l: any) => ({ id: l.id, t: l.title, p: l.price_kes, c: l.condition, seller: l.seller_name, area: l.area, cat: l.category, views: l.views, saves: l.saves, mine: l.seller_id === uid, status: l.status }));
}

const ORDER_STEP: Record<string, number> = { awaiting_payment: 0, paid: 0, picked_up: 1, on_the_way: 2, delivered: 3 };
const ORDER_NOTE: Record<string, string> = { awaiting_payment: "Waiting for your payment", paid: "The seller has been told", picked_up: "Picked up from the seller", on_the_way: "On the way to you", delivered: "Delivered" };

async function ordersData(sb: SB, uid: string) {
  const { data } = await sb.from("orders").select("id, amount_kes, status, created_at, listings(title)").eq("buyer_id", uid).neq("status", "cancelled").order("created_at", { ascending: false }).limit(20);
  return (data ?? []).map((o: any) => ({ id: o.id.slice(0, 6).toUpperCase(), t: one<any>(o.listings)?.title ?? "Item", p: o.amount_kes, at: ORDER_STEP[o.status] ?? 0, note: ORDER_NOTE[o.status] ?? "" }));
}

/* ---------------------------------------------------------------------- sales */
// The operator's sales book: what is for sale, who is buying, and how far each
// deal has got. Money comes from the invoices raised against the deal, never
// from a field someone typed, so the pipeline and the ledger agree.
const SALE_STAGES = ["enquiry", "viewing", "reserved", "booking_paid", "deposit_paid", "agreement", "completed"];
const STAGE_LABEL: Record<string, string> = {
  enquiry: "Enquiry", viewing: "Viewing", reserved: "Reserved", booking_paid: "Booking paid",
  deposit_paid: "Deposit paid", agreement: "Sale agreement", completed: "Completed", cancelled: "Cancelled",
};
const BILL_LABEL: Record<string, string> = { booking_fee: "Booking fee", deposit: "Deposit", sale_balance: "Balance" };
const SOURCE_LABEL: Record<string, string> = {
  walk_in: "Walk-in", referral: "Referral", online: "Online", agent: "Agent", repeat_buyer: "Repeat buyer",
};

async function salesData(sb: SB) {
  const [props, deals] = await Promise.all([
    sb.from("sale_properties")
      .select("id, name, kind, beds, area, size_sqm, price_kes, booking_fee_kes, deposit_pct, status, handover_on, estates:estate_id (name)")
      .order("created_at", { ascending: false }).limit(60),
    sb.from("deals")
      .select(`id, stage, price_kes, booking_fee_kes, deposit_kes, commission_pct, buyer_name, buyer_phone,
               buyer_email, source, expected_close, note, lost_reason, created_at, updated_at,
               sale_properties:property_id (id, name, kind, beds, area),
               invoices (id, kind, description, amount_kes, due_on, status, paid_at),
               deal_events (id, kind, body, created_at)`)
      .order("updated_at", { ascending: false }).limit(80),
  ]);

  const properties = (props.data ?? []).map((p: any) => ({
    id: p.id as string,
    name: p.name as string,
    kind: p.kind as string,
    beds: p.beds as string,
    area: (p.area || one<any>(p.estates)?.name || "") as string,
    sizeSqm: p.size_sqm as number | null,
    price: p.price_kes as number,
    bookingFee: p.booking_fee_kes as number,
    depositPct: Number(p.deposit_pct),
    status: p.status as string,
    handoverOn: p.handover_on as string | null,
  }));

  const list = (deals.data ?? []).map((d: any) => {
    const prop: any = one(d.sale_properties);
    const bills = (d.invoices ?? []).filter((i: any) => i.status !== "void").map((i: any) => ({
      id: i.id as string,
      kind: i.kind as string,
      label: BILL_LABEL[i.kind] ?? i.description,
      amount: i.amount_kes as number,
      dueOn: i.due_on as string | null,
      status: i.status as string,
      paidAt: i.paid_at as string | null,
    }));
    const paid = bills.filter((b: any) => b.status === "paid").reduce((s: number, b: any) => s + b.amount, 0);
    const awaiting = bills.filter((b: any) => b.status !== "paid").reduce((s: number, b: any) => s + b.amount, 0);
    const raised = new Set(bills.map((b: any) => b.kind));
    return {
      id: d.id as string,
      ref: `DL-${String(d.id).replace(/-/g, "").slice(0, 4).toUpperCase()}`,
      buyer: d.buyer_name as string,
      phone: d.buyer_phone as string | null,
      email: d.buyer_email as string | null,
      source: d.source as string,
      sourceLabel: SOURCE_LABEL[d.source] ?? d.source,
      stage: d.stage as string,
      stageLabel: STAGE_LABEL[d.stage] ?? d.stage,
      st: Math.max(0, SALE_STAGES.indexOf(d.stage)),
      open: d.stage !== "completed" && d.stage !== "cancelled",
      property: prop ? { id: prop.id, name: prop.name, beds: prop.beds, area: prop.area, kind: prop.kind } : null,
      price: d.price_kes as number,
      bookingFee: d.booking_fee_kes as number,
      deposit: Number(d.deposit_kes),
      commissionPct: Number(d.commission_pct),
      commission: Math.round((Number(d.price_kes) * Number(d.commission_pct)) / 100),
      paid,
      awaiting,
      balance: Math.max(0, Number(d.price_kes) - paid),
      progress: d.price_kes ? Math.min(100, Math.round((paid / Number(d.price_kes)) * 100)) : 0,
      canBill: (["booking_fee", "deposit", "sale_balance"] as const).filter((k) => !raised.has(k)),
      bills,
      expectedClose: d.expected_close as string | null,
      note: d.note as string | null,
      lostReason: d.lost_reason as string | null,
      age: relTime(new Date(d.updated_at)).replace(" ago", ""),
      events: (d.deal_events ?? [])
        .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))
        .slice(0, 8)
        .map((e: any) => [stamp(new Date(e.created_at)), e.body as string, e.kind === "payment" ? "ok" : e.kind === "bill" ? "due" : "neutral"]),
    };
  });

  const live = list.filter((d) => d.open);
  const won = list.filter((d) => d.stage === "completed");
  const collected = list.reduce((s, d) => s + d.paid, 0);
  const kindPaid = (k: string) =>
    list.reduce((s, d) => s + d.bills.filter((b: any) => b.kind === k && b.status === "paid").reduce((x: number, b: any) => x + b.amount, 0), 0);

  return {
    properties,
    deals: list,
    stages: SALE_STAGES.map((k) => ({ key: k, label: STAGE_LABEL[k], count: list.filter((d) => d.stage === k).length })),
    summary: {
      pipelineKes: live.reduce((s, d) => s + d.price, 0),
      wonKes: won.reduce((s, d) => s + d.price, 0),
      collectedKes: collected,
      awaitingKes: live.reduce((s, d) => s + d.awaiting, 0),
      bookingFeesKes: kindPaid("booking_fee"),
      depositsKes: kindPaid("deposit"),
      commissionKes: live.reduce((s, d) => s + d.commission, 0),
      liveDeals: live.length,
      wonDeals: won.length,
      available: properties.filter((p) => p.status === "live").length,
      reserved: properties.filter((p) => p.status === "reserved").length,
      sold: properties.filter((p) => p.status === "sold").length,
    },
  };
}

/* ------------------------------------------------------------------ caretaker */
// A caretaker works one or more estates. They see the people side of the job:
// reports, messages, repairs and who is at the gate. No money, no leases.
async function caretakerData(sb: SB, uid: string) {
  const { data: posts } = await sb.from("caretakers")
    .select("id, estate_id, name, title, phone, hours, estates:estate_id (name, area)")
    .eq("profile_id", uid).eq("active", true);
  const list: any[] = posts ?? [];
  const estateIds = list.map((c) => c.estate_id as string).filter(Boolean);
  if (!estateIds.length) return null;

  const { data: unitRows } = await sb.from("units").select("id, code, estate_name, status").in("estate_id", estateIds);
  const units: any[] = unitRows ?? [];
  const unitIds = units.map((u) => u.id as string);

  const [incidents, threads, repairs, gate] = await Promise.all([
    incidentRows(sb, { estates: estateIds }),
    threadRows(sb, { estates: estateIds }),
    unitIds.length
      ? sb.from("repairs").select("id, description, stage, created_at, unit_id, vendors:vendor_id (name)").in("unit_id", unitIds).order("created_at", { ascending: false }).limit(40)
      : Promise.resolve({ data: [] as any[] }),
    unitIds.length
      ? sb.from("gate_events").select("id, name, kind, status, created_at, unit_id").in("unit_id", unitIds).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const codeOf = new Map(units.map((u) => [u.id, u.code]));
  return {
    posts: list.map((c) => ({ id: c.id, name: c.name, title: c.title, phone: c.phone, hours: c.hours, estate: one<any>(c.estates)?.name ?? "", area: one<any>(c.estates)?.area ?? "" })),
    estates: list.map((c) => one<any>(c.estates)?.name ?? "").filter(Boolean),
    homes: units.length,
    occupied: units.filter((u) => u.status === "occupied").length,
    incidents,
    threads,
    repairs: (repairs.data ?? []).map((r: any) => ({
      id: r.id, ref: String(r.id).slice(0, 6).toUpperCase(), t: r.description.slice(0, 60),
      where: codeOf.get(r.unit_id) ?? "", who: one<any>(r.vendors)?.name ?? "Unassigned",
      st: REPAIR_STAGE[r.stage] ?? 0, age: relTime(new Date(r.created_at)).replace(" ago", ""),
    })),
    gate: (gate.data ?? []).map((g: any) => ({
      id: g.id, name: g.name, kind: g.kind, status: g.status, home: codeOf.get(g.unit_id) ?? "",
      time: relTime(new Date(g.created_at)),
    })),
  };
}
