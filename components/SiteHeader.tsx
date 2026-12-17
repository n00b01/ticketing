import Link from "next/link";
import MobileExploreMenu from "@/components/MobileExploreMenu";
import { SITE } from "@/lib/site";

const links = [
  { href: "/events", label: "Events" },
  { href: "/tickets", label: "Tickets" },
  { href: "/vote", label: "Contestants" },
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
        <MobileExploreMenu links={links} />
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
