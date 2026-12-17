import Link from "next/link";
import { SITE } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-zinc-800">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-6 px-4 py-10 text-sm text-zinc-400">
        <div>
          <p className="font-serif text-lg font-semibold text-[#e1c477]">{SITE.name}</p>
          <p className="mt-2">{SITE.tagline}</p>
          <p className="mt-1 text-xs uppercase tracking-[0.16em] text-purple-200/70">{SITE.slogan}</p>
        </div>
        <div className="space-y-2">
          <p className="font-semibold text-[#e1c477]">Contact us</p>
          <Link href="/events" className="block hover:text-white">Events</Link>
          {SITE.email && <a href={`mailto:${SITE.email}`} className="block transition-colors hover:text-[#f0d58f]">Email {SITE.email}</a>}
        </div>
      </div>
      <p className="border-t border-zinc-800 py-4 text-center text-xs text-zinc-500">
        © 2026 CrownHub | Engineered by{" "}
        <a
          href="https://github.com/n00b01"
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-300 transition hover:text-[#f0d58f]"
        >
          N00b01
        </a>
      </p>
    </footer>
  );
}
