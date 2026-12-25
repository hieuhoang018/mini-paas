import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInCard } from "@/components/auth/sign-in-card";
import { getMe } from "@/lib/api/platform";
import { signInErrorMessage } from "@/lib/format/sign-in";

export const metadata: Metadata = { title: "Sign in" };

interface SignInPageProps {
  searchParams: Promise<{ error?: string; signed_out?: string }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  // Already signed in (or the API runs in dev mode, where everyone is the local admin).
  const signedIn = await getMe().then(
    () => true,
    () => false,
  );
  if (signedIn) redirect("/");

  const { error, signed_out } = await searchParams;
  return <SignInCard error={signInErrorMessage(error)} signedOut={signed_out === "1"} />;
}
