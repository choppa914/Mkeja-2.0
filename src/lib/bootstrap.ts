import "server-only";
import { requireUser, type Role } from "@/lib/auth";
import { daysSince, firstOfMonth, fmtKes, monthYear, monthsLeft, passWhen, relTime, stamp, todayIso } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Rows come from an untyped Supabase client. Run `supabase gen types typescript` to add
// generated types, then replace the `any`s below.

type SB = Awaited<ReturnType<typeof requireUser>>["sb"];
const UI_ROLE: Record<Role, string> = { tenant: "tenant", homeowner: "homeowner", operator: "ihs", shopper: "buyer" };
const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);
const shortName = (full: string) => {
  const [first, ...rest] = full.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first || "You";
};

export async function loadBootstrap() {
  const { sb, user, profile } = await requireUser();
  const roles = profile.roles.map((r) => UI_ROLE[r]);
  const has = (r: Role) => profile.roles.includes(r);
  const [tenant, homeowner, ops, listings, orders] = await Promise.all([
    has("tenant") ? tenantData(sb, user.id) : null,
    has("homeowner") ? ownerData(sb, user.id) : null,
    has("operator") && profile.org_id ? opsData(sb) : null,
    listingsData(sb, user.id),
    ordersData(sb, user.id),
  ]);
  return {
    demo: false,
    me: { id: user.id, name: profile.full_name, short: shortName(profile.full_name), phone: profile.phone },
    roles,
    role: roles.find((r) => r !== "buyer") ?? "buyer",
    tenant, homeowner, ops, listings, orders,
  };
}
export type Bootstrap = Awaited<ReturnType<typeof loadBootstrap>>;

async function tenantData(sb: SB, uid: string) {
  const { data: lease } = await sb.from("leases")
    .select("id, unit_id, starts_on, ends_on, rent_kes, units(code, estate_name)")
    .eq("tenant_id", uid).eq("active", true).maybeSingle();
  if (!lease) return null;
  const unit: any = one((lease as any).units);
  const now = new Date().toISOString();
  const [inv, passes, gate, log] = await Promise.all([
    sb.from("invoices").select("id, amount_kes, due_on").eq("payer_id", uid).eq("kind", "rent").in("status", ["unpaid", "pending"]).order("due_on").limit(1).maybeSingle(),
    sb.from("visitor_passes").select("id, name, kind, valid_from, valid_to, code").eq("host_id", uid).eq("status", "active").gt("valid_to", now).order("valid_from"),
    sb.from("gate_events").select("id, name, kind, created_at").eq("unit_id", lease.unit_id).eq("status", "waiting").order("created_at", { ascending: false }),
    sb.from("gate_events").select("name, status, decided_at, created_at").eq("unit_id", lease.unit_id).neq("status", "waiting").order("created_at", { ascending: false }).limit(8),
  ]);
  return {
    unit: { id: lease.unit_id as string, code: unit?.code as string, estate: unit?.estate_name as string },
    lease: { startsOn: lease.starts_on, endsOn: lease.ends_on, rent: lease.rent_kes },
    rent: inv.data ? { invoiceId: inv.data.id as string, amount: inv.data.amount_kes as number, dueOn: inv.data.due_on as string } : null,
    passes: (passes.data ?? []).map((p: any) => ({ id: p.id, name: p.name, kind: p.kind, when: passWhen(new Date(p.valid_from), new Date(p.valid_to)), code: p.code })),
    gate: (gate.data ?? []).map((g: any) => ({ id: g.id, name: g.name, kind: g.kind, status: "waiting", time: `Arrived ${relTime(new Date(g.created_at))}` })),
    gateLog: (log.data ?? []).map((g: any) => [stamp(new Date(g.decided_at ?? g.created_at)), `${g.name} ${g.status === "admitted" ? "let in" : "turned away"}`, g.status === "admitted" ? "ok" : "neutral"]),
  };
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
  return {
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

  const unpaidByCode = new Map(invs.filter((i) => i.status === "unpaid").map((i) => [unitById.get(i.unit_id)?.code?.toUpperCase(), i.id]));
  return {
    summary: {
      collectedKes: collected, expectedKes: expected, pct: expected ? Math.round((collected / expected) * 100) : 0,
      behindKes: late.reduce((s, i) => s + i.amount_kes, 0), behindHomes: late.length,
      letPct: unitList.length ? Math.round((occupied / unitList.length) * 100) : 0, openRepairs: openRepairs.length,
      homes: unitList.length, estates: estates.length,
    },
    estates: estates.map((e) => ({ name: e.name, units: unitList.filter((u) => u.estate_id === e.id).map(heat) })),
    queue,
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
