import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/auth/AuthForms";

const choices = [
  {
    href: "/signup/student",
    title: "I'm a student",
    text: "Watch musicians play, then get a critique of your own recording.",
  },
  {
    href: "/signup/teacher",
    title: "I'm a teacher",
    text: "Show how you play and teach. Critique students who choose you.",
  },  {
    href: "/signup/parent",
    title: "I'm a parent or guardian",
    text: "Link to your child's account if they are under 18.",
  },
];

export default async function SignupPage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-2xl space-y-8 py-6">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("Create a free account")}</h1>
        <p className="text-zinc-600">{t("Which describes you?")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {choices.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="group flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
          >
            <span className="text-lg font-bold">{t(c.title)}</span>
            <span className="flex-1 text-sm text-zinc-600">{t(c.text)}</span>
            <span className="text-sm font-semibold group-hover:underline">{t("Continue →")}</span>
          </Link>
        ))}
      </div>
      <p className="text-center text-sm text-zinc-600">
        {t("Already have an account?")}{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline">
          {t("Sign in")}
        </Link>
      </p>
    </div>
  );
}
