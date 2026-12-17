import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { resolveImageUrl } from "@/lib/resolve-image-url";
import CheckoutButton from "@/components/CheckoutButton";
import Countdown from "@/components/Countdown";

type Params = Promise<{ id: string }>;
type Search = Promise<{ cat?: string | string[]; q?: string | string[] }>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function VoteView({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const sp = await searchParams;
  const catId = first(sp.cat);
  const term = (first(sp.q) ?? "").trim().slice(0, 60).toLowerCase();

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, title, vote_price, voting_ends_at, status")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();
  if (eventError) {
    console.error("Could not load voting event", eventError.message);
    return <p role="alert" className="rounded-xl bg-zinc-900 p-5 text-red-300">Voting is temporarily unavailable. Please try again shortly.</p>;
  }
  if (!event) notFound();

  const { data: categories, error: categoriesError } = await supabase
    .from("contest_categories")
    .select("id, name")
    .eq("event_id", id)
    .order("sort_order");

  const { data: all, error: contestantsError } = await supabase
    .from("contestants")
    .select("id, name, photo_url, category_id, code, vote_total")
    .eq("event_id", id)
    .eq("status", "approved")
    .order("vote_total", { ascending: false });

  if (categoriesError || contestantsError) {
    console.error("Could not load public voting data", categoriesError?.message, contestantsError?.message);
    return <p role="alert" className="rounded-xl bg-zinc-900 p-5 text-red-300">Contestant voting data is temporarily unavailable. Please try again shortly.</p>;
  }

  const inCategory = (all ?? []).filter((c) => !catId || c.category_id === catId);
  const categoryNames = new Map(
    (categories ?? []).map((category) => [category.id, category.name] as const)
  );
  const total = inCategory.reduce((sum, c) => sum + Number(c.vote_total ?? 0), 0);
  const contestants = term
    ? inCategory.filter(
        (c) =>
          c.name.toLowerCase().includes(term) || (c.code ?? "").toLowerCase().includes(term)
      )
    : inCategory;

  const votingOpen =
    !!event.vote_price && !!event.voting_ends_at && new Date(event.voting_ends_at) > new Date();

  return (
    <>
      <Link href={`/events/${event.id}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to event
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold sm:text-4xl">{event.title}</h1>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            votingOpen ? "bg-purple-600" : "bg-zinc-800 text-zinc-400"
          }`}
        >
          {votingOpen ? "VOTING OPEN" : "VOTING CLOSED"}
        </span>
      </div>
      <p className="mt-2 text-zinc-400">
        {event.vote_price ? `KES ${Number(event.vote_price).toLocaleString()} per vote` : ""}
        {event.voting_ends_at &&
          ` · ends ${new Date(event.voting_ends_at).toLocaleString("en-KE", {
            dateStyle: "medium",
            timeStyle: "short",
          })}`}
      </p>

      {votingOpen && event.voting_ends_at && (
        <div className="mt-6">
          <Countdown endsAt={event.voting_ends_at} />
        </div>
      )}

      {!!categories?.length && (
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href={`/vote/${id}`}
            className={`rounded-full px-4 py-1.5 text-sm ${
              !catId ? "bg-purple-600" : "border border-zinc-700"
            }`}
          >
            All
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/vote/${id}?cat=${c.id}`}
              className={`rounded-full px-4 py-1.5 text-sm ${
                catId === c.id ? "bg-purple-600" : "border border-zinc-700"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </div>
      )}

      <form action={`/vote/${id}`} className="mt-6 flex gap-3">
        {catId && <input type="hidden" name="cat" value={catId} />}
        <input
          name="q"
          defaultValue={first(sp.q) ?? ""}
          placeholder="Search by name or code, e.g. MS01"
          className="w-full max-w-md rounded-lg bg-zinc-900 px-4 py-2 outline-none ring-1 ring-zinc-800 focus:ring-purple-600"
        />
        <button className="rounded-lg bg-[#d8b66a] px-5 py-2 font-semibold text-zinc-950">Search</button>
        {term && (
          <Link
            href={catId ? `/vote/${id}?cat=${catId}` : `/vote/${id}`}
            className="rounded-lg border border-zinc-700 px-4 py-2"
          >
            Clear
          </Link>
        )}
      </form>

      {!contestants.length ? (
        <p className="mt-10 text-zinc-400">
          {term ? `No contestant matches "${term}".` : "No contestants to show yet."}
        </p>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {contestants.map((c) => {
            const votes = Number(c.vote_total ?? 0);
            const share = total ? Math.round((votes / total) * 100) : 0;
            return (
              <article key={c.id} className="overflow-hidden rounded-2xl bg-zinc-900">
                <div className="relative aspect-square w-full bg-zinc-800">
                  {c.photo_url ? (
                    <img src={resolveImageUrl(c.photo_url) ?? undefined} alt={c.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-5xl font-bold text-zinc-600">
                      {c.name.charAt(0)}
                    </div>
                  )}
                  {c.code && (
                    <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2 py-1 text-xs font-medium">
                      {c.code}
                    </span>
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{c.name}</h3>
                    {c.category_id && categoryNames.get(c.category_id) && (
                      <span className="rounded-full border border-[#d8b66a]/30 bg-[#d8b66a]/10 px-2.5 py-1 text-xs font-medium text-[#f0d58f]">
                        {categoryNames.get(c.category_id)}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex justify-between text-sm text-zinc-400">
                      <span>{votes.toLocaleString()} votes</span>
                      <span>{share}%</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-zinc-800">
                      <div className="h-2 rounded-full bg-[#d8b66a]" style={{ width: `${share}%` }} />
                    </div>
                  </div>
                  {votingOpen ? (
                    <CheckoutButton
                      eventId={event.id}
                      type="vote"
                      unitPrice={Number(event.vote_price)}
                      contestantId={c.id}
                      contestantName={c.name}
                      label={`Vote · KES ${Number(event.vote_price)}`}
                      className="w-full rounded-lg bg-[#d8b66a] py-2 font-semibold text-zinc-950"
                    />
                  ) : (
                    <p className="text-center text-sm text-zinc-500">Voting closed</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export default function VotePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
        <VoteView params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
