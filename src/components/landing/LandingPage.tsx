import { Audience } from "./Audience";
import { CritiqueDemo } from "./CritiqueDemo";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { MEDIA, hasPublicFile } from "./media";
import { MusiciansPreview } from "./MusiciansPreview";
import { Providers } from "./Providers";
import { Stats } from "./Stats";

// The signed-out front page. Photos and video: see media.ts for the file names.
// `next` is the page a signed-out visitor tried to open; signing in returns there.
export function LandingPage({ next }: { next?: string }) {
  const file = (url: string) => (hasPublicFile(url) ? url : null);
  const signInHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  return (
    <Providers>
      <div className="min-h-screen bg-paper text-ink">
        <Header signInHref={signInHref} />
        <main>
          <Hero video={file(MEDIA.heroVideo)} poster={file(MEDIA.heroPoster)} />
          <HowItWorks />
          <CritiqueDemo still={file(MEDIA.critiqueStill)} />
          <MusiciansPreview photos={[1, 2, 3, 4].map((n) => file(MEDIA.musicianPhoto(n)))} />
          <Audience />
          <Stats />
        </main>
        <Footer />
      </div>
    </Providers>
  );
}
