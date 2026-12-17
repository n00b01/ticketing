import { Suspense } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveImageUrl } from "@/lib/resolve-image-url";

export const metadata = { title: "Tickets" };

async function TicketEvents() {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, title, image_url, ticket_price, starts_at, venue")
    .eq("status", "published")
    .order("starts_at");

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#e1c477]">Tickets</p>
      <h1 className="mt-2 text-4xl font-bold">Choose an event</h1>
      <p className="mt-3 text-zinc-400">Buy entry tickets and receive a QR code after M-Pesa confirms payment.</p>
      {error ? (
        <p role="alert" className="mt-8 text-red-300">Events are temporarily unavailable. Please try again shortly.</p>
      ) : !events?.length ? (
        <p className="mt-8 text-zinc-400">There are no published events to buy tickets for yet.</p>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article key={event.id} className="group overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 transition duration-300 hover:-translate-y-1 hover:border-[#d8b66a]/50 hover:shadow-[0_24px_60px_rgb(216_182_106_/_12%)]">
              {event.image_url && <img src={resolveImageUrl(event.image_url) ?? undefined} alt="" className="h-48 w-full object-cover" />}
              <div className="p-5">
                <h2 className="text-xl font-semibold">{event.title}</h2>
                <p className="mt-2 text-sm text-zinc-400">
                  {new Date(event.starts_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}
                  {event.venue ? ` · ${event.venue}` : ""}
                </p>
                <p className="mt-4 text-zinc-300">KES {Number(event.ticket_price).toLocaleString()} per ticket</p>
                <Link href={`/events/${event.id}`} className="mt-5 inline-flex w-full justify-center rounded-xl bg-[#d8b66a] px-4 py-3 font-semibold text-zinc-950 transition hover:bg-[#e8ce8e]">
                  Choose tickets
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-12 text-zinc-400">Loading ticketed events...</p>}>
      <TicketEvents />
    </Suspense>
  );
}
