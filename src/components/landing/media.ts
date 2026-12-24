import { existsSync } from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// YOUR PHOTOS AND VIDEO GO HERE (in the public/ folder, exact file names):
//
//   public/hero.mp4                  hero background video (silent, loops; ~10-20 s, 1920x1080, under 10 MB)
//   public/hero-poster.jpg           optional: still shown while the video loads
//   public/critique-demo.jpg         optional: a still of a student playing, for the critique demo player
//   public/musicians/musician-1.jpg  musician photos for the preview cards (portrait, about 800x1000)
//   public/musicians/musician-2.jpg
//   public/musicians/musician-3.jpg
//   public/musicians/musician-4.jpg
//
// Any file that is missing is replaced by a dark gradient, so the page works
// before the real media is added.
// ---------------------------------------------------------------------------

export const MEDIA = {
  heroVideo: "/hero.mp4",
  heroPoster: "/hero-poster.jpg",
  critiqueStill: "/critique-demo.jpg",
  musicianPhoto: (n: number) => `/musicians/musician-${n}.jpg`,
};

export function hasPublicFile(url: string) {
  return existsSync(path.join(process.cwd(), "public", url));
}
