"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Game } from "@/app/lib/types";
import { uiFont, displayFont } from "./fonts";
import { scoreColor } from "./cardScale";
import { useGameInfo } from "@/app/lib/useGameInfo";
import SteamDescription from "./SteamDescription";
import RetroButton from "./RetroButton";
import RetroWindow from "./RetroWindow";
import { MoodCard, MatchCard } from "./GameMoods";

// A heading bar used for each section of the full view
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5">
      <h3
        className={`${displayFont.className} border-b-2 border-[#d62fb8] pb-1 text-xl text-[#4fe3f0]`}
      >
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

// The maximized game page. It replaces the contents of the Browse window, so
// the game feels like a page of the Browse app instead of a pop-up.
export default function GameFullView({
  game,
  onBack,
  backLabel = "Back to results",
}: {
  game: Game;
  onBack: () => void;
  // where Back goes: "Back to results" in Browse, "Back to GameMatch" on the swipe page
  backLabel?: string;
}) {
  const { info, loading } = useGameInfo(game.steam_app_id);
  const { description, price } = info;
  const shots = useMemo(() => info.screenshots ?? [], [info.screenshots]);
  const reqs = info.requirements ?? { minimum: null, recommended: null };
  const makers = info.developers ?? [];
  const [shot, setShot] = useState(0);
  // true while the big "Screenshot" window is open
  const [zoom, setZoom] = useState(false);
  const storeUrl = `https://store.steampowered.com/app/${game.steam_app_id}`;
  const { genres } = game;

  // Start at the top of the page, and let Escape go back
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const onKey = (e: KeyboardEvent) => {
      // Escape closes the screenshot window first, then leaves the page
      if (e.key === "Escape" && !zoom) onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, zoom]);

  // Keys inside the screenshot window: Escape closes, arrows flip through
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
      if (e.key === "ArrowLeft")
        setShot((i) => (i - 1 + shots.length) % shots.length);
      if (e.key === "ArrowRight") setShot((i) => (i + 1) % shots.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom, shots.length]);

  const badge = `${uiFont.className} retro-raised flex items-center gap-2 bg-[#a9a3e3] px-2 py-1 text-sm text-[#14122b]`;

  return (
    <div>
      <RetroButton variant="white" onClick={onBack}>
        ◄ {backLabel}
      </RetroButton>

      <h2
        className={`${displayFont.className} retro-glitch mt-4 text-3xl font-bold leading-10 text-white`}
      >
        {game.title}
      </h2>
      <p className={`${uiFont.className} mt-1 text-lg text-[#a9a3e3]`}>
        {genres.join(" • ")} • {game.year}
      </p>
      {makers.length > 0 && (
        <p className={`${uiFont.className} text-base text-[#a9a3e3]`}>
          By {makers.join(", ")}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {game.metacritic != null && (
          <span className={badge}>
            METACRITIC
            <span
              className="border-2 border-[#14122b] px-1.5 py-0.5"
              style={{ backgroundColor: scoreColor(game.metacritic) }}
            >
              {game.metacritic}
            </span>
          </span>
        )}
        {price && <span className={badge}>{price}</span>}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <RetroButton variant="indigo" href={storeUrl} external>
          Buy on Steam
        </RetroButton>
        <RetroButton variant="white" onClick={onBack}>
          Close
        </RetroButton>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* Left: cover, quick facts and the buy button */}
        <div>
          <div className="retro-inset bg-black p-1.5">
            {game.header_url && (
              <img src={game.header_url} alt={game.title} className="w-full" />
            )}
          </div>

          {shots.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label="Open screenshot in a bigger window"
                className="retro-inset block w-full cursor-zoom-in bg-black p-1.5"
              >
                <img
                  src={shots[shot].full}
                  alt={`${game.title} screenshot ${shot + 1}`}
                  className="w-full"
                />
              </button>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {shots.map((sh, i) => (
                  <button
                    key={sh.thumb}
                    type="button"
                    onClick={() => setShot(i)}
                    aria-label={`Screenshot ${i + 1}`}
                    className={`retro-inset cursor-pointer bg-black p-0.5 ${i === shot ? "outline-2 outline-[#4fe3f0]" : "opacity-70 hover:opacity-100"}`}
                  >
                    <img src={sh.thumb} alt="" className="w-full" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <Section title="MOOD">
            <MoodCard game={game} />
          </Section>
        </div>

        {/* Right: the written information */}
        <div className="min-w-0">
          <Section title="YOUR MATCH">
            <MatchCard key={game.steam_app_id} game={game} />
          </Section>

          <Section title="ABOUT">
            {/* On wide screens the description scrolls inside its own box, so you
                can read to the end while the pictures on the left stay in view.
                On a phone there is one column and the whole page scrolls. */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Game description, scrollable"
              className="retro-inset bg-[#2a2933] p-3 md:max-h-[60vh] md:overflow-y-auto"
              style={{
                scrollbarWidth: "thin",
                scrollbarColor: "#d62fb8 #14122b",
              }}
            >
              <SteamDescription blocks={description} fallback={game.summary} />
            </div>
            {loading && (
              <p
                className={`${uiFont.className} mt-1 text-base text-[#a9a3e3]`}
              >
                Loading full description...
              </p>
            )}
          </Section>

          <Section title="SPECS">
            {reqs.minimum || reqs.recommended ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["Minimum", reqs.minimum],
                    ["Recommended", reqs.recommended],
                  ] as const
                ).map(
                  ([label, text]) =>
                    text && (
                      <div
                        key={label}
                        className="retro-inset min-w-0 bg-[#14122b] p-2"
                      >
                        <div
                          className={`${uiFont.className} text-base text-[#d62fb8]`}
                        >
                          {label.toUpperCase()}
                        </div>
                        <p
                          className={`${uiFont.className} mt-1 whitespace-pre-line text-sm leading-5 [overflow-wrap:anywhere] text-[#ece9ff]`}
                        >
                          {text}
                        </p>
                      </div>
                    ),
                )}
              </div>
            ) : (
              <p className={`${uiFont.className} text-base text-[#a9a3e3]`}>
                {loading
                  ? "Loading specs..."
                  : "Steam lists no specs for this game."}
              </p>
            )}
          </Section>

          {game.categories && game.categories.length > 0 && (
            <Section title="FEATURES">
              <ul className="flex flex-wrap gap-2">
                {game.categories.map((c) => (
                  <li
                    key={c}
                    className={`${uiFont.className} retro-raised bg-[#d6d3f5] px-2 py-0.5 text-sm text-[#14122b]`}
                  >
                    {c}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {game.tags && game.tags.length > 0 && (
            <Section title="TAGS">
              <ul className="flex flex-wrap gap-2">
                {game.tags.map((t) => (
                  <li
                    key={t}
                    className={`${uiFont.className} retro-raised bg-[#a9a3e3] px-2 py-0.5 text-sm uppercase text-[#14122b]`}
                  >
                    {t}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <p className={`${uiFont.className} mt-5 text-sm text-[#a9a3e3]`}>
            Steam app #{game.steam_app_id}
          </p>
        </div>
      </div>

      <AnimatePresence>
        {zoom && shots[shot] && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoom(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Screenshot"
              className="w-full max-w-5xl"
              initial={{ scale: 0.94, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 16, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <RetroWindow
                title={`Screenshot - ${game.title} (${shot + 1}/${shots.length})`}
                onClose={() => setZoom(false)}
                bodyClassName="p-2"
              >
                <div className="retro-inset bg-black p-1.5">
                  <img
                    src={shots[shot].full}
                    alt={`${game.title} screenshot ${shot + 1}`}
                    className="mx-auto max-h-[75vh] w-auto max-w-full"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <RetroButton
                    variant="white"
                    onClick={() =>
                      setShot((i) => (i - 1 + shots.length) % shots.length)
                    }
                  >
                    ◄ Prev
                  </RetroButton>
                  <RetroButton
                    variant="white"
                    onClick={() => setShot((i) => (i + 1) % shots.length)}
                  >
                    Next ►
                  </RetroButton>
                </div>
              </RetroWindow>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
