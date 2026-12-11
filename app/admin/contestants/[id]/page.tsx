import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";
import AdminContestantForm from "@/components/AdminContestantForm";

async function EditContestant({ params }: { params: Promise<{ id: string }> }) {
  const context = await requireAdminOrOrganizer();
  const client = supabaseAdmin;
  const { id } = await params;
  const { data: c, error } = await client
    .from("contestants")
    .select("id, name, photo_url, phone, event_id, category_id")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Could not load contestant for editing", error.message);
    return <p role="alert" className="text-red-300">Contestant details could not be loaded. Please try again.</p>;
  }
  if (!c) notFound();
  const { data: categories, error: categoriesError } = await client
    .from("contest_categories")
    .select("id, name")
    .eq("event_id", c.event_id)
    .order("sort_order");
  if (categoriesError) {
    console.error("Could not load contestant categories", categoriesError.message);
    return <p role="alert" className="text-red-300">Contestant categories could not be loaded. Please try again.</p>;
  }
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold">Edit contestant</h1>
      <AdminContestantForm contestant={c} categories={categories ?? []} />
    </>
  );
}

export default function EditContestantPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading...</p>}>
      <EditContestant params={params} />
    </Suspense>
  );
}
