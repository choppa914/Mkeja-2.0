"use client";

/* ==========================================================================
   Incidents: what residents report, and what the estate does about it.

   A report is a small case file. It has a kind, when it happened, where, how
   serious it is, photos if there are any, and a running thread that both sides
   can add to. Staff can mark notes internal; the resident sees everything else,
   including the reason a report was closed.

   The office can turn a report into a penalty, and when it does, the report is
   listed as the source on the charge, so the bill points back at the evidence.
   ========================================================================== */

import React, { useState } from "react";
import {
  Megaphone, Volume2, Car, ShieldCheck, Trash2, Droplets, Zap, PawPrint, UserX, Hammer, Building2,
  HelpCircle, Camera, Check, Scale, MessageSquare, Send, Plus, EyeOff,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  T, t, display, plural, useApp, Panel, PanelHead, Title, OpsHead, Ticker, Chip, Btn, Seg, Lead, Item,
  Field, Drop, Steps, Insight, StageDots,
} from "./ui";

export const KINDS = {
  noise: { label: "Noise", icon: Volume2, hint: "Loud music, parties, shouting, building work out of hours" },
  parking: { label: "Parking", icon: Car, hint: "Someone in your bay, blocked access, abandoned cars" },
  security: { label: "Security", icon: ShieldCheck, hint: "A stranger inside, a gate left open, a light that has failed" },
  waste: { label: "Waste", icon: Trash2, hint: "Bins not collected, rubbish in the corridor, a smell" },
  water: { label: "Water", icon: Droplets, hint: "No water, a leak in a shared area, a burst pipe" },
  power: { label: "Power", icon: Zap, hint: "Common-area lights, a tripping meter, the lift" },
  pets: { label: "Pets", icon: PawPrint, hint: "An unregistered animal, fouling, a dog off its lead" },
  harassment: { label: "Harassment", icon: UserX, hint: "Threats, abuse or intimidation by anyone on the estate" },
  vandalism: { label: "Vandalism", icon: Hammer, hint: "Damage to a shared door, wall, lift or gate" },
  common_area: { label: "Common area", icon: Building2, hint: "The stairwell, the yard, the borehole, the playground" },
  other: { label: "Something else", icon: HelpCircle, hint: "Anything that doesn't fit the list" },
};
const STATUS = {
  reported: { label: "Reported", tone: "due" },
  acknowledged: { label: "Seen by the estate", tone: "info" },
  investigating: { label: "Being looked into", tone: "info" },
  resolved: { label: "Resolved", tone: "ok" },
  dismissed: { label: "Closed, no action", tone: "neutral" },
};
const STEPS = ["Reported", "Seen", "Looked into", "Closed"];
const SEV = { low: ["Minor", "neutral"], medium: ["Needs attention", "due"], high: ["Urgent", "bad"] };
const ROLE_WORD = { resident: "You", caretaker: "The caretaker", operator: "The estate office" };

/* --------------------------------------------------------------- demo data */
export const DEMO_INCIDENTS = [
  {
    id: "i1", ref: "INC-4B21", kind: "noise", kindLabel: "Noise", severity: "medium",
    title: "Loud music from B-07 after midnight", status: "investigating", step: 2,
    description: "Third Friday in a row. Music and shouting from the flat above from about 11:40 PM until past 1 AM. Our children have school in the morning.",
    location: "Block B, third floor", aboutUnit: "B-07", when: "Saturday, 12:10 AM", recurring: true, anonymous: false,
    photos: 0, home: "Kilimani Heights, B-04", reporter: "Faith Adhiambo", age: "3 days", penaltyId: null, resolution: null,
    updates: [
      { id: "u1", body: "Reported through the app.", role: "resident", when: "Saturday, 12:14 AM" },
      { id: "u2", body: "Seen. The night guard confirmed noise from that floor at 12:30 AM and logged it.", role: "caretaker", when: "Saturday, 8:05 AM" },
      { id: "u3", body: "A first written warning has gone to B-07 under the quiet-hours rule. If it happens again we charge the penalty.", role: "operator", when: "Sunday, 10:20 AM" },
    ],
  },
  {
    id: "i2", ref: "INC-38C0", kind: "parking", kindLabel: "Parking", severity: "low",
    title: "A car in bay 14 again", status: "resolved", step: 3,
    description: "A silver Probox has been in my bay since Thursday evening. Registration KDJ 442X.",
    location: "Basement, bay 14", aboutUnit: null, when: "Thursday, 7:40 PM", recurring: false, anonymous: false,
    photos: 2, home: "Kilimani Heights, B-04", reporter: "Faith Adhiambo", age: "9 days",
    resolution: "The car belonged to a visitor of C-02. It was moved on Friday morning and the host was reminded of the visitor bays.",
    penaltyId: null,
    updates: [
      { id: "u4", body: "Reported through the app.", role: "resident", when: "Thursday, 7:42 PM" },
      { id: "u5", body: "Moved this morning. The host has been reminded about visitor bays.", role: "caretaker", when: "Friday, 9:15 AM" },
    ],
  },
  {
    id: "i3", ref: "INC-91AE", kind: "security", kindLabel: "Security", severity: "high",
    title: "Stairwell light out on the third floor", status: "acknowledged", step: 1,
    description: "The light between the second and third floors has been out for four days. It is completely dark coming home after 7 PM.",
    location: "Block B stairwell", aboutUnit: null, when: "Monday, 7:30 PM", recurring: false, anonymous: false,
    photos: 1, home: "Kilimani Heights, B-04", reporter: "Reported anonymously", age: "1 day", penaltyId: null, resolution: null,
    updates: [
      { id: "u6", body: "Reported through the app.", role: "resident", when: "Monday, 7:32 PM" },
      { id: "u7", body: "Seen. An electrician is booked for Wednesday morning.", role: "caretaker", when: "Tuesday, 7:50 AM" },
    ],
  },
];
export const DEMO_OPS_INCIDENTS = [
  ...DEMO_INCIDENTS,
  {
    id: "i4", ref: "INC-5F12", kind: "waste", kindLabel: "Waste", severity: "medium",
    title: "Bins not collected in block C", status: "reported", step: 0,
    description: "The bins by the C entrance have not been emptied since Friday. It is starting to smell and there are cats.",
    location: "Riverside Gardens, block C bin store", aboutUnit: null, when: "Yesterday, 6:00 PM",
    recurring: false, anonymous: false, photos: 3, home: "Riverside Gardens, C-11", reporter: "Mwikali Onyango",
    age: "1 day", penaltyId: null, resolution: null,
    updates: [{ id: "u8", body: "Reported through the app.", role: "resident", when: "Yesterday, 6:02 PM" }],
  },
  {
    id: "i5", ref: "INC-77D4", kind: "pets", kindLabel: "Pets", severity: "low",
    title: "Unregistered dog in block A", status: "reported", step: 0,
    description: "A large dog has been living in A-03 for about two weeks. It is not on the estate pet register and it is walked without a lead.",
    location: "Kilimani Heights, block A", aboutUnit: "A-03", when: "Tuesday, 6:30 PM",
    recurring: true, anonymous: true, photos: 1, home: "Kilimani Heights, A-11", reporter: "Reported anonymously",
    age: "2 days", penaltyId: null, resolution: null,
    updates: [{ id: "u9", body: "Reported through the app.", role: "resident", when: "Tuesday, 6:33 PM" }],
  },
];

/* -------------------------------------------------------------- the report */
const KindPicker = ({ value, onChange }) => (
  <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-6 gap-2">
    {Object.entries(KINDS).map(([k, v]) => {
      const on = value === k, I = v.icon;
      return (
        <button key={k} onClick={() => onChange(k)} aria-pressed={on} title={v.hint}
          className="k-btn flex flex-col items-center gap-1.5 py-3 px-2"
          style={{ borderRadius: 16, background: on ? T.night : T.sunk, transition: "background-color .25s" }}>
          <I size={18} color={on ? T.light : T.ink2} />
          <span style={t(11.5, 600, on ? "#fff" : T.ink2)} className="text-center leading-tight">{v.label}</span>
        </button>
      );
    })}
  </div>
);

/** The form a resident fills in. Short by default, with the detail that makes a report actionable. */
const ReportForm = ({ onDone }) => {
  const { live, fail, toast, unitId } = useApp();
  const [f, setF] = useState({ kind: "noise", title: "", description: "", severity: "low", location: "", aboutUnit: "", recurring: false, anonymous: false, when: "just_now" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const ready = f.title.trim().length >= 3 && f.description.trim().length >= 3;

  const WHEN = { just_now: 0, hour: 1, today: 6, yesterday: 24 };
  const happenedAt = () => new Date(Date.now() - WHEN[f.when] * 3600_000).toISOString();

  const send = async () => {
    setBusy(true);
    let created = null;
    if (live) {
      if (!unitId) { setBusy(false); fail(new Error("We couldn't find a home on your account to report this for.")); return; }
      try {
        created = await api.reportIncident({
          unitId, kind: f.kind, title: f.title.trim(), description: f.description.trim(), severity: f.severity,
          location: f.location.trim() || undefined, aboutUnit: f.aboutUnit.trim() || undefined,
          happenedAt: happenedAt(), recurring: f.recurring, anonymous: f.anonymous, photoPaths: [],
        });
      } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    onDone({
      id: created?.id ?? `i${Date.now()}`,
      ref: created?.ref ?? `INC-${Math.random().toString(16).slice(2, 6).toUpperCase()}`,
      kind: f.kind, kindLabel: KINDS[f.kind].label, severity: f.severity, title: f.title.trim(),
      description: f.description.trim(), location: f.location.trim() || null, aboutUnit: f.aboutUnit.trim() || null,
      status: "reported", step: 0, when: "Just now", recurring: f.recurring, anonymous: f.anonymous,
      photos: 0, resolution: null, penaltyId: null, age: "just now",
      updates: [{ id: "n" + Date.now(), body: "Reported through the app.", role: "resident", when: "Just now" }],
    });
    setF({ kind: "noise", title: "", description: "", severity: "low", location: "", aboutUnit: "", recurring: false, anonymous: false, when: "just_now" });
    toast(f.anonymous ? "Reported. Your name is not shown to your neighbours." : "Reported to the estate");
  };

  return (
    <Panel pad={24}>
      <PanelHead title="Report something" note="The estate office and the caretaker both see this. You'll see every reply here." />
      <div className="space-y-4">
        <div>
          <span style={t(12.5, 500, T.ink2)} className="block mb-2">What is it about?</span>
          <KindPicker value={f.kind} onChange={set("kind")} />
          <p style={t(12, 400, T.dim)} className="mt-2">{KINDS[f.kind].hint}</p>
        </div>
        <Field label="In one line" value={f.title} onChange={set("title")} placeholder={f.kind === "noise" ? "Loud music from the flat above after midnight" : "Say what happened, briefly"} />
        <Field label="What happened?" area value={f.description} onChange={set("description")}
          placeholder="When it started, how long it went on, who was affected. Detail here is what lets the office act." />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Where, if it matters" value={f.location} onChange={set("location")} placeholder="Block B stairwell, parking bay 14" />
          <Field label="Which home, if you know" value={f.aboutUnit} onChange={set("aboutUnit")} placeholder="B-07" />
        </div>
        <div>
          <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">When did it happen?</span>
          <Seg soft label="When" value={f.when} onChange={set("when")}
            options={[["just_now", "Just now"], ["hour", "Within the hour"], ["today", "Earlier today"], ["yesterday", "Yesterday"]]} />
        </div>
        <div>
          <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">How serious is it?</span>
          <Seg soft label="Severity" value={f.severity} onChange={set("severity")}
            options={[["low", "Minor"], ["medium", "Needs attention"], ["high", "Urgent"]]} />
          {f.severity === "high" && <p style={t(12, 500, T.murram)} className="mt-2">Urgent reports text the caretaker on duty straight away.</p>}
        </div>
        <div className="grid grid-cols-3 gap-3"><Drop label="Photo" /><Drop label="Photo" /><Drop label="Video" /></div>
        <div className="space-y-2">
          {[
            ["recurring", "This keeps happening", "Tells the office a warning on its own probably won't fix it"],
            ["anonymous", "Don't show my name", "Your neighbours never see who reported it. The estate office can still see it, because it has to be able to answer you."],
          ].map(([k, label, hint]) => (
            <button key={k} onClick={() => set(k)(!f[k])} aria-pressed={f[k]}
              className="k-btn w-full text-left flex items-start gap-3 p-3" style={{ borderRadius: 14, background: f[k] ? T.jacSoft : T.sunk }}>
              <span className="shrink-0 flex items-center justify-center" style={{ width: 20, height: 20, borderRadius: 6, marginTop: 1, background: f[k] ? T.jac : T.paper, boxShadow: f[k] ? "none" : `inset 0 0 0 1.5px ${T.line}` }}>
                {f[k] && <Check size={13} color="#fff" />}
              </span>
              <span>
                <span style={t(13, 600, T.ink)} className="block">{label}</span>
                <span style={t(12, 400, T.dim)}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
        <Btn full icon={Megaphone} disabled={!ready || busy} onClick={send}>{busy ? "Sending…" : "Send the report"}</Btn>
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------ one case file */
const Thread = ({ updates, onSend, sending, placeholder, allowInternal }) => {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  return (
    <div>
      <h3 style={t(13, 600, T.ink)} className="mb-2">What has happened since</h3>
      <ol className="space-y-2.5">
        {updates.map((u) => (
          <li key={u.id} className="flex gap-2.5">
            <span className="shrink-0 flex items-center justify-center" style={{ width: 26, height: 26, borderRadius: 999, background: u.role === "resident" ? T.sunk : u.role === "caretaker" ? T.skySoft : T.jacSoft, marginTop: 2 }}>
              <MessageSquare size={12} color={u.role === "resident" ? T.ink2 : u.role === "caretaker" ? T.sky : T.jac} />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span style={t(12, 600, T.ink2)}>{ROLE_WORD[u.role] ?? u.role}</span>
                <span style={t(11.5, 400, T.faint)}>{u.when}</span>
                {u.internal && <Chip tone="neutral"><EyeOff size={11} /> Internal</Chip>}
              </div>
              <p style={t(13, 400, T.ink)} className="mt-0.5">{u.body}</p>
            </div>
          </li>
        ))}
      </ol>
      {onSend && (
        <div className="mt-3 space-y-2">
          <Field label="Add a note" area value={body} onChange={setBody} placeholder={placeholder} />
          <div className="flex flex-wrap items-center gap-2">
            <Btn sm icon={Send} disabled={!body.trim() || sending} onClick={() => { onSend(body.trim(), internal); setBody(""); }}>
              {sending ? "Sending…" : "Add the note"}
            </Btn>
            {allowInternal && (
              <button onClick={() => setInternal(!internal)} aria-pressed={internal}
                className="k-btn inline-flex items-center gap-1.5 px-3 py-1.5" style={{ borderRadius: 999, background: internal ? T.night : T.sunk, ...t(12, 600, internal ? "#fff" : T.dim) }}>
                <EyeOff size={12} /> Internal only
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const IncidentHead = ({ inc, staff }) => {
  const I = (KINDS[inc.kind] ?? KINDS.other).icon;
  const [sevWord, sevTone] = SEV[inc.severity] ?? SEV.low;
  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        <Chip tone={STATUS[inc.status]?.tone ?? "neutral"}>{STATUS[inc.status]?.label ?? inc.status}</Chip>
        <Chip tone="neutral"><I size={12} /> {inc.kindLabel}</Chip>
        <Chip tone={sevTone}>{sevWord}</Chip>
        {inc.recurring && <Chip tone="due">Keeps happening</Chip>}
        {inc.anonymous && <Chip tone="neutral"><EyeOff size={11} /> Name withheld</Chip>}
        <span style={t(11.5, 500, T.faint)}>{inc.ref}</span>
      </div>
      <h2 style={display(21)} className="mt-3">{inc.title}</h2>
      <p style={t(13, 400, T.dim)} className="mt-1">
        {inc.when}
        {inc.location ? ` · ${inc.location}` : ""}
        {inc.aboutUnit ? ` · about ${inc.aboutUnit}` : ""}
        {staff && inc.home ? ` · reported from ${inc.home}` : ""}
        {staff ? ` · ${inc.reporter}` : ""}
      </p>
      <p style={t(14, 400, T.ink, { lineHeight: 1.6 })} className="mt-3">{inc.description}</p>
      {inc.photos > 0 && (
        <div className="flex items-center gap-1.5 mt-2" style={t(12, 500, T.ink2)}>
          <Camera size={13} /> {plural(inc.photos, "photo attached", "photos attached")}
        </div>
      )}
      <div className="mt-4"><Steps steps={STEPS} at={inc.step} /></div>
      {inc.resolution && (
        <div className="mt-4 p-3.5" style={{ background: inc.status === "resolved" ? T.sageSoft : T.sunk, borderRadius: 16 }}>
          <div style={t(12, 600, inc.status === "resolved" ? T.sage : T.ink2)}>
            {inc.status === "resolved" ? "How it was resolved" : "Why it was closed"}
          </div>
          <p style={t(13, 400, T.ink)} className="mt-1">{inc.resolution}</p>
        </div>
      )}
    </>
  );
};

/* ------------------------------------------------------------------ tenant */
export const TenantReports = () => {
  const { live, fail, toast } = useApp();
  const [items, setItems] = useState(live ? (live.tenant?.incidents ?? []) : DEMO_INCIDENTS);
  const [tab, setTab] = useState(items.length ? "mine" : "new");
  const [openId, setOpenId] = useState(items[0]?.id ?? null);
  const [sending, setSending] = useState(false);
  const open = items.filter((i) => i.status !== "resolved" && i.status !== "dismissed");
  const sel = items.find((i) => i.id === openId) ?? items[0];

  const addNote = async (body) => {
    setSending(true);
    if (live) {
      try { await api.addIncidentNote(sel.id, body); } catch (e) { setSending(false); fail(e); return; }
    }
    setSending(false);
    setItems((s) => s.map((i) => (i.id === sel.id ? { ...i, updates: [...i.updates, { id: "n" + Date.now(), body, role: "resident", when: "Just now" }] } : i)));
    toast("Added to your report");
  };

  return (
    <div className="space-y-6">
      <Title sub="Noise, parking, security, waste, anything that isn't a repair inside your own home. The estate has to answer, and you can see what they did.">
        {open.length ? `${plural(open.length, "report", "reports")} still open.` : items.length ? "All your reports have been answered." : "Nothing reported yet."}
      </Title>
      <Seg label="View" value={tab} onChange={setTab}
        options={[["mine", `Your reports (${items.length})`], ["new", "Report something"]]} />
      <div key={tab} className="k-page">
        {tab === "new" ? (
          <div className="grid lg:grid-cols-5 gap-6 items-start">
            <div className="lg:col-span-3"><ReportForm onDone={(inc) => { setItems((s) => [inc, ...s]); setOpenId(inc.id); setTab("mine"); }} /></div>
            <div className="lg:col-span-2 space-y-6">
              <Panel>
                <PanelHead title="What happens next" />
                {[
                  ["The caretaker sees it straight away", "Urgent reports also go out by SMS."],
                  ["You get a reply here", "Every note from the estate lands on your report, with the time it was written."],
                  ["Closing it needs a reason", "The office cannot close a report without saying what was done."],
                  ["Repeat breaches can be charged", "If a rule was broken twice, the estate may charge a penalty, and the charge has to quote this report."],
                ].map(([a, b], i, arr) => <Item key={a} lead={<Lead icon={Check} tone="ok" />} title={a} detail={b} last={i === arr.length - 1} />)}
              </Panel>
              <Panel>
                <PanelHead title="Not sure where this goes?" />
                <p style={t(13.5, 400, T.ink2)}>Something broken inside your own home is a repair. Something about a neighbour, a shared space or the estate is a report. If you just want to ask a question, message the caretaker.</p>
              </Panel>
            </div>
          </div>
        ) : items.length === 0 ? (
          <Panel pad={24}>
            <p style={t(14, 500, T.ink)}>You haven&apos;t reported anything.</p>
            <p style={t(13, 400, T.dim)} className="mt-1">If a neighbour&apos;s noise, a blocked bay or a dark stairwell is bothering you, tell the estate here.</p>
            <div className="mt-4"><Btn icon={Plus} onClick={() => setTab("new")}>Report something</Btn></div>
          </Panel>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
              <div className="px-5 pt-4 pb-2"><h2 style={t(14.5, 600, T.ink)}>Your reports</h2></div>
              {items.map((i) => {
                const on = sel && sel.id === i.id;
                const I = (KINDS[i.kind] ?? KINDS.other).icon;
                return (
                  <button key={i.id} onClick={() => setOpenId(i.id)} aria-pressed={on}
                    className="k-btn k-rowh w-full text-left flex items-start gap-3 px-5 py-3.5 relative"
                    style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                    <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: 3, background: T.night, transform: on ? "scaleY(1)" : "scaleY(0)", transition: "transform .3s cubic-bezier(.2,.8,.2,1)" }} />
                    <Lead icon={I} tone={STATUS[i.status]?.tone ?? "neutral"} />
                    <span className="flex-1 min-w-0">
                      <span style={t(13.5, 600, T.ink)} className="block truncate">{i.title}</span>
                      <span style={t(12, 400, T.dim)} className="block truncate">{STATUS[i.status]?.label} · {i.when}</span>
                    </span>
                    <span className="shrink-0 mt-1"><StageDots at={i.step} steps={STEPS} /></span>
                  </button>
                );
              })}
              <div className="px-5 py-4" style={{ borderTop: `1px solid ${T.line}` }}>
                <Btn sm kind="line" icon={Plus} onClick={() => setTab("new")}>Report something else</Btn>
              </div>
            </Panel>
            {sel && (
              <Panel pad={24} className="lg:col-span-7" key={sel.id}>
                <IncidentHead inc={sel} />
                <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${T.line}` }}>
                  <Thread updates={sel.updates} sending={sending}
                    onSend={sel.status === "resolved" || sel.status === "dismissed" ? null : (b) => addNote(b)}
                    placeholder="It happened again last night, around 11:50 PM." />
                </div>
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------- staff, shared work */
const StaffReports = ({ items, setItems, canDismiss, canCharge, onCharge, heading, sub }) => {
  const { live, fail, toast } = useApp();
  const [kind, setKind] = useState("all");
  const [openId, setOpenId] = useState(items[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const shown = items.filter((i) => kind === "all" || (kind === "open" ? i.status !== "resolved" && i.status !== "dismissed" : i.kind === kind));
  const sel = shown.find((i) => i.id === openId) ?? shown[0];
  const open = items.filter((i) => i.status !== "resolved" && i.status !== "dismissed");
  const urgent = open.filter((i) => i.severity === "high");
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(null);   // 'resolved' | 'dismissed'

  const move = async (status, text) => {
    setBusy(true);
    if (live) {
      try { await api.setIncidentStatus(sel.id, status, text); } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    const step = { reported: 0, acknowledged: 1, investigating: 2, resolved: 3, dismissed: 3 }[status];
    setItems((s) => s.map((i) => (i.id === sel.id ? {
      ...i, status, step,
      resolution: status === "resolved" || status === "dismissed" ? text : i.resolution,
      updates: [...i.updates, { id: "n" + Date.now(), body: text || `Marked ${STATUS[status].label.toLowerCase()}.`, role: "operator", when: "Just now", statusTo: status }],
    } : i)));
    setClosing(null); setNote("");
    toast(`Report marked ${STATUS[status].label.toLowerCase()}`);
  };

  const addNote = async (body, internal) => {
    setBusy(true);
    if (live) {
      try { await api.addIncidentNote(sel.id, body, internal); } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    setItems((s) => s.map((i) => (i.id === sel.id ? { ...i, updates: [...i.updates, { id: "n" + Date.now(), body, role: "operator", internal, when: "Just now" }] } : i)));
    toast(internal ? "Internal note added" : "Note added, the resident can see it");
  };

  const counts = Object.keys(KINDS).filter((k) => items.some((i) => i.kind === k));
  return (
    <div className="space-y-5">
      <OpsHead title={heading(open.length, urgent.length)} sub={sub} />
      <Ticker items={[
        ["Open reports", String(open.length)],
        ["Urgent", String(urgent.length), urgent.length ? "need today" : "none", urgent.length ? "bad" : "ok"],
        ["Being looked into", String(items.filter((i) => i.status === "investigating").length)],
        ["Resolved", String(items.filter((i) => i.status === "resolved").length), "all time", "ok"],
        ["Keeps happening", String(items.filter((i) => i.recurring && i.status !== "resolved").length), "repeat"],
      ]} />
      <div className="flex gap-2 overflow-x-auto k-noscroll pb-1">
        {[["all", `All ${items.length}`], ["open", `Open ${open.length}`], ...counts.map((k) => [k, `${KINDS[k].label} ${items.filter((i) => i.kind === k).length}`])].map(([k, l]) => {
          const on = kind === k;
          return (
            <button key={k} onClick={() => { setKind(k); setOpenId(null); }} aria-pressed={on}
              className="k-btn shrink-0 px-4 py-2" style={{ borderRadius: 999, background: on ? T.night : T.paper, ...t(12.5, 600, on ? "#fff" : T.dim) }}>{l}</button>
          );
        })}
      </div>
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
          <div key={kind} className="k-stag">
            {shown.length === 0 && <p className="px-5 py-5 k-fadein" style={t(13.5, 400, T.dim)}>Nothing here.</p>}
            {shown.map((i) => {
              const on = sel && sel.id === i.id;
              const I = (KINDS[i.kind] ?? KINDS.other).icon;
              return (
                <button key={i.id} onClick={() => setOpenId(i.id)} aria-pressed={on}
                  className="k-btn k-rowh w-full text-left flex items-start gap-3 px-4 py-3 relative"
                  style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                  <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: 3, background: T.night, transform: on ? "scaleY(1)" : "scaleY(0)", transition: "transform .3s cubic-bezier(.2,.8,.2,1)" }} />
                  <span className="shrink-0" style={{ width: 8, height: 8, borderRadius: 999, marginTop: 7, background: i.severity === "high" ? T.murram : i.severity === "medium" ? T.lightDk : T.faint }} />
                  <span className="flex-1 min-w-0">
                    <span style={t(13.5, 600, T.ink)} className="block truncate">{i.title}</span>
                    <span style={t(12, 400, T.dim)} className="block truncate">{i.kindLabel}{i.home ? ` · ${i.home}` : ""} · {i.reporter}</span>
                  </span>
                  <span className="shrink-0 flex flex-col items-end gap-1">
                    <span style={t(11.5, 500, T.faint)} className="whitespace-nowrap">{i.age}</span>
                    <I size={13} color={T.faint} />
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>
        <div className="lg:col-span-7 lg:sticky" style={{ top: 20 }}>
          {sel ? (
            <Panel pad={24} key={sel.id} className="k-page">
              <IncidentHead inc={sel} staff />
              {sel.recurring && sel.status !== "resolved" && (
                <div className="mt-4"><Insight last>The resident says this keeps happening. A warning on its own is unlikely to fix it{canCharge ? ", and a second confirmed breach can be charged under the estate rules" : ""}.</Insight></div>
              )}
              <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${T.line}` }}>
                <Thread updates={sel.updates} sending={busy} allowInternal
                  onSend={sel.status === "resolved" || sel.status === "dismissed" ? null : addNote}
                  placeholder="The night guard confirmed the noise and logged it at 12:30 AM." />
              </div>
              {sel.status !== "resolved" && sel.status !== "dismissed" && (
                <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${T.line}` }}>
                  {closing ? (
                    <div className="space-y-3 k-rise">
                      <Field label={closing === "resolved" ? "What was done?" : "Why is it being closed with no action?"} area value={note} onChange={setNote}
                        placeholder={closing === "resolved" ? "The electrician replaced the fitting on Wednesday morning." : "The car belonged to a visitor and was moved the same evening."} />
                      <p style={t(12, 400, T.dim)}>The resident sees this on their report, so write it for them.</p>
                      <div className="flex flex-wrap gap-2">
                        <Btn disabled={note.trim().length < 3 || busy} onClick={() => move(closing, note.trim())}>
                          {closing === "resolved" ? "Mark resolved" : "Close with no action"}
                        </Btn>
                        <Btn kind="line" onClick={() => { setClosing(null); setNote(""); }}>Cancel</Btn>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {sel.status === "reported" && <Btn disabled={busy} onClick={() => move("acknowledged", "Seen by the estate. We're on it.")}>Mark as seen</Btn>}
                      {sel.status !== "investigating" && <Btn kind={sel.status === "reported" ? "line" : "ink"} disabled={busy} onClick={() => move("investigating", "We're looking into this.")}>Look into it</Btn>}
                      <Btn kind="line" disabled={busy} onClick={() => setClosing("resolved")}>Mark resolved</Btn>
                      {canDismiss && <Btn kind="line" disabled={busy} onClick={() => setClosing("dismissed")}>Close, no action</Btn>}
                      {canCharge && !sel.penaltyId && (
                        <Btn kind="line" icon={Scale} disabled={busy} onClick={() => onCharge(sel)}>Charge a penalty</Btn>
                      )}
                      {sel.penaltyId && <Chip tone="bad"><Scale size={12} /> A penalty was charged from this report</Chip>}
                    </div>
                  )}
                </div>
              )}
            </Panel>
          ) : (
            <Panel pad={24} className="k-rise">
              <p style={t(14, 600, T.ink)}>Nothing to answer.</p>
              <p style={t(13, 400, T.dim)} className="mt-1">New reports from residents show up here as they come in.</p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- operator */
export const OpsReports = () => {
  const { live, go } = useApp();
  const [items, setItems] = useState(live ? (live.ops?.incidents ?? []) : DEMO_OPS_INCIDENTS);
  return (
    <StaffReports
      items={items} setItems={setItems} canDismiss canCharge
      onCharge={(inc) => go("penalties", { incident: inc.id, unitId: inc.unitId ?? null, home: inc.home, reason: inc.kind, title: inc.title, ref: inc.ref })}
      heading={(open, urgent) => open ? `${plural(open, "report", "reports")} open${urgent ? `, ${urgent} urgent.` : "."}` : "Every report has been answered."}
      sub="Residents report noise, parking, security and waste. Closing one needs a written reason, which the resident sees."
    />
  );
};

/* --------------------------------------------------------------- caretaker */
export const CaretakerReports = () => {
  const { live } = useApp();
  const [items, setItems] = useState(live ? (live.caretaker?.incidents ?? []) : DEMO_OPS_INCIDENTS.slice(0, 4));
  return (
    <StaffReports
      items={items} setItems={setItems}
      heading={(open, urgent) => open ? `${plural(open, "report", "reports")} on your estate${urgent ? `, ${urgent} urgent.` : "."}` : "Nothing open on your estate."}
      sub="Everything residents have reported where you are posted. Only the estate office can close a report with no action."
    />
  );
};
