import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";
import DeleteEventButton from "@/components/DeleteEventButton";

async function EventsTable() {
  const context = await requireAdminOrOrganizer();
  const query = supabaseAdmin
    .from("events")
    .select("id, title, status, starts_at, venue")
    .order("starts_at", { ascending: false });
  const { data: events, error } = await query;

  if (error) {
    console.error("Could not load admin events", error.message);
    return <p role="alert" className="text-red-300">Events could not be loaded. Please refresh and try again.</p>;
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Events</h1>
        <Link href="/admin/events/new" className="rounded-lg bg-[#d8b66a] px-4 py-2 font-semibold text-zinc-950">
          New event
        </Link>
      </div>
      {!events?.length ? (
        <p className="mt-6 text-zinc-400">No events yet.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {events.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap items-center gap-4 rounded-xl bg-zinc-900 p-4"
            >
              <div className="min-w-48 flex-1">
                <p className="font-medium">{e.title}</p>
                <p className="text-sm text-zinc-400">
                  {new Date(e.starts_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}
                  {e.venue ? ` · ${e.venue}` : ""}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-1 text-xs ${
                  e.status === "published" ? "bg-purple-600" : "bg-zinc-700"
                }`}
              >
                {e.status}
              </span>
              <Link href={`/admin/events/${e.id}`} className="text-purple-400 hover:text-purple-300">
                Edit
              </Link>
              <DeleteEventButton id={e.id} title={e.title} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function AdminEventsPage() {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
      <EventsTable />
    </Suspense>
  );
}
