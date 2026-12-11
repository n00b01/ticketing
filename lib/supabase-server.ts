import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { workspaceRoleForEmail, type WorkspaceRole } from "@/lib/auth-rules";

export type WorkspaceContext = {
  user: User;
  role: WorkspaceRole;
  supabase: Awaited<ReturnType<typeof createWorkspaceSupabaseClient>>;
};

function configuredAdminEmails() {
  return [process.env.ADMIN_EMAILS, process.env.ADMIN_EMAIL].filter(Boolean).join(",");
}

async function createWorkspaceSupabaseClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    }
  );
}

export async function getWorkspaceContext(): Promise<WorkspaceContext | null> {
  await connection();
  const supabase = await createWorkspaceSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return {
    user,
    role: workspaceRoleForEmail(user.email, configuredAdminEmails()),
    supabase,
  };
}

export async function requireWorkspaceContext() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/login");
  return context;
}

export async function getAdminUser() {
  const context = await getWorkspaceContext();
  const admins = configuredAdminEmails();
  if (!context || workspaceRoleForEmail(context.user.email, admins) !== "admin") return null;
  return context.user;
}

// Call this at the top of every admin page and admin API route
export async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdminOrOrganizer() {
  return requireWorkspaceContext();
}
