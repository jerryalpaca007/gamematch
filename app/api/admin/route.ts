import { requireAdmin } from "@/app/lib/admin-server";

// Answers whether the signed-in account is an admin
export async function GET(request: Request) {
  const check = await requireAdmin(request);
  return check.ok ? Response.json({ admin: true }) : check.response;
}
