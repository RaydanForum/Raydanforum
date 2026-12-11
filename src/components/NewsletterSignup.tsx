import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Stored with every subscription as the record of what the visitor agreed to.
export const NEWSLETTER_CONSENT_TEXT =
  'أوافق على أن يحتفظ منتدى ريدان ببريدي الإلكتروني لإرسال الأخبار الجديدة إليّ، وأعلم أنه يمكنني إلغاء الاشتراك في أي وقت عبر الرابط الموجود في كل رسالة، وفق سياسة الخصوصية وحماية البيانات.';

type Status = { type: 'success' | 'error'; text: string } | null;

/**
 * Newsletter sign-up box (anchor #newsletter). Explicit consent is required:
 * the checkbox is never pre-ticked and the database refuses sign-ups without it.
 */
export default function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setStatus({ type: 'error', text: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }
    if (!consent) {
      setStatus({ type: 'error', text: 'يرجى الموافقة على شروط الاشتراك أولاً.' });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.rpc('newsletter_subscribe', {
        p_email: value,
        p_full_name: '',
        p_consent: true,
        p_consent_text: NEWSLETTER_CONSENT_TEXT,
      });
      if (error) throw error;
      setStatus({
        type: 'success',
        text: 'تم تسجيل اشتراكك بنجاح. ستصلك أخبار منتدى ريدان الجديدة على بريدك الإلكتروني.',
      });
      setEmail('');
      setConsent(false);
    } catch (error) {
      console.error('Newsletter subscribe failed:', error);
      const message = (error as { message?: string })?.message || '';
      setStatus({
        type: 'error',
        text: message.includes('invalid_email')
          ? 'يرجى إدخال بريد إلكتروني صحيح.'
          : 'تعذر تسجيل الاشتراك حالياً. يرجى المحاولة مرة أخرى لاحقاً.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="newsletter" className="scroll-mt-24 border-b border-gray-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid lg:grid-cols-2 gap-8 items-center text-right">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-xl bg-teal-600/20 flex items-center justify-center flex-shrink-0">
                <Mail className="w-6 h-6 text-teal-400" />
              </div>
              <h3 className="text-2xl font-bold text-white">اشترك في النشرة البريدية</h3>
            </div>
            <p className="text-gray-400 leading-relaxed">
              تابع أخبار منتدى ريدان أولاً بأول: يصلك كل خبر جديد على بريدك الإلكتروني فور نشره.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <label htmlFor="newsletter-email" className="sr-only">
                البريد الإلكتروني
              </label>
              <input
                id="newsletter-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                placeholder="example@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="flex-1 px-4 py-3 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-left focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-teal-600 text-white font-bold hover:bg-teal-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>اشترك الآن</span>
              </button>
            </div>

            <label className="flex items-start gap-2 text-sm text-gray-400 leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-gray-600 text-teal-600 focus:ring-teal-500 flex-shrink-0"
              />
              <span>
                أوافق على أن يحتفظ منتدى ريدان ببريدي الإلكتروني لإرسال الأخبار الجديدة إليّ، وأعلم أنه
                يمكنني إلغاء الاشتراك في أي وقت عبر الرابط الموجود في كل رسالة، وفق{' '}
                <Link to="/privacy-policy" className="text-teal-400 hover:text-teal-300 underline">
                  سياسة الخصوصية وحماية البيانات
                </Link>
                .
              </span>
            </label>

            {status && (
              <div
                role="status"
                className={`flex items-start gap-2 text-sm rounded-lg px-3 py-2 ${
                  status.type === 'success'
                    ? 'bg-emerald-900/40 text-emerald-300'
                    : 'bg-red-900/40 text-red-300'
                }`}
              >
                {status.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                )}
                <span>{status.text}</span>
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
