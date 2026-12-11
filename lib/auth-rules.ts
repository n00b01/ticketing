export type WorkspaceRole = "admin" | "organizer";

export function workspaceRoleForEmail(
  userEmail: string | null | undefined,
  adminEmail: string | null | undefined
): WorkspaceRole {
  const admins = (adminEmail ?? "")
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return userEmail && admins.includes(userEmail.trim().toLowerCase()) ? "admin" : "organizer";
}
