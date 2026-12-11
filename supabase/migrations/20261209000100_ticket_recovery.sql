-- Ticket recovery credentials are private bearer credentials. No anon or
-- authenticated policies are created; only server-side service_role code may
-- access these tables and the rate-limit RPC.
CREATE TABLE IF NOT EXISTS public.ticket_recovery_credentials (
  transaction_id uuid PRIMARY KEY
    REFERENCES public.transactions(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz
);

ALTER TABLE public.ticket_recovery_credentials
  ADD COLUMN IF NOT EXISTS transaction_id uuid,
  ADD COLUMN IF NOT EXISTS token_hash text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS ticket_recovery_credentials_transaction_id_unique
  ON public.ticket_recovery_credentials (transaction_id);

CREATE UNIQUE INDEX IF NOT EXISTS ticket_recovery_credentials_token_hash_unique
  ON public.ticket_recovery_credentials (token_hash);

ALTER TABLE public.ticket_recovery_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ticket_recovery_credentials FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ticket_recovery_credentials TO service_role;

CREATE TABLE IF NOT EXISTS public.ticket_recovery_rate_limits (
  scope_hash text PRIMARY KEY
    CHECK (scope_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL CHECK (attempt_count > 0)
);

CREATE INDEX IF NOT EXISTS ticket_recovery_rate_limits_window_idx
  ON public.ticket_recovery_rate_limits (window_started_at);

ALTER TABLE public.ticket_recovery_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ticket_recovery_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ticket_recovery_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_ticket_recovery_rate_limit(
  p_scope_hash text,
  p_max_attempts integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_window_started_at timestamptz;
  v_attempt_count integer;
BEGIN
  IF p_scope_hash !~ '^[0-9a-f]{64}$'
    OR p_max_attempts < 1
    OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid ticket recovery rate-limit arguments';
  END IF;

  INSERT INTO public.ticket_recovery_rate_limits AS current_scope
    (scope_hash, window_started_at, attempt_count)
  VALUES (p_scope_hash, v_now, 1)
  ON CONFLICT (scope_hash) DO UPDATE SET
    window_started_at = CASE
      WHEN current_scope.window_started_at <= v_now - (p_window_seconds * interval '1 second') THEN v_now
      ELSE current_scope.window_started_at
    END,
    attempt_count = CASE
      WHEN current_scope.window_started_at <= v_now - (p_window_seconds * interval '1 second') THEN 1
      ELSE current_scope.attempt_count + 1
    END
  RETURNING window_started_at, attempt_count
  INTO v_window_started_at, v_attempt_count;

  -- Opportunistically prune a bounded number of expired identities so this
  -- persistent table does not grow forever. The indexed predicate keeps each
  -- occasional cleanup bounded.
  IF random() < 0.02 THEN
    WITH stale_scopes AS (
      SELECT scope_hash
      FROM public.ticket_recovery_rate_limits
      WHERE window_started_at < v_now - interval '1 day'
      ORDER BY window_started_at
      LIMIT 100
    )
    DELETE FROM public.ticket_recovery_rate_limits AS old_scope
    USING stale_scopes
    WHERE old_scope.scope_hash = stale_scopes.scope_hash
      AND old_scope.window_started_at < v_now - interval '1 day';
  END IF;

  RETURN v_attempt_count <= p_max_attempts;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ticket_recovery_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ticket_recovery_rate_limit(text, integer, integer) TO service_role;
