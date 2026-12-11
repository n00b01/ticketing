import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { data: tx, error: txError } = await supabaseAdmin
    .from("transactions")
    .select("status, type, failure_reason")
    .eq("id", id)
    .maybeSingle();
  if (txError) return NextResponse.json({ error: "Could not check payment status" }, { status: 500 });
  if (!tx) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    {
      status: tx.status,
      type: tx.type,
      ...(tx.status === "failed" && tx.failure_reason
        ? { failureReason: tx.failure_reason }
        : {}),
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
