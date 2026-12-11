import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getWorkspaceContext } from "@/lib/supabase-server";
import { matchesImageSignature, supportedImageExtension } from "@/lib/contestant-rules";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

function logDatabaseError(operation: string, error: { code?: string; message?: string }) {
  console.error(operation, {
    code: error.code ?? "unknown",
    message: error.message ?? "Unknown database error",
  });
}

// The form sends Nairobi time (UTC+3) without a timezone, so add it here
function toIso(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const d = new Date(`${s}:00+03:00`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export async function POST(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;

  const form = await req.formData().catch(() => null);
  if (!form) return fail("Invalid request");

  const id = String(form.get("id") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const ticketPrice = Number(form.get("ticket_price"));
  const votePriceRaw = String(form.get("vote_price") ?? "").trim();
  const votePrice = votePriceRaw ? Number(votePriceRaw) : null;
  const startsAt = toIso(form.get("starts_at"));
  const votingEndsAt = toIso(form.get("voting_ends_at"));
  const status = String(form.get("status") ?? "draft");

  if (title.length < 2) return fail("Enter a title");
  if (!Number.isSafeInteger(ticketPrice) || ticketPrice <= 0) return fail("Enter a whole KES ticket price above 0");
  if (votePrice !== null && (!Number.isSafeInteger(votePrice) || votePrice <= 0)) {
    return fail("Enter a whole KES vote price, or leave it empty for no voting");
  }
  if (!startsAt) return fail("Enter the event date and time");
  if (votePrice !== null && !votingEndsAt) return fail("Enter when voting ends");
  if (!["draft", "published"].includes(status)) return fail("Invalid status");

  const fields: Record<string, unknown> = {
    title,
    description: String(form.get("description") ?? "").trim() || null,
    venue: String(form.get("venue") ?? "").trim() || null,
    ticket_price: ticketPrice,
    vote_price: votePrice,
    starts_at: startsAt,
    voting_ends_at: votePrice !== null ? votingEndsAt : null,
    status,
  };

  let posterData: { extension: string; bytes: Buffer; contentType: string } | null = null;
  const poster = form.get("poster");
  if (poster instanceof File && poster.size > 0) {
    const extension = supportedImageExtension(poster.type);
    if (!extension) return fail("Poster must be a JPEG, PNG or WebP image");
    if (poster.size > 4 * 1024 * 1024) return fail("Poster must be under 4 MB");
    const bytes = Buffer.from(await poster.arrayBuffer());
    if (!matchesImageSignature(poster.type, bytes)) return fail("The uploaded file is not a valid image");
    posterData = { extension, bytes, contentType: poster.type };
  }

  let posterPath: string | null = null;
  const cleanupPoster = async () => {
    if (!posterPath) return;
    try {
      const { error } = await client.storage.from("images").remove([posterPath]);
      if (error) console.error("Could not clean up unlinked event poster");
    } catch {
      console.error("Could not clean up unlinked event poster");
    }
  };

  const uploadPoster = async (eventId: string) => {
    if (!posterData) return null;
    posterPath = `events/${eventId}/poster/${crypto.randomUUID()}.${posterData.extension}`;
    const { error } = await client.storage
      .from("images")
      .upload(posterPath, posterData.bytes, { contentType: posterData.contentType });
    if (error) {
      console.error("Could not upload event poster", error.message);
      await cleanupPoster();
      return null;
    }
    return client.storage.from("images").getPublicUrl(posterPath).data.publicUrl;
  };

  const cleanupPosterIfUnlinked = async (eventId: string, imageUrl: string) => {
    let query = client.from("events").select("id").eq("id", eventId).eq("image_url", imageUrl);
    const { data: linkedEvent, error } = await query.maybeSingle();
    if (error) {
      console.error("Could not verify event poster link before cleanup", eventId);
      return null;
    }
    if (linkedEvent) return false;
    await cleanupPoster();
    return true;
  };

  if (id) {
    let eventQuery = client.from("events").select("id").eq("id", id);
    const { data: existingEvent, error: ownershipError } = await eventQuery.maybeSingle();
    if (ownershipError) return fail("Could not verify the event. Try again.", 500);
    if (!existingEvent) return fail("Event not found", 404);

    let uploadedImageUrl: string | null = null;
    if (posterData) {
      const imageUrl = await uploadPoster(existingEvent.id);
      if (!imageUrl) return fail("Poster upload failed. Check image storage and try again.", 500);
      uploadedImageUrl = imageUrl;
      fields.image_url = imageUrl;
    }

    let updateQuery = client.from("events").update(fields).eq("id", id);
    const { data: updated, error } = await updateQuery
      .select("id")
      .maybeSingle();
    if (error) {
      if (uploadedImageUrl) {
        const cleanupResult = await cleanupPosterIfUnlinked(existingEvent.id, uploadedImageUrl);
        if (cleanupResult === false) return NextResponse.json({ ok: true });
      }
      return fail("Could not update event. Try again.", 500);
    }
    if (!updated) {
      if (uploadedImageUrl) await cleanupPosterIfUnlinked(existingEvent.id, uploadedImageUrl);
      return fail("Event not found", 404);
    }
  } else {
    const { data: createdEvent, error } = await client
      .from("events")
      .insert({ ...fields, ...(posterData ? { status: "draft" } : {}), organizer_id: context.user.id })
      .select("id")
      .single();
    if (error) {
      logDatabaseError("Could not create event", error);
      return fail("Could not create event. Try again.", 500);
    }
    if (!createdEvent) {
      console.error("Event insert returned no event row and no database error");
      return fail("Could not create event. Try again.", 500);
    }

    if (posterData) {
      // Verify the persisted row before writing to Storage. Keep new events
      // unpublished until their poster is linked successfully.
      let ownershipQuery = client.from("events").select("id").eq("id", createdEvent.id);
      const { data: ownedEvent, error: ownershipError } = await ownershipQuery.maybeSingle();
      if (ownershipError || !ownedEvent) {
        if (ownershipError) console.error("Could not verify created event", ownershipError.message);
        let removeQuery = client.from("events").delete().eq("id", createdEvent.id).eq("status", "draft");
        const { error: removeError } = await removeQuery;
        if (removeError) console.error("Could not remove unverified draft event", createdEvent.id);
        return fail("Could not verify event ownership. Try again.", 500);
      }

      const imageUrl = await uploadPoster(createdEvent.id);
      if (!imageUrl) {
        let removeQuery = client.from("events").delete().eq("id", createdEvent.id).eq("status", "draft");
        const { error: removeError } = await removeQuery;
        if (removeError) console.error("Could not remove draft event after poster upload failure", createdEvent.id);
        return fail("Poster upload failed. Check image storage and try again.", 500);
      }

      let updateQuery = client
        .from("events")
        .update({ ...fields, image_url: imageUrl })
        .eq("id", createdEvent.id)
        .eq("status", "draft");
      const { data: updated, error: updateError } = await updateQuery.select("id").maybeSingle();
      if (updateError || !updated) {
        const cleanupResult = await cleanupPosterIfUnlinked(createdEvent.id, imageUrl);
        if (cleanupResult === false) return NextResponse.json({ ok: true });
        if (updateError) console.error("Could not publish event after poster upload", updateError.message);
        return fail("Could not create event. Try again.", 500);
      }
    }
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const context = await getWorkspaceContext();
  if (!context) return fail("Not allowed", 401);
  const client = supabaseAdmin;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("Missing id");

  let eventQuery = client
    .from("events")
    .select("id")
    .eq("id", id);
  const { data: event, error: eventError } = await eventQuery.maybeSingle();
  if (eventError) return fail("Could not verify event. Try again.", 500);
  if (!event) return fail("Event not found", 404);

  // Never remove event records that have dependent operational data. This is an
  // application guard; database foreign keys are still needed against races.
  const related = await Promise.all([
    client.from("contestants").select("id", { count: "exact", head: true }).eq("event_id", id),
    client.from("contest_categories").select("id", { count: "exact", head: true }).eq("event_id", id),
    client.from("transactions").select("id", { count: "exact", head: true }).eq("event_id", id),
    client.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", id),
  ]);
  if (related.some((result) => result.error)) {
    console.error("Could not check event dependencies before deletion", id);
    return fail("Could not verify whether this event has related data. Try again.", 500);
  }
  if (related.some((result) => (result.count ?? 0) > 0)) {
    return fail("This event has categories, contestants, payments, or tickets and cannot be deleted. Set it to draft instead.", 409);
  }

  let deleteQuery = client.from("events").delete().eq("id", id);
  const { data: deleted, error } = await deleteQuery.select("id").maybeSingle();
  if (error) return fail("Could not delete event. Try again.", 409);
  if (!deleted) return fail("Event not found", 404);
  return NextResponse.json({ ok: true });
}
