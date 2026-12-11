import Link from "next/link";
import { SITE } from "@/lib/site";

const perks = ["M-Pesa STK Push", "QR e-tickets", "Live pageant voting"];

export default function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b border-white/5 bg-[radial-gradient(ellipse_at_78%_10%,rgb(108_75_145_/_28%),transparent_42%),radial-gradient(ellipse_at_18%_95%,rgb(216_182_106_/_10%),transparent_40%),#09080b]">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <p className="text-sm font-medium uppercase tracking-[0.24em] text-[#d8b66a]">
          {SITE.name}
        </p>
        <h1 className="mt-5 max-w-3xl font-serif text-5xl font-semibold leading-[1.08] tracking-tight sm:text-7xl">
          Where Beauty Meets <span className="text-[#e1c477]">Opportunity.</span>
        </h1>
        <p className="mt-5 text-sm font-medium uppercase tracking-[0.2em] text-purple-200/80">
          {SITE.slogan}
        </p>
        <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-300">
          Discover pageants, celebrate remarkable talent, and support your favourite contestants.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/events"
            className="rounded-lg bg-[#d8b66a] px-6 py-3 font-semibold text-zinc-950 transition hover:bg-[#e8ce8e]"
          >
            Discover events
          </Link>
        </div>

        <ul className="mt-10 flex flex-wrap gap-3 text-sm text-zinc-300">
          {perks.map((p) => (
            <li key={p} className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5">
              {p}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
