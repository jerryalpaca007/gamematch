import { useSyncExternalStore } from "react";

// Short messages shown in the notification window under the navbar
// (components/Notifications.tsx), such as "Game saved" or "Signed out".
// Any part of the site can call notify(); each message goes away by itself.

export type NoticeKind = "good" | "info" | "bad";
export interface Notice {
  id: number;
  text: string;
  kind: NoticeKind;
}

// How long a message stays, and how many show at once (oldest go first)
const SHOW_MS = 3500;
const MAX_SHOWN = 3;

let notices: Notice[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const NONE: Notice[] = [];

function set(next: Notice[]) {
  notices = next;
  listeners.forEach((l) => l());
}

export function dismiss(id: number) {
  set(notices.filter((n) => n.id !== id));
}

export function notify(text: string, kind: NoticeKind = "info") {
  if (typeof window === "undefined") return;
  const id = nextId++;
  set([...notices, { id, text, kind }].slice(-MAX_SHOWN));
  window.setTimeout(() => dismiss(id), SHOW_MS);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNotices(): Notice[] {
  return useSyncExternalStore(
    subscribe,
    () => notices,
    () => NONE,
  );
}
