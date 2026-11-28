// The fields of a game that the admin dashboard may change, and the checks the
// server makes on them. Anything not listed here is ignored.

export interface GameEdit {
  title: string;
  released: string | null;
  metacritic: number | null;
  short_description: string | null;
  header_url: string | null;
  genres: string[];
  categories: string[];
  tags: string[];
  min_ram_gb: number | null;
  min_graphics: string | null;
  integrated_ok: boolean | null;
}

type Check = (value: unknown) => boolean;

const textOrNull =
  (max: number): Check =>
  (v) =>
    v === null || (typeof v === "string" && v.length <= max);
const numberOrNull =
  (min: number, max: number): Check =>
  (v) =>
    v === null || (typeof v === "number" && v >= min && v <= max);
const wordList: Check = (v) =>
  Array.isArray(v) &&
  v.length <= 60 &&
  v.every((w) => typeof w === "string" && w.length > 0 && w.length <= 80);

const CHECKS: Record<keyof GameEdit, Check> = {
  title: (v) => typeof v === "string" && v.trim() !== "" && v.length <= 200,
  released: textOrNull(40),
  metacritic: (v) =>
    v === null || (Number.isInteger(v) && numberOrNull(0, 100)(v)),
  short_description: textOrNull(2000),
  // only web addresses, never "javascript:" and the like
  header_url: (v) =>
    v === null ||
    (typeof v === "string" && v.length <= 500 && v.startsWith("https://")),
  genres: wordList,
  categories: wordList,
  tags: wordList,
  min_ram_gb: numberOrNull(0, 256),
  min_graphics: textOrNull(300),
  integrated_ok: (v) => v === null || typeof v === "boolean",
};

// The allowed changes, or the name of the first field that is wrong
export function readEdit(
  body: unknown,
): { changes: Partial<GameEdit> } | { wrong: string } {
  if (typeof body !== "object" || body === null) return { wrong: "request" };
  const changes: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(body)) {
    if (!Object.hasOwn(CHECKS, field)) return { wrong: field };
    if (!CHECKS[field as keyof GameEdit](value)) return { wrong: field };
    changes[field] = value;
  }
  if (Object.keys(changes).length === 0) return { wrong: "request" };
  return { changes: changes as Partial<GameEdit> };
}
