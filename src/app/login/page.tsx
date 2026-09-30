import { Suspense } from "react";
import LoginForm from "./LoginForm";
import { isDemo } from "@/lib/env";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm demo={isDemo} />
    </Suspense>
  );
}
