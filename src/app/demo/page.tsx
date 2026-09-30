import { cookies } from "next/headers";
import type { Metadata } from "next";
import DemoAuth from "./DemoAuth";
import { isDemo } from "@/lib/env";
import { DEMO_COOKIE, DEMO_PEOPLE, demoPerson } from "@/lib/demo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sign in to the MKeja demonstration",
  description: "Open MKeja as a tenant, a homeowner, the estate operator, a caretaker or a shopper. Each person has their own page.",
};

export default async function DemoPage() {
  const current = isDemo ? demoPerson((await cookies()).get(DEMO_COOKIE)?.value)?.key ?? null : null;
  return (
    <DemoAuth
      people={DEMO_PEOPLE}
      sampleMode={isDemo}
      current={current}
      // Set NEXT_PUBLIC_DEMO_PASSWORD to let the buttons sign in with one tap.
      // Left unset, the page fills in the email and asks for the password, which
      // is what you want on anything reachable from the internet.
      password={process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? ""}
    />
  );
}
