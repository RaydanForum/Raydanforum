/**
 * Newsletter email template.
 *
 * Shared by the `newsletter-send` Edge Function (real emails) and the admin
 * dashboard (live preview), so the preview is exactly what subscribers get.
 * Plain TypeScript only: no Deno or browser APIs.
 */

export interface NewsletterSettings {
  sender_name: string;
  sender_email: string;
  reply_to: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  background_color: string;
  subject_template: string;
  intro_text: string;
  button_text: string;
  footer_text: string;
  site_url: string;
}

export interface NewsletterArticle {
  id: string;
  title_ar: string;
  excerpt_ar?: string | null;
  content_ar?: string | null;
  featured_image?: string | null;
  published_at?: string | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const DEFAULT_NEWSLETTER_SETTINGS: NewsletterSettings = {
  sender_name: 'منتدى ريدان',
  sender_email: 'news@raydanforum.org',
  reply_to: '',
  logo_url: '',
  primary_color: '#1e3a8a',
  accent_color: '#0f766e',
  background_color: '#f3f4f6',
  subject_template: '{{title}} | منتدى ريدان',
  intro_text: 'ننشر لكم أحدث أخبار منتدى ريدان للعلاقات الاستراتيجية:',
  button_text: 'اقرأ الخبر كاملاً',
  footer_text: 'تصلك هذه الرسالة لأنك اشتركت في النشرة البريدية لمنتدى ريدان.',
  site_url: 'https://raydanforum.org',
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function safeColor(value: string | undefined, fallback: string): string {
  return value && HEX_COLOR.test(value) ? value : fallback;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only http(s) URLs are allowed in links and images. */
function safeUrl(value: string | null | undefined): string {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function trimSiteUrl(siteUrl: string): string {
  return (safeUrl(siteUrl) || DEFAULT_NEWSLETTER_SETTINGS.site_url).replace(/\/+$/, '');
}

export function buildArticleUrl(siteUrl: string, articleId: string): string {
  return `${trimSiteUrl(siteUrl)}/news/${encodeURIComponent(articleId)}`;
}

export function buildUnsubscribeUrl(siteUrl: string, token: string): string {
  return `${trimSiteUrl(siteUrl)}/unsubscribe?token=${encodeURIComponent(token)}`;
}

function plainSummary(article: NewsletterArticle, max = 420): string {
  const source = (article.excerpt_ar || article.content_ar || '').replace(/https?:\/\/\S+/g, '').trim();
  const collapsed = source.replace(/\s+/g, ' ');
  return collapsed.length > max ? `${collapsed.slice(0, max).trimEnd()}…` : collapsed;
}

function formatArabicDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Aden',
    });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function renderSubject(settings: NewsletterSettings, article: NewsletterArticle): string {
  const template = settings.subject_template?.trim() || DEFAULT_NEWSLETTER_SETTINGS.subject_template;
  return template.replace(/\{\{\s*title\s*\}\}/g, article.title_ar).replace(/[\r\n]+/g, ' ').trim();
}

export function renderNewsletterEmail(params: {
  settings: NewsletterSettings;
  article: NewsletterArticle;
  unsubscribeUrl: string;
}): RenderedEmail {
  const { article } = params;
  const s: NewsletterSettings = { ...DEFAULT_NEWSLETTER_SETTINGS, ...params.settings };

  const primary = safeColor(s.primary_color, DEFAULT_NEWSLETTER_SETTINGS.primary_color);
  const accent = safeColor(s.accent_color, DEFAULT_NEWSLETTER_SETTINGS.accent_color);
  const background = safeColor(s.background_color, DEFAULT_NEWSLETTER_SETTINGS.background_color);
  const siteUrl = trimSiteUrl(s.site_url);
  const logoUrl = safeUrl(s.logo_url) || `${siteUrl}/raydan-logo.png`;
  const articleUrl = buildArticleUrl(siteUrl, article.id);
  const unsubscribeUrl = safeUrl(params.unsubscribeUrl);
  const imageUrl = safeUrl(article.featured_image);
  const summary = plainSummary(article);
  const date = formatArabicDate(article.published_at);
  const subject = renderSubject(s, article);
  const senderName = s.sender_name || DEFAULT_NEWSLETTER_SETTINGS.sender_name;
  const font = "Tahoma, 'Segoe UI', Arial, sans-serif";

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(summary.slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${background};">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" dir="rtl" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;font-family:${font};">
        <tr>
          <td align="center" style="background-color:${primary};padding:24px 24px 20px;">
            <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(senderName)}" height="56" style="display:block;height:56px;width:auto;max-width:220px;border:0;margin:0 auto 8px;">
            <div style="color:#ffffff;font-size:18px;font-weight:bold;line-height:1.4;">${escapeHtml(senderName)}</div>
          </td>
        </tr>
        ${s.intro_text ? `<tr>
          <td style="padding:24px 28px 0;color:#4b5563;font-size:15px;line-height:1.8;text-align:right;">${escapeHtml(s.intro_text)}</td>
        </tr>` : ''}
        ${imageUrl ? `<tr>
          <td style="padding:20px 28px 0;">
            <a href="${escapeHtml(articleUrl)}" target="_blank"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(article.title_ar)}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border:0;border-radius:8px;"></a>
          </td>
        </tr>` : ''}
        <tr>
          <td style="padding:20px 28px 0;text-align:right;">
            <h1 style="margin:0;color:#111827;font-size:22px;line-height:1.6;font-weight:bold;">${escapeHtml(article.title_ar)}</h1>
            ${date ? `<div style="margin-top:6px;color:#6b7280;font-size:13px;">${escapeHtml(date)}</div>` : ''}
          </td>
        </tr>
        ${summary ? `<tr>
          <td style="padding:14px 28px 0;color:#374151;font-size:16px;line-height:1.9;text-align:right;">${escapeHtml(summary)}</td>
        </tr>` : ''}
        <tr>
          <td align="center" style="padding:26px 28px 30px;">
            <a href="${escapeHtml(articleUrl)}" target="_blank" style="display:inline-block;background-color:${accent};color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:12px 28px;border-radius:8px;">${escapeHtml(s.button_text || DEFAULT_NEWSLETTER_SETTINGS.button_text)}</a>
          </td>
        </tr>
        <tr>
          <td style="background-color:#f9fafb;border-top:1px solid #e5e7eb;padding:18px 28px;color:#6b7280;font-size:12px;line-height:1.8;text-align:center;">
            ${s.footer_text ? `<div>${escapeHtml(s.footer_text)}</div>` : ''}
            <div style="margin-top:6px;">
              <a href="${escapeHtml(siteUrl)}" target="_blank" style="color:${primary};text-decoration:underline;">${escapeHtml(siteUrl.replace(/^https?:\/\//, ''))}</a>
              ${unsubscribeUrl ? `&nbsp;·&nbsp;<a href="${escapeHtml(unsubscribeUrl)}" target="_blank" style="color:#6b7280;text-decoration:underline;">إلغاء الاشتراك</a>` : ''}
            </div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const textParts = [
    senderName,
    '',
    s.intro_text,
    '',
    article.title_ar,
    date,
    '',
    summary,
    '',
    `${s.button_text || DEFAULT_NEWSLETTER_SETTINGS.button_text}: ${articleUrl}`,
    '',
    '—',
    s.footer_text,
    unsubscribeUrl ? `إلغاء الاشتراك: ${unsubscribeUrl}` : '',
  ];
  const text = textParts.filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n').trim();

  return { subject, html, text };
}
