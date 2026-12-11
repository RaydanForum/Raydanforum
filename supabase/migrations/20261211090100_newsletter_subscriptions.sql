/*
  # Newsletter: subscribers, email template settings, send queue

  Tables
  ------
  - newsletter_subscribers  : one row per email (unique, case-insensitive).
                              Stores explicit consent (text + time) and a
                              private unsubscribe token.
  - newsletter_settings     : single row (id = 1) with the email template
                              (logo, colours, sender name/address, texts).
  - newsletter_campaigns    : one campaign per article (unique), with counters.
  - newsletter_deliveries   : one row per subscriber per campaign (the queue).

  Flow
  ----
  1. An article becomes published with notify_subscribers = true
     -> trigger -> newsletter_enqueue_article() creates the campaign and one
        pending delivery per active subscriber (never twice for one article).
  2. The `newsletter-send` Edge Function claims pending deliveries in batches
     (newsletter_claim_batch), sends them, and reports each result
     (newsletter_finish_delivery).

  Security
  --------
  - Visitors cannot read subscribers. They can only call
    newsletter_subscribe() (requires consent) and newsletter_unsubscribe(token).
  - Admins (public.is_active_admin) manage subscribers, settings and read logs.
  - Queue functions are callable by service_role only.
*/

-- ---------------------------------------------------------------------------
-- Subscribers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  source text NOT NULL DEFAULT 'website' CHECK (source IN ('website', 'manual', 'import')),
  consent_text text NOT NULL DEFAULT '',
  consent_at timestamptz,
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  subscribed_at timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT newsletter_subscribers_email_format
    CHECK (char_length(email) <= 254 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_email_key
  ON public.newsletter_subscribers (lower(email));
CREATE INDEX IF NOT EXISTS newsletter_subscribers_status_idx
  ON public.newsletter_subscribers (status);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view subscribers"
  ON public.newsletter_subscribers FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

CREATE POLICY "Admins can add subscribers"
  ON public.newsletter_subscribers FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins can update subscribers"
  ON public.newsletter_subscribers FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins can delete subscribers"
  ON public.newsletter_subscribers FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- ---------------------------------------------------------------------------
-- Template settings (single row)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.newsletter_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  sender_name text NOT NULL DEFAULT 'منتدى ريدان',
  sender_email text NOT NULL DEFAULT 'news@raydanforum.org',
  reply_to text NOT NULL DEFAULT '',
  logo_url text NOT NULL DEFAULT '',
  primary_color text NOT NULL DEFAULT '#1e3a8a'
    CHECK (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text NOT NULL DEFAULT '#0f766e'
    CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  background_color text NOT NULL DEFAULT '#f3f4f6'
    CHECK (background_color ~ '^#[0-9a-fA-F]{6}$'),
  subject_template text NOT NULL DEFAULT '{{title}} | منتدى ريدان',
  intro_text text NOT NULL DEFAULT 'ننشر لكم أحدث أخبار منتدى ريدان للعلاقات الاستراتيجية:',
  button_text text NOT NULL DEFAULT 'اقرأ الخبر كاملاً',
  footer_text text NOT NULL DEFAULT 'تصلك هذه الرسالة لأنك اشتركت في النشرة البريدية لمنتدى ريدان.',
  site_url text NOT NULL DEFAULT 'https://raydanforum.org',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT newsletter_settings_sender_email_format
    CHECK (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT newsletter_settings_reply_to_format
    CHECK (reply_to = '' OR reply_to ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

INSERT INTO public.newsletter_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.newsletter_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view newsletter settings"
  ON public.newsletter_settings FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

CREATE POLICY "Admins can update newsletter settings"
  ON public.newsletter_settings FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- ---------------------------------------------------------------------------
-- Campaigns and deliveries (send queue)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.newsletter_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  article_title text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'cancelled')),
  total_recipients integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz
);

-- One campaign per article: an article is never emailed twice.
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_campaigns_article_key
  ON public.newsletter_campaigns (article_id)
  WHERE article_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.newsletter_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.newsletter_campaigns(id) ON DELETE CASCADE,
  subscriber_id uuid NOT NULL REFERENCES public.newsletter_subscribers(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  locked_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, subscriber_id)
);

CREATE INDEX IF NOT EXISTS newsletter_deliveries_queue_idx
  ON public.newsletter_deliveries (status, created_at)
  WHERE status IN ('pending', 'sending');

ALTER TABLE public.newsletter_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view campaigns"
  ON public.newsletter_campaigns FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

CREATE POLICY "Admins can view deliveries"
  ON public.newsletter_deliveries FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

-- ---------------------------------------------------------------------------
-- Per-article choice: send to subscribers or not
-- ---------------------------------------------------------------------------
ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS notify_subscribers boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- Public RPCs: subscribe / unsubscribe
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.newsletter_subscribe(
  p_email text,
  p_full_name text DEFAULT '',
  p_consent boolean DEFAULT false,
  p_consent_text text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := left(trim(coalesce(p_full_name, '')), 200);
BEGIN
  IF coalesce(p_consent, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'consent_required' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_email) > 254 OR v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'invalid_email' USING ERRCODE = '22023';
  END IF;

  INSERT INTO newsletter_subscribers (email, full_name, source, consent_text, consent_at)
  VALUES (v_email, v_name, 'website', left(coalesce(p_consent_text, ''), 1000), now())
  ON CONFLICT ((lower(email))) DO UPDATE
    SET status = 'active',
        full_name = CASE WHEN excluded.full_name <> '' THEN excluded.full_name ELSE newsletter_subscribers.full_name END,
        consent_text = excluded.consent_text,
        consent_at = now(),
        subscribed_at = CASE WHEN newsletter_subscribers.status = 'active'
                             THEN newsletter_subscribers.subscribed_at ELSE now() END,
        unsubscribed_at = NULL,
        updated_at = now();
  -- The result is the same whether the address was new or already subscribed,
  -- so the form cannot be used to find out who is subscribed.
END;
$$;

CREATE OR REPLACE FUNCTION public.newsletter_unsubscribe(p_token uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_found boolean;
BEGIN
  UPDATE newsletter_subscribers
     SET status = 'unsubscribed',
         unsubscribed_at = coalesce(unsubscribed_at, now()),
         updated_at = now()
   WHERE unsubscribe_token = p_token;
  v_found := FOUND;

  -- Do not send anything still queued for this address.
  UPDATE newsletter_deliveries d
     SET status = 'skipped', last_error = 'unsubscribed'
    FROM newsletter_subscribers s
   WHERE s.unsubscribe_token = p_token
     AND d.subscriber_id = s.id
     AND d.status = 'pending';

  RETURN v_found;
END;
$$;

REVOKE ALL ON FUNCTION public.newsletter_subscribe(text, text, boolean, text) FROM public;
REVOKE ALL ON FUNCTION public.newsletter_unsubscribe(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.newsletter_subscribe(text, text, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.newsletter_unsubscribe(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin RPC: add / import subscribers in bulk
--   p_rows: [{"email": "...", "full_name": "..."}, ...]
--   Addresses that previously unsubscribed are NOT re-subscribed by an admin.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.newsletter_admin_add_subscribers(
  p_rows jsonb,
  p_source text DEFAULT 'manual',
  p_consent_text text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
  v_email text;
  v_name text;
  v_status text;
  v_added int := 0;
  v_existing int := 0;
  v_unsubscribed int := 0;
  v_invalid int := 0;
BEGIN
  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_source NOT IN ('manual', 'import') THEN
    RAISE EXCEPTION 'invalid_source' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'rows_must_be_array' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_rows) > 20000 THEN
    RAISE EXCEPTION 'too_many_rows' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_email := lower(trim(coalesce(v_row->>'email', '')));
    v_name := left(trim(coalesce(v_row->>'full_name', '')), 200);

    IF char_length(v_email) > 254 OR v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
      v_invalid := v_invalid + 1;
      CONTINUE;
    END IF;

    SELECT status INTO v_status FROM newsletter_subscribers WHERE lower(email) = v_email;

    IF NOT FOUND THEN
      INSERT INTO newsletter_subscribers (email, full_name, source, consent_text, consent_at)
      VALUES (v_email, v_name, p_source, left(coalesce(p_consent_text, ''), 1000), now());
      v_added := v_added + 1;
    ELSIF v_status = 'unsubscribed' THEN
      v_unsubscribed := v_unsubscribed + 1;
    ELSE
      v_existing := v_existing + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'added', v_added,
    'already_subscribed', v_existing,
    'previously_unsubscribed', v_unsubscribed,
    'invalid', v_invalid
  );
END;
$$;

REVOKE ALL ON FUNCTION public.newsletter_admin_add_subscribers(jsonb, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.newsletter_admin_add_subscribers(jsonb, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Queue: enqueue an article (idempotent)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.newsletter_enqueue_article(p_article_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign_id uuid;
  v_status text;
  v_title text;
  v_total int;
BEGIN
  SELECT title_ar INTO v_title
    FROM articles
   WHERE id = p_article_id AND is_published = true;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT id, status INTO v_campaign_id, v_status
    FROM newsletter_campaigns
   WHERE article_id = p_article_id;

  IF FOUND THEN
    IF v_status <> 'cancelled' THEN
      RETURN NULL; -- already queued, sending or sent: never email an article twice
    END IF;

    -- The article was unpublished before sending finished and is now published
    -- again: resume for everyone who has not received it yet.
    UPDATE newsletter_deliveries
       SET status = 'pending', last_error = NULL
     WHERE campaign_id = v_campaign_id
       AND status = 'skipped'
       AND last_error = 'article_unavailable';

    INSERT INTO newsletter_deliveries (campaign_id, subscriber_id)
    SELECT v_campaign_id, s.id
      FROM newsletter_subscribers s
     WHERE s.status = 'active'
    ON CONFLICT (campaign_id, subscriber_id) DO NOTHING;

    UPDATE newsletter_campaigns
       SET status = 'queued',
           article_title = coalesce(v_title, ''),
           completed_at = NULL,
           last_error = NULL,
           total_recipients = (SELECT count(*) FROM newsletter_deliveries d
                                WHERE d.campaign_id = v_campaign_id AND d.status <> 'skipped')
     WHERE id = v_campaign_id;

    RETURN v_campaign_id;
  END IF;

  INSERT INTO newsletter_campaigns (article_id, article_title)
  VALUES (p_article_id, coalesce(v_title, ''))
  ON CONFLICT (article_id) WHERE article_id IS NOT NULL DO NOTHING
  RETURNING id INTO v_campaign_id;

  IF v_campaign_id IS NULL THEN
    RETURN NULL; -- already queued or sent before
  END IF;

  INSERT INTO newsletter_deliveries (campaign_id, subscriber_id)
  SELECT v_campaign_id, s.id
    FROM newsletter_subscribers s
   WHERE s.status = 'active';
  GET DIAGNOSTICS v_total = ROW_COUNT;

  UPDATE newsletter_campaigns
     SET total_recipients = v_total,
         status = CASE WHEN v_total = 0 THEN 'sent' ELSE 'queued' END,
         completed_at = CASE WHEN v_total = 0 THEN now() ELSE NULL END
   WHERE id = v_campaign_id;

  RETURN v_campaign_id;
END;
$$;

REVOKE ALL ON FUNCTION public.newsletter_enqueue_article(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.newsletter_enqueue_article(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.trg_articles_newsletter_enqueue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.newsletter_enqueue_article(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS articles_newsletter_enqueue ON public.articles;
CREATE TRIGGER articles_newsletter_enqueue
  AFTER INSERT OR UPDATE OF is_published, notify_subscribers ON public.articles
  FOR EACH ROW
  WHEN (NEW.is_published = true AND NEW.notify_subscribers = true)
  EXECUTE FUNCTION public.trg_articles_newsletter_enqueue();

-- ---------------------------------------------------------------------------
-- Queue: worker functions (service_role only)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS newsletter_deliveries_campaign_idx
  ON public.newsletter_deliveries (campaign_id, status);

-- Keeps the queue consistent; runs before every batch.
CREATE OR REPLACE FUNCTION public.newsletter_housekeeping()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Subscriber left (or was deleted from active) before their turn: skip.
  UPDATE newsletter_deliveries d
     SET status = 'skipped', last_error = 'unsubscribed'
    FROM newsletter_subscribers s
   WHERE d.subscriber_id = s.id
     AND d.status = 'pending'
     AND s.status <> 'active';

  -- 2. Article deleted or unpublished before sending finished: pause it.
  UPDATE newsletter_deliveries d
     SET status = 'skipped', last_error = 'article_unavailable'
    FROM newsletter_campaigns c
   WHERE d.campaign_id = c.id
     AND d.status = 'pending'
     AND NOT EXISTS (SELECT 1 FROM articles a WHERE a.id = c.article_id AND a.is_published = true);

  -- 3. A worker died while sending the last allowed attempt: mark failed.
  WITH stale AS (
    UPDATE newsletter_deliveries d
       SET status = 'failed', last_error = coalesce(d.last_error, 'timeout'), locked_at = NULL
     WHERE d.status = 'sending'
       AND d.locked_at < now() - interval '10 minutes'
       AND d.attempts >= 3
    RETURNING d.campaign_id
  )
  UPDATE newsletter_campaigns c
     SET failed_count = c.failed_count + x.n
    FROM (SELECT stale.campaign_id, count(*)::int AS n FROM stale GROUP BY stale.campaign_id) x
   WHERE c.id = x.campaign_id;

  -- 4. Close campaigns that have nothing left to send.
  UPDATE newsletter_campaigns c
     SET status = CASE
                    WHEN NOT EXISTS (SELECT 1 FROM articles a WHERE a.id = c.article_id AND a.is_published = true)
                      THEN 'cancelled'
                    WHEN c.sent_count = 0 AND c.failed_count > 0 THEN 'failed'
                    ELSE 'sent'
                  END,
         last_error = CASE
                        WHEN NOT EXISTS (SELECT 1 FROM articles a WHERE a.id = c.article_id AND a.is_published = true)
                          THEN 'article_unavailable'
                        ELSE c.last_error
                      END,
         completed_at = now()
   WHERE c.status IN ('queued', 'sending')
     AND NOT EXISTS (SELECT 1 FROM newsletter_deliveries d
                      WHERE d.campaign_id = c.id AND d.status IN ('pending', 'sending'));
END;
$$;

CREATE OR REPLACE FUNCTION public.newsletter_claim_batch(p_limit integer DEFAULT 25)
RETURNS TABLE (
  delivery_id uuid,
  campaign_id uuid,
  article_id uuid,
  email text,
  full_name text,
  unsubscribe_token uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.newsletter_housekeeping();

  RETURN QUERY
  WITH picked AS (
    SELECT d.id
      FROM newsletter_deliveries d
      JOIN newsletter_subscribers s ON s.id = d.subscriber_id
     WHERE (d.status = 'pending'
            OR (d.status = 'sending' AND d.locked_at < now() - interval '10 minutes'))
       AND d.attempts < 3
     ORDER BY d.created_at
     LIMIT greatest(1, least(p_limit, 100))
     FOR UPDATE OF d SKIP LOCKED
  ),
  claimed AS (
    UPDATE newsletter_deliveries d
       SET status = 'sending', locked_at = now(), attempts = d.attempts + 1
      FROM picked
     WHERE d.id = picked.id
    RETURNING d.id, d.campaign_id, d.subscriber_id
  ),
  started AS (
    UPDATE newsletter_campaigns c
       SET status = 'sending', started_at = coalesce(c.started_at, now())
     WHERE c.id IN (SELECT claimed.campaign_id FROM claimed)
       AND c.status = 'queued'
    RETURNING c.id
  )
  SELECT claimed.id, claimed.campaign_id, c.article_id, s.email, s.full_name, s.unsubscribe_token
    FROM claimed
    JOIN newsletter_subscribers s ON s.id = claimed.subscriber_id
    JOIN newsletter_campaigns c ON c.id = claimed.campaign_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.newsletter_finish_delivery(
  p_delivery_id uuid,
  p_ok boolean,
  p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign_id uuid;
  v_attempts int;
BEGIN
  SELECT campaign_id, attempts INTO v_campaign_id, v_attempts
    FROM newsletter_deliveries WHERE id = p_delivery_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p_ok THEN
    UPDATE newsletter_deliveries
       SET status = 'sent', sent_at = now(), last_error = NULL, locked_at = NULL
     WHERE id = p_delivery_id;
    UPDATE newsletter_campaigns SET sent_count = sent_count + 1 WHERE id = v_campaign_id;
  ELSIF v_attempts >= 3 THEN
    UPDATE newsletter_deliveries
       SET status = 'failed', last_error = left(p_error, 500), locked_at = NULL
     WHERE id = p_delivery_id;
    UPDATE newsletter_campaigns
       SET failed_count = failed_count + 1, last_error = left(p_error, 500)
     WHERE id = v_campaign_id;
  ELSE
    -- Retry on a later run.
    UPDATE newsletter_deliveries
       SET status = 'pending', last_error = left(p_error, 500), locked_at = NULL
     WHERE id = p_delivery_id;
  END IF;

  -- Close the campaign when nothing is left to send.
  UPDATE newsletter_campaigns c
     SET status = CASE WHEN c.sent_count = 0 AND c.failed_count > 0 THEN 'failed' ELSE 'sent' END,
         completed_at = now()
   WHERE c.id = v_campaign_id
     AND c.status IN ('queued', 'sending')
     AND NOT EXISTS (
       SELECT 1 FROM newsletter_deliveries d
        WHERE d.campaign_id = c.id AND d.status IN ('pending', 'sending')
     );
END;
$$;

REVOKE ALL ON FUNCTION public.newsletter_housekeeping() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.newsletter_housekeeping() TO service_role;
REVOKE ALL ON FUNCTION public.newsletter_claim_batch(integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.newsletter_finish_delivery(uuid, boolean, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.newsletter_claim_batch(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.newsletter_finish_delivery(uuid, boolean, text) TO service_role;

-- ---------------------------------------------------------------------------
-- Admin helper: number of active subscribers (shown in the news editor)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.newsletter_active_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN public.is_active_admin()
              THEN (SELECT count(*)::int FROM newsletter_subscribers WHERE status = 'active')
              ELSE 0 END;
$$;

REVOKE ALL ON FUNCTION public.newsletter_active_count() FROM public;
GRANT EXECUTE ON FUNCTION public.newsletter_active_count() TO authenticated;
