import { SignupLanding } from "@/components/auth/SignupLanding";

export default function ParentSignupPage({ searchParams }: PageProps<"/signup/parent">) {
  return (
    <SignupLanding
      role="parent"
      title="A parent account for your child's lessons."
      intro="Use the email your child gave when they signed up, so we can link your accounts."
      points={[
        "Read your child's chats with their teachers.",
        "Approve before they contact a teacher outside the app; the teacher's contact comes to you.",
        "Complete token payments with your child, on their account.",
      ]}
      searchParams={searchParams}
    />
  );
}
