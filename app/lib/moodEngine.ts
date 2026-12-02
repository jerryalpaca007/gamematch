// The mood calculator for the whole site. These are the rules from
// mood_engine.py, rewritten in TypeScript: if you change the rules there,
// change them here too.

// Your game types, with the names Steam uses for each. Only the types that a
// rule below gives points to are listed.
const TYPES: Record<string, string[]> = {
  action: ["action"],
  adventure: ["adventure"],
  sports: ["sports"],
  simulation: ["simulation"],
  platformer: ["platformer", "2d platformer", "3d platformer"],
  rpg: ["rpg"],
  shooter: ["shooter"],
  action_adventure: ["action-adventure"],
  fighting: ["fighting"],
  "rhythm & music": ["rhythm", "music"],
  puzzle: ["puzzle"],
  sandbox: ["sandbox"],
  party: ["party", "party game"],
  "card & board": ["card game", "board game"],
  "interactive story & visual novel": [
    "visual novel",
    "interactive fiction",
    "choose your own adventure",
  ],
};

const EXCITING_TYPES = [
  "action",
  "adventure",
  "sports",
  "simulation",
  "platformer",
  "rpg",
  "shooter",
  "action_adventure",
  "fighting",
];
const COMPETITIVE_TYPES = ["fighting", "shooter", "action"];
const CASUAL_TYPES = [
  "rhythm & music",
  "sandbox",
  "party",
  "card & board",
  "interactive story & visual novel",
  "puzzle",
];

// calm, rush and morning have no rules yet, so they are left out. Add them here
// once mood_engine.py can score them.
export const ENGINE_MOODS = [
  { key: "fun", label: "Fun" },
  { key: "competitive", label: "Competitive" },
  { key: "exciting", label: "Exciting" },
  { key: "freetime", label: "Free time" },
  { key: "casual", label: "Casual" },
  { key: "casual_and_friends", label: "Casual with friends" },
] as const;

export type EngineMoods = Record<(typeof ENGINE_MOODS)[number]["key"], number>;

// The parts of a game the calculator reads
export interface MoodInput {
  genres: string[] | null;
  tags: string[] | null;
  categories: string[] | null;
}

const lower = (list: string[] | null) =>
  (list ?? []).map((word) => word.toLowerCase());

const noMoods = (): EngineMoods => ({
  fun: 0,
  competitive: 0,
  exciting: 0,
  freetime: 0,
  casual: 0,
  casual_and_friends: 0,
});

export function engineMoods(game: MoodInput): EngineMoods {
  const categories = lower(game.categories);
  const labels = new Set([
    ...lower(game.genres),
    ...lower(game.tags),
    ...categories,
  ]);
  const types = Object.keys(TYPES).filter((type) =>
    TYPES[type].some((name) => labels.has(name)),
  );
  const withFriends =
    categories.includes("multi-player") ||
    categories.includes("co-op") ||
    types.includes("party");

  const moods = noMoods();
  for (const type of types) {
    if (EXCITING_TYPES.includes(type)) {
      moods.fun += 1;
      moods.exciting += 1;
      if (COMPETITIVE_TYPES.includes(type)) moods.competitive += 1;
    }
    if (CASUAL_TYPES.includes(type)) {
      moods.fun += 1;
      moods.exciting += 1;
      moods.freetime += 1;
      moods.casual += 1;
      if (withFriends) moods.casual_and_friends += 1;
    }
  }
  return moods;
}

// All of a game's points added together, for sorting
export function moodPoints(moods: EngineMoods): number {
  return ENGINE_MOODS.reduce((sum, { key }) => sum + moods[key], 0);
}

// Your taste: the average of each mood over a list of games
export function averageMoods(list: EngineMoods[]): EngineMoods {
  const average = noMoods();
  for (const { key } of ENGINE_MOODS) {
    average[key] =
      list.reduce((sum, moods) => sum + moods[key], 0) / (list.length || 1);
  }
  return average;
}

// ---------- Matching a game to your taste ----------
// The idea comes from the Spotify mood-playlist article: describe every item as
// a list of numbers (a vector), scale the numbers so none of them shouts over
// the rest, and judge things by distance. K-Means uses the centre of a group;
// here your taste is the centre (the average) of the games you saved, and a
// game's match is how close it sits to that centre.
//
// What each game is made of:
//  - its genres, tags and "how it is played" categories, each weighted by how
//    rare it is in the whole library (a tag every game has says nothing; a rare
//    one like "Roguelike" says a lot). This is what separates two games the
//    mood rules score the same.
//  - the six mood scores above, so the rules still count.
// The result is shown as a rank: "closer to your taste than 83% of the other
// games", which stays meaningful however many tags a game has.

type Vector = Map<string, number>;

// How loud the mood scores are against the tags
const MOOD_WEIGHT = 3;
// A mood score of this many points counts as "full"
const MOOD_FULL = 4;
// Categories that say how a game is played; the rest ("Steam Cloud" and so on)
// say nothing about taste
const PLAY_STYLE = /player|co-op|pvp|mmo/;

function labelsOf(game: MoodInput): Set<string> {
  const labels = new Set([...lower(game.genres), ...lower(game.tags)]);
  for (const category of lower(game.categories)) {
    if (PLAY_STYLE.test(category)) labels.add(category);
  }
  return labels;
}

// How rare each label is in a list of games (higher = rarer). Made once per
// list, since every comparison needs it.
export type Rarity = Map<string, number>;
const rarityCache = new WeakMap<object, Rarity>();

export function rarityOf(games: MoodInput[]): Rarity {
  const cached = rarityCache.get(games);
  if (cached) return cached;
  const count = new Map<string, number>();
  for (const game of games) {
    for (const label of labelsOf(game)) {
      count.set(label, (count.get(label) ?? 0) + 1);
    }
  }
  const rarity: Rarity = new Map();
  for (const [label, n] of count) {
    rarity.set(label, Math.log((games.length + 1) / (n + 1)) + 1);
  }
  rarityCache.set(games, rarity);
  return rarity;
}

// A game as numbers, scaled to length 1 so a game with 40 tags does not outweigh
// one with 10
export function gameVector(game: MoodInput, rarity: Rarity): Vector {
  const vector: Vector = new Map();
  for (const label of labelsOf(game)) {
    // a label not in the list is new: treat it as the rarest
    vector.set(label, rarity.get(label) ?? Math.log(rarity.size + 1) + 1);
  }
  const moods = engineMoods(game);
  for (const { key } of ENGINE_MOODS) {
    const value = Math.min(moods[key], MOOD_FULL) / MOOD_FULL;
    if (value > 0) vector.set(`mood:${key}`, value * MOOD_WEIGHT);
  }
  return unit(vector);
}

function unit(vector: Vector): Vector {
  let sum = 0;
  for (const value of vector.values()) sum += value * value;
  const length = Math.sqrt(sum) || 1;
  return new Map([...vector].map(([key, value]) => [key, value / length]));
}

// The centre of a group of games: your taste
export function tasteVector(vectors: Vector[]): Vector {
  const centre: Vector = new Map();
  for (const vector of vectors) {
    for (const [key, value] of vector) {
      centre.set(key, (centre.get(key) ?? 0) + value / vectors.length);
    }
  }
  return unit(centre);
}

// How close two vectors point the same way: 0 (nothing in common) to 1 (alike)
export function similarity(a: Vector, b: Vector): number {
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [key, value] of small) dot += value * (big.get(key) ?? 0);
  return dot;
}

// Works out the match of any game against one taste. "others" are the games to
// compare with (the ones you have not saved).
export function makeMatcher(
  library: MoodInput[],
  savedGames: MoodInput[],
  others: MoodInput[],
): (game: MoodInput) => number {
  const rarity = rarityOf(library);
  const taste = tasteVector(savedGames.map((g) => gameVector(g, rarity)));
  const scores = others
    .map((g) => similarity(gameVector(g, rarity), taste))
    .sort((a, b) => a - b);
  return (game) => {
    const mine = similarity(gameVector(game, rarity), taste);
    // how many of the other games this one is at least as close as
    let low = 0;
    let high = scores.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (scores[mid] <= mine) low = mid + 1;
      else high = mid;
    }
    return scores.length ? Math.round((low / scores.length) * 100) : 0;
  };
}
