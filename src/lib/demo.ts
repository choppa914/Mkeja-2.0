/**
 * The demonstration sign-ins. One person per role, each with their own page, so
 * a reviewer can see what the app looks like from every side without setting up
 * five accounts.
 *
 * With Supabase connected these are real accounts created by scripts/seed.mjs,
 * and the page signs in with their email and password like anyone else. Without
 * Supabase the app runs on sample data and a cookie remembers which person you
 * chose. Nothing here grants access to anything: in live mode the password still
 * has to be right, and every screen is still filtered by row-level security.
 */

export type DemoRole = "tenant" | "homeowner" | "ihs" | "caretaker" | "buyer";

export type DemoPerson = {
  key: string;
  name: string;
  email: string;
  role: DemoRole;
  roleName: string;
  where: string;
  blurb: string;
  sees: string[];
};

export const DEMO_PEOPLE: DemoPerson[] = [
  {
    key: "faith",
    name: "Faith Adhiambo",
    email: "faith@mkeja.test",
    role: "tenant",
    roleName: "Tenant",
    where: "Kilimani Heights, B-04",
    blurb: "Rents a 2-bed. Has a late-rent penalty on this month's bill and a noise report open against the flat upstairs.",
    sees: ["Rent and the invoice behind it", "Penalties, with the evidence", "Report an incident", "Message the caretaker", "Visitors, repairs, marketplace"],
  },
  {
    key: "grace",
    name: "Grace Njoroge",
    email: "grace@mkeja.test",
    role: "homeowner",
    roleName: "Homeowner",
    where: "Riverside Gardens, C-05, and three rentals",
    blurb: "Lives in one home and lets three more. Sees what her tenants were charged and why, alongside yield and payouts.",
    sees: ["Portfolio and payouts", "Service charge", "Penalties charged on her homes", "Reports from her tenants", "Repairs and utilities"],
  },
  {
    key: "ops",
    name: "Estate Office",
    email: "ops@mkeja.test",
    role: "ihs",
    roleName: "IHS operator",
    where: "Three estates, 54 homes",
    blurb: "Runs collections, leasing, repairs and now sales: booking fees, deposits and the balance on each home sold.",
    sees: ["Collections and arrears", "Sales pipeline and deals", "Penalties and disputes", "Reports from residents", "Leasing and repairs"],
  },
  {
    key: "musa",
    name: "Musa Kariuki",
    email: "musa@mkeja.test",
    role: "caretaker",
    roleName: "Caretaker",
    where: "Kilimani Heights",
    blurb: "On the ground at one estate. Answers residents, handles reports and keeps the gate and repairs moving.",
    sees: ["Reports from residents", "Messages from residents", "Repairs on the estate", "Who is at the gate"],
  },
  {
    key: "john",
    name: "John Mutua",
    email: "john@mkeja.test",
    role: "buyer",
    roleName: "Shopper",
    where: "Nairobi",
    blurb: "No tenancy. Shops the neighbourhood marketplace and tracks deliveries.",
    sees: ["Shop", "Orders", "Account"],
  },
];

export const DEMO_COOKIE = "mkeja_demo_person";

export const demoPerson = (key: string | undefined | null) => DEMO_PEOPLE.find((p) => p.key === key);

/** Every role has its own page. This is the one a person lands on. */
export const HOME_PATH: Record<DemoRole, string> = {
  tenant: "/app/tenant",
  homeowner: "/app/homeowner",
  ihs: "/app/operator",
  caretaker: "/app/caretaker",
  buyer: "/app/shop",
};

/** The reverse: which role a page belongs to. */
export const PAGE_ROLE: Record<string, DemoRole> = {
  tenant: "tenant",
  homeowner: "homeowner",
  operator: "ihs",
  caretaker: "caretaker",
  shop: "buyer",
};

export const pagePath = (role: DemoRole) => HOME_PATH[role];
