import Link from "next/link";
import { resolveImageUrl } from "@/lib/resolve-image-url";

export type EventCardData = {
  id: string;
  title: string;
  image_url: string | null;
  ticket_price: number | string;
  vote_price: number | string | null;
  starts_at: string;
  voting_ends_at: string | null;
  venue?: string | null;
};

export default function EventCard({ e }: { e: EventCardData }) {
  const votingOpen =
    e.vote_price && e.voting_ends_at && new Date(e.voting_ends_at) > new Date();

  return (
    <article className="group overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/95 shadow-[0_18px_50px_rgb(0_0_0_/_18%)] transition duration-300 hover:-translate-y-1 hover:border-[#d8b66a]/50 hover:shadow-[0_24px_60px_rgb(216_182_106_/_12%)]">
      <div className={`${e.image_url ? "aspect-[3/4]" : "h-48"} w-full overflow-hidden bg-zinc-950`}>
        {e.image_url && (
          <img src={resolveImageUrl(e.image_url) ?? undefined} alt={e.title} className="h-full w-full object-contain" />
        )}
      </div>
      <div className="space-y-2 p-4">
        {votingOpen && (
          <span className="rounded-full bg-[#d8b66a] px-2 py-1 text-xs font-semibold text-zinc-950">VOTING OPEN</span>
        )}
        <h2 className="text-xl font-semibold transition-colors group-hover:text-[#f0d58f]">
          <Link href={`/events/${e.id}`}>{e.title}</Link>
        </h2>
        <p className="text-sm text-zinc-400">
          {new Date(e.starts_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}
          {e.venue ? ` · ${e.venue}` : ""}
        </p>
        <p className="text-sm text-zinc-400">
          Ticket: KES {Number(e.ticket_price).toLocaleString()}
        </p>
        <div className="flex gap-2 pt-2">
          <Link
            href={`/events/${e.id}`}
            className="flex-1 rounded-xl bg-[#d8b66a] py-2 text-center font-semibold text-zinc-950 transition hover:bg-[#e8ce8e]"
          >
            Buy ticket
          </Link>
          {e.vote_price && (
            <Link
              href={`/vote/${e.id}`}
              className="flex-1 rounded-xl border border-zinc-700 py-2 text-center transition hover:border-[#d8b66a]/70 hover:bg-[#d8b66a]/10"
            >
              Vote
            </Link>
          )}
        </div>
        <Link href={`/register/${e.id}`} className="inline-block pt-2 text-sm text-[#e1c477] hover:text-white">
          Register as contestant
        </Link>
      </div>
    </article>
  );
}
