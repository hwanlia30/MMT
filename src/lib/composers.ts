// Composer names for the composer box, and the fuzzy matching behind its
// suggestions and "Did you mean …?" (so "Tchaikovski" or "chaikovsky" still
// find Pyotr Ilyich Tchaikovsky).
//
// Students and teachers can type any composer: this list only helps them
// spell it. Composers in the database are added to it at load time.

export type ComposerName = { name: string; nameKo?: string | null };

// Composers students commonly play, beyond those in the database.
export const COMMON_COMPOSERS: ComposerName[] = [
  { name: "Isaac Albéniz", nameKo: "알베니스" },
  { name: "Johann Sebastian Bach", nameKo: "바흐" },
  { name: "Béla Bartók", nameKo: "바르톡" },
  { name: "Ludwig van Beethoven", nameKo: "베토벤" },
  { name: "Charles de Bériot", nameKo: "베리오" },
  { name: "Ernest Bloch", nameKo: "블로흐" },
  { name: "Luigi Boccherini", nameKo: "보케리니" },
  { name: "Johannes Brahms", nameKo: "브람스" },
  { name: "Max Bruch", nameKo: "브루흐" },
  { name: "Frédéric Chopin", nameKo: "쇼팽" },
  { name: "Arcangelo Corelli", nameKo: "코렐리" },
  { name: "Claude Debussy", nameKo: "드뷔시" },
  { name: "Antonín Dvořák", nameKo: "드보르자크" },
  { name: "Edward Elgar", nameKo: "엘가" },
  { name: "Gabriel Fauré", nameKo: "포레" },
  { name: "César Franck", nameKo: "프랑크" },
  { name: "Edvard Grieg", nameKo: "그리그" },
  { name: "George Frideric Handel", nameKo: "헨델" },
  { name: "Joseph Haydn", nameKo: "하이든" },
  { name: "Paul Hindemith", nameKo: "힌데미트" },
  { name: "Johann Nepomuk Hummel", nameKo: "훔멜" },
  { name: "Aram Khachaturian", nameKo: "하차투리안" },
  { name: "Rodolphe Kreutzer", nameKo: "크로이처" },
  { name: "Fritz Kreisler", nameKo: "크라이슬러" },
  { name: "Édouard Lalo", nameKo: "랄로" },
  { name: "Franz Liszt", nameKo: "리스트" },
  { name: "Felix Mendelssohn", nameKo: "멘델스존" },
  { name: "Wolfgang Amadeus Mozart", nameKo: "모차르트" },
  { name: "Niccolò Paganini", nameKo: "파가니니" },
  { name: "Sergei Prokofiev", nameKo: "프로코피예프" },
  { name: "Sergei Rachmaninoff", nameKo: "라흐마니노프" },
  { name: "Maurice Ravel", nameKo: "라벨" },
  { name: "Pablo de Sarasate", nameKo: "사라사테" },
  { name: "Camille Saint-Saëns", nameKo: "생상스" },
  { name: "Franz Schubert", nameKo: "슈베르트" },
  { name: "Robert Schumann", nameKo: "슈만" },
  { name: "Dmitri Shostakovich", nameKo: "쇼스타코비치" },
  { name: "Jean Sibelius", nameKo: "시벨리우스" },
  { name: "Carl Stamitz", nameKo: "슈타미츠" },
  { name: "Richard Strauss", nameKo: "슈트라우스" },
  { name: "Georg Philipp Telemann", nameKo: "텔레만" },
  { name: "Pyotr Ilyich Tchaikovsky", nameKo: "차이콥스키" },
  { name: "Henri Vieuxtemps", nameKo: "비외탕" },
  { name: "Antonio Vivaldi", nameKo: "비발디" },
  { name: "William Walton", nameKo: "월턴" },
  { name: "Henryk Wieniawski", nameKo: "비에니아프스키" },
  { name: "Eugène Ysaÿe", nameKo: "이자이" },
];

// Database composers first, then the common list, without duplicates.
export function mergeComposers(fromDb: ComposerName[]): ComposerName[] {
  const seen = new Set<string>();
  const out: ComposerName[] = [];
  for (const c of [...fromDb, ...COMMON_COMPOSERS]) {
    const key = normalize(c.name);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(c);
    }
  }
  return out.sort((a, b) => lastName(a.name).localeCompare(lastName(b.name)));
}

// Lower case, accents removed ("Dvořák" -> "dvorak"), punctuation as spaces.
export function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC") // puts Korean syllables back together
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function lastName(name: string) {
  const words = name.split(" ");
  return words[words.length - 1];
}

// Edit distance: how many letters to add, remove or change to turn a into b.
function distance(a: string, b: string) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

// How close a typed text is to a composer: 0 is exact, lower is better,
// Infinity is no match. Compares with the full name, each part of it
// (so "bruch" finds Max Bruch) and the Korean name.
function score(typed: string, c: ComposerName) {
  const q = normalize(typed);
  if (!q) return Infinity;
  const full = normalize(c.name);
  const candidates = [full, ...full.split(" ").filter((w) => w.length > 2)];
  if (c.nameKo) candidates.push(normalize(c.nameKo));

  let best = Infinity;
  for (const cand of candidates) {
    if (cand === q) return 0;
    if (cand.startsWith(q)) best = Math.min(best, 0.5);
    else if (cand.includes(q)) best = Math.min(best, 1);
    else {
      // Allow about one typo per four letters typed, against the whole word
      // or its start (the student may not have finished typing).
      const d = Math.min(
        distance(q, cand),
        distance(q, cand.slice(0, q.length)),
        distance(q, cand.slice(0, q.length + 1)),
      );
      // Very short text (two Korean syllables, say) must match exactly.
      const allowed = q.length < 4 ? 0 : Math.max(1, Math.floor(q.length / 4));
      if (d <= allowed) best = Math.min(best, 1 + d);
    }
  }
  return best;
}

function ranked(typed: string, composers: ComposerName[]) {
  return composers
    .map((c) => ({ c, s: score(typed, c) }))
    .filter((x) => x.s < Infinity)
    .sort((a, b) => a.s - b.s || a.c.name.localeCompare(b.c.name));
}

// Up to `limit` composers matching what was typed, closest first.
export function suggestComposers(typed: string, composers: ComposerName[], limit = 6) {
  return ranked(typed, composers)
    .slice(0, limit)
    .map((x) => x.c);
}

// The composer a misspelling most likely means ("Tchaikovski" -> Tchaikovsky).
// Null when the text is already a known name or part of one, or when
// nothing is close enough.
export function didYouMean(typed: string, composers: ComposerName[]): ComposerName | null {
  if (normalize(typed).length < 3) return null;
  const [best] = ranked(typed, composers);
  // Scores up to 1 mean exact, start-of or part-of a name: spelled right.
  return best && best.s > 1 ? best.c : null;
}

// The piece as one line, stored in piece_text: "Composer: Title · Movement".
export function formatPieceText(composer: string, title: string, movement: string) {
  const c = composer.trim();
  const t = title.trim();
  const m = movement.trim();
  return `${c ? `${c}: ` : ""}${t}${m ? ` · ${m}` : ""}`;
}

// Does a piece label mention this composer (allowing small typos)?
export function mentionsComposer(label: string, typed: string) {
  const q = normalize(typed);
  if (!q) return true;
  const text = normalize(label);
  if (text.includes(q)) return true;
  const allowed = Math.max(1, Math.floor(q.length / 4));
  return text.split(" ").some((w) => w.length > 2 && distance(q, w) <= allowed);
}
