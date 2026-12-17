"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resolveImageUrl } from "@/lib/resolve-image-url";

type EventOption = { id: string; title: string };
type CategoryOption = { id: string; name: string };
type ContestantData = {
  id: string;
  name: string;
  photo_url: string | null;
  phone: string | null;
  category_id: string | null;
};

export default function AdminContestantForm({
  events,
  contestant,
  categories = [],
}: {
  events?: EventOption[];
  contestant?: ContestantData;
  categories?: CategoryOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (contestant) fd.set("id", contestant.id);
    try {
      const res = await fetch("/api/admin/contestants", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        setBusy(false);
        return;
      }
      router.push("/admin/contestants");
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
    <form onSubmit={submit} className="max-w-md space-y-4">
      {!contestant && (
        <div>
          <label className={label}>Event</label>
          <select name="event_id" defaultValue="" className={input}>
            <option value="">Choose an event</option>
            {(events ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="contestant-name" className={label}>Full name</label>
        <input id="contestant-name" name="name" defaultValue={contestant?.name ?? ""} minLength={2} maxLength={60} required className={input} />
      </div>
      {contestant && (
        <>
          <div>
            <label htmlFor="contestant-phone" className={label}>Phone number</label>
            <input id="contestant-phone" name="phone" type="tel" inputMode="tel" defaultValue={contestant.phone ?? ""} required className={input} />
          </div>
          {categories.length > 0 && (
            <div>
              <label htmlFor="contestant-category" className={label}>Category</label>
              <select id="contestant-category" name="category_id" defaultValue={contestant.category_id ?? ""} className={input}>
                <option value="">No category</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
          )}
        </>
      )}
      <div>
        <label htmlFor="contestant-photo" className={label}>Photo (JPEG, PNG or WebP; max 4 MB)</label>
        {contestant?.photo_url && (
          <img src={resolveImageUrl(contestant.photo_url) ?? undefined} alt="" className="mt-2 h-32 rounded-lg object-cover" />
        )}
        <input id="contestant-photo" type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={input} />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button
        disabled={busy}
        className="w-full rounded-lg bg-[#d8b66a] py-3 font-semibold text-zinc-950 disabled:opacity-50"
      >
        {busy ? "Saving..." : contestant ? "Save changes" : "Add contestant"}
      </button>
    </form>
  );
}
