import { Suspense } from "react";
import { LoginForm } from "@/components/org/LoginForm";
import { OrgTopBar } from "@/components/org/OrgTopBar";

export default function OrgLoginPage({ searchParams }: PageProps<"/org/login">) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-8 pt-[max(2rem,var(--top))] text-white">
      <OrgTopBar right="For festivals" />
      <div className="mx-auto my-auto w-full max-w-[400px] py-14">
        <Suspense fallback={<LoginForm error={null} />}>
          <LoginWithError searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

/** `?error=link` comes back from /auth/callback when a link is expired or used. */
async function LoginWithError({ searchParams }: { searchParams: PageProps<"/org/login">["searchParams"] }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  return <LoginForm error={error} />;
}
