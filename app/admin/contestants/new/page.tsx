import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";
import AdminContestantForm from "@/components/AdminContestantForm";

async function NewContestant() {
  const context = await requireAdminOrOrganizer();
  const query = supabaseAdmin
    .from("events")
    .select("id, title")
    .order("starts_at", { ascending: false });
  const { data: events } = await query;
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold">Add contestant</h1>
      <AdminContestantForm events={events ?? []} />
    </>
  );
}

export default function NewContestantPage() {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
      <NewContestant />
    </Suspense>
  );
}
