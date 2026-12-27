import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LandingPage } from "@/components/landing/LandingPage";
import { SiteHeader } from "@/components/SiteHeader";
import { TeacherDashboard } from "@/components/teacher/TeacherDashboard";
import { SetupNotice } from "@/components/SetupNotice";
import { KEEP_LEARNING_CRITIQUES, PRICE_TIERS, tokensFor } from "@/lib/pricing";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser, type Profile } from "@/lib/supabase/server";

const tokens = (n: number) => `${n.toLocaleString("en-US")} token${n === 1 ? "" : "s"}`;

// The three ways to use VirtuosoConnect. Looking is free; a critique and
// keeping a teacher use tokens. There is no free trial.
const plans = [
  {
    name: "Free",
    price: "Free",
    title: "Look at portfolios",
    text: "Watch musicians play, read how they teach in their sample critiques, and find someone whose playing you love.",
    href: "/teachers",
    cta: "Browse musicians",
  },
  {
    name: "Critique",
    price: `From ${tokens(tokensFor(PRICE_TIERS[0].min))}`,
    title: "Get a critique",
    text: "Send one recording to the musician you choose. Their feedback is pinned to the exact passages, within 5 business days.",
    href: "/critiques/new",
    cta: "Send a recording",
  },
  {
    name: "Keep learning",
    price: `${KEEP_LEARNING_CRITIQUES} critiques' price`,
    title: "Keep learning with one teacher",
    text: "After their critique, tell us if the teacher is right for you. Keep them, or try someone else with a new critique.",
    href: "/critiques",
    cta: "See my critiques",
  },
];

export default function Home({ searchParams }: PageProps<"/">) {
  if (!hasSupabaseEnv) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <SetupNotice />
      </main>
    );
  }
  return (
    <Suspense>
      <HomeFor searchParams={searchParams} />
    </Suspense>
  );
}

// Signed out: the landing page. Signed in: the app header and the home screen.
async function HomeFor({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const [{ profile }, { next }] = await Promise.all([getCurrentUser(), searchParams]);
  if (!profile) return <LandingPage next={typeof next === "string" ? next : undefined} />;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {profile.role === "instructor" ? <TeacherDashboard profile={profile} /> : <HomeScreen profile={profile} />}
      </main>
    </>
  );
}

async function HomeScreen({ profile }: { profile: Profile }) {

  const supabase = await createClient();
  const { data: balance } = profile.role === "student" ? await supabase.rpc("credit_balance") : { data: null };

  return (
    <div className="space-y-10">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <Image src="/logo.svg" alt="" width={64} height={64} unoptimized />
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tight">
            Welcome{profile.display_name ? `, ${profile.display_name}` : ""}
          </h1>
          <p className="text-zinc-600">
            {profile.role === "student"
              ? `You have ${tokens(balance ?? 0)}.`
              : profile.role === "instructor"
                ? "Your critique requests and library uploads are under My critiques and Library."
                : "Manage the pilot from the Admin page."}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <Link
            key={p.name}
            href={p.href}
            className="group flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{p.name}</span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{p.price}</span>
            </div>
            <h2 className="text-lg font-bold">{p.title}</h2>
            <p className="flex-1 text-sm text-zinc-600">{p.text}</p>
            <span className="text-sm font-semibold group-hover:underline">{p.cta} →</span>
          </Link>
        ))}
      </div>

      <p className="text-sm text-zinc-500">
        Anonymous by default: teachers see a student code, never your name, unless you keep learning with them.
      </p>
    </div>
  );
}
