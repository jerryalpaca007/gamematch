import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import type { Game } from "@/app/lib/types";
import { useUser } from "@/app/lib/auth";
import {
  engineMoods,
  ENGINE_MOODS,
  type EngineMoods,
} from "@/app/lib/moodEngine";
import { SAVES_NEEDED, useTaste } from "@/app/lib/useTaste";
import { MOODS, cardTier, moodTotal, USE_MOOD_TIERS } from "./moods";
import { uiFont, displayFont } from "./fonts";

// This file has the two mood panels of the full game view:
//   MoodCard   the trading card with the guessed mood scores
//   MatchCard  "does this game fit your taste?"

// ---------- MoodCard ----------
// Same silver frame and ink colour as the swipe card (see CardFace.tsx)
const INK = "#14122b";

// A small trading card listing all five mood scores of a game, in the style of
// the card on the swipe page. Sized with plain CSS, so it fits any column.
export function MoodCard({ game }: { game: Game }) {
  const total = moodTotal(game.mood);
  const tier = cardTier(game.mood);

  return (
    <div
      className="mx-auto max-w-[22rem] rounded-2xl p-3"
      style={{
        background: tier.frame,
        boxShadow: `0 0 0 2px ${INK}, 0 0 18px rgba(214,47,184,0.35)`,
      }}
    >
      <div
        className="overflow-hidden rounded-lg border-2"
        style={{ borderColor: INK, backgroundColor: game.bg }}
      >
        <div
          className="flex flex-col gap-3 p-4"
          style={{
            background: `linear-gradient(${tier.tint}, ${tier.tint}), rgba(20,18,43,0.7)`,
          }}
        >
          {/* Title bar: name on the left, total on the right */}
          <div
            className="flex items-center justify-between gap-2 rounded-md border-2 px-3 py-2"
            style={{ background: tier.bar, borderColor: INK }}
          >
            <span
              className={`${displayFont.className} text-lg font-bold text-[#14122b]`}
            >
              {USE_MOOD_TIERS ? `${tier.name.toUpperCase()} CARD` : "MOOD CARD"}
            </span>
            <span
              className={`${uiFont.className} flex h-8 min-w-8 items-center justify-center rounded-full border-2 bg-[#4fe3f0] px-1.5 text-[10px] font-bold text-[#14122b]`}
              style={{ borderColor: INK }}
              aria-label={`${total} out of 25`}
            >
              {total}
            </span>
          </div>

          {/* One "attack" row per mood */}
          {MOODS.map((m) => (
            <div
              key={m.key}
              className="flex items-center gap-3 rounded-md border-2 px-3 py-2.5"
              style={{ background: tier.panel, borderColor: INK }}
            >
              <span className="flex shrink-0 gap-1" aria-hidden>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span
                    key={n}
                    className="h-4 w-4 rounded-full border"
                    style={{
                      borderColor: INK,
                      background:
                        n <= game.mood[m.key]
                          ? "#3a2bd1"
                          : "rgba(20,18,43,0.14)",
                    }}
                  />
                ))}
              </span>
              <span
                className={`${uiFont.className} min-w-0 flex-1 truncate text-base text-[#14122b]`}
              >
                {m.label}
              </span>
              <span
                className={`${uiFont.className} text-sm font-bold text-[#14122b]`}
              >
                {game.mood[m.key]}
              </span>
            </div>
          ))}

          <p
            className={`${uiFont.className} text-center text-sm text-white/70`}
          >
            {USE_MOOD_TIERS
              ? "Total 20+ Diamond · 17+ Gold · 13+ Silver · 10+ Bronze"
              : "Guessed from genres and score"}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------- MatchCard ----------
// The match is a rank: 80 means closer to your taste than 80% of the other games
const GREAT = 80;
const PARTLY = 55;

// Each bar is made of this many pixel blocks
const BLOCKS = 20;
// How long the values take to load in, in seconds
const LOAD_TIME = 1.6;

function verdict(percent: number) {
  if (percent >= GREAT) return { text: "Matches your taste", color: "#4fe3f0" };
  if (percent >= PARTLY) return { text: "Partly your taste", color: "#ffd75e" };
  return { text: "Not your usual taste", color: "#ff7bd5" };
}

// Goes from 0 to 1 once "start" is true: how much of the values has loaded.
// People who ask their computer for less motion get the finished result at once.
function useLoadIn(start: boolean) {
  const still = useReducedMotion();
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!start || still) return;
    const controls = animate(0, 1, {
      duration: LOAD_TIME,
      ease: "easeOut",
      onUpdate: setProgress,
    });
    return () => controls.stop();
  }, [start, still]);
  return still ? 1 : progress;
}

// A row of pixel blocks, lit from the left. "filled" goes from 0 to 1.
function PixelBar({ filled, color }: { filled: number; color: string }) {
  const lit = Math.round(filled * BLOCKS);
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: BLOCKS }, (_, i) => (
        <span
          key={i}
          className="h-2 flex-1"
          style={{
            backgroundColor: i < lit ? color : "rgba(236,233,255,0.08)",
            // the newest block glows while the bar is still filling
            boxShadow: i === lit - 1 ? `0 0 6px ${color}` : undefined,
          }}
        />
      ))}
    </span>
  );
}

// The result: the verdict, the percentage and a pair of bars for each mood
function Meter({
  moods,
  taste,
  percent,
  count,
}: {
  moods: EngineMoods;
  taste: EngineMoods;
  percent: number;
  count: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.4 });
  const progress = useLoadIn(seen);
  const done = progress >= 1;
  const result = verdict(percent);
  // the longest bar stands for the highest number shown
  const most = Math.max(
    1,
    ...ENGINE_MOODS.flatMap(({ key }) => [moods[key], taste[key]]),
  );

  return (
    <div ref={box} className="retro-inset bg-[#14122b] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p
          className={`${uiFont.className} text-xl`}
          style={{ color: done ? result.color : "#a9a3e3" }}
        >
          {done ? result.text : "Calculating..."}
        </p>
        <p className={`${uiFont.className} text-lg text-white`} aria-hidden>
          {Math.round(percent * progress)}% match
        </p>
        {/* screen readers get the final number, not the counting */}
        <span className="sr-only">{percent}% match</span>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {ENGINE_MOODS.map(({ key, label }) => (
          <div key={key} className="flex items-center gap-3">
            <span
              className={`${uiFont.className} w-24 shrink-0 text-sm text-[#ece9ff] sm:w-40`}
            >
              {label}
            </span>
            {/* top bar: this game; bottom bar: your average */}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5" aria-hidden>
              <PixelBar
                filled={(moods[key] / most) * progress}
                color="#4fe3f0"
              />
              <PixelBar
                filled={(taste[key] / most) * progress}
                color="#d62fb8"
              />
            </span>
            <span
              className={`${uiFont.className} w-16 shrink-0 text-right text-sm text-[#a9a3e3] sm:w-20`}
            >
              {moods[key]} / {taste[key].toFixed(1)}
              <span className="sr-only"> (this game / your average)</span>
            </span>
          </div>
        ))}
      </div>

      <p className={`${uiFont.className} mt-3 text-sm text-[#a9a3e3]`}>
        <span className="text-[#4fe3f0]">■ This game</span>{" "}
        <span className="text-[#d62fb8]">■ Your average</span> • based on{" "}
        {count} saved games
      </p>
    </div>
  );
}

// Tells you whether this game is like the games you saved
export function MatchCard({ game }: { game: Game }) {
  const { user, loading: authLoading } = useUser();
  const taste = useTaste(game.steam_app_id);
  const text = `${uiFont.className} text-base text-[#a9a3e3]`;

  let message: string | null = null;
  if (authLoading) message = "Checking your taste...";
  else if (!user) message = "Sign in and save some games to see your match.";
  else if (taste.status === "loading") message = "Checking your taste...";
  else if (taste.status === "error")
    message = "Couldn't read your saved games. Try again later.";
  else if (taste.status === "too-few")
    message = `Save at least ${SAVES_NEEDED} other games to see your match (you have ${taste.count}).`;

  if (message || !taste.moods || !taste.match) {
    return (
      <div className="retro-inset bg-[#14122b] p-3">
        <p className={text}>{message}</p>
      </div>
    );
  }

  return (
    <Meter
      moods={engineMoods(game)}
      taste={taste.moods}
      percent={taste.match(game)}
      count={taste.count}
    />
  );
}

// A small badge with the match percentage, for the short game view. The full
// panel above explains the number; this only shows it.
export function MatchBadge({ game }: { game: Game }) {
  const { user, loading: authLoading } = useUser();
  const taste = useTaste(game.steam_app_id);
  const badge = `${uiFont.className} retro-raised bg-[#a9a3e3] px-2 py-1 text-sm text-[#14122b]`;

  if (authLoading || (user && taste.status === "loading")) return null;
  if (!user) return <span className={badge}>SIGN IN FOR YOUR MATCH</span>;
  if (taste.status === "too-few") {
    return (
      <span className={badge}>SAVE {SAVES_NEEDED} GAMES FOR YOUR MATCH</span>
    );
  }
  if (!taste.match) return null;

  const percent = taste.match(game);
  const result = verdict(percent);
  return (
    <span className={`${badge} flex items-center gap-2`} title={result.text}>
      MATCH
      <span
        className="border-2 border-[#14122b] px-1.5 py-0.5"
        style={{ backgroundColor: result.color }}
      >
        {percent}%
      </span>
    </span>
  );
}
