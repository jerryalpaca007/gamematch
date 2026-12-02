import { useEffect, useMemo, useState } from "react";
import { fetchGamesFromSupabase, type SteamGame } from "./db";
import { useSaved } from "./saved";
import {
  averageMoods,
  engineMoods,
  makeMatcher,
  type EngineMoods,
  type MoodInput,
} from "./moodEngine";

// Fewer saved games than this say too little about what you like
export const SAVES_NEEDED = 3;

export interface Taste {
  status: "loading" | "too-few" | "ready" | "error";
  moods: EngineMoods | null; // average over your saved games
  count: number; // saved games it is based on
  // 0 to 100: how much closer to your taste this game is than the games you
  // have not saved (see makeMatcher in moodEngine.ts)
  match: ((game: MoodInput) => number) | null;
}

// Your taste, worked out from your saved games. The game being looked at is
// left out, so a saved game is not compared with itself.
export function useTaste(skipId: number): Taste {
  const { ids, loading } = useSaved();
  const others = useMemo(
    () => ids.filter((id) => id !== skipId),
    [ids, skipId],
  );
  const enough = others.length >= SAVES_NEEDED;

  // The games are downloaded once and shared (see lib/db.ts)
  const [library, setLibrary] = useState<SteamGame[] | "error" | null>(null);
  useEffect(() => {
    if (!enough) return;
    let cancelled = false;
    fetchGamesFromSupabase()
      .then((games) => {
        if (!cancelled) setLibrary(games.length ? games : "error");
      })
      .catch(() => {
        if (!cancelled) setLibrary("error");
      });
    return () => {
      cancelled = true;
    };
  }, [enough]);

  const worked = useMemo(() => {
    if (!enough || !Array.isArray(library)) return null;
    const wanted = new Set(others);
    const saved = library.filter((g) => wanted.has(g.steam_app_id));
    // every saved game, including the one being looked at, is left out of the
    // games a match is compared with
    const savedAll = new Set(ids);
    return {
      count: saved.length,
      moods: averageMoods(saved.map(engineMoods)),
      match: makeMatcher(
        library,
        saved,
        library.filter((g) => !savedAll.has(g.steam_app_id)),
      ),
    };
  }, [enough, library, others, ids]);

  const none = { moods: null, match: null, count: others.length };
  if (loading) return { status: "loading", ...none };
  if (!enough) return { status: "too-few", ...none };
  if (library === "error") return { status: "error", ...none };
  if (!worked || worked.count < SAVES_NEEDED) {
    return worked
      ? { status: "too-few", ...none }
      : { status: "loading", ...none };
  }
  return { status: "ready", ...worked };
}
