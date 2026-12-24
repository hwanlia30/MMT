import { SiteHeader } from "@/components/SiteHeader";

// Every page except the signed-out landing page: the app header and a centred column.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
