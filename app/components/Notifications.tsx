"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { dismiss, useNotices, type NoticeKind } from "@/app/lib/notify";
import { uiFont } from "./fonts";

const COLOR: Record<NoticeKind, string> = {
  good: "#31e08a",
  info: "#4fe3f0",
  bad: "#ff7bd5",
};

// The small notification windows at the top right, just under the navbar.
// Messages come from notify() in lib/notify.ts and close by themselves; the ✕
// closes one sooner. Screen readers hear each message (aria-live).
export default function Notifications() {
  const notices = useNotices();
  const still = useReducedMotion();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-3 top-[72px] z-50 flex w-[min(18rem,calc(100vw-1.5rem))] flex-col gap-2 md:right-6"
    >
      <AnimatePresence initial={false}>
        {notices.map((notice) => (
          <motion.div
            key={notice.id}
            layout={!still}
            initial={still ? false : { opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? { opacity: 0 } : { opacity: 0, x: 40 }}
            transition={{ duration: still ? 0 : 0.2 }}
            className="retro-raised pointer-events-auto bg-[#a9a3e3] p-[2px] shadow-[0_0_14px_rgba(214,47,184,0.35)]"
          >
            {/* title bar */}
            <div className="flex items-center gap-1.5 bg-gradient-to-b from-[#c9c4f6] to-[#8d86d6] px-1 py-[2px]">
              <span
                className="retro-raised h-[10px] w-[10px] shrink-0"
                style={{ backgroundColor: COLOR[notice.kind] }}
              />
              <span
                className={`${uiFont.className} flex-1 text-xs font-bold text-[#14122b]`}
              >
                Notice.exe
              </span>
              <button
                type="button"
                aria-label="Close notification"
                onClick={() => dismiss(notice.id)}
                className="retro-raised flex h-[14px] w-[14px] cursor-pointer items-center justify-center bg-[#d6d3f5] text-[9px] font-bold leading-none text-[#14122b]"
              >
                ✕
              </button>
            </div>
            {/* message */}
            <p
              className={`${uiFont.className} retro-inset mt-[2px] bg-[#14122b] px-2 py-1.5 text-sm`}
              style={{ color: COLOR[notice.kind] }}
            >
              {notice.text}
            </p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
