/**
 * newsletter-send
 *
 * POST { "action": "process" }
 *   Sends queued newsletter emails (newsletter_deliveries) in batches until the
 *   queue is empty or the time budget is used. Called every minute by
 *   pg_cron (header x-worker-secret) and right after publishing by the admin
 *   dashboard (admin JWT). Work continues in the background after replying.
 *
 * POST { "action": "test", "to": "someone@example.org", "settings"?: {...} }
 *   Admin only. Sends one test email using the latest published article and
 *   the saved template (or the unsaved values passed in `settings`).
 *
 * Secrets (supabase secrets set ... / supabase/functions/.env locally):
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE ("true" for 465), SMTP_USER, SMTP_PASS
 *   NEWSLETTER_WORKER_SECRET   shared with the pg_cron job (Vault)
 *   PUBLIC_FUNCTIONS_URL       public https://<ref>.supabase.co/functions/v1
 *                              (used for the one-click List-Unsubscribe header)
 *   NEWSLETTER_SEND_DELAY_MS   optional pause between emails (default 150)
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.57.4';
import nodemailer from 'npm:nodemailer@6.9.16';
import {
  buildUnsubscribeUrl,
  DEFAULT_NEWSLETTER_SETTINGS,
  renderNewsletterEmail,
  type NewsletterArticle,
  type NewsletterSettings,
} from '../_shared/newsletter-template.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TIME_BUDGET_MS = 110_000;
const BATCH_SIZE = 20;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SETTINGS_KEYS = Object.keys(DEFAULT_NEWSLETTER_SETTINGS) as (keyof NewsletterSettings)[];

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function env(name: string, fallback = ''): string {
  return Deno.env.get(name) ?? fallback;
}

function serviceClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function isActiveAdmin(sb: SupabaseClient, req: Request): Promise<boolean> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return false;
  const { data: admin } = await sb
    .from('admins')
    .select('id')
    .eq('id', data.user.id)
    .eq('is_active', true)
    .maybeSingle();
  return Boolean(admin);
}

function createTransport() {
  const host = env('SMTP_HOST');
  if (!host) throw new Error('SMTP_HOST is not configured');
  const port = Number(env('SMTP_PORT', '465'));
  const secure = env('SMTP_SECURE', port === 465 ? 'true' : 'false') === 'true';
  const user = env('SMTP_USER');
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass: env('SMTP_PASS') } : undefined,
  });
}

async function loadSettings(sb: SupabaseClient): Promise<NewsletterSettings> {
  const { data, error } = await sb.from('newsletter_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(`settings: ${error.message}`);
  return { ...DEFAULT_NEWSLETTER_SETTINGS, ...(data ?? {}) };
}

function pickSettings(input: unknown): Partial<NewsletterSettings> {
  if (!input || typeof input !== 'object') return {};
  const out: Partial<NewsletterSettings> = {};
  for (const key of SETTINGS_KEYS) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === 'string') out[key] = value.slice(0, 2000);
  }
  return out;
}

function buildMessage(
  settings: NewsletterSettings,
  article: NewsletterArticle,
  to: string,
  token: string | null,
) {
  const unsubscribeUrl = token ? buildUnsubscribeUrl(settings.site_url, token) : '';
  const email = renderNewsletterEmail({ settings, article, unsubscribeUrl });

  const headers: Record<string, string> = {};
  if (token) {
    const functionsUrl = env('PUBLIC_FUNCTIONS_URL').replace(/\/+$/, '');
    const links: string[] = [];
    if (functionsUrl) {
      links.push(`<${functionsUrl}/newsletter-unsubscribe?token=${encodeURIComponent(token)}>`);
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    } else {
      links.push(`<${unsubscribeUrl}>`);
    }
    const mailbox = settings.reply_to || settings.sender_email;
    if (mailbox) links.push(`<mailto:${mailbox}?subject=unsubscribe>`);
    headers['List-Unsubscribe'] = links.join(', ');
  }

  return {
    from: { name: settings.sender_name, address: settings.sender_email },
    to,
    replyTo: settings.reply_to || undefined,
    subject: email.subject,
    html: email.html,
    text: email.text,
    headers,
  };
}

async function processQueue(sb: SupabaseClient): Promise<{ sent: number; failed: number }> {
  const deadline = Date.now() + TIME_BUDGET_MS;
  const delay = Number(env('NEWSLETTER_SEND_DELAY_MS', '150'));
  const settings = await loadSettings(sb);
  const transport = createTransport();
  const articles = new Map<string, NewsletterArticle | null>();
  let sent = 0;
  let failed = 0;

  const getArticle = async (id: string | null): Promise<NewsletterArticle | null> => {
    if (!id) return null;
    if (!articles.has(id)) {
      const { data } = await sb
        .from('articles')
        .select('id,title_ar,excerpt_ar,content_ar,featured_image,published_at')
        .eq('id', id)
        .eq('is_published', true)
        .maybeSingle();
      articles.set(id, data ?? null);
    }
    return articles.get(id) ?? null;
  };

  try {
    while (Date.now() < deadline) {
      const { data: batch, error } = await sb.rpc('newsletter_claim_batch', { p_limit: BATCH_SIZE });
      if (error) throw new Error(`claim: ${error.message}`);
      if (!batch || batch.length === 0) break;

      for (const item of batch as Array<{
        delivery_id: string;
        article_id: string | null;
        email: string;
        unsubscribe_token: string;
      }>) {
        let ok = false;
        let errorText: string | null = null;
        try {
          const article = await getArticle(item.article_id);
          if (!article) throw new Error('article_unavailable');
          await transport.sendMail(buildMessage(settings, article, item.email, item.unsubscribe_token));
          ok = true;
          sent++;
        } catch (e) {
          failed++;
          errorText = e instanceof Error ? e.message : String(e);
          console.error('newsletter delivery failed', item.delivery_id, errorText);
        }
        const { error: finishError } = await sb.rpc('newsletter_finish_delivery', {
          p_delivery_id: item.delivery_id,
          p_ok: ok,
          p_error: errorText,
        });
        if (finishError) console.error('finish failed', item.delivery_id, finishError.message);
        if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      }
    }
  } finally {
    transport.close();
  }
  return { sent, failed };
}

async function sendTest(sb: SupabaseClient, to: string, override: Partial<NewsletterSettings>) {
  const settings = { ...(await loadSettings(sb)), ...override };
  const { data: latest } = await sb
    .from('articles')
    .select('id,title_ar,excerpt_ar,content_ar,featured_image,published_at')
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const article: NewsletterArticle = latest ?? {
    id: '00000000-0000-0000-0000-000000000000',
    title_ar: 'عنوان خبر تجريبي',
    excerpt_ar: 'هذا نص تجريبي يوضح شكل الرسالة التي تصل إلى المشتركين عند نشر خبر جديد.',
    featured_image: null,
    published_at: new Date().toISOString(),
  };

  const message = buildMessage(settings, article, to, '00000000-0000-0000-0000-000000000000');
  message.subject = `[تجربة] ${message.subject}`;
  const transport = createTransport();
  try {
    await transport.sendMail(message);
  } finally {
    transport.close();
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const body = await req.json().catch(() => ({}));
  const action = typeof body?.action === 'string' ? body.action : 'process';
  const sb = serviceClient();

  const isWorker = timingSafeEqual(req.headers.get('x-worker-secret') || '', env('NEWSLETTER_WORKER_SECRET'));
  const isAdmin = isWorker ? false : await isActiveAdmin(sb, req);
  if (!isWorker && !isAdmin) return json({ error: 'unauthorized' }, 401);

  try {
    if (action === 'test') {
      if (!isAdmin) return json({ error: 'admin_only' }, 403);
      const to = String(body?.to || '').trim();
      if (!EMAIL_RE.test(to)) return json({ error: 'invalid_email' }, 400);
      await sendTest(sb, to, pickSettings(body?.settings));
      return json({ ok: true });
    }

    if (action === 'process') {
      const job = processQueue(sb)
        .then((r) => console.log('newsletter run finished', JSON.stringify(r)))
        .catch((e) => console.error('newsletter run failed', e instanceof Error ? e.message : e));
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
        EdgeRuntime.waitUntil(job);
        return json({ ok: true, started: true }, 202);
      }
      await job;
      return json({ ok: true });
    }

    return json({ error: 'unknown_action' }, 400);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('newsletter-send error', message);
    return json({ error: message }, 500);
  }
});
