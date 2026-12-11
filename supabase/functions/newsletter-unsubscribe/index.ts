/**
 * newsletter-unsubscribe (public, no JWT)
 *
 * Target of the List-Unsubscribe header in every newsletter email.
 *
 * POST ?token=...  One-click unsubscribe (RFC 8058) sent by Gmail, Outlook,
 *                  Yahoo... when the reader presses their "Unsubscribe" button.
 *                  Unsubscribes immediately.
 * GET  ?token=...  A person opened the link: redirect to the site page
 *                  /unsubscribe?token=..., where they confirm with one click.
 *                  (GET never unsubscribes by itself, because mail scanners
 *                  open links automatically.)
 */
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const token = url.searchParams.get('token') || '';
  if (!UUID_RE.test(token)) {
    return new Response('Invalid unsubscribe link', { status: 400 });
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (req.method === 'POST') {
    const { error } = await sb.rpc('newsletter_unsubscribe', { p_token: token });
    if (error) {
      console.error('unsubscribe failed', error.message);
      return new Response('Error', { status: 500 });
    }
    return new Response('Unsubscribed', { status: 200 });
  }

  if (req.method === 'GET') {
    const { data } = await sb.from('newsletter_settings').select('site_url').eq('id', 1).maybeSingle();
    const site = String(data?.site_url || 'https://raydanforum.org').replace(/\/+$/, '');
    return Response.redirect(`${site}/unsubscribe?token=${encodeURIComponent(token)}`, 302);
  }

  return new Response('Method not allowed', { status: 405 });
});
