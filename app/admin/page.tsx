import { Suspense } from "react";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";

async function sumPaginated(
  client: typeof supabaseAdmin,
  table: "contestants" | "transactions",
  column: "vote_total" | "amount",
  eventIds: string[] | null
) {
  if (eventIds && !eventIds.length) return { total: 0, error: null };
  const pageSize = 1000;
  let offset = 0;
  let total = 0;
  while (true) {
    let query = client
      .from(table)
      .select(column)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (table === "transactions") query = query.eq("status", "completed");
    if (eventIds) query = query.in("event_id", eventIds);
    const { data, error } = await query;
    if (error) return { total: 0, error };
    for (const row of data ?? []) {
      const value = column === "vote_total"
        ? (row as { vote_total: number | null }).vote_total
        : (row as { amount: number | null }).amount;
      total += Number(value ?? 0);
    }
    if (!data || data.length < pageSize) return { total, error: null };
    offset += data.length;
  }
}

async function Stats() {
  const context = await requireAdminOrOrganizer();
  if (context.role === "organizer") redirect("/organizer");
  const client = supabaseAdmin;
  const eventIds: string[] | null = null;

  const [events, tickets, votes, revenue] = await Promise.all([
    client.from("events").select("id", { count: "exact", head: true }),
    client.from("tickets").select("id", { count: "exact", head: true }),
    sumPaginated(client, "contestants", "vote_total", eventIds),
    sumPaginated(client, "transactions", "amount", eventIds),
  ]);

  if (events.error || tickets.error || votes.error || revenue.error) {
    console.error("Could not load all admin dashboard metrics", {
      events: events.error?.message,
      tickets: tickets.error?.message,
      contestants: votes.error?.message,
      payments: revenue.error?.message,
    });
    return <p role="alert" className="text-red-300">Dashboard data could not be loaded. Please refresh and try again.</p>;
  }

  const cards = [
    { label: "Events", value: String(events.count ?? 0) },
    { label: "Tickets sold", value: String(tickets.count ?? 0) },
    { label: "Votes", value: votes.total.toLocaleString() },
    { label: "Payments received", value: `KES ${revenue.total.toLocaleString()}` },
  ];

  return (
    <>
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">{c.label}</p>
            <p className="mt-2 text-2xl font-bold">{c.value}</p>
          </div>
        ))}
      </div>
    </>
  );
}

export default function AdminHome() {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
      <Stats />
    </Suspense>
  );
}
