// SERVER ONLY: decides who may use the admin dashboard. The admins are listed in
// the environment variable ADMIN_USER_IDS (account ids, separated by commas).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AdminCheck =
  | { ok: true; db: SupabaseClient } // db uses the service key: it can write
  | { ok: false; response: Response };

const refuse = (status: number, error: string): AdminCheck => ({
  ok: false,
  response: Response.json({ error }, { status }),
});

export async function requireAdmin(request: Request): Promise<AdminCheck> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return refuse(500, "SUPABASE_SERVICE_ROLE_KEY is not set on the server.");
  }

  // The browser sends the signed-in session in this header. A header, unlike a
  // cookie, is never added by itself when another website makes a request here.
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return refuse(401, "Sign in first.");

  const db = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // asks Supabase whether the token is genuine, so it cannot be made up
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return refuse(401, "Sign in again.");

  const admins = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!admins.includes(data.user.id)) {
    return refuse(403, "This account is not an admin.");
  }
  return { ok: true, db };
}
