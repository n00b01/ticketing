import "server-only";
import { createHmac } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { hashRecoveryToken } from "@/lib/ticket-recovery-crypto";
import { trustedClientIdentity } from "@/lib/trusted-client-ip";

const RATE_WINDOW_SECONDS = 15 * 60;
const SOURCE_LIMIT = 60;
const SOURCE_TOKEN_LIMIT = 30;

function scopeHash(scope: string): string {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key.length < 32) throw new Error("A server-side rate-limit key is unavailable");
  return createHmac("sha256", key).update(scope, "utf8").digest("hex");
}

export async function allowTicketRecoveryAttempt(request: Request, attemptedToken: string) {
  const identity = trustedClientIdentity(request);
  const tokenFingerprint = hashRecoveryToken(attemptedToken);
  const limits = [
    { scope: `source:${identity}`, maxAttempts: SOURCE_LIMIT },
    { scope: `source-token:${identity}:${tokenFingerprint}`, maxAttempts: SOURCE_TOKEN_LIMIT },
  ];

  for (const limit of limits) {
    const { data, error } = await supabaseAdmin.rpc("consume_ticket_recovery_rate_limit", {
      p_scope_hash: scopeHash(limit.scope),
      p_max_attempts: limit.maxAttempts,
      p_window_seconds: RATE_WINDOW_SECONDS,
    });
    if (error) throw error;
    if (data !== true) return false;
  }
  return true;
}
