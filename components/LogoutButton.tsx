"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const { error: signOutError } = await supabaseBrowser.auth.signOut();
      if (signOutError) {
        setError("Could not sign out. Please try again.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className="rounded-lg border border-white/15 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-[#d8b66a]/60 hover:text-white disabled:opacity-50"
      >
        {busy ? "Signing out..." : "Sign out"}
      </button>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
