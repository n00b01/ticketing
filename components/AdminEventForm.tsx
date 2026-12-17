"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resolveImageUrl } from "@/lib/resolve-image-url";

export type EventData = {
  id: string;
  title: string;
  description: string | null;
  venue: string | null;
  ticket_price: number | string;
  vote_price: number | string | null;
  starts_at: string;
  voting_ends_at: string | null;
  status: string;
  image_url: string | null;
};

// Shows stored UTC time as Nairobi time (UTC+3) in the date inputs
const toInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 3 * 3600 * 1000).toISOString().slice(0, 16) : "";

export default function AdminEventForm({ event }: { event?: EventData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (event) fd.set("id", event.id);
    try {
      const res = await fetch("/api/admin/events", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        setBusy(false);
        return;
      }
      router.push("/admin/events");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  const input =
    "mt-1 w-full rounded-lg bg-zinc-800 px-3 py-2 outline-none ring-1 ring-zinc-700 focus:ring-purple-600";
  const label = "text-sm text-zinc-400";

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <div>
        <label className={label}>Title</label>
        <input name="title" defaultValue={event?.title ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Description (put the prize money here)</label>
        <textarea
          name="description"
          rows={4}
          defaultValue={event?.description ?? ""}
          placeholder="Grand prize: KES 60,000..."
          className={input}
        />
      </div>
      <div>
        <label className={label}>Venue</label>
        <input name="venue" defaultValue={event?.venue ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Event date and time</label>
        <input
          type="datetime-local"
          name="starts_at"
          defaultValue={toInput(event?.starts_at ?? null)}
          className={input}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label}>Ticket price (KES)</label>
          <input
            type="number"
            name="ticket_price"
            defaultValue={event ? Number(event.ticket_price) : ""}
            className={input}
          />
        </div>
        <div>
          <label className={label}>Vote price (KES, empty = no voting)</label>
          <input
            type="number"
            name="vote_price"
            defaultValue={event?.vote_price ? Number(event.vote_price) : ""}
            className={input}
          />
        </div>
      </div>
      <div>
        <label className={label}>Voting ends</label>
        <input
          type="datetime-local"
          name="voting_ends_at"
          defaultValue={toInput(event?.voting_ends_at ?? null)}
          className={input}
        />
      </div>
      <div>
        <label className={label}>Status</label>
        <select name="status" defaultValue={event?.status ?? "draft"} className={input}>
          <option value="draft">Draft (hidden)</option>
          <option value="published">Published (live)</option>
        </select>
      </div>
      <div>
        <label className={label}>Poster (image, max 4 MB)</label>
        {event?.image_url && (
          <img src={resolveImageUrl(event.image_url) ?? undefined} alt="" className="mt-2 h-32 rounded-lg object-cover" />
        )}
        <input type="file" name="poster" accept="image/*" className={input} />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button
        disabled={busy}
        className="w-full rounded-lg bg-[#d8b66a] py-3 font-semibold text-zinc-950 disabled:opacity-50"
      >
        {busy ? "Saving..." : event ? "Save changes" : "Create event"}
      </button>
    </form>
  );
}
