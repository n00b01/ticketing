import { Suspense } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveImageUrl } from "@/lib/resolve-image-url";

export const metadata = { title: "Contestants" };

async function VotingEvents() {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, title, image_url, vote_price, voting_ends_at, starts_at")
    .eq("status", "published")
    .not("vote_price", "is", null)
    .order("starts_at");
  const voteEvents = events ?? [];
  const eventIds = voteEvents.map((event) => event.id);
  const { data: categories, error: categoriesError } = eventIds.length
    ? await supabase
        .from("contest_categories")
        .select("id, event_id, name")
        .in("event_id", eventIds)
        .order("sort_order")
    : { data: [], error: null };
  const categoriesByEvent = new Map<string, { id: string; name: string }[]>();
  for (const category of categories ?? []) {
    const eventCategories = categoriesByEvent.get(category.event_id) ?? [];
    eventCategories.push({ id: category.id, name: category.name });
    categoriesByEvent.set(category.event_id, eventCategories);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#e1c477]">Contestants</p>
      <h1 className="mt-2 text-4xl font-bold">Meet the contestants</h1>
      <p className="mt-3 text-zinc-400">Browse contestants by event and category, then vote for your favourites.</p>
      {categoriesError && !error && (
        <p role="alert" className="mt-4 text-amber-300">Category links are temporarily unavailable. Open an event to browse its contestants.</p>
      )}
      {error ? (
        <p role="alert" className="mt-8 text-red-300">Contestants are temporarily unavailable. Please try again shortly.</p>
      ) : !voteEvents.length ? (
        <p className="mt-8 text-zinc-400">There are no contestant events yet.</p>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {voteEvents.map((event) => (
            <article key={event.id} className="group overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 transition duration-300 hover:-translate-y-1 hover:border-[#d8b66a]/50 hover:shadow-[0_24px_60px_rgb(216_182_106_/_12%)]">
              {event.image_url && <img src={resolveImageUrl(event.image_url) ?? undefined} alt="" className="h-48 w-full object-cover" />}
              <div className="p-5">
                <span className="rounded-full bg-purple-900/70 px-3 py-1 text-xs font-semibold text-purple-200">CONTESTANTS</span>
                <h2 className="mt-3 text-xl font-semibold">{event.title}</h2>
                <p className="mt-2 text-sm text-zinc-400">KES {Number(event.vote_price).toLocaleString()} per vote</p>
                {event.voting_ends_at && <p className="mt-1 text-sm text-zinc-400">Voting closes {new Date(event.voting_ends_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}</p>}
                {!!categoriesByEvent.get(event.id)?.length && (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Categories</p>
                    <div className="flex flex-wrap gap-2">
                      {categoriesByEvent.get(event.id)?.map((category) => (
                        <Link
                          key={category.id}
                          href={`/vote/${event.id}?cat=${category.id}`}
                          className="rounded-full border border-[#d8b66a]/30 bg-[#d8b66a]/10 px-3 py-1.5 text-xs font-medium text-[#f0d58f] transition hover:bg-[#d8b66a]/20"
                        >
                          {category.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <Link href={`/vote/${event.id}`} className="mt-5 inline-flex w-full justify-center rounded-xl border border-[#d8b66a]/60 px-4 py-3 font-semibold text-[#e1c477] transition hover:bg-[#d8b66a]/10">
                  Browse contestants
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
