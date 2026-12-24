import { SignupLanding } from "@/components/auth/SignupLanding";

export default function StudentSignupPage({ searchParams }: PageProps<"/signup/student">) {
  return (
    <SignupLanding
      role="student"
      title="Learn from musicians you choose."
      intro="Hear teachers play before you pick one. Then send them your recording."
      points={[
        "Browse every musician's portfolio for free.",
        "Get feedback pinned to the exact passage.",
        "Stay anonymous. Teachers see a code, not your name.",
        "Keep the teacher who fits. Try another if not.",
      ]}
      searchParams={searchParams}
    />
  );
}
