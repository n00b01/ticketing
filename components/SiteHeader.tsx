import Link from "next/link";
import { SITE } from "@/lib/site";

const links = [
  { href: "/events", label: "Events" },
  { href: "/tickets", label: "Tickets" },
  { href: "/vote", label: "Voting" },
  { href: "/my-tickets", label: "My Tickets" },
];

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09080b]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:gap-4">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-wide sm:gap-3 sm:text-lg">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-[#d8b66a]/40 bg-[#d8b66a]/10 font-serif text-[#e1c477]">C</span>
          <span>{SITE.name}</span>
        </Link>
        <details className="relative sm:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-[#d8b66a]/70 bg-[#d8b66a] px-3 py-2 text-sm font-semibold text-zinc-950 shadow-[0_8px_24px_rgb(216_182_106_/_18%)] transition hover:bg-[#e8ce8e] focus-visible:outline-[#d8b66a]">
            <span aria-hidden="true" className="text-base leading-none">+</span>
            Explore
          </summary>
          <nav aria-label="Main navigation" className="absolute right-0 top-full mt-2 flex min-w-56 flex-col gap-1 rounded-2xl border border-[#d8b66a]/35 bg-[#151217] p-2 text-sm text-zinc-200 shadow-2xl shadow-black/50">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="rounded-xl px-3 py-3 transition hover:bg-[#d8b66a]/15 hover:text-[#f0d58f]">
                {link.label}
              </Link>
            ))}
          </nav>
        </details>
        <nav aria-label="Main navigation" className="hidden items-center gap-3 text-sm text-zinc-300 sm:flex sm:gap-6">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="shrink-0 rounded-lg border border-white/10 px-2.5 py-2 transition hover:border-[#d8b66a]/60 hover:bg-white/5 sm:px-4">
              {l.label}
            </Link>
          ))}
        </nav>
        <Link href="/login" className="shrink-0 rounded-xl bg-[#d8b66a] px-3 py-2 text-sm font-semibold text-zinc-950 shadow-[0_8px_24px_rgb(216_182_106_/_18%)] transition hover:-translate-y-0.5 hover:bg-[#e8ce8e] sm:px-4">
          Organizer
        </Link>
      </div>
    </header>
  );
}
