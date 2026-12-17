import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";
import ContestantActions from "@/components/ContestantActions";
import { resolveImageUrl } from "@/lib/resolve-image-url";

async function ContestantsTable() {
  const context = await requireAdminOrOrganizer();
  const client = supabaseAdmin;
  const eventIds: string[] | null = null;
  const [{ data, error }, { data: events, error: eventsError }] = await Promise.all([
    (() => {
        let query = client
          .from("contestants")
          .select("id, name, code, status, vote_total, photo_url, event_id")
          .order("created_at", { ascending: false });
        if (eventIds) query = query.in("event_id", eventIds);
        return query;
      })(),
    (() => {
      let query = client.from("events").select("id, title");
      if (eventIds) query = query.in("id", eventIds);
      return query;
    })(),
  ]);
  if (error || eventsError) {
    console.error("Could not load admin contestants", error?.message, eventsError?.message);
    return <p role="alert" className="text-red-300">Contestant records could not be loaded. Please refresh and try again.</p>;
  }
  const titles = new Map((events ?? []).map((e) => [e.id, e.title]));

  // Pending entries first, so they are never missed
  const rows = [...(data ?? [])].sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending")
  );

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Contestants</h1>
        <Link
          href="/admin/contestants/new"
          className="rounded-lg bg-[#d8b66a] px-4 py-2 font-semibold text-zinc-950"
        >
          Add contestant
        </Link>
      </div>
      {!rows.length ? (
        <p className="mt-6 text-zinc-400">No contestants yet.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {rows.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center gap-4 rounded-xl bg-zinc-900 p-4"
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-zinc-800">
                {c.photo_url && (
                  <img src={resolveImageUrl(c.photo_url) ?? undefined} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-48 flex-1">
                <p className="font-medium">
                  {c.name} {c.code && <span className="text-zinc-500">· {c.code}</span>}
                </p>
                <p className="text-sm text-zinc-400">
                  {titles.get(c.event_id) ?? "Unknown event"} · {Number(c.vote_total ?? 0)} votes
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-1 text-xs ${
                  c.status === "approved" ? "bg-purple-600" : "bg-amber-600"
                }`}
              >
                {c.status}
              </span>
              <Link
                href={`/admin/contestants/${c.id}`}
                className="text-purple-400 hover:text-purple-300"
              >
                Edit
              </Link>
              <ContestantActions id={c.id} name={c.name} pending={c.status === "pending"} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function AdminContestantsPage() {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
      <ContestantsTable />
    </Suspense>
  );
}
