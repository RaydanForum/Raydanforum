/*
  # News scheduling + scheduler job

  - articles.scheduled_for: when set (and the article is not published yet) the
    article is "scheduled". Visitors cannot see it: the existing public policy
    only returns rows with is_published = true.
  - publish_due_articles(): publishes every scheduled article whose time has
    come (is_published = true, published_at = scheduled_for). Publishing fires
    the newsletter trigger, so subscribers get it if the article asked for it.
  - news_scheduler_tick(): runs every minute through pg_cron. Publishes due
    articles, tidies the newsletter queue and, when emails are waiting, calls
    the `newsletter-send` Edge Function through pg_net.

  The Edge Function address and its shared secret are read from Supabase Vault:
    newsletter_worker_url     e.g. https://<project-ref>.supabase.co/functions/v1/newsletter-send
    newsletter_worker_secret  same value as the function secret NEWSLETTER_WORKER_SECRET
  If they are missing, articles are still published on time; only the
  automatic email kick is skipped.
*/

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS scheduled_for timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'articles_scheduled_only_when_unpublished'
  ) THEN
    -- Published articles are never "scheduled" at the same time.
    UPDATE public.articles SET scheduled_for = NULL WHERE is_published = true AND scheduled_for IS NOT NULL;
    ALTER TABLE public.articles
      ADD CONSTRAINT articles_scheduled_only_when_unpublished
      CHECK (NOT (is_published = true AND scheduled_for IS NOT NULL));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS articles_scheduled_for_idx
  ON public.articles (scheduled_for)
  WHERE is_published = false AND scheduled_for IS NOT NULL;

CREATE OR REPLACE FUNCTION public.publish_due_articles()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE articles
     SET is_published = true,
         published_at = scheduled_for,
         scheduled_for = NULL,
         updated_at = now()
   WHERE is_published = false
     AND scheduled_for IS NOT NULL
     AND scheduled_for <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.news_scheduler_tick()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_url text;
  v_secret text;
BEGIN
  PERFORM public.publish_due_articles();
  PERFORM public.newsletter_housekeeping();

  IF EXISTS (
    SELECT 1 FROM newsletter_deliveries
     WHERE status = 'pending'
        OR (status = 'sending' AND locked_at < now() - interval '10 minutes')
  ) THEN
    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets WHERE name = 'newsletter_worker_url' LIMIT 1;
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'newsletter_worker_secret' LIMIT 1;

    IF v_url IS NOT NULL AND v_secret IS NOT NULL THEN
      PERFORM net.http_post(
        url := v_url,
        body := '{"action":"process"}'::jsonb,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-worker-secret', v_secret
        ),
        timeout_milliseconds := 10000
      );
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_due_articles() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.news_scheduler_tick() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_due_articles() TO service_role;
GRANT EXECUTE ON FUNCTION public.news_scheduler_tick() TO service_role;

-- Run every minute (re-create if it already exists).
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'raydan-news-scheduler';
SELECT cron.schedule('raydan-news-scheduler', '* * * * *', 'SELECT public.news_scheduler_tick()');
