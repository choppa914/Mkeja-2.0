"use client";

/* ==========================================================================
   The caretaker: the person on the ground, and the residents who need them.

   Two sides of the same thing. A resident sees who the caretaker is, how to
   reach them, and a conversation that keeps a record. The caretaker sees every
   conversation on their estate, the reports, the repairs and who is at the gate.

   Phone numbers are shown as real links (tel: and WhatsApp), because when the
   water has stopped nobody wants to type a message.
   ========================================================================== */

import React, { useState, useEffect, useRef } from "react";
import {
  Phone, MessageSquare, Send, ShieldCheck, Clock, Plus, Wrench, UserPlus, Megaphone, Check, Building2,
  Droplets, Zap, Trash2, Car, HardHat, LifeBuoy,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  T, t, display, cx, plural, useApp, Panel, PanelHead, Scene, Title, OpsHead, Ticker, Chip, Btn, Seg, Lead,
  Item, Field, Timeline, Needs, Strip, StageDots, Insight,
} from "./ui";

const TOPICS = {
  general: { label: "Anything else", icon: MessageSquare },
  noise: { label: "Noise", icon: Megaphone },
  water: { label: "Water", icon: Droplets },
  power: { label: "Power", icon: Zap },
  security: { label: "Security", icon: ShieldCheck },
  waste: { label: "Waste", icon: Trash2 },
  repair: { label: "A repair", icon: Wrench },
  parking: { label: "Parking", icon: Car },
};
const THREAD_TONE = { open: "due", answered: "ok", closed: "neutral" };
const THREAD_WORD = { open: "Waiting for a reply", answered: "Answered", closed: "Closed" };
const tel = (p) => (p || "").replace(/[^\d+]/g, "");
const wa = (p) => {
  const d = tel(p).replace(/^\+/, "");
  return d.startsWith("0") ? `254${d.slice(1)}` : d;
};

/* --------------------------------------------------------------- demo data */
export const DEMO_CARETAKERS = [
  { id: "c1", name: "Musa Kariuki", title: "Caretaker", phone: "0725 118 904", whatsapp: "0725 118 904", hours: "Monday to Saturday, 7 AM to 7 PM", primary: true },
  { id: "c2", name: "Night guard, gate B", title: "Security", phone: "0720 447 118", whatsapp: null, hours: "Every night, 7 PM to 7 AM", primary: false },
];
export const DEMO_THREADS = [
  {
    id: "th1", topic: "water", subject: "No water on the third floor since morning", status: "answered",
    urgent: false, when: "Today, 10:20 AM", age: "2 hours", home: "Kilimani Heights, B-04", resident: "Faith Adhiambo",
    caretaker: { name: "Musa Kariuki", title: "Caretaker", phone: "0725 118 904" },
    messages: [
      { id: "m1", body: "Good morning Musa. We have had no water since about 6 AM. Is the pump off?", role: "resident", who: "Faith Adhiambo", when: "Today, 8:12 AM" },
      { id: "m2", body: "Morning. Yes, the borehole pump tripped overnight. The fundi is here now, water should be back by midday. I will fill the tank on your floor first.", role: "caretaker", who: "Musa Kariuki", when: "Today, 8:31 AM" },
      { id: "m3", body: "Thank you. Please let me know when it is back.", role: "resident", who: "Faith Adhiambo", when: "Today, 8:33 AM" },
      { id: "m4", body: "Water is back on all floors. Run your tap for a minute, it may be brown at first.", role: "caretaker", who: "Musa Kariuki", when: "Today, 10:20 AM" },
    ],
  },
  {
    id: "th2", topic: "parking", subject: "Can I get a second parking bay?", status: "open",
    urgent: false, when: "Monday, 4:02 PM", age: "3 days", home: "Kilimani Heights, B-04", resident: "Faith Adhiambo",
    caretaker: { name: "Musa Kariuki", title: "Caretaker", phone: "0725 118 904" },
    messages: [
      { id: "m5", body: "My brother is staying with us for two months. Is there a spare bay we could rent?", role: "resident", who: "Faith Adhiambo", when: "Monday, 4:02 PM" },
    ],
  },
];
export const DEMO_STAFF_THREADS = [
  ...DEMO_THREADS,
  {
    id: "th3", topic: "security", subject: "Gate B light is out", status: "open", urgent: true,
    when: "Today, 7:05 AM", age: "5 hours", home: "Kilimani Heights, A-11", resident: "Brian Otieno",
    caretaker: { name: "Musa Kariuki", title: "Caretaker", phone: "0725 118 904" },
    messages: [{ id: "m6", body: "The light over gate B has been off for three nights. It is very dark when I come home.", role: "resident", who: "Brian Otieno", when: "Today, 7:05 AM" }],
  },
  {
    id: "th4", topic: "waste", subject: "Bins in block C", status: "answered", urgent: false,
    when: "Yesterday, 5:40 PM", age: "1 day", home: "Riverside Gardens, C-11", resident: "Mwikali Onyango",
    caretaker: { name: "Musa Kariuki", title: "Caretaker", phone: "0725 118 904" },
    messages: [
      { id: "m7", body: "The bin store has not been emptied since Friday.", role: "resident", who: "Mwikali Onyango", when: "Yesterday, 5:40 PM" },
      { id: "m8", body: "The truck missed us on Friday. They are coming tomorrow at 9 AM.", role: "caretaker", who: "Musa Kariuki", when: "Yesterday, 6:02 PM" },
    ],
  },
];
const DEMO_CARE_REPAIRS = [
  { id: "r1", ref: "118A2C", t: "Kitchen tap leak", where: "B-04", who: "David Kamau", st: 1, age: "1 day" },
  { id: "r2", ref: "117BB1", t: "Socket sparks when used", where: "B-04", who: "Peter Mwangi", st: 1, age: "2 days" },
  { id: "r3", ref: "114C09", t: "Gate motor noise", where: "Gate B", who: "Unassigned", st: 0, age: "3 days" },
  { id: "r4", ref: "110D77", t: "Roof gutter", where: "Block A", who: "Hamisi Fundi", st: 3, age: "29 Aug" },
];
const DEMO_CARE_GATE = [
  { id: "g1", name: "Glovo rider", kind: "Delivery", status: "waiting", home: "B-04", time: "2 minutes ago" },
  { id: "g2", name: "David Kamau", kind: "Service", status: "admitted", home: "B-04", time: "an hour ago" },
  { id: "g3", name: "Aunt Wanjiru", kind: "Guest", status: "admitted", home: "A-11", time: "3 hours ago" },
];

/* ------------------------------------------------------- the conversation */
const Conversation = ({ thread, onSend, sending, onClose, staff }) => {
  const body = useRef(null);
  const [text, setText] = useState("");
  useEffect(() => {
    if (body.current?.scrollTo) body.current.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" });
  }, [thread.messages.length, thread.id]);
  const I = (TOPICS[thread.topic] ?? TOPICS.general).icon;
  const closed = thread.status === "closed";
  return (
    <Panel pad={0} style={{ overflow: "hidden" }} className="flex flex-col">
      <div className="px-5 pt-4 pb-3" style={{ borderBottom: `1px solid ${T.line}` }}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Chip tone={THREAD_TONE[thread.status]}>{THREAD_WORD[thread.status]}</Chip>
              <Chip tone="neutral"><I size={12} /> {(TOPICS[thread.topic] ?? TOPICS.general).label}</Chip>
              {thread.urgent && <Chip tone="bad">Urgent</Chip>}
            </div>
            <h2 style={t(15.5, 600, T.ink)} className="mt-2">{thread.subject}</h2>
            <p style={t(12, 400, T.dim)} className="mt-0.5">
              {staff ? `${thread.resident}${thread.home ? ` · ${thread.home}` : ""}` : thread.caretaker ? `${thread.caretaker.name}, ${thread.caretaker.title}` : "Your estate caretaker"}
              {` · ${thread.when}`}
            </p>
          </div>
          {!closed && onClose && <Btn sm kind="line" onClick={onClose}>Close</Btn>}
        </div>
      </div>

      <div ref={body} className="px-5 py-4 space-y-3 overflow-y-auto" style={{ maxHeight: 460 }}>
        {thread.messages.map((m) => {
          const mine = staff ? m.role !== "resident" : m.role === "resident";
          return (
            <div key={m.id} className={cx("flex", mine && "justify-end")}>
              <div className="px-4 py-2.5" style={{ maxWidth: "86%", borderRadius: 18, background: mine ? T.night : T.sunk }}>
                <div style={t(11.5, 600, mine ? T.nightDim : T.dim)}>{m.who}{m.role !== "resident" ? ` · ${m.role === "caretaker" ? "caretaker" : "estate office"}` : ""}</div>
                <p style={t(13.5, 400, mine ? "#fff" : T.ink)} className="mt-0.5">{m.body}</p>
                <div style={t(11, 400, mine ? T.nightDim : T.faint)} className="mt-1">{m.when}</div>
              </div>
            </div>
          );
        })}
      </div>

      {closed ? (
        <p className="px-5 py-4" style={{ ...t(12.5, 400, T.dim), borderTop: `1px solid ${T.line}` }}>This conversation is closed. Start a new one if you need anything else.</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onSend(text.trim()); setText(""); } }}
          className="flex items-center gap-2 px-3 py-3" style={{ borderTop: `1px solid ${T.line}` }}>
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Your message"
            placeholder={staff ? "Reply to the resident" : "Write to the caretaker"} className="flex-1 min-w-0 outline-none px-3"
            style={{ ...t(14, 400, T.ink), background: T.sunk, borderRadius: 999, height: 44, border: "none" }} />
          <button type="submit" aria-label="Send" disabled={!text.trim() || sending}
            className="k-btn flex items-center justify-center shrink-0"
            style={{ width: 44, height: 44, borderRadius: 999, background: T.night, opacity: !text.trim() || sending ? 0.4 : 1 }}>
            <Send size={17} color="#fff" />
          </button>
        </form>
      )}
    </Panel>
  );
};

/* ------------------------------------------------------- resident, contact */
export const TenantCaretaker = () => {
  const { live, fail, toast, unitId } = useApp();
  const care = live ? (live.tenant?.caretakers ?? []) : DEMO_CARETAKERS;
  const [threads, setThreads] = useState(live ? (live.tenant?.threads ?? []) : DEMO_THREADS);
  const [openId, setOpenId] = useState(threads[0]?.id ?? null);
  const [tab, setTab] = useState(threads.length ? "chats" : "new");
  const [sending, setSending] = useState(false);
  const [f, setF] = useState({ topic: "general", subject: "", body: "", urgent: false });
  const sel = threads.find((x) => x.id === openId) ?? threads[0];
  const primary = care.find((c) => c.primary) ?? care[0];
  const waiting = threads.filter((x) => x.status === "open").length;

  const send = async (bodyText) => {
    setSending(true);
    if (live) {
      try { await api.postMessage(sel.id, bodyText); } catch (e) { setSending(false); fail(e); return; }
    }
    setSending(false);
    setThreads((s) => s.map((x) => (x.id === sel.id
      ? { ...x, status: "open", when: "Just now", messages: [...x.messages, { id: "m" + Date.now(), body: bodyText, role: "resident", who: "You", when: "Just now" }] }
      : x)));
  };

  const start = async () => {
    setSending(true);
    let created = null;
    if (live) {
      if (!unitId) { setSending(false); fail(new Error("You need an active lease to message the caretaker.")); return; }
      try {
        created = await api.openThread({ unitId, subject: f.subject.trim(), body: f.body.trim(), topic: f.topic, urgent: f.urgent });
      } catch (e) { setSending(false); fail(e); return; }
    }
    setSending(false);
    const th = {
      id: created?.threadId ?? "th" + Date.now(), topic: f.topic, subject: f.subject.trim(), status: "open",
      urgent: f.urgent, when: "Just now", age: "just now", home: null, resident: "You",
      caretaker: primary ? { name: primary.name, title: primary.title, phone: primary.phone } : null,
      messages: [{ id: "m" + Date.now(), body: f.body.trim(), role: "resident", who: "You", when: "Just now" }],
    };
    setThreads((s) => [th, ...s]);
    setOpenId(th.id); setTab("chats");
    setF({ topic: "general", subject: "", body: "", urgent: false });
    toast(f.urgent ? "Sent. The caretaker has also been texted." : "Sent to the caretaker");
  };

  const close = async (id) => {
    if (live) { try { await api.closeThread(id); } catch (e) { fail(e); return; } }
    setThreads((s) => s.map((x) => (x.id === id ? { ...x, status: "closed" } : x)));
    toast("Conversation closed");
  };

  return (
    <div className="space-y-6">
      <Title sub="The caretaker looks after your building day to day. Call them, message them on WhatsApp, or write here so there's a record.">
        {primary ? `${primary.name} looks after ${live?.tenant?.unit?.estate ?? "Kilimani Heights"}.` : "Your estate has no caretaker on file yet."}
      </Title>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-6">
          {care.map((c) => (
            <Panel key={c.id} pad={20}>
              <div className="flex items-center gap-3">
                <span className="shrink-0 flex items-center justify-center" style={{ width: 46, height: 46, borderRadius: 999, background: c.primary ? T.night : T.sunk }}>
                  {c.primary ? <HardHat size={21} color={T.light} /> : <ShieldCheck size={21} color={T.ink2} />}
                </span>
                <div className="min-w-0">
                  <div style={t(14.5, 600, T.ink)} className="truncate">{c.name}</div>
                  <div style={t(12.5, 400, T.dim)}>{c.title}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-3" style={t(12.5, 400, T.ink2)}><Clock size={13} color={T.dim} /> {c.hours}</div>
              <div className="flex flex-wrap gap-2 mt-4">
                {c.phone && <a href={`tel:${tel(c.phone)}`} className="k-btn inline-flex items-center justify-center gap-2 px-4 py-2.5" style={{ background: T.night, color: "#fff", borderRadius: 999, ...t(13, 600, "#fff") }}><Phone size={15} /> Call</a>}
                {c.whatsapp && <a href={`https://wa.me/${wa(c.whatsapp)}`} target="_blank" rel="noopener noreferrer" className="k-btn inline-flex items-center justify-center gap-2 px-4 py-2.5" style={{ background: "transparent", borderRadius: 999, boxShadow: `inset 0 0 0 1px ${T.line}`, ...t(13, 600, T.ink) }}><MessageSquare size={15} /> WhatsApp</a>}
              </div>
              {c.phone && <p style={t(12, 400, T.faint)} className="mt-2">{c.phone}</p>}
            </Panel>
          ))}
          <Panel>
            <PanelHead title="Other numbers" />
            {[
              [Building2, "Estate office", "0709 118 000, weekdays 8 AM to 5 PM"],
              [ShieldCheck, "Gate B, security", "0720 447 118, day and night"],
              [LifeBuoy, "Emergency, fire or medical", "999 or 112"],
            ].map(([I, a, b], i, arr) => <Item key={a} lead={<Lead icon={I} />} title={a} detail={b} last={i === arr.length - 1} />)}
          </Panel>
          <Panel>
            <PanelHead title="When to use what" />
            <p style={t(13, 400, T.ink2)}>Something broken in your own home is a <strong>repair</strong>. Something about a neighbour or a shared space is a <strong>report</strong>. A question, a request or a heads-up belongs here.</p>
          </Panel>
        </div>

        <div className="lg:col-span-8 space-y-5">
          <Seg label="View" value={tab} onChange={setTab}
            options={[["chats", `Conversations${waiting ? ` (${waiting} waiting)` : ""}`], ["new", "Start a new one"]]} />
          <div key={tab} className="k-page space-y-5">
            {tab === "new" ? (
              <Panel pad={24}>
                <PanelHead title="Write to the caretaker" note="Everything here is kept, so you both have a record of what was said." />
                <div className="space-y-4">
                  <div>
                    <span style={t(12.5, 500, T.ink2)} className="block mb-2">What is it about?</span>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {Object.entries(TOPICS).map(([k, v]) => {
                        const on = f.topic === k, I = v.icon;
                        return (
                          <button key={k} onClick={() => setF((s) => ({ ...s, topic: k }))} aria-pressed={on} title={v.label}
                            className="k-btn flex flex-col items-center gap-1 py-2.5" style={{ borderRadius: 14, background: on ? T.night : T.sunk }}>
                            <I size={16} color={on ? T.light : T.ink2} />
                            <span style={t(10.5, 600, on ? "#fff" : T.ink2)} className="text-center leading-tight">{v.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <Field label="Subject" value={f.subject} onChange={(v) => setF((s) => ({ ...s, subject: v }))} placeholder="No water on the third floor since morning" />
                  <Field label="Your message" area value={f.body} onChange={(v) => setF((s) => ({ ...s, body: v }))} placeholder="Say what you need. If it can wait, say when by." />
                  <button onClick={() => setF((s) => ({ ...s, urgent: !s.urgent }))} aria-pressed={f.urgent}
                    className="k-btn w-full text-left flex items-start gap-3 p-3" style={{ borderRadius: 14, background: f.urgent ? T.murramSoft : T.sunk }}>
                    <span className="shrink-0 flex items-center justify-center" style={{ width: 20, height: 20, borderRadius: 6, marginTop: 1, background: f.urgent ? T.murram : T.paper, boxShadow: f.urgent ? "none" : `inset 0 0 0 1.5px ${T.line}` }}>
                      {f.urgent && <Check size={13} color="#fff" />}
                    </span>
                    <span>
                      <span style={t(13, 600, T.ink)} className="block">This can&apos;t wait</span>
                      <span style={t(12, 400, T.dim)}>Texts the caretaker straight away. Please keep it for things like no water, a burst pipe or a security worry.</span>
                    </span>
                  </button>
                  <Btn full icon={Send} disabled={f.subject.trim().length < 2 || !f.body.trim() || sending} onClick={start}>
                    {sending ? "Sending…" : "Send to the caretaker"}
                  </Btn>
                </div>
              </Panel>
            ) : threads.length === 0 ? (
              <Panel pad={24}>
                <p style={t(14, 500, T.ink)}>No conversations yet.</p>
                <p style={t(13, 400, T.dim)} className="mt-1">Anything you write to the caretaker is kept here, with their replies.</p>
                <div className="mt-4"><Btn icon={Plus} onClick={() => setTab("new")}>Start a conversation</Btn></div>
              </Panel>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto k-noscroll pb-1">
                  {threads.map((th) => {
                    const on = sel && sel.id === th.id;
                    return (
                      <button key={th.id} onClick={() => setOpenId(th.id)} aria-pressed={on}
                        className="k-btn shrink-0 text-left px-4 py-2.5" style={{ borderRadius: 14, background: on ? T.night : T.paper, maxWidth: 260 }}>
                        <span style={t(12.5, 600, on ? "#fff" : T.ink)} className="block truncate">{th.subject}</span>
                        <span style={t(11.5, 400, on ? T.nightDim : T.dim)}>{THREAD_WORD[th.status]} · {th.age}</span>
                      </button>
                    );
                  })}
                </div>
                {sel && <Conversation thread={sel} onSend={send} sending={sending} onClose={() => close(sel.id)} />}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------- caretaker, staff */
export const CaretakerMessages = () => {
  const { live, fail, toast } = useApp();
  const [threads, setThreads] = useState(live ? (live.caretaker?.threads ?? []) : DEMO_STAFF_THREADS);
  const [filter, setFilter] = useState("waiting");
  const [openId, setOpenId] = useState(null);
  const [sending, setSending] = useState(false);
  const shown = threads.filter((x) => filter === "all" || (filter === "waiting" ? x.status === "open" : x.status !== "open"));
  const sel = shown.find((x) => x.id === openId) ?? shown[0];
  const waiting = threads.filter((x) => x.status === "open");

  const send = async (bodyText) => {
    setSending(true);
    if (live) {
      try { await api.postMessage(sel.id, bodyText); } catch (e) { setSending(false); fail(e); return; }
    }
    setSending(false);
    setThreads((s) => s.map((x) => (x.id === sel.id
      ? { ...x, status: "answered", when: "Just now", messages: [...x.messages, { id: "m" + Date.now(), body: bodyText, role: "caretaker", who: "You", when: "Just now" }] }
      : x)));
    toast("Reply sent");
  };

  return (
    <div className="space-y-5">
      <OpsHead
        title={waiting.length ? `${plural(waiting.length, "resident", "residents")} waiting on you.` : "Every resident has had a reply."}
        sub="Conversations from the homes on your estate. Everything you write is kept, so both sides have a record." />
      <Ticker items={[
        ["Waiting on you", String(waiting.length), waiting.length ? "reply today" : "all clear", waiting.length ? "bad" : "ok"],
        ["Urgent", String(waiting.filter((x) => x.urgent).length), "marked can't wait", waiting.some((x) => x.urgent) ? "bad" : "ok"],
        ["Answered", String(threads.filter((x) => x.status === "answered").length)],
        ["All conversations", String(threads.length)],
      ]} />
      <Seg soft label="Filter" value={filter} onChange={(v) => { setFilter(v); setOpenId(null); }}
        options={[["waiting", `Waiting (${waiting.length})`], ["done", "Answered"], ["all", "All"]]} />
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
          <div key={filter} className="k-stag">
            {shown.length === 0 && <p className="px-5 py-5 k-fadein" style={t(13.5, 400, T.dim)}>Nothing here.</p>}
            {shown.map((th) => {
              const on = sel && sel.id === th.id;
              const I = (TOPICS[th.topic] ?? TOPICS.general).icon;
              return (
                <button key={th.id} onClick={() => setOpenId(th.id)} aria-pressed={on}
                  className="k-btn k-rowh w-full text-left flex items-start gap-3 px-4 py-3"
                  style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                  <Lead icon={I} tone={th.urgent ? "bad" : THREAD_TONE[th.status]} />
                  <span className="flex-1 min-w-0">
                    <span style={t(13.5, 600, T.ink)} className="block truncate">{th.subject}</span>
                    <span style={t(12, 400, T.dim)} className="block truncate">{th.resident}{th.home ? ` · ${th.home}` : ""}</span>
                  </span>
                  <span style={t(11.5, 500, T.faint)} className="shrink-0 mt-0.5 whitespace-nowrap">{th.age}</span>
                </button>
              );
            })}
          </div>
        </Panel>
        <div className="lg:col-span-7 lg:sticky" style={{ top: 20 }}>
          {sel ? <Conversation key={sel.id} thread={sel} onSend={send} sending={sending} staff /> : (
            <Panel pad={24}><p style={t(14, 600, T.ink)}>Nothing waiting.</p><p style={t(13, 400, T.dim)} className="mt-1">New messages from residents show up here.</p></Panel>
          )}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------- caretaker, today */
export const CaretakerToday = () => {
  const { live, go } = useApp();
  const c = live?.caretaker;
  const incidents = c ? c.incidents : null;
  const threads = c ? c.threads : DEMO_STAFF_THREADS;
  const repairs = c ? c.repairs : DEMO_CARE_REPAIRS;
  const gate = c ? c.gate : DEMO_CARE_GATE;
  const post = c?.posts?.[0];
  const openIncidents = (incidents ?? []).filter((i) => i.status !== "resolved" && i.status !== "dismissed");
  const demoOpen = 3;
  const openCount = incidents ? openIncidents.length : demoOpen;
  const urgent = incidents ? openIncidents.filter((i) => i.severity === "high").length : 1;
  const waiting = threads.filter((x) => x.status === "open");
  const openRepairs = repairs.filter((r) => r.st < 3);
  const atGate = gate.filter((g) => g.status === "waiting");
  const estate = post?.estate ?? "Kilimani Heights";

  return (
    <div className="space-y-6">
      <Scene>
        <div className="grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3">
            <p style={t(13.5, 500, T.nightDim)}>{estate}{c ? ` · ${plural(c.homes, "home", "homes")}` : " · 24 homes"}</p>
            <h1 style={display(32, "#fff")} className="mt-2">
              {openCount || waiting.length
                ? `${plural(openCount, "report", "reports")} open and ${plural(waiting.length, "resident", "residents")} waiting on you.`
                : "Nothing open on your estate this morning."}
            </h1>
            <div className="flex flex-wrap gap-2 mt-6">
              <Btn kind="light" icon={Megaphone} onClick={() => go("reports")}>Open reports</Btn>
              <Btn kind="onDark" icon={MessageSquare} onClick={() => go("messages")}>Answer residents</Btn>
            </div>
          </div>
          <div className="lg:col-span-2 flex justify-center lg:justify-end">
            <span className="flex items-center justify-center" style={{ width: 132, height: 132, borderRadius: 999, background: "rgba(255,255,255,.07)" }}>
              <HardHat size={54} color={T.light} />
            </span>
          </div>
        </div>
        <Strip items={[
          [Megaphone, "Reports", openCount ? `${openCount} open${urgent ? `, ${urgent} urgent` : ""}` : "All clear"],
          [Wrench, "Repairs", openRepairs.length ? `${openRepairs.length} in progress` : "None open"],
          [UserPlus, "Gate", atGate.length ? `${atGate.length} waiting` : "Nobody waiting"],
        ]} />
      </Scene>

      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3">
          <Needs title="Your morning" items={[
            ...waiting.slice(0, 2).map((th) => ({
              id: "th" + th.id, icon: MessageSquare, tone: th.urgent ? "bad" : "info",
              title: `${th.resident} is waiting on a reply`,
              detail: `${th.subject}${th.home ? ` · ${th.home}` : ""}. Asked ${th.age} ago.`,
              actions: [{ label: "Open the conversation", keep: true, fn: () => go("messages") }],
            })),
            ...(incidents ? openIncidents : [
              { id: "d1", title: "Stairwell light out on the third floor", kindLabel: "Security", severity: "high", home: "Block B", age: "1 day" },
              { id: "d2", title: "Loud music from B-07 after midnight", kindLabel: "Noise", severity: "medium", home: "Block B", age: "3 days" },
            ]).slice(0, 2).map((i) => ({
              id: "in" + i.id, icon: Megaphone, tone: i.severity === "high" ? "bad" : "due",
              title: i.title, detail: `${i.kindLabel}${i.home ? ` · ${i.home}` : ""}. Open ${i.age}.`,
              actions: [{ label: "Open the report", keep: true, fn: () => go("reports") }],
            })),
            ...atGate.map((g) => ({
              id: "g" + g.id, icon: UserPlus, tone: "info", title: `A ${g.name.toLowerCase()} is at the gate`,
              detail: `${g.kind} for ${g.home}. Arrived ${g.time}.`,
              actions: [{ label: "Tell the resident", done: "The resident has been told" }],
            })),
          ]} />
        </div>
        <div className="lg:col-span-2 space-y-6">
          <Panel>
            <PanelHead title="Repairs on the estate" note={openRepairs.length ? `${openRepairs.length} still open` : "Nothing open"} />
            {repairs.slice(0, 4).map((r, i, arr) => (
              <Item key={r.id} lead={<Lead icon={Wrench} tone={r.st === 3 ? "ok" : r.who === "Unassigned" ? "bad" : "due"} />}
                title={r.t} detail={`${r.where} · ${r.who}`} last={i === arr.length - 1}
                right={<StageDots at={r.st} steps={["Reported", "Assigned", "In progress", "Done"]} />} />
            ))}
          </Panel>
          <Panel><PanelHead title="At the gate today" /><Timeline items={gate.map((g) => [g.time, `${g.name}, ${g.kind}, for ${g.home}`, g.status === "waiting" ? "due" : "ok"])} /></Panel>
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------- caretaker, repairs */
export const CaretakerRepairs = () => {
  const { live, fail, toast } = useApp();
  const STEPS = ["Reported", "Assigned", "In progress", "Done"];
  const ACT = ["Assign a fundi", "Start work", "Mark done"];
  const [items, setItems] = useState(live ? (live.caretaker?.repairs ?? []) : DEMO_CARE_REPAIRS);
  const [f, setF] = useState("open");
  const [flash, setFlash] = useState(null);
  const shown = items.filter((r) => f === "all" || (f === "open" ? r.st < 3 : r.st === 3));
  const open = items.filter((r) => r.st < 3);

  const advance = async (r) => {
    if (live) { try { await api.advanceRepair(r.id); } catch (e) { fail(e); return; } }
    setItems((s) => s.map((x) => (x.id === r.id ? { ...x, st: x.st + 1, who: x.who === "Unassigned" ? "Hamisi Fundi" : x.who } : x)));
    setFlash(r.id); toast(`WO-${r.ref ?? r.id} moved to ${STEPS[r.st + 1].toLowerCase()}`);
    setTimeout(() => setFlash(null), 1300);
  };

  return (
    <div className="space-y-5">
      <OpsHead title={open.length ? `${plural(open.length, "repair", "repairs")} open on your estate.` : "No repairs open."}
        sub="Repairs residents and owners have reported where you are posted. Move one along as the work happens." />
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 flex-wrap">
          <h2 style={t(14.5, 600, T.ink)}>Repairs</h2>
          <Seg soft label="Repair status" value={f} onChange={setF} options={[["open", "Open"], ["done", "Done"], ["all", "All"]]} />
        </div>
        <div key={f} className="k-stag">
          {shown.length === 0 && <p className="px-5 pb-5 k-fadein" style={t(13.5, 400, T.dim)}>No repairs here.</p>}
          {shown.map((r) => (
            <div key={r.id} className={cx("grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh", flash === r.id && "k-flash")} style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="col-span-7 sm:col-span-4 min-w-0">
                <span style={t(13.5, 600, T.ink)} className="block truncate">{r.t}</span>
                <span style={t(12, 400, T.dim)} className="block truncate">WO-{r.ref ?? r.id} · {r.where}</span>
              </span>
              <span className="hidden sm:block sm:col-span-2" style={t(12.5, 500, r.who === "Unassigned" ? T.murram : T.ink2)}>{r.who}</span>
              <span className="col-span-5 sm:col-span-3 flex items-center gap-2">
                <StageDots at={r.st} steps={STEPS} /><span style={t(12.5, 500, T.ink2)} className="whitespace-nowrap">{STEPS[r.st]}</span>
              </span>
              <span className="hidden sm:block sm:col-span-1" style={t(12, 400, T.faint)}>{r.age}</span>
              <span className="col-span-12 sm:col-span-2 flex sm:justify-end">
                {r.st < 3 ? <Btn sm kind="line" onClick={() => advance(r)}>{ACT[r.st]}</Btn> : <Chip tone="ok"><Check size={12} /> Fixed</Chip>}
              </span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel pad={24}>
        <PanelHead title="What you can do here" />
        <Insight last>You can assign a fundi and mark work as it happens. Money, leases and penalties stay with the estate office, so nothing you do here changes what a resident is charged.</Insight>
      </Panel>
    </div>
  );
};
