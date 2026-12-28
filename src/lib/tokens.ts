import { WON_PER_TOKEN } from "./pricing";

// Token packs students can buy. Change packs and prices here only: the
// server checks every payment against this list.
export type TokenPack = { id: string; won: number; tokens: number; bonus: number };

export const TOKEN_PACKS: TokenPack[] = [
  { id: "pack-100", won: 10_000, tokens: 10_000 / WON_PER_TOKEN, bonus: 0 },
  { id: "pack-300", won: 30_000, tokens: 30_000 / WON_PER_TOKEN, bonus: 0 },
  { id: "pack-520", won: 50_000, tokens: 50_000 / WON_PER_TOKEN, bonus: 20 },
];

export const packById = (id: string) => TOKEN_PACKS.find((p) => p.id === id) ?? null;
export const packTokens = (p: TokenPack) => p.tokens + p.bonus;

/** Toss test keys start with "test_"; then no real money moves. */
export const isTossTestKey = (key: string | undefined) => !!key && key.startsWith("test_");

/** The database says "...Please ask the VirtuosoConnect team for more
 *  tokens." from the pilot; now students can buy them. */
export function tokenError(message: string) {
  return /for more tokens/i.test(message) ? "You don't have enough tokens for this critique. Buy tokens, then try again." : message;
}
