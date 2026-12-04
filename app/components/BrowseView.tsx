"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { fetchGamesFromSupabase, enrichGameData } from "@/app/lib/db";
import type { Game } from "@/app/lib/types";
import {
  engineMoods,
  moodPoints,
  ENGINE_MOODS,
  type EngineMoods,
} from "@/app/lib/moodEngine";
import GameDetails from "./GameDetails";
import GameFullView from "./GameFullView";
import SignInPrompt, { SaveError } from "./SignInPrompt";
import { useUser } from "@/app/lib/auth";
import { removeGame, saveGame, useSaved } from "@/app/lib/saved";
import RetroWindow from "./RetroWindow";
import RetroButton from "./RetroButton";
import GameTile from "./browse/GameTile";
import {
  Check,
  Chip,
  RamSelect,
  Range,
  SectionTitle,
} from "./browse/FilterControls";
import { uiFont } from "./fonts";

// How many tags show before "Show all tags" is pressed
const TAGS_COLLAPSED = 12;

// The real Steam genres. Some games came back with genres in other languages,
// so only these are offered as filters.
const GENRES = [
  "Action",
  "Adventure",
  "Casual",
  "Indie",
  "Massively Multiplayer",
  "Racing",
  "RPG",
  "Simulation",
  "Sports",
  "Strategy",
  "Free To Play",
  "Early Access",
];

// Player filters, matched against Steam's own category names
const PLAYERS = [
  { key: "single", label: "Single-player", test: /single-player/i },
  { key: "multi", label: "Multiplayer", test: /multi-player|mmo/i },
  { key: "coop", label: "Co-op", test: /co-op/i },
  { key: "pvp", label: "PvP", test: /pvp/i },
] as const;

const PAGE = 24;

// "mood:total" or one mood, such as "mood:competitive"
type MoodSort = "mood:total" | `mood:${keyof EngineMoods}`;
type SortKey = "score" | "year" | "name" | "ram" | MoodSort;

// The number a mood sort orders by, and its name for the tiles
function moodSort(sort: SortKey) {
  if (!sort.startsWith("mood:")) return null;
  const mood = ENGINE_MOODS.find(({ key }) => sort === `mood:${key}`);
  return {
    label: mood?.label ?? "Mood total",
    value: (moods: EngineMoods) => (mood ? moods[mood.key] : moodPoints(moods)),
  };
}

// ---------- the page ----------

export default function BrowseView() {
  const router = useRouter();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<Game | null>(null);
  const { user, loading: authLoading } = useUser();
  const { ids: savedIds, error: saveError } = useSaved();
  const [askSignIn, setAskSignIn] = useState(false);
  const toggleSave = (id: number) => {
    if (!user) {
      if (!authLoading) setAskSignIn(true);
      return;
    }
    const title = games.find((g) => g.steam_app_id === id)?.title;
    void (savedIds.includes(id) ? removeGame(id, title) : saveGame(id, title));
  };
  // the game shown full size inside the Browse window (null = the results)
  const [fullGame, setFullGame] = useState<Game | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  // the tag list shows only the most common tags until this is switched on
  const [allTags, setAllTags] = useState(false);

  const [query, setQuery] = useState("");
  const [genres, setGenres] = useState<Set<string>>(new Set());
  const [tags, setTags] = useState<Set<string>>(new Set());
  const [players, setPlayers] = useState<Set<string>>(new Set());
  const [score, setScore] = useState<[number, number]>([0, 100]);
  const [includeUnscored, setIncludeUnscored] = useState(true);
  const [years, setYears] = useState<[number, number] | null>(null);
  const [ramMin, setRamMin] = useState<number | null>(null);
  const [ramMax, setRamMax] = useState<number | null>(null);
  const [integratedOnly, setIntegratedOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("score");
  const [visible, setVisible] = useState(PAGE);

  useEffect(() => {
    let cancelled = false;
    fetchGamesFromSupabase()
      .then((rows) => {
        if (!cancelled) setGames(rows.map((r) => enrichGameData(r)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Facts about the loaded games, used to build the filter controls
  const facts = useMemo(() => {
    const tagCount = new Map<string, number>();
    let minYear = 3000;
    let maxYear = 0;
    let hasHardware = false;
    for (const g of games) {
      for (const t of g.tags ?? []) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
      minYear = Math.min(minYear, g.year);
      maxYear = Math.max(maxYear, g.year);
      if (g.min_ram_gb != null || g.integrated_ok != null) hasHardware = true;
    }
    const topTags = [...tagCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([t]) => t);
    return {
      topTags,
      minYear: games.length ? minYear : 1990,
      maxYear: games.length ? maxYear : 2026,
      hasHardware,
    };
  }, [games]);

  const yearRange: [number, number] = years ?? [facts.minYear, facts.maxYear];
  const [yearFrom, yearTo] = yearRange;

  // Every game's mood scores, worked out once when the games arrive
  const moods = useMemo(
    () => new Map(games.map((g) => [g.steam_app_id, engineMoods(g)])),
    [games],
  );
  const byMood = moodSort(sort);

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const out = games.filter((g) => {
      const title = g.title.toLowerCase();
      if (!words.every((w) => title.includes(w))) return false;
      for (const want of genres) if (!g.genres.includes(want)) return false;
      for (const want of tags) if (!(g.tags ?? []).includes(want)) return false;
      for (const key of players) {
        const rule = PLAYERS.find((p) => p.key === key);
        if (rule && !(g.categories ?? []).some((c) => rule.test.test(c)))
          return false;
      }
      if (g.metacritic == null) {
        if (!includeUnscored) return false;
      } else if (g.metacritic < score[0] || g.metacritic > score[1])
        return false;
      if (g.year < yearFrom || g.year > yearTo) return false;
      if (ramMin != null || ramMax != null) {
        if (g.min_ram_gb == null) return false;
        if (ramMin != null && g.min_ram_gb < ramMin) return false;
        if (ramMax != null && g.min_ram_gb > ramMax) return false;
      }
      if (integratedOnly && g.integrated_ok !== true) return false;
      return true;
    });
    const dir = (
      a: number | null | undefined,
      b: number | null | undefined,
      asc: boolean,
    ) => {
      if (a == null && b == null) return 0;
      if (a == null) return 1; // unknown values always last
      if (b == null) return -1;
      return asc ? a - b : b - a;
    };
    const mood = moodSort(sort);
    const points = (g: Game) => mood!.value(moods.get(g.steam_app_id)!);
    out.sort((a, b) =>
      mood
        ? // equal mood scores: the better reviewed game goes first
          points(b) - points(a) || dir(a.metacritic, b.metacritic, false)
        : sort === "name"
          ? a.title.localeCompare(b.title)
          : sort === "year"
            ? dir(a.year, b.year, false)
            : sort === "ram"
              ? dir(a.min_ram_gb, b.min_ram_gb, true)
              : dir(a.metacritic, b.metacritic, false),
    );
    return out;
  }, [
    games,
    query,
    genres,
    tags,
    players,
    score,
    includeUnscored,
    yearFrom,
    yearTo,
    ramMin,
    ramMax,
    integratedOnly,
    sort,
    moods,
  ]);

  // Any change to the filters starts the grid from the top again. Done while
  // rendering (React's way to reset state), which avoids an extra effect.
  const filterKey = JSON.stringify([
    query,
    [...genres],
    [...tags],
    [...players],
    score,
    includeUnscored,
    years,
    ramMin,
    ramMax,
    integratedOnly,
    sort,
  ]);
  const [shownFor, setShownFor] = useState(filterKey);
  if (shownFor !== filterKey) {
    setShownFor(filterKey);
    setVisible(PAGE);
  }

  const toggle = (
    set: Set<string>,
    setter: (s: Set<string>) => void,
    key: string,
  ) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setter(next);
  };

  const reset = () => {
    setQuery("");
    setGenres(new Set());
    setTags(new Set());
    setPlayers(new Set());
    setScore([0, 100]);
    setIncludeUnscored(true);
    setYears(null);
    setRamMin(null);
    setRamMax(null);
    setIntegratedOnly(false);
  };

  const sidebar = (
    <div className="retro-inset bg-[#2a2933] p-3">
      <SectionTitle>GENRE</SectionTitle>
      {GENRES.map((g) => (
        <Check
          key={g}
          checked={genres.has(g)}
          onChange={() => toggle(genres, setGenres, g)}
        >
          {g}
        </Check>
      ))}

      <SectionTitle>PLAYERS</SectionTitle>
      {PLAYERS.map((p) => (
        <Check
          key={p.key}
          checked={players.has(p.key)}
          onChange={() => toggle(players, setPlayers, p.key)}
        >
          {p.label}
        </Check>
      ))}

      <SectionTitle>TAGS</SectionTitle>
      <div className="flex flex-wrap gap-1">
        {/* The common tags, plus any picked one that is further down the list */}
        {(allTags
          ? facts.topTags
          : [
              ...facts.topTags.slice(0, TAGS_COLLAPSED),
              ...facts.topTags.slice(TAGS_COLLAPSED).filter((t) => tags.has(t)),
            ]
        ).map((t) => (
          <Chip
            key={t}
            active={tags.has(t)}
            onClick={() => toggle(tags, setTags, t)}
          >
            {t}
          </Chip>
        ))}
      </div>
      {facts.topTags.length > TAGS_COLLAPSED && (
        <button
          type="button"
          onClick={() => setAllTags((v) => !v)}
          aria-expanded={allTags}
          className={`${uiFont.className} mt-2 cursor-pointer text-sm text-[#4fe3f0] hover:underline`}
        >
          {allTags
            ? "▲ Show fewer tags"
            : `▼ Show all ${facts.topTags.length} tags`}
        </button>
      )}

      <SectionTitle>SCORE AND YEAR</SectionTitle>
      <Range
        label="Metacritic"
        min={0}
        max={100}
        step={5}
        value={score}
        onChange={setScore}
      />
      <div className="mt-1">
        <Check
          checked={includeUnscored}
          onChange={() => setIncludeUnscored((v) => !v)}
        >
          Include games with no score
        </Check>
      </div>
      <div className="mt-3">
        <Range
          label="Released"
          min={facts.minYear}
          max={facts.maxYear}
          step={1}
          value={yearRange}
          onChange={setYears}
        />
      </div>

      <SectionTitle>WILL IT RUN?</SectionTitle>
      {facts.hasHardware ? (
        <div className="space-y-2">
          <RamSelect label="RAM at least" value={ramMin} onChange={setRamMin} />
          <RamSelect label="RAM at most" value={ramMax} onChange={setRamMax} />
          <Check
            checked={integratedOnly}
            onChange={() => setIntegratedOnly((v) => !v)}
          >
            Runs on integrated graphics
          </Check>
          <p className={`${uiFont.className} text-xs leading-4 text-[#a9a3e3]`}>
            Based on each game&apos;s minimum requirements on Steam. The
            graphics answer is a best guess.
          </p>
        </div>
      ) : (
        <p className={`${uiFont.className} text-sm leading-4 text-[#a9a3e3]`}>
          System requirements have not been added to the database yet.
        </p>
      )}

      <div className="mt-5">
        <RetroButton variant="magenta" onClick={reset} className="w-full">
          Reset filters
        </RetroButton>
      </div>
    </div>
  );

  return (
    <>
      <RetroWindow
        title={
          fullGame ? `${fullGame.title} - Browse.exe` : "Browse.exe - GameMatch"
        }
        // the ✕ goes back to the swipe page
        onClose={() => router.push("/")}
        className="mx-auto max-w-6xl"
        bodyClassName="p-3 md:p-4"
      >
        {fullGame ? (
          <GameFullView game={fullGame} onBack={() => setFullGame(null)} />
        ) : (
          <>
            {/* Search: a sunken field with a glossy GO button */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setVisible(PAGE);
              }}
              className="mx-auto flex max-w-2xl items-center gap-2"
            >
              <div className="retro-inset flex flex-1 items-center bg-black px-2">
                <span className={`${uiFont.className} text-xs text-[#d62fb8]`}>
                  &gt;
                </span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search games..."
                  aria-label="Search games"
                  className={`${uiFont.className} w-full bg-transparent px-2 py-2 text-lg text-[#4fe3f0] placeholder:text-[#6f69b8] focus:outline-none`}
                />
              </div>
              <RetroButton variant="indigo" className="!px-5 !py-2.5">
                Go
              </RetroButton>
            </form>

            <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start">
              {/* Filters: always on screen on desktop, behind a button on phones */}
              <aside className="md:w-64 md:shrink-0">
                <div className="mb-2 md:hidden">
                  <RetroButton
                    variant="white"
                    onClick={() => setShowFilters((v) => !v)}
                    className="w-full"
                  >
                    {showFilters ? "Hide filters" : "Show filters"}
                  </RetroButton>
                </div>
                <div className={showFilters ? "block" : "hidden md:block"}>
                  {sidebar}
                </div>
              </aside>

              <section className="min-w-0 flex-1">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`${uiFont.className} text-base text-[#ece9ff]`}
                  >
                    {loading
                      ? "Loading games..."
                      : `${results.length.toLocaleString()} games`}
                  </span>
                  <label
                    className={`${uiFont.className} flex items-center gap-2 text-sm text-[#ece9ff]`}
                  >
                    Sort by
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value as SortKey)}
                      className="retro-inset bg-[#14122b] px-2 py-1 text-[#4fe3f0]"
                    >
                      <option value="score">Score</option>
                      <option value="year">Newest</option>
                      <option value="name">Name</option>
                      {facts.hasHardware && (
                        <option value="ram">Lowest RAM</option>
                      )}
                      <optgroup label="Our mood score">
                        <option value="mood:total">Mood total</option>
                        {ENGINE_MOODS.map(({ key, label }) => (
                          <option key={key} value={`mood:${key}`}>
                            {label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {results.slice(0, visible).map((g) => (
                    <GameTile
                      key={g.steam_app_id}
                      game={g}
                      onOpen={() => setViewing(g)}
                      saved={savedIds.includes(g.steam_app_id)}
                      onSave={() => toggleSave(g.steam_app_id)}
                      note={
                        byMood
                          ? `${byMood.label}: ${byMood.value(moods.get(g.steam_app_id)!)}`
                          : undefined
                      }
                    />
                  ))}
                </div>

                {!loading && results.length === 0 && (
                  <p
                    className={`${uiFont.className} mt-6 text-center text-lg text-[#a9a3e3]`}
                  >
                    No games match. Try removing a filter.
                  </p>
                )}

                {visible < results.length && (
                  <div className="mt-5 flex flex-col items-center gap-1">
                    <RetroButton
                      variant="indigo"
                      onClick={() => setVisible((v) => v + PAGE)}
                    >
                      Load more
                    </RetroButton>
                    <span
                      className={`${uiFont.className} text-sm text-[#a9a3e3]`}
                    >
                      Showing {Math.min(visible, results.length)} of{" "}
                      {results.length.toLocaleString()}
                    </span>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </RetroWindow>

      <AnimatePresence>
        {askSignIn && <SignInPrompt onClose={() => setAskSignIn(false)} />}
      </AnimatePresence>
      <SaveError message={saveError} />

      <AnimatePresence>
        {viewing && (
          <GameDetails
            game={viewing}
            onClose={() => setViewing(null)}
            onMaximize={() => {
              setFullGame(viewing);
              setViewing(null);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
