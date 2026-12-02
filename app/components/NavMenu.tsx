"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { displayFont, uiFont } from "./fonts";
import { displayName, signOut, useUser } from "@/app/lib/auth";

// Add a link here and it shows up in the menu on every screen size. The small
// word beside each link is its label, like the chapter names in the design
// this menu is based on.
const links = [
  { href: "/signup", label: "Sign up", note: "New here" },
  { href: "/login", label: "Login", note: "Account" },
  { href: "/library", label: "Library", note: "Saved" },
  { href: "/browse", label: "Browse", note: "Search" },
  { href: "/about", label: "About", note: "Info" },
] as const;

// The menu's backdrop: the page behind is blurred, then covered with a coarse
// checkerboard of dark squares so the blur looks made of pixels. Written here
// as inline styles (not in globals.css) so it always applies.
const PIXEL_BLUR: React.CSSProperties = {
  backgroundColor: "rgba(8, 7, 15, 0.62)",
  backgroundImage:
    "conic-gradient(rgba(8,7,15,0.38) 25%, transparent 0 50%, rgba(8,7,15,0.38) 0 75%, transparent 0), linear-gradient(rgba(79,227,240,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(79,227,240,0.05) 1px, transparent 1px)",
  backgroundSize: "12px 12px, 6px 6px, 6px 6px",
  WebkitBackdropFilter: "blur(7px) saturate(1.3)",
  backdropFilter: "blur(7px) saturate(1.3)",
};

// The menu button in the navbar and the full-screen menu it opens
export default function NavMenu() {
  const [open, setOpen] = useState(false);
  const { user } = useUser();
  const still = useReducedMotion();
  // signed in: no need for the Sign up and Login links
  const shown = links.filter(
    (link) => !user || (link.href !== "/signup" && link.href !== "/login"),
  );

  // Escape closes the menu, and the page behind does not scroll while it is open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [open]);

  const item = "block w-full text-center";
  const big = `${displayFont.className} retro-glitch text-4xl font-bold uppercase leading-tight tracking-wider text-white transition-colors hover:text-[#4fe3f0] focus-visible:text-[#4fe3f0] sm:text-5xl`;
  const small = `${uiFont.className} ml-2 [text-shadow:none] align-top text-xs uppercase tracking-wider text-[#d62fb8]`;
  // each row slides up a little later than the one before
  const rise = (i: number) => ({
    initial: still ? false : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: still ? 0 : 0.08 + i * 0.05, duration: 0.25 },
  });

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="retro-btn retro-btn-white relative z-20 h-10 w-11 flex-col gap-[5px] justify-self-start px-0"
      >
        <span className="h-[3px] w-6 bg-[#14122b]" />
        <span className="h-[3px] w-6 bg-[#14122b]" />
        <span className="h-[3px] w-6 bg-[#14122b]" />
      </button>

      {/* The whole screen. The page behind is blurred in pixels (PIXEL_BLUR).
          A click anywhere outside the central box closes it, as do the CLOSE
          button and Escape. */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-[60] flex flex-col overflow-hidden"
            style={PIXEL_BLUR}
            onClick={() => setOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: still ? 0 : 0.2 }}
          >
            {/* Top bar */}
            <div
              className={`${uiFont.className} flex items-center justify-between px-4 py-3 text-sm uppercase text-[#ece9ff] md:px-6`}
            >
              <span>[GameMatch]</span>
              <button
                type="button"
                autoFocus
                onClick={() => setOpen(false)}
                className="cursor-pointer uppercase hover:text-[#4fe3f0] focus-visible:text-[#4fe3f0]"
              >
                [Close]
              </button>
            </div>

            {/* The central box: your name and the links. Clicks inside it do
                not close the menu. */}
            <nav
              aria-label="Menu"
              onClick={(e) => e.stopPropagation()}
              className="mx-auto my-auto flex w-fit min-w-64 max-w-full flex-col items-center gap-1 px-4 pb-[18vw] md:pb-[12vw]"
            >
              {user && (
                <motion.p
                  {...rise(0)}
                  className={`${uiFont.className} mb-3 max-w-full break-words text-center text-base text-[#a9a3e3]`}
                >
                  Signed in as{" "}
                  <span className="text-[#ece9ff]">{displayName(user)}</span>
                </motion.p>
              )}
              {shown.map((link, i) => (
                <motion.div key={link.href} {...rise(i + 1)} className={item}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={big}
                  >
                    {link.label}
                    <span className={small}>{link.note}</span>
                  </Link>
                </motion.div>
              ))}
              {user && (
                <motion.div {...rise(shown.length + 1)} className={item}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      void signOut();
                    }}
                    className={`${big} cursor-pointer text-[#ff7bd5]`}
                  >
                    Sign out
                    <span className={small}>Leave</span>
                  </button>
                </motion.div>
              )}
            </nav>

            {/* The big word along the bottom edge, cut off a little by it */}
            <p
              aria-hidden
              className={`${displayFont.className} pointer-events-none absolute inset-x-0 bottom-0 translate-y-[8%] select-none text-center text-[26vw] leading-none text-[#d62fb8] md:text-[20vw]`}
              style={{ textShadow: "-0.02em 0 #4fe3f0" }}
            >
              MENU
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
