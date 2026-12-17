import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveImageUrl } from "@/lib/resolve-image-url";

type Leader = {
  id: string;
  name: string;
  photo_url: string | null;
  vote_total: number | null;
};

type LeaderboardEntry = Leader & {
  eventId: string;
  eventTitle: string;
  categoryId: string;
  categoryName: string;
  votes: number;
};

export default async function CategoryLeaderboard() {
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id, title")
    .eq("status", "published")
    .not("vote_price", "is", null);

  if (eventsError) {
    console.error("Could not load leaderboard events", eventsError.message);
    return (
      <LeaderboardSection>
        <p role="alert" className="text-red-300">The leaderboard is temporarily unavailable.</p>
      </LeaderboardSection>
    );
  }

  const eventIds = (events ?? []).map((event) => event.id);
  if (!eventIds.length) {
    return (
      <LeaderboardSection>
        <p className="text-zinc-400">Category leaders will appear here when voting opens.</p>
      </LeaderboardSection>
    );
  }

  const [{ data: categories, error: categoriesError }, { data: contestants, error: contestantsError }] =
    await Promise.all([
      supabase
        .from("contest_categories")
        .select("id, event_id, name")
        .in("event_id", eventIds),
      supabase
        .from("contestants")
        .select("id, event_id, category_id, name, photo_url, vote_total")
        .in("event_id", eventIds)
        .eq("status", "approved")
        .order("vote_total", { ascending: false })
        .order("name", { ascending: true }),
    ]);

  if (categoriesError || contestantsError) {
    console.error("Could not load category leaders", categoriesError?.message, contestantsError?.message);
    return (
      <LeaderboardSection>
        <p role="alert" className="text-red-300">The leaderboard is temporarily unavailable.</p>
      </LeaderboardSection>
    );
  }

  const eventsById = new Map((events ?? []).map((event) => [event.id, event.title] as const));
  const leadersByCategory = new Map<string, Leader>();
  for (const contestant of contestants ?? []) {
    if (!contestant.category_id) continue;
    const votes = Number(contestant.vote_total ?? 0);
    if (votes < 1) continue;
    const currentLeader = leadersByCategory.get(contestant.category_id);
    if (!currentLeader || votes > Number(currentLeader.vote_total ?? 0)) {
      leadersByCategory.set(contestant.category_id, contestant);
    }
  }

  const leaderboard: LeaderboardEntry[] = (categories ?? [])
    .flatMap((category) => {
      const leader = leadersByCategory.get(category.id);
      const eventTitle = eventsById.get(category.event_id);
      if (!leader || !eventTitle) return [];
      return [{
        ...leader,
        eventId: category.event_id,
        eventTitle,
        categoryId: category.id,
        categoryName: category.name,
        votes: Number(leader.vote_total ?? 0),
      }];
    })
    .sort((a, b) =>
      b.votes - a.votes ||
      a.eventTitle.localeCompare(b.eventTitle) ||
      a.categoryName.localeCompare(b.categoryName)
    );

  return (
    <LeaderboardSection>
      {!leaderboard.length ? (
        <p className="text-zinc-400">The leaderboard will appear once contestants receive votes.</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {leaderboard.map((entry, index) => (
            <li key={entry.categoryId} className="rounded-2xl border border-white/10 bg-zinc-900/80 p-4 transition hover:border-[#d8b66a]/40">
              <div className="flex items-center gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ${index === 0 ? "bg-[#d8b66a] text-zinc-950" : "bg-zinc-800 text-zinc-300"}`}>
                  {index + 1}
                </span>
                {entry.photo_url ? (
                  <img src={resolveImageUrl(entry.photo_url) ?? undefined} alt={entry.name} className="h-14 w-14 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-zinc-800 text-xl font-semibold text-zinc-400">
                    {entry.name.charAt(0)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{entry.name}</p>
                  <p className="truncate text-sm text-[#f0d58f]">{entry.categoryName}</p>
                  <p className="truncate text-xs text-zinc-500">{entry.eventTitle}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="font-semibold text-zinc-200">
                  {entry.votes.toLocaleString()} <span className="text-sm font-normal text-zinc-500">votes</span>
                </p>
                <Link
                  href={`/vote/${entry.eventId}?cat=${entry.categoryId}`}
                  className="rounded-lg border border-[#d8b66a]/50 px-3 py-2 text-xs font-semibold text-[#f0d58f] transition hover:bg-[#d8b66a]/10"
                >
                  View category
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}
    </LeaderboardSection>
  );
}

function LeaderboardSection({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="category-leaderboard-title" className="mx-auto max-w-6xl px-4 py-12">
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#e1c477]">Leading in their categories</p>
        <h2 id="category-leaderboard-title" className="mt-2 text-3xl font-bold">Contestant leaderboard</h2>
        <p className="mt-2 text-sm text-zinc-400">The top contestant from each category, ranked by votes.</p>
      </div>
      {children}
    </section>
  );
}
