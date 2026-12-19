import Link from "next/link";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

const paths = [
  {
    title: "Watch teachers play",
    text: "The library has teachers' own performances of the pieces you're learning, with notes on how they shape each passage.",
    href: "/library",
    cta: "Open the library",
  },
  {
    title: "Try teachers for free",
    text: "Send one recording and one request to two or three teachers. Compare their critiques side by side, then choose.",
    href: "/critiques/new",
    cta: "Start a free trial",
  },
  {
    title: "Keep learning with one teacher",
    text: "The learner plan gives you regular critiques pinned to exact passages, for a fraction of the cost of weekly lessons.",
    href: "/teachers",
    cta: "Meet the teachers",
  },
];

export default function Home() {
  return (
    <div className="space-y-8">
      {!hasSupabaseEnv && <SetupNotice />}
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">VirtuosoConnect</h1>
        <p className="max-w-2xl text-zinc-600">
          Good teachers exist, but most students can&apos;t reach them: too expensive, too far away, or not in your
          network. VirtuosoConnect brings experienced performers&apos; feedback on your playing to you, privately,
          without stepping away from your own teacher.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {paths.map((p) => (
          <Link key={p.href} href={p.href} className="space-y-2 rounded-lg border border-zinc-200 bg-white p-5 hover:border-zinc-400">
            <h2 className="font-semibold">{p.title}</h2>
            <p className="text-sm text-zinc-600">{p.text}</p>
            <p className="text-sm font-medium underline">{p.cta}</p>
          </Link>
        ))}
      </div>
      <p className="text-sm text-zinc-500">
        Anonymous by default: teachers see a student code, never your name, unless you choose to share it.{" "}
        <Link href="/login" className="underline">
          Sign in or sign up
        </Link>
      </p>
    </div>
  );
}
