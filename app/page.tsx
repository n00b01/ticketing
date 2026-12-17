import { Suspense } from "react";
import { supabase } from "@/lib/supabase";
import EventCard from "@/components/EventCard";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import CategoryLeaderboard from "@/components/CategoryLeaderboard";

async function EventList() {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, title, image_url, ticket_price, vote_price, starts_at, voting_ends_at, venue")
    .eq("status", "published")
    .order("starts_at");

  if (error) {
    console.error("Could not load homepage events", error);
    return <p role="alert" className="text-red-300">Events are temporarily unavailable. Please try again shortly.</p>;
  }
  if (!events?.length) return <p className="text-zinc-400">No events yet.</p>;

  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => (
        <EventCard key={e.id} e={e} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-12 text-zinc-400">Loading contestant leaderboard...</p>}>
        <CategoryLeaderboard />
      </Suspense>
      <section id="events" className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-8 text-3xl font-bold">Upcoming events</h2>
        <Suspense fallback={<p className="text-zinc-400">Loading events...</p>}>
          <EventList />
        </Suspense>
      </section>
      <HowItWorks />
    </>
  );
}
