import { NextResponse, type NextRequest } from "next/server";
import { workspaceClient } from "@/lib/workspace";
import { isWorkspaceId } from "@/lib/products";
import { readTagFilter } from "@/lib/tags";

// Annual totals are private and always use the caller's current membership.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const workspace = params.get("workspace");
  const year = params.get("year") ?? "";
  const tags = readTagFilter(params.getAll("tag"));
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!isWorkspaceId(workspace) || !/^[1-9]\d{3}$/.test(year) || !tags)
    return reply({ error: "Некоректний період або фільтр." }, 400);

  try {
    const client = await workspaceClient(workspace);
    if (!client) return reply({ error: "Немає доступу." }, 403);
    const { data, error } = await client.rpc("expense_year", { p_workspace_id: workspace, p_year: Number(year), p_tag_ids: tags });
    if (error || !data)
      return reply({ error: "Не вдалося завантажити річні витрати." }, error?.code === "42501" ? 403 : error?.code === "22023" ? 400 : 503);
    return reply(data);
  } catch {
    return reply({ error: "Не вдалося завантажити річні витрати." }, 503);
  }
}
