import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";

async function PaymentsTable() {
  const context = await requireAdminOrOrganizer();
  const client = supabaseAdmin;
  const eventIds: string[] | null = null;
  const [{ data: transactions, error }, { data: events, error: eventsError }] = await Promise.all([
    (() => {
        let query = client
          .from("transactions")
          .select("id, event_id, type, quantity, amount, phone, status, provider_ref, created_at")
          .order("created_at", { ascending: false })
          .limit(100);
        if (eventIds) query = query.in("event_id", eventIds);
        return query;
      })(),
    (() => {
      let query = client.from("events").select("id, title");
      if (eventIds) query = query.in("id", eventIds);
      return query;
    })(),
  ]);

  if (error || eventsError) {
    console.error("Could not load admin payment report", error?.message, eventsError?.message);
    return <p role="alert" className="mt-6 text-sm text-red-300">Payments could not be loaded. Please try again.</p>;
  }
  const titles = new Map((events ?? []).map((event) => [event.id, event.title]));

  return (
    <>
      <h1 className="text-3xl font-bold">Payments</h1>
      <p className="mt-2 text-sm text-zinc-400">Recent payment attempts. A pending request is not a confirmed payment.</p>
      {!transactions?.length ? (
        <p className="mt-6 text-zinc-400">No payment attempts yet.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-white/[0.04] text-xs uppercase tracking-wide text-zinc-400">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {transactions.map((transaction) => (
                <tr key={transaction.id} className="text-zinc-200">
                  <td className="px-4 py-3 font-mono text-xs" title={`${transaction.id} · ${transaction.provider_ref ?? "No provider reference"}`}>
                    {String(transaction.id).slice(0, 8)}
                  </td>
                  <td className="px-4 py-3">{titles.get(transaction.event_id) ?? "Unknown event"}</td>
                  <td className="px-4 py-3">{transaction.phone}</td>
                  <td className="px-4 py-3 capitalize">{transaction.quantity} {transaction.type}{Number(transaction.quantity) === 1 ? "" : "s"}</td>
                  <td className="px-4 py-3">KES {Number(transaction.amount).toLocaleString("en-KE")}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${transaction.status === "completed" ? "bg-emerald-900/60 text-emerald-200" : transaction.status === "failed" ? "bg-red-950 text-red-200" : "bg-amber-950 text-amber-200"}`}>
                      {transaction.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-400">
                    {new Date(transaction.created_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<p className="text-zinc-400">Loading payments...</p>}>
      <PaymentsTable />
    </Suspense>
  );
}
