import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailX, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import SEOHead from '../components/SEOHead';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State = 'confirm' | 'working' | 'done' | 'invalid' | 'error';

/**
 * Target of the "إلغاء الاشتراك" link in every newsletter email.
 * The visitor confirms with one click (opening the link alone does not
 * unsubscribe, because email security scanners open links automatically).
 */
export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<State>(UUID_RE.test(token) ? 'confirm' : 'invalid');

  const handleUnsubscribe = async () => {
    setState('working');
    try {
      const { data, error } = await supabase.rpc('newsletter_unsubscribe', { p_token: token });
      if (error) throw error;
      setState(data ? 'done' : 'invalid');
    } catch (error) {
      console.error('Unsubscribe failed:', error);
      setState('error');
    }
  };

  return (
    <>
      <SEOHead pagePath="/unsubscribe" title="إلغاء الاشتراك | منتدى ريدان" description="إلغاء الاشتراك في النشرة البريدية لمنتدى ريدان" />
      <div className="min-h-[60vh] bg-gray-50 flex items-center justify-center px-4 py-16">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 sm:p-10 max-w-lg w-full text-center">
          {(state === 'confirm' || state === 'working') && (
            <>
              <MailX className="w-14 h-14 text-gray-400 mx-auto mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-3">إلغاء الاشتراك في النشرة البريدية</h1>
              <p className="text-gray-600 mb-8 leading-relaxed">
                هل تريد التوقف عن استلام أخبار منتدى ريدان على بريدك الإلكتروني؟
              </p>
              <button
                onClick={handleUnsubscribe}
                disabled={state === 'working'}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 transition disabled:opacity-60"
              >
                {state === 'working' && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>نعم، ألغِ اشتراكي</span>
              </button>
            </>
          )}

          {state === 'done' && (
            <>
              <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-3">تم إلغاء اشتراكك</h1>
              <p className="text-gray-600 mb-6 leading-relaxed">
                لن تصلك رسائل النشرة البريدية بعد الآن. يمكنك الاشتراك مجدداً في أي وقت من أسفل صفحات الموقع.
              </p>
              <Link to="/" className="text-blue-700 font-medium hover:underline">
                العودة إلى الصفحة الرئيسية
              </Link>
            </>
          )}

          {(state === 'invalid' || state === 'error') && (
            <>
              <AlertCircle className="w-14 h-14 text-amber-500 mx-auto mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-3">
                {state === 'invalid' ? 'رابط غير صالح' : 'حدث خطأ'}
              </h1>
              <p className="text-gray-600 mb-6 leading-relaxed">
                {state === 'invalid'
                  ? 'رابط إلغاء الاشتراك غير صحيح أو منتهي. استخدم الرابط الموجود في آخر رسالة وصلتك.'
                  : 'تعذر إلغاء الاشتراك حالياً. يرجى المحاولة مرة أخرى بعد قليل.'}
              </p>
              {state === 'error' && (
                <button onClick={handleUnsubscribe} className="text-blue-700 font-medium hover:underline">
                  إعادة المحاولة
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
