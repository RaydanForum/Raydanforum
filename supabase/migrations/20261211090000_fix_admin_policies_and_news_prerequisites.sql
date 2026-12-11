/*
  # Fix admin RLS recursion and ensure news prerequisites

  Problem
  -------
  Migration 20251223134321 defines the policies on `admins` with
  `EXISTS (SELECT 1 FROM admins ...)`. A policy on `admins` that queries
  `admins` makes PostgreSQL fail with 42P17 "infinite recursion detected in
  policy for relation admins". Every admin-only policy on other tables
  (articles, briefings, activities, storage ...) queries `admins`, so they all
  fail too: the admin profile cannot load and news cannot be saved.

  Fix
  ---
  1. `public.is_active_admin(require_super)` — SECURITY DEFINER helper that
     reads `admins` without going through RLS (no recursion).
  2. Recreate the four `admins` policies on top of that helper.
  3. Make sure everything the news editor writes to exists (idempotent, safe to
     run on a database where these objects already exist):
       - articles.is_published / articles.published_at
       - storage bucket `post-images` (+ admin upload / public read policies)
       - table `post_images` (extra images per post)
*/

-- 1. Non-recursive admin check -------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_admin(require_super boolean DEFAULT false)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE id = auth.uid()
      AND is_active = true
      AND (NOT require_super OR role = 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_admin(boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.is_active_admin(boolean) TO anon, authenticated, service_role;

-- 2. Recreate the admins policies ----------------------------------------------
DROP POLICY IF EXISTS "Admins can view all admins" ON public.admins;
DROP POLICY IF EXISTS "Only super admins can insert admins" ON public.admins;
DROP POLICY IF EXISTS "Only super admins can update admins" ON public.admins;
DROP POLICY IF EXISTS "Only super admins can delete admins" ON public.admins;

CREATE POLICY "Admins can view all admins"
  ON public.admins FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_active_admin());

CREATE POLICY "Only super admins can insert admins"
  ON public.admins FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin(true));

CREATE POLICY "Only super admins can update admins"
  ON public.admins FOR UPDATE
  TO authenticated
  USING (public.is_active_admin(true))
  WITH CHECK (public.is_active_admin(true));

CREATE POLICY "Only super admins can delete admins"
  ON public.admins FOR DELETE
  TO authenticated
  USING (public.is_active_admin(true));

-- 3a. Columns the news editor writes -------------------------------------------
ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS is_published boolean DEFAULT false;
ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS published_at timestamptz;

-- 3b. post-images bucket (same definition as 20260206235355, kept idempotent) --
INSERT INTO storage.buckets (id, name, public)
VALUES ('post-images', 'post-images', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Anyone can view post images storage'
  ) THEN
    CREATE POLICY "Anyone can view post images storage"
      ON storage.objects FOR SELECT
      TO anon, authenticated
      USING (bucket_id = 'post-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Admins can upload post images storage'
  ) THEN
    CREATE POLICY "Admins can upload post images storage"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'post-images' AND public.is_active_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Admins can delete post images storage'
  ) THEN
    CREATE POLICY "Admins can delete post images storage"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'post-images' AND public.is_active_admin());
  END IF;
END $$;

-- 3c. post_images table (used by the news / activities / briefings editors) ----
CREATE TABLE IF NOT EXISTS public.post_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL,
  post_type text NOT NULL CHECK (post_type IN ('briefing', 'activity', 'article')),
  image_url text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_images_post_idx
  ON public.post_images (post_type, post_id, display_order);

ALTER TABLE public.post_images ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'post_images'
      AND policyname = 'Anyone can view post images'
  ) THEN
    CREATE POLICY "Anyone can view post images"
      ON public.post_images FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'post_images'
      AND policyname = 'Admins can manage post images'
  ) THEN
    CREATE POLICY "Admins can manage post images"
      ON public.post_images FOR ALL
      TO authenticated
      USING (public.is_active_admin())
      WITH CHECK (public.is_active_admin());
  END IF;
END $$;
