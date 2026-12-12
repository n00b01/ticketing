"use client";

import Link from "next/link";
import { useState } from "react";

type NavItem = { href: string; label: string };

export default function MobileExploreMenu({ links }: { links: NavItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-explore-menu"
        onClick={() => setOpen((current) => !current)}
        className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#d8b66a]/70 bg-[#d8b66a] px-3 py-2 text-sm font-semibold text-zinc-950 shadow-[0_8px_24px_rgb(216_182_106_/_18%)] transition hover:bg-[#e8ce8e] focus-visible:outline-[#d8b66a]"
      >
        <span aria-hidden="true" className="text-base leading-none">{open ? "×" : "+"}</span>
        Explore
      </button>
      <nav
        id="mobile-explore-menu"
        aria-label="Main navigation"
        aria-hidden={!open}
        className={`absolute right-0 top-full z-50 mt-2 flex min-w-56 origin-top-right flex-col gap-1 rounded-2xl border border-[#d8b66a]/35 bg-[#151217] p-2 text-sm text-zinc-200 shadow-2xl shadow-black/50 transition-[opacity,transform,visibility] duration-200 ease-out ${
          open
            ? "visible translate-y-0 scale-100 opacity-100"
            : "invisible pointer-events-none -translate-y-2 scale-95 opacity-0"
        }`}
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="rounded-xl px-3 py-3 transition hover:bg-[#d8b66a]/15 hover:text-[#f0d58f]"
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
