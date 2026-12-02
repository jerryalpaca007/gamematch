"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchGamesFromSupabase,
  forgetGames,
  isHidden,
  type SteamGame,
} from "@/app/lib/db";
import { account } from "@/app/lib/supabase";
import { engineMoods, moodPoints, ENGINE_MOODS } from "@/app/lib/moodEngine";
import type { GameEdit } from "@/app/lib/game-edit";
import RetroWindow from "../RetroWindow";
import RetroButton from "../RetroButton";
import { uiFont } from "../fonts";

// The header that tells the server who is asking
export async function adminHeaders(): Promise<Record<string, string>> {
  const { data } = await account.auth.getSession();
  return { authorization: `Bearer ${data.session?.access_token ?? ""}` };
}

// ---------- The form for one game ----------
// Everything is typed as text in the form, and converted back when saving
function toForm(game: SteamGame) {
  return {
    title: game.title,
    released: game.released ?? "",
    metacritic: game.metacritic?.toString() ?? "",
    short_description: game.short_description ?? "",
    header_url: game.header_url ?? "",
    genres: (game.genres ?? []).join(", "),
    categories: (game.categories ?? []).join(", "),
    tags: (game.tags ?? []).join(", "),
    min_ram_gb: game.min_ram_gb?.toString() ?? "",
    min_graphics: game.min_graphics ?? "",
    integrated_ok: game.integrated_ok == null ? "" : String(game.integrated_ok),
  };
}
type Form = ReturnType<typeof toForm>;

const words = (text: string) =>
  text
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
const number = (text: string) => (text.trim() === "" ? null : Number(text));
const optional = (text: string) => text.trim() || null;

function fromForm(form: Form): GameEdit {
  return {
    title: form.title.trim(),
    released: optional(form.released),
    metacritic: number(form.metacritic),
    short_description: optional(form.short_description),
    header_url: optional(form.header_url),
    genres: words(form.genres),
    categories: words(form.categories),
    tags: words(form.tags),
    min_ram_gb: number(form.min_ram_gb),
    min_graphics: optional(form.min_graphics),
    integrated_ok:
      form.integrated_ok === "" ? null : form.integrated_ok === "true",
  };
}

const FIELDS: { key: keyof Form; label: string; lines?: number }[] = [
  { key: "title", label: "Title" },
  { key: "released", label: "Released (e.g. 14 Aug, 2025)" },
  { key: "metacritic", label: "Metacritic (0-100)" },
  { key: "header_url", label: "Cover image address" },
  { key: "short_description", label: "Short description", lines: 3 },
  { key: "genres", label: "Genres (commas between)", lines: 2 },
  { key: "categories", label: "Categories (commas between)", lines: 3 },
  { key: "tags", label: "Tags (commas between)", lines: 3 },
  { key: "min_ram_gb", label: "Minimum RAM in GB" },
  { key: "min_graphics", label: "Minimum graphics" },
];

function EditGame({
  game,
  onClose,
  onSaved,
}: {
  game: SteamGame;
  onClose: () => void;
  onSaved: (id: number, changes: Partial<GameEdit>) => void;
}) {
  const [start] = useState(() => toForm(game));
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // the scores this game would get with what is typed right now
  const moods = engineMoods(fromForm(form));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // send only what was changed, so nothing else can be altered by accident
    const all = fromForm(form);
    const changes: Partial<GameEdit> = Object.fromEntries(
      (Object.keys(form) as (keyof Form)[])
        .filter((key) => form[key] !== start[key])
        .map((key) => [key, all[key]]),
    );
    if (Object.keys(changes).length === 0) return onClose();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/game/${game.steam_app_id}`, {
        method: "PATCH",
        headers: {
          ...(await adminHeaders()),
          "content-type": "application/json",
        },
        body: JSON.stringify(changes),
      });
      if (res.ok) {
        forgetGames(); // other pages download the games again
        return onSaved(game.steam_app_id, changes);
      }
      setError((await res.json()).error ?? "Couldn't save.");
    } catch {
      setError("Couldn't reach the server.");
    }
    setBusy(false);
  };

  const input =
    "retro-inset w-full bg-black px-2 py-1 text-base text-[#4fe3f0]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${game.title}`}
        className="w-full max-w-2xl"
      >
        <RetroWindow
          title={`Edit - ${game.title} (#${game.steam_app_id})`}
          onClose={onClose}
          bodyClassName="max-h-[85vh] overflow-y-auto p-3"
        >
          <form
            onSubmit={save}
            className={`${uiFont.className} flex flex-col gap-2 text-sm text-[#ece9ff]`}
          >
            <p className="text-[#a9a3e3]">
              Mood scores:{" "}
              {ENGINE_MOODS.map((m) => `${m.label} ${moods[m.key]}`).join(
                " • ",
              )}
            </p>

            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-0.5">
                {f.label}
                {f.lines ? (
                  <textarea
                    rows={f.lines}
                    value={form[f.key]}
                    onChange={(e) =>
                      setForm({ ...form, [f.key]: e.target.value })
                    }
                    className={input}
                  />
                ) : (
                  <input
                    value={form[f.key]}
                    onChange={(e) =>
                      setForm({ ...form, [f.key]: e.target.value })
                    }
                    className={input}
                  />
                )}
              </label>
            ))}

            <label className="flex flex-col gap-0.5">
              Runs on integrated graphics
              <select
                value={form.integrated_ok}
                onChange={(e) =>
                  setForm({ ...form, integrated_ok: e.target.value })
                }
                className={input}
              >
                <option value="">Not known</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>

            <p className="text-[#a9a3e3]">
              Saving changes the live database straight away. The long
              description and screenshots come from Steam and can&apos;t be
              edited here.
            </p>
            {error && (
              <p role="alert" className="text-[#ff7bd5]">
                {error}
              </p>
            )}
            <div className="flex gap-3">
              <RetroButton variant="indigo" type="submit">
                {busy ? "Saving..." : "Save"}
              </RetroButton>
              <RetroButton variant="white" onClick={onClose}>
                Cancel
              </RetroButton>
            </div>
          </form>
        </RetroWindow>
      </div>
    </div>
  );
}

// ---------- The table ----------
const PAGE = 50;

// Letters outside the Latin alphabet: a genre or feature saved in another language
const OTHER_LANGUAGE = /[Ѐ-ӿ぀-ヿ一-鿿가-힯]/;

// Quick ways to find games that need attention
const CHECKS: {
  key: string;
  label: string;
  test: (g: SteamGame) => boolean;
}[] = [
  { key: "all", label: "All games", test: () => true },
  {
    key: "nomood",
    label: "No mood points",
    test: (g) => moodPoints(engineMoods(g)) === 0,
  },
  { key: "notags", label: "No tags", test: (g) => !g.tags?.length },
  {
    key: "language",
    label: "Other language",
    test: (g) =>
      [...(g.genres ?? []), ...(g.categories ?? [])].some((w) =>
        OTHER_LANGUAGE.test(w),
      ),
  },
  {
    key: "noscore",
    label: "No Metacritic",
    test: (g) => g.metacritic == null,
  },
  { key: "noram", label: "No specs", test: (g) => g.min_ram_gb == null },
  { key: "hidden", label: "Hidden (NSFW)", test: isHidden },
];

type Column = "title" | "total" | (typeof ENGINE_MOODS)[number]["key"];

export default function GameTable() {
  const [games, setGames] = useState<SteamGame[] | null>(null);
  const [query, setQuery] = useState("");
  const [check, setCheck] = useState("all");
  const [sort, setSort] = useState<Column>("title");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<SteamGame | null>(null);

  useEffect(() => {
    let cancelled = false;
    // true: include the games the website hides, so they can be checked too
    fetchGamesFromSupabase(true, true).then((rows) => {
      if (!cancelled) setGames(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(
    () =>
      (games ?? []).map((game) => {
        const moods = engineMoods(game);
        return { game, moods, total: moodPoints(moods) };
      }),
    [games],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        CHECKS.map((c) => [c.key, (games ?? []).filter(c.test).length]),
      ),
    [games],
  );

  const shown = useMemo(() => {
    const test = CHECKS.find((c) => c.key === check)!.test;
    const wanted = query.trim().toLowerCase();
    return rows
      .filter(
        ({ game }) =>
          test(game) &&
          (game.title.toLowerCase().includes(wanted) ||
            String(game.steam_app_id) === wanted),
      )
      .sort((a, b) =>
        sort === "title"
          ? a.game.title.localeCompare(b.game.title)
          : sort === "total"
            ? b.total - a.total
            : b.moods[sort] - a.moods[sort],
      );
  }, [rows, query, check, sort]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  const text = `${uiFont.className} text-sm text-[#ece9ff]`;

  if (!games) return <p className={text}>Loading games...</p>;
  if (!games.length)
    return <p className={text}>Couldn&apos;t load any games.</p>;

  const saved = (id: number, changes: Partial<GameEdit>) => {
    setGames((list) =>
      list!.map((g) =>
        g.steam_app_id === id ? ({ ...g, ...changes } as SteamGame) : g,
      ),
    );
    setEditing(null);
  };

  const heading = (column: Column, label: string) => (
    <th
      key={column}
      aria-sort={sort === column ? "other" : undefined}
      className="px-2 py-1"
    >
      <button
        type="button"
        onClick={() => {
          setSort(column);
          setPage(0);
        }}
        className={`cursor-pointer whitespace-nowrap hover:underline ${sort === column ? "text-[#4fe3f0]" : ""}`}
      >
        {label}
        {sort === column ? " ▼" : ""}
      </button>
    </th>
  );

  return (
    <div className={text}>
      <div className="flex flex-wrap gap-2">
        {CHECKS.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={check === c.key}
            onClick={() => {
              setCheck(c.key);
              setPage(0);
            }}
            className={`retro-btn ${check === c.key ? "retro-btn-indigo" : "retro-btn-white"} !px-2 !py-0.5 text-xs`}
          >
            {c.label} ({counts[c.key]})
          </button>
        ))}
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(0);
        }}
        placeholder="Search by title or Steam id..."
        aria-label="Search by title or Steam id"
        className="retro-inset mt-3 w-full max-w-md bg-black px-2 py-2 text-base text-[#4fe3f0] placeholder:text-[#6f69b8]"
      />

      <div className="retro-inset mt-3 overflow-x-auto bg-[#14122b]">
        <table className="w-full text-left">
          <thead className="border-b-2 border-[#d62fb8]">
            <tr>
              {heading("title", "Title")}
              {ENGINE_MOODS.map((m) => heading(m.key, m.label))}
              {heading("total", "Total")}
              <th className="px-2 py-1">Tags</th>
              <th className="px-2 py-1">Edit</th>
            </tr>
          </thead>
          <tbody>
            {shown
              .slice(at * PAGE, (at + 1) * PAGE)
              .map(({ game, moods, total }) => (
                <tr
                  key={game.steam_app_id}
                  className="border-b border-[#3a3772] hover:bg-[#2a2766]"
                >
                  <td className="min-w-48 px-2 py-1">
                    {game.title}
                    <span className="block text-xs text-[#a9a3e3]">
                      {(game.genres ?? []).join(", ")}
                    </span>
                  </td>
                  {ENGINE_MOODS.map((m) => (
                    <td key={m.key} className="px-2 py-1">
                      {moods[m.key]}
                    </td>
                  ))}
                  <td className="px-2 py-1 text-[#4fe3f0]">{total}</td>
                  <td className="px-2 py-1">{game.tags?.length ?? 0}</td>
                  <td className="px-2 py-1">
                    <RetroButton
                      variant="white"
                      onClick={() => setEditing(game)}
                      ariaLabel={`Edit ${game.title}`}
                      className="!px-2 !py-0.5 !text-xs"
                    >
                      Edit
                    </RetroButton>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <RetroButton
          variant="white"
          onClick={() => setPage(Math.max(0, at - 1))}
        >
          ◄ Prev
        </RetroButton>
        <span>
          {shown.length.toLocaleString()} games, page {at + 1} of {pages}
        </span>
        <RetroButton
          variant="white"
          onClick={() => setPage(Math.min(pages - 1, at + 1))}
        >
          Next ►
        </RetroButton>
      </div>

      {editing && (
        <EditGame
          game={editing}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
    </div>
  );
}
