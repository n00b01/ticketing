import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { resolveImageUrl } from "@/lib/resolve-image-url";
import CheckoutButton from "@/components/CheckoutButton";

async function EventDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, title, image_url, starts_at, venue, description, ticket_price, vote_price, voting_ends_at")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();

  if (eventError) {
    console.error("Could not load public event", eventError.message);
    return <p role="alert" className="rounded-xl bg-zinc-900 p-5 text-red-300">This event is temporarily unavailable. Please try again shortly.</p>;
  }
  if (!event) notFound();

  const prizeMatch = event.description?.match(/(?:^|\n)\s*grand\s+prize\s*[:\-–—]\s*([^\r\n]+)/i);
  const grandPrize = prizeMatch?.[1]?.trim();
  const eventDescription = prizeMatch && event.description
    ? event.description.replace(prizeMatch[0], "").trim()
    : event.description;

  const { data: contestants, error: contestantsError } = await supabase
    .from("contestants")
    .select("id, name, photo_url, vote_total")
    .eq("event_id", id)
    .eq("status", "approved")
    .order("vote_total", { ascending: false });

  const ranked = contestants ?? [];
  const votingOpen =
    event.vote_price && event.voting_ends_at && new Date(event.voting_ends_at) > new Date();

  return (
    <>
      <div className="flex min-h-64 max-h-[70vh] w-full justify-center overflow-hidden rounded-2xl bg-zinc-950">
        {event.image_url && (
          <img src={resolveImageUrl(event.image_url) ?? undefined} alt={event.title} className="h-auto max-h-[70vh] w-auto max-w-full object-contain" />
        )}
      </div>

      <h1 className="mt-6 text-4xl font-bold">{event.title}</h1>
      <p className="mt-2 text-zinc-400">
        {new Date(event.starts_at).toLocaleString("en-KE", { dateStyle: "full", timeStyle: "short" })}
      </p>
      {event.venue && <p className="mt-1 text-zinc-400">Venue: {event.venue}</p>}
      {grandPrize && (
        <section className="mt-6 overflow-hidden rounded-2xl border border-[#e1c477]/60 bg-gradient-to-br from-[#d8b66a]/20 via-[#d8b66a]/10 to-zinc-900 p-5 shadow-[0_16px_48px_rgb(216_182_106_/_12%)] sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f0d58f]">Grand prize</p>
              <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">{grandPrize}</p>
            </div>
            <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[#f0d58f]/40 bg-black/20 text-2xl text-[#f0d58f]">★</span>
          </div>
        </section>
      )}
      {eventDescription && <p className="mt-4 text-zinc-300">{eventDescription}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <CheckoutButton
          eventId={event.id}
          type="ticket"
          unitPrice={Number(event.ticket_price)}
          label={`Buy ticket · KES ${Number(event.ticket_price).toLocaleString()}`}
          className="rounded-lg bg-[#d8b66a] px-6 py-3 font-semibold text-zinc-950"
        />
        {event.vote_price && (
          <Link
            href={`/vote/${event.id}`}
            className="rounded-lg border border-zinc-700 px-6 py-3 font-medium"
          >
            Go to voting page
          </Link>
        )}
        <Link
          href={`/register/${event.id}`}
          className="rounded-lg border border-[#d8b66a]/40 px-6 py-3 font-medium text-[#e1c477] hover:bg-[#d8b66a]/10"
        >
          Register as contestant
        </Link>
      </div>

      {contestantsError ? (
        <p role="alert" className="mt-10 rounded-xl bg-zinc-900 p-5 text-red-300">Contestant profiles are temporarily unavailable.</p>
      ) : ranked.length > 0 ? (
        <section className="mt-12">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold">Contestants</h2>
            {votingOpen ? (
              <span className="rounded-full bg-purple-600 px-2 py-1 text-xs">VOTING OPEN</span>
            ) : (
              <span className="rounded-full bg-zinc-700 px-2 py-1 text-xs">VOTING CLOSED</span>
            )}
          </div>
          <ul className="mt-4 space-y-3">
            {ranked.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-zinc-900 p-4 sm:flex-nowrap sm:gap-4">
                <span className="w-6 text-zinc-500">{i + 1}</span>
                {c.photo_url ? (
                  // Public Supabase Storage URLs are used for contestant portraits.
                  <img src={resolveImageUrl(c.photo_url) ?? undefined} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-zinc-800 text-lg font-semibold text-zinc-400">{c.name.charAt(0)}</span>
                )}
                <span className="min-w-28 flex-1 font-medium">{c.name}</span>
                <span className="text-zinc-400">{Number(c.vote_total ?? 0)} votes</span>
                {votingOpen && (
                  <CheckoutButton
                    eventId={event.id}
                    type="vote"
                    unitPrice={Number(event.vote_price)}
                    contestantId={c.id}
                    contestantName={c.name}
                    label={`Vote · KES ${Number(event.vote_price)}`}
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm"
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-10 rounded-xl bg-zinc-900 p-5 text-zinc-400">Contestant profiles will appear after the organizer approves entries.</p>
      )}
    </>
  );
}

export default function EventPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/events" className="text-sm text-zinc-400 hover:text-white">
        ← All events
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-zinc-400">Loading event...</p>}>
          <EventDetails params={params} />
        </Suspense>
      </div>
    </main>
  );
}
