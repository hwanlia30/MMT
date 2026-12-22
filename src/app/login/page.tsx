import { Landing } from "@/components/Landing";

// The same front page as "/" when signed out: logo, name, sign in and sign up.
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return <Landing searchParams={searchParams} />;
}
