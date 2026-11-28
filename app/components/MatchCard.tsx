import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import type { Game } from "@/app/lib/types";
import { useUser } from "@/app/lib/auth";
import {
  engineMoods,
  matchPercent,
  ENGINE_MOODS,
  type EngineMoods,
} from "@/app/lib/moodEngine";
import { SAVES_NEEDED, useTaste } from "@/app/lib/useTaste";
import { uiFont } from "./fonts";

// From this match percentage upwards
const GREAT = 70;
const PARTLY = 45;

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
  count,
}: {
  moods: EngineMoods;
  taste: EngineMoods;
  count: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.4 });
  const progress = useLoadIn(seen);
  const done = progress >= 1;
  const percent = matchPercent(moods, taste);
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
export default function MatchCard({ game }: { game: Game }) {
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

  if (message || !taste.moods) {
    return (
      <div className="retro-inset bg-[#14122b] p-3">
        <p className={text}>{message}</p>
      </div>
    );
  }

  return (
    <Meter moods={engineMoods(game)} taste={taste.moods} count={taste.count} />
  );
}
