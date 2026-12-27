/**
 * A curated list of interesting, learnable words for Word of the Day.
 * Rotates deterministically by date so every user sees the same word each day.
 */
const CURATED_WORDS = [
  "ephemeral",
  "lucent",
  "petrichor",
  "mellifluous",
  "serendipity",
  "luminous",
  "ineffable",
  "eloquence",
  "sanguine",
  "ethereal",
  "resplendent",
  "verisimilitude",
  "pernicious",
  "laconic",
  "ebullient",
  "clandestine",
  "magnanimous",
  "insouciant",
  "pulchritude",
  "susurrus",
  "halcyon",
  "sylvan",
  "redolent",
  "sagacious",
  "paradigm",
  "quintessence",
  "sonorous",
  "languid",
  "incandescent",
  "felicity",
  "obfuscate",
  "perspicacious",
  "diaphanous",
  "evanescent",
  "harbinger",
  "ubiquitous",
  "juxtapose",
  "cacophony",
  "surreptitious",
  "bucolic",
  "aplomb",
  "cadence",
  "effulgent",
  "nascent",
  "reverie",
  "taciturn",
  "dulcet",
  "verdant",
  "zenith",
  "audacious",
  "phosphorescence",
  "numinous",
  "gossamer",
  "labyrinthine",
  "palimpsest",
  "chrysalis",
  "aurora",
  "solitude",
  "resonance",
  "wanderlust",
  "catharsis",
  "perennial",
  "epiphany",
  "sublime",
  "enigma",
  "cascade",
  "vestige",
  "transcend",
  "iridescent",
  "penumbra",
  "equanimity",
  "confluence",
  "luminescence",
  "rhapsody",
  "silhouette",
  "panorama",
  "tessellate",
  "archipelago",
  "crescendo",
  "ephemera",
  "kaleidoscope",
  "phenomenon",
  "renaissance",
  "symbiosis",
  "catalyst",
  "eloquent",
  "pristine",
  "quixotic",
  "cerulean",
  "demure",
  "elysian",
  "idyllic",
  "opulent",
  "scintilla",
] as const;

/** Days since epoch for the local calendar date, so the word changes at local midnight. */
function localDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Small seeded PRNG (mulberry32) so discovery words are stable for the day. */
function seededRandom(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a deterministic "word of the day" based on the local date.
 * Same word for everyone on the same calendar day.
 */
export function getWordOfTheDay(date = new Date()): string {
  return CURATED_WORDS[localDayNumber(date) % CURATED_WORDS.length]!;
}

/**
 * Returns a small batch of discovery words (excludes today's WOTD),
 * stable for the day.
 */
export function getDiscoveryWords(count = 4, offset = 0, date = new Date()): string[] {
  const today = getWordOfTheDay(date);
  const random = seededRandom(localDayNumber(date));
  const pool: string[] = CURATED_WORDS.filter((w) => w !== today);

  // Walk one daily shuffle so each suggestion appears once before the deck repeats.
  for (let i = 0; i < pool.length; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const start = offset % pool.length;
  return pool.slice(start).concat(pool.slice(0, start)).slice(0, count);
}
