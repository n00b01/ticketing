import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";
import LogoutButton from "@/components/LogoutButton";

async function OrganizerDashboardContent() {
  const context = await requireAdminOrOrganizer();
  if (context.role === "admin") redirect("/admin");

  const { data: events, error } = await supabaseAdmin
    .from("events")
    .select("id, title, status, starts_at, venue")
    .order("starts_at", { ascending: false });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Organizer dashboard</h1>
          <p className="mt-2 text-zinc-400">Manage the shared events, contestants, categories and payment activity workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/admin/events/new" className="rounded-lg bg-[#d8b66a] px-4 py-2 font-semibold text-zinc-950">Create event</Link>
          <LogoutButton />
        </div>
      </div>
      <nav aria-label="Organizer tools" className="mt-6 grid gap-3 sm:grid-cols-3">
        <Link href="/admin/events" className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 font-medium hover:border-[#d8b66a]/50">Manage events</Link>
        <Link href="/admin/contestants" className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 font-medium hover:border-[#d8b66a]/50">Contestants and categories</Link>
        <Link href="/admin/payments" className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 font-medium hover:border-[#d8b66a]/50">Payment activity</Link>
      </nav>
      {error ? (
        <p role="alert" className="mt-6 text-red-300">Your events could not be loaded. Please try again.</p>
      ) : !events?.length ? (
        <p className="mt-6 text-zinc-400">No events have been created yet.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article key={event.id} className="rounded-xl bg-zinc-900 p-5">
              <h2 className="font-semibold">{event.title}</h2>
              <p className="mt-2 text-sm text-zinc-400">{new Date(event.starts_at).toLocaleDateString("en-KE")} · {event.status}</p>
              {event.venue && <p className="mt-1 text-sm text-zinc-400">{event.venue}</p>}
              <Link href={`/admin/events/${event.id}`} className="mt-4 inline-block text-[#e1c477]">Manage event</Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function OrganizerDashboard() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-8 text-zinc-400">Loading organizer dashboard...</p>}>
      <OrganizerDashboardContent />
    </Suspense>
  );
}
