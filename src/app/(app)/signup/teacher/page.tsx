import { SignupLanding } from "@/components/auth/SignupLanding";

export default function TeacherSignupPage({ searchParams }: PageProps<"/signup/teacher">) {
  return (
    <SignupLanding
      role="instructor"
      title="Let students hear how you teach."
      intro="Your playing is your portfolio. Students who like it come to you."
      points={[
        "Share performances with notes on how you shape them.",
        "Critique recordings in a studio built for it.",
        "Work on your own schedule, from anywhere.",
        "Students who fit can keep learning with you.",
      ]}
      searchParams={searchParams}
    />
  );
}
