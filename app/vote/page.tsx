import { Suspense } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export const metadata = { title: "Voting" };

async function VotingEvents() {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, title, image_url, vote_price, voting_ends_at, starts_at")
    .eq("status", "published")
    .not("vote_price", "is", null)
    .order("starts_at");
  const voteEvents = events ?? [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#e1c477]">Voting</p>
      <h1 className="mt-2 text-4xl font-bold">Support your favourite</h1>
      <p className="mt-3 text-zinc-400">Choose a competition to see contestants and check voting availability.</p>
      {error ? (
        <p role="alert" className="mt-8 text-red-300">Voting events are temporarily unavailable. Please try again shortly.</p>
      ) : !voteEvents.length ? (
        <p className="mt-8 text-zinc-400">There are no voting events yet.</p>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {voteEvents.map((event) => (
            <article key={event.id} className="group overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 transition duration-300 hover:-translate-y-1 hover:border-[#d8b66a]/50 hover:shadow-[0_24px_60px_rgb(216_182_106_/_12%)]">
              {event.image_url && <img src={event.image_url} alt="" className="h-48 w-full object-cover" />}
              <div className="p-5">
                <span className="rounded-full bg-purple-900/70 px-3 py-1 text-xs font-semibold text-purple-200">VOTING EVENT</span>
                <h2 className="mt-3 text-xl font-semibold">{event.title}</h2>
                <p className="mt-2 text-sm text-zinc-400">KES {Number(event.vote_price).toLocaleString()} per vote</p>
                {event.voting_ends_at && <p className="mt-1 text-sm text-zinc-400">Voting closes {new Date(event.voting_ends_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}</p>}
                <Link href={`/vote/${event.id}`} className="mt-5 inline-flex w-full justify-center rounded-xl border border-[#d8b66a]/60 px-4 py-3 font-semibold text-[#e1c477] transition hover:bg-[#d8b66a]/10">
                  View contestants and vote
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function VotingPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-12 text-zinc-400">Loading voting events...</p>}>
      <VotingEvents />
    </Suspense>
  );
}
