import { Suspense } from "react";
import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { requireAdminOrOrganizer } from "@/lib/supabase-server";

const adminLinks = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/contestants", label: "Contestants" },
  { href: "/admin/payments", label: "Payments" },
];

async function AdminWorkspaceLayout({ children }: { children: React.ReactNode }) {
  const context = await requireAdminOrOrganizer();
  const links = context.role === "admin"
    ? adminLinks
    : [
      { href: "/organizer", label: "Dashboard" },
      { href: "/admin/events", label: "All events" },
      { href: "/admin/contestants", label: "All contestants" },
      { href: "/admin/payments", label: "All payments" },
    ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <nav aria-label="Organizer workspace" className="flex flex-wrap gap-5 text-sm text-zinc-300">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <LogoutButton />
      </div>
      {children}
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-8 text-zinc-400">Loading workspace...</p>}>
      <AdminWorkspaceLayout>{children}</AdminWorkspaceLayout>
    </Suspense>
  );
}
