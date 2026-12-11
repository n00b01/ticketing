import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getWorkspaceContext } from "@/lib/supabase-server";
import {
  matchesImageSignature,
  normalisePhone,
  nextContestantCode,
  supportedImageExtension,
} from "@/lib/contestant-rules";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Read codes in bounded pages so large events are not truncated by the API limit.
async function nextCode(eventId: string, client: typeof supabaseAdmin) {
  const codes: (string | null)[] = [];
  const pageSize = 100;
  let offset = 0;
  let total: number | null = null;

  while (total === null || offset < total) {
    const { data, count, error } = await client
      .from("contestants")
      .select("code", { count: "exact" })
      .eq("event_id", eventId)
      .not("code", "is", null)
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error("Could not generate a contestant code");
    total = count;
    const page = data ?? [];
    codes.push(...page.map((row) => row.code));
    if (!page.length) break;
    offset += page.length;
  }

  return nextContestantCode(codes);
}

async function uploadPhoto(
  photo: FormDataEntryValue | null,
  client: typeof supabaseAdmin,
  eventId: string,
  diagnostics: { role: string; eventId: string; userId: string }
): Promise<{ url: string | null; path: string | null } | { error: string }> {
  if (!(photo instanceof File) || photo.size === 0) return { url: null, path: null };
  const ext = supportedImageExtension(photo.type);
  if (!ext) return { error: "Photo must be a JPEG, PNG, or WebP image" };
  if (photo.size > 4 * 1024 * 1024) return { error: "Photo must be under 4 MB" };
  const bytes = Buffer.from(await photo.arrayBuffer());
  if (!matchesImageSignature(photo.type, bytes)) {
    return { error: "The uploaded file is not a valid JPEG, PNG, or WebP image" };
  }
  const path = `events/${eventId}/contestants/${crypto.randomUUID()}.${ext}`;
  const { error } = await client.storage
    .from("images")
    .upload(path, bytes, { contentType: photo.type });
  if (error) {
    console.error("Contestant photo upload failed", {
      ...diagnostics,
      code: "code" in error ? error.code : null,
      status: error.statusCode ?? error.status ?? null,
      message: error.message,
    });
    return { error: "Photo upload failed. Check the image storage configuration and try again." };
  }
  return { url: client.storage.from("images").getPublicUrl(path).data.publicUrl, path };
}

async function removeStoredContestantPhoto(publicUrl: string, client: typeof supabaseAdmin) {
  const storagePrefix = "/storage/v1/object/public/images/";
  let path: string;
  try {
    const url = new URL(publicUrl);
    const expectedOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    if (url.origin !== expectedOrigin || !url.pathname.startsWith(storagePrefix)) return;
    path = decodeURIComponent(url.pathname.slice(storagePrefix.length));
  } catch {
    return;
  }
  const parts = path.split("/");
  const isLegacyPath = parts.length === 2 && parts[0] === "contestants";
  const isEventScopedPath =
    parts.length === 4 &&
    parts[0] === "events" &&
    Boolean(parts[1]) &&
    parts[2] === "contestants";
  if ((!isLegacyPath && !isEventScopedPath) || parts.includes("..")) return;
  try {
    const { error } = await client.storage.from("images").remove([path]);
    if (error) console.error("Could not remove replaced contestant photo");
  } catch {
    console.error("Could not remove replaced contestant photo");
  }
}

// Add a contestant (approved straight away) or edit one
export async function POST(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;
  const form = await req.formData().catch(() => null);
  if (!form) return fail("Invalid request");

  const id = String(form.get("id") ?? "");
  const eventId = String(form.get("event_id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const diagnostics = { role: context.role, eventId, userId: context.user.id };
  if (name.length < 2 || name.length > 60) return fail("Enter a name (2 to 60 characters)");
  let previousPhotoUrl: string | null = null;

  if (id) {
    const { data: existing, error } = await client
      .from("contestants")
      .select("id, photo_url, event_id, phone")
      .eq("id", id)
      .maybeSingle();
    if (error) return fail("Could not load contestant. Try again.", 500);
    if (!existing) return fail("Contestant not found", 404);
    previousPhotoUrl = existing.photo_url;

    const phone = normalisePhone(String(form.get("phone") ?? ""));
    if (!phone) return fail("Enter a valid Safaricom number, e.g. 0712345678");
    if (phone !== existing.phone) {
      const { count, error: duplicateError } = await client
        .from("contestants")
        .select("id", { count: "exact", head: true })
        .eq("event_id", existing.event_id)
        .eq("phone", phone)
        .neq("id", existing.id);
      if (duplicateError) return fail("Could not verify this phone number. Try again.", 500);
      if (count) return fail("This number is already registered for this event", 409);
    }

    const { data: categories, error: categoryError } = await client
      .from("contest_categories")
      .select("id")
      .eq("event_id", existing.event_id);
    if (categoryError) return fail("Could not verify contestant category. Try again.", 500);
    const submittedCategoryId = String(form.get("category_id") ?? "").trim() || null;
    if (submittedCategoryId && !categories.some((category) => category.id === submittedCategoryId)) {
      return fail("Choose a category for this event");
    }

    const uploadDiagnostics = { ...diagnostics, eventId: existing.event_id };
    console.info("Contestant photo upload context", uploadDiagnostics);
    const photo = await uploadPhoto(form.get("photo"), client, existing.event_id, uploadDiagnostics);
    if ("error" in photo) return fail(photo.error, 400);
    const fields: Record<string, unknown> = {
      name,
      phone,
      category_id: categories.length ? submittedCategoryId : null,
    };
    if (photo.url) fields.photo_url = photo.url;
    const cleanupNewPhoto = async () => {
      if (!photo.path) return;
      try {
        const { error: cleanupError } = await client.storage.from("images").remove([photo.path]);
        if (cleanupError) console.error("Could not clean up uploaded contestant photo");
      } catch {
        console.error("Could not clean up uploaded contestant photo");
      }
    };

    const { data: updated, error: updateError } = await client
      .from("contestants")
      .update(fields)
      .eq("id", id)
      .eq("event_id", existing.event_id)
      .select("id")
      .maybeSingle();
    if (updateError) {
      await cleanupNewPhoto();
      return fail("Could not update contestant. Try again.", 500);
    }
    if (!updated) {
      await cleanupNewPhoto();
      return fail("Contestant not found", 404);
    }
    if (photo.path && previousPhotoUrl) await removeStoredContestantPhoto(previousPhotoUrl, client);
    return NextResponse.json({ ok: true });
  } else {
    if (!eventId) return fail("Choose an event");
    let eventQuery = client
      .from("events")
      .select("id")
      .eq("id", eventId);
    const { data: event, error } = await eventQuery.maybeSingle();
    if (error) return fail("Could not load event. Try again.", 500);
    if (!event) return fail("Choose a valid event");
  }

  console.info("Contestant photo upload context", diagnostics);
  const photo = await uploadPhoto(form.get("photo"), client, eventId, diagnostics);
  if ("error" in photo) return fail(photo.error, 400);
  const cleanupNewPhoto = async () => {
    if (!photo.path) return;
    try {
      const { error } = await client.storage.from("images").remove([photo.path]);
      if (error) console.error("Could not clean up uploaded contestant photo");
    } catch {
      console.error("Could not clean up uploaded contestant photo");
    }
  };

  try {
    const { error } = await client.from("contestants").insert({
      event_id: eventId,
      name,
      photo_url: photo.url,
      status: "approved",
      code: await nextCode(eventId, client),
    });
    if (error) {
      await cleanupNewPhoto();
      return fail("Could not add contestant. Try again.", error.code === "23505" ? 409 : 500);
    }
  } catch {
    await cleanupNewPhoto();
    return fail("Could not add contestant. Try again.", 500);
  }
  return NextResponse.json({ ok: true });
}

// Approve a pending entry and give it a code
export async function PATCH(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !body.id.trim()) return fail("Missing id");

  const { data: c, error: lookupError } = await client
    .from("contestants")
    .select("id, event_id, code")
    .eq("id", body.id.trim())
    .maybeSingle();
  if (lookupError) return fail("Could not load contestant. Try again.", 500);
  if (!c) return fail("Not found", 404);

  try {
    const { data: updated, error } = await client
      .from("contestants")
      .update({ status: "approved", code: c.code ?? (await nextCode(c.event_id, client)) })
      .eq("id", c.id)
      .eq("event_id", c.event_id)
      .select("id")
      .maybeSingle();
    if (error) return fail("Could not approve contestant. Try again.", 500);
    if (!updated) return fail("Contestant not found", 404);
  } catch {
    return fail("Could not approve contestant. Try again.", 500);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("Missing id");

  const { data: contestant, error: lookupError } = await client
    .from("contestants")
    .select("id, event_id, vote_total, photo_url")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) return fail("Could not verify contestant. Try again.", 500);
  if (!contestant) return fail("Contestant not found", 404);
  if (Number(contestant.vote_total ?? 0) > 0) {
    return fail("Contestants with votes cannot be deleted. Change their status instead.", 409);
  }

  const { data: deleted, error } = await client
    .from("contestants")
    .delete()
    .eq("id", id)
    .eq("event_id", contestant.event_id)
    .select("id")
    .maybeSingle();
  if (error) return fail("Could not delete. A contestant who has votes cannot be removed.", 409);
  if (!deleted) return fail("Contestant not found", 404);
  if (contestant.photo_url) await removeStoredContestantPhoto(contestant.photo_url, client);
  return NextResponse.json({ ok: true });
}
