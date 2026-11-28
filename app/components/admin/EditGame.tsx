"use client";

import { useEffect, useState } from "react";
import type { SteamGame } from "@/app/lib/db";
import { engineMoods, ENGINE_MOODS } from "@/app/lib/moodEngine";
import type { GameEdit } from "@/app/lib/game-edit";
import RetroWindow from "../RetroWindow";
import RetroButton from "../RetroButton";
import { uiFont } from "../fonts";
import { adminHeaders } from "./AdminView";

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

export default function EditGame({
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
      if (res.ok) return onSaved(game.steam_app_id, changes);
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
