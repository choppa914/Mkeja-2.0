const TZ = "Africa/Nairobi";
const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD
const long = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const month = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, month: "long", year: "numeric" });

export const fmtKes = (n: number) => "KES " + Math.round(n).toLocaleString("en-KE");
export const clock = (d: Date) => time.format(d).replace(":00", "").toUpperCase();

export function dayLabel(d: Date, now = new Date()): string {
  const k = dayKey(d);
  if (k === dayKey(now)) return "Today";
  if (k === dayKey(new Date(now.getTime() + 864e5))) return "Tomorrow";
  if (k === dayKey(new Date(now.getTime() - 864e5))) return "Yesterday";
  return long.format(d);
}

export const passWhen = (from: Date, to: Date) =>
  dayKey(from) === dayKey(to) ? `${dayLabel(from)}, ${clock(from)} to ${clock(to)}` : `${dayLabel(from)} ${clock(from)} to ${dayLabel(to)} ${clock(to)}`;

export const stamp = (d: Date) => `${dayLabel(d)}, ${clock(d)}`;

export function relTime(d: Date, now = new Date()): string {
  const m = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} ${m === 1 ? "minute" : "minutes"} ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} ${h === 1 ? "hour" : "hours"} ago` : `${Math.round(h / 24)} days ago`;
}

export const monthYear = (iso: string) => month.format(new Date(iso));
export const daysSince = (iso: string, now = new Date()) => Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 864e5));
export function monthsLeft(endIso: string, now = new Date()) {
  const e = new Date(endIso);
  return Math.max(0, (e.getFullYear() - now.getFullYear()) * 12 + e.getMonth() - now.getMonth());
}
export const firstOfMonth = (now = new Date()) => `${dayKey(now).slice(0, 7)}-01`;
export const todayIso = (now = new Date()) => dayKey(now);
