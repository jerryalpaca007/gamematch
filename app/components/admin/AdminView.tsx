"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/app/lib/auth";
import RetroWindow from "../RetroWindow";
import RetroButton from "../RetroButton";
import { uiFont } from "../fonts";
import GameTable, { adminHeaders } from "./GameTable";

// The dashboard window. The games table only appears once the server has
// confirmed that this account is an admin; the server checks again on every save.
export default function AdminView() {
  const router = useRouter();
  const { user, loading } = useUser();
  const [answer, setAnswer] = useState<{
    userId: string;
    status: number;
    error?: string;
  } | null>(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const ask = async () => {
      let status = 0;
      let error = "Couldn't reach the server.";
      try {
        const res = await fetch("/api/admin", {
          headers: await adminHeaders(),
        });
        status = res.status;
        error = (await res.json()).error;
      } catch {
        // keep the message above
      }
      if (!cancelled) setAnswer({ userId, status, error });
    };
    void ask();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const text = `${uiFont.className} text-base text-[#ece9ff]`;
  const current = answer && answer.userId === userId ? answer : null;

  return (
    <RetroWindow
      title="Admin.exe - GameMatch"
      onClose={() => router.push("/")}
      className="mx-auto max-w-6xl"
      bodyClassName="p-3 md:p-4"
    >
      {loading || (user && !current) ? (
        <p className={text}>Checking your account...</p>
      ) : !user ? (
        <div className="flex flex-col items-start gap-3">
          <p className={text}>Sign in with an admin account to continue.</p>
          <RetroButton variant="indigo" href="/login">
            Sign in
          </RetroButton>
        </div>
      ) : current!.status === 200 ? (
        <GameTable />
      ) : (
        <div className={`${text} flex flex-col gap-2`}>
          <p>{current!.error}</p>
          {current!.status === 403 && (
            <>
              <p>
                To make it one, add this line to .env.local (and to your Vercel
                environment variables), then restart the server:
              </p>
              <code className="retro-inset block select-all break-all bg-black p-2 text-[#4fe3f0]">
                ADMIN_USER_IDS={user.id}
              </code>
            </>
          )}
        </div>
      )}
    </RetroWindow>
  );
}
