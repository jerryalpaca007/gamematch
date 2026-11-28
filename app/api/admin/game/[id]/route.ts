import { requireAdmin } from "@/app/lib/admin-server";
import { readEdit } from "@/app/lib/game-edit";

// Saves an admin's changes to one game
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const check = await requireAdmin(request);
  if (!check.ok) return check.response;

  const { id } = await params;
  if (!/^\d{1,10}$/.test(id)) {
    return Response.json({ error: "Invalid game id" }, { status: 400 });
  }
  const edit = readEdit(await request.json().catch(() => null));
  if ("wrong" in edit) {
    return Response.json(
      { error: `That value is not allowed: ${edit.wrong}` },
      { status: 400 },
    );
  }

  const { data, error } = await check.db
    .from("games")
    .update(edit.changes)
    .eq("steam_app_id", Number(id))
    .select("steam_app_id");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data.length) {
    return Response.json({ error: "Game not found" }, { status: 404 });
  }
  return Response.json({ saved: true });
}
