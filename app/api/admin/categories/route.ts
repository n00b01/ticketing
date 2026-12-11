import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getWorkspaceContext } from "@/lib/supabase-server";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid request");

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!eventId) return fail("Event is required");
  if (name.length < 2 || name.length > 60) return fail("Category name must be 2 to 60 characters");

  let eventQuery = client
    .from("events")
    .select("id")
    .eq("id", eventId);
  const { data: event, error: eventError } = await eventQuery.maybeSingle();
  if (eventError) return fail("Could not verify the event. Try again.", 500);
  if (!event) return fail("Event not found", 404);

  if (categoryId) {
    const { data: category, error: categoryError } = await client
      .from("contest_categories")
      .select("id")
      .eq("id", categoryId)
      .eq("event_id", event.id)
      .maybeSingle();
    if (categoryError) return fail("Could not load category. Try again.", 500);
    if (!category) return fail("Category not found for this event", 404);

    const { data: updated, error } = await client
      .from("contest_categories")
      .update({ name })
      .eq("id", category.id)
      .eq("event_id", event.id)
      .select("id")
      .maybeSingle();
    if (error) return fail("Could not update category. Try again.", 500);
    if (!updated) return fail("Category not found", 404);
    return NextResponse.json({ ok: true });
  }

  const { data: last, error: orderError } = await client
    .from("contest_categories")
    .select("sort_order")
    .eq("event_id", event.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (orderError) return fail("Could not prepare category order. Try again.", 500);

  const { error: insertError } = await client.from("contest_categories").insert({
    event_id: event.id,
    name,
    sort_order: Number(last?.sort_order ?? 0) + 1,
  });
  if (insertError) return fail("Could not add category. Try again.", 500);
  return NextResponse.json({ ok: true });
}
