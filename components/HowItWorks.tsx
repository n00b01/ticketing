const steps = [
  {
    n: "1",
    title: "Pick an event",
    text: "Browse upcoming events and open the one you want to attend or vote in.",
  },
  {
    n: "2",
    title: "Pay with M-Pesa",
    text: "Enter your number, approve the prompt on your phone, and you're done.",
  },
  {
    n: "3",
    title: "Get your ticket or vote",
    text: "Tickets arrive as QR codes. Votes count instantly on the live leaderboard.",
  },
];

export default function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <h2 className="text-3xl font-bold">How it works</h2>
      <div className="mt-8 grid gap-6 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.n} className="rounded-3xl border border-[#d8b66a]/20 bg-zinc-900/90 p-6 shadow-[0_16px_40px_rgb(0_0_0_/_14%)] transition duration-300 hover:-translate-y-1 hover:border-[#d8b66a]/60 hover:bg-[#211c16]">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#d8b66a] font-semibold text-zinc-950 shadow-[0_8px_20px_rgb(216_182_106_/_22%)]">
              {s.n}
            </span>
            <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm text-zinc-400">{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
