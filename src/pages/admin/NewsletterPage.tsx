import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  Upload,
  Search,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Palette,
  Send,
  Save,
  History,
  RefreshCw,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import AdminLayout from '../../components/admin/AdminLayout';
import { parseSubscriberFile, type ImportResult } from '../../lib/subscriberImport';
import {
  DEFAULT_NEWSLETTER_SETTINGS,
  renderNewsletterEmail,
  buildUnsubscribeUrl,
  type NewsletterArticle,
  type NewsletterSettings,
} from '../../lib/newsletterTemplate';

type Tab = 'subscribers' | 'template' | 'log';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const PAGE_SIZE = 50;

const MANUAL_CONSENT_TEXT =
  'أضافه مسؤول من لوحة التحكم بعد تأكيده الحصول على موافقة صريحة من صاحب البريد على استلام النشرة.';

type Notice = { type: 'success' | 'error'; text: string } | null;

function NoticeBox({ notice, onClose }: { notice: Notice; onClose?: () => void }) {
  if (!notice) return null;
  return (
    <div
      className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${
        notice.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
      }`}
    >
      {notice.type === 'success' ? (
        <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
      ) : (
        <AlertCircle className="w-5 h-5 flex-shrink-0" />
      )}
      <span className="flex-1 whitespace-pre-line">{notice.text}</span>
      {onClose && (
        <button onClick={onClose} className="opacity-60 hover:opacity-100" aria-label="إغلاق">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

async function functionErrorMessage(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    } catch {
      /* not JSON */
    }
  }
  return (error as { message?: string })?.message || 'خطأ غير معروف';
}

export default function NewsletterPage() {
  const [tab, setTab] = useState<Tab>('subscribers');

  const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: 'subscribers', label: 'المشتركون', icon: Users },
    { id: 'template', label: 'قالب البريد والمرسل', icon: Palette },
    { id: 'log', label: 'سجل الإرسال', icon: History },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">النشرة البريدية</h1>
          <p className="text-gray-600 mt-1">
            إدارة المشتركين وتخصيص رسالة الخبر التي تصلهم، ومتابعة عمليات الإرسال.
          </p>
        </div>

        <div className="flex gap-2 border-b border-gray-200 overflow-x-auto">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-3 border-b-2 -mb-px whitespace-nowrap transition ${
                tab === id
                  ? 'border-emerald-600 text-emerald-700 font-medium'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'subscribers' && <SubscribersTab />}
        {tab === 'template' && <TemplateTab />}
        {tab === 'log' && <LogTab />}
      </div>
    </AdminLayout>
  );
}

// ===========================================================================
// Subscribers
// ===========================================================================
interface Subscriber {
  id: string;
  email: string;
  full_name: string;
  status: 'active' | 'unsubscribed';
  source: 'website' | 'manual' | 'import';
  subscribed_at: string;
  unsubscribed_at: string | null;
}

const SOURCE_LABELS: Record<Subscriber['source'], string> = {
  website: 'من الموقع',
  manual: 'إضافة يدوية',
  import: 'استيراد من ملف',
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
}

function SubscribersTab() {
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ active: 0, unsubscribed: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'unsubscribed'>('all');
  const [page, setPage] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const loadCounts = useCallback(async () => {
    const [active, unsub] = await Promise.all([
      supabase.from('newsletter_subscribers').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('newsletter_subscribers').select('id', { count: 'exact', head: true }).eq('status', 'unsubscribed'),
    ]);
    setCounts({ active: active.count || 0, unsubscribed: unsub.count || 0 });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('newsletter_subscribers')
        .select('id,email,full_name,status,source,subscribed_at,unsubscribed_at', { count: 'exact' })
        .order('subscribed_at', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (status !== 'all') query = query.eq('status', status);
      const q = search.trim().replace(/[%,()]/g, '');
      if (q) query = query.or(`email.ilike.%${q}%,full_name.ilike.%${q}%`);

      const { data, error, count } = await query;
      if (error) throw error;
      setSubscribers((data as Subscriber[]) || []);
      setTotal(count || 0);
    } catch (error) {
      console.error('Error loading subscribers:', error);
      setNotice({ type: 'error', text: `تعذر تحميل المشتركين: ${(error as Error).message}` });
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const refreshAll = () => {
    load();
    loadCounts();
  };

  const handleDelete = async (sub: Subscriber) => {
    if (!confirm(`حذف المشترك ${sub.email} نهائياً؟\nسيُحذف بريده من قائمة المشتركين ولن تصله أي رسالة.`)) return;
    const { error } = await supabase.from('newsletter_subscribers').delete().eq('id', sub.id);
    if (error) {
      setNotice({ type: 'error', text: `تعذر الحذف: ${error.message}` });
      return;
    }
    setNotice({ type: 'success', text: `تم حذف ${sub.email}.` });
    refreshAll();
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="مشتركون نشطون" value={counts.active} tone="emerald" />
        <StatCard label="ألغوا الاشتراك" value={counts.unsubscribed} tone="gray" />
        <StatCard label="الإجمالي" value={counts.active + counts.unsubscribed} tone="blue" />
      </div>

      <NoticeBox notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder="ابحث بالبريد أو الاسم..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            className="w-full pr-10 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(0);
          }}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
        >
          <option value="all">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="unsubscribed">ألغى الاشتراك</option>
        </select>
        <button
          onClick={() => {
            setShowAdd(!showAdd);
            setShowImport(false);
          }}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
        >
          <UserPlus className="w-5 h-5" />
          إضافة مشترك
        </button>
        <button
          onClick={() => {
            setShowImport(!showImport);
            setShowAdd(false);
          }}
          className="flex items-center justify-center gap-2 px-4 py-2 border border-emerald-600 text-emerald-700 rounded-lg hover:bg-emerald-50 transition"
        >
          <Upload className="w-5 h-5" />
          استيراد من Excel / CSV
        </button>
      </div>

      {showAdd && (
        <AddSubscriberForm
          onDone={(msg) => {
            setNotice(msg);
            if (msg?.type === 'success') {
              setShowAdd(false);
              refreshAll();
            }
          }}
        />
      )}
      {showImport && (
        <ImportSubscribersForm
          onDone={(msg) => {
            setNotice(msg);
            if (msg?.type === 'success') {
              setShowImport(false);
              refreshAll();
            }
          }}
        />
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          </div>
        ) : subscribers.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            لا يوجد مشتركون مطابقون.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-right font-medium px-4 py-3">البريد الإلكتروني</th>
                  <th className="text-right font-medium px-4 py-3">الاسم</th>
                  <th className="text-right font-medium px-4 py-3">الحالة</th>
                  <th className="text-right font-medium px-4 py-3">المصدر</th>
                  <th className="text-right font-medium px-4 py-3">تاريخ الاشتراك</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {subscribers.map((sub) => (
                  <tr key={sub.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900" dir="ltr" style={{ textAlign: 'right' }}>
                      {sub.email}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{sub.full_name || '—'}</td>
                    <td className="px-4 py-3">
                      {sub.status === 'active' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                          نشط
                        </span>
                      ) : (
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600"
                          title={`ألغى الاشتراك: ${formatDate(sub.unsubscribed_at)}`}
                        >
                          ألغى الاشتراك
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{SOURCE_LABELS[sub.source]}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(sub.subscribed_at)}</td>
                    <td className="px-4 py-3 text-left">
                      <button
                        onClick={() => handleDelete(sub)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-600">
            <span>
              صفحة {page + 1} من {pages} ({total} مشترك)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
                className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-40"
              >
                السابق
              </button>
              <button
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
                className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-40"
              >
                التالي
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: 'emerald' | 'gray' | 'blue' }) {
  const tones = {
    emerald: 'text-emerald-700 bg-emerald-50',
    gray: 'text-gray-700 bg-gray-100',
    blue: 'text-blue-700 bg-blue-50',
  };
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 flex items-center justify-between">
      <span className="text-gray-600">{label}</span>
      <span className={`text-2xl font-bold px-3 py-1 rounded-lg ${tones[tone]}`}>{value.toLocaleString('ar-EG')}</span>
    </div>
  );
}

function describeAddResult(r: { added: number; already_subscribed: number; previously_unsubscribed: number; invalid: number }) {
  const lines = [`تمت إضافة ${r.added} مشترك.`];
  if (r.already_subscribed) lines.push(`${r.already_subscribed} مشترك مسبقاً (لم يتغير).`);
  if (r.previously_unsubscribed)
    lines.push(`${r.previously_unsubscribed} سبق أن ألغوا اشتراكهم، فلم تتم إعادة إضافتهم احتراماً لطلبهم.`);
  if (r.invalid) lines.push(`${r.invalid} عنوان غير صالح.`);
  return lines.join('\n');
}

function AddSubscriberForm({ onDone }: { onDone: (n: Notice) => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      onDone({ type: 'error', text: 'البريد الإلكتروني غير صحيح.' });
      return;
    }
    if (!confirmed) {
      onDone({ type: 'error', text: 'يجب تأكيد الحصول على موافقة صاحب البريد.' });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc('newsletter_admin_add_subscribers', {
      p_rows: [{ email: email.trim(), full_name: name.trim() }],
      p_source: 'manual',
      p_consent_text: MANUAL_CONSENT_TEXT,
    });
    setSaving(false);
    if (error) {
      onDone({ type: 'error', text: `تعذرت الإضافة: ${error.message}` });
      return;
    }
    const r = data as { added: number; already_subscribed: number; previously_unsubscribed: number; invalid: number };
    onDone({ type: r.added ? 'success' : 'error', text: describeAddResult(r) });
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-lg shadow-sm border border-emerald-200 p-5 space-y-4">
      <h3 className="font-semibold text-gray-900">إضافة مشترك يدوياً</h3>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">البريد الإلكتروني *</label>
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">الاسم (اختياري)</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>
      <ConsentCheckbox checked={confirmed} onChange={setConfirmed} />
      <button
        type="submit"
        disabled={saving}
        className="flex items-center gap-2 px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        إضافة
      </button>
    </form>
  );
}

function ConsentCheckbox({ checked, onChange, plural }: { checked: boolean; onChange: (v: boolean) => void; plural?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm text-gray-700 bg-amber-50 border border-amber-200 rounded-lg p-3 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 flex-shrink-0"
      />
      <span>
        {plural
          ? 'أؤكد أن جميع أصحاب هذه العناوين وافقوا صراحةً على استلام النشرة البريدية لمنتدى ريدان (التزاماً بقانون حماية البيانات).'
          : 'أؤكد أن صاحب هذا البريد وافق صراحةً على استلام النشرة البريدية لمنتدى ريدان (التزاماً بقانون حماية البيانات).'}
      </span>
    </label>
  );
}

function ImportSubscribersForm({ onDone }: { onDone: (n: Notice) => void }) {
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [parseError, setParseError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setParseError('');
    setParsing(true);
    try {
      setResult(await parseSubscriberFile(file));
    } catch (error) {
      setParseError((error as Error).message);
    } finally {
      setParsing(false);
    }
  };

  const doImport = async () => {
    if (!result || result.rows.length === 0) return;
    if (!confirmed) {
      onDone({ type: 'error', text: 'يجب تأكيد موافقة أصحاب العناوين قبل الاستيراد.' });
      return;
    }
    setImporting(true);
    const totals = { added: 0, already_subscribed: 0, previously_unsubscribed: 0, invalid: 0 };
    try {
      for (let i = 0; i < result.rows.length; i += 1000) {
        const { data, error } = await supabase.rpc('newsletter_admin_add_subscribers', {
          p_rows: result.rows.slice(i, i + 1000),
          p_source: 'import',
          p_consent_text: `${MANUAL_CONSENT_TEXT} (استيراد من الملف: ${fileName})`,
        });
        if (error) throw error;
        const r = data as typeof totals;
        totals.added += r.added;
        totals.already_subscribed += r.already_subscribed;
        totals.previously_unsubscribed += r.previously_unsubscribed;
        totals.invalid += r.invalid;
      }
      onDone({ type: 'success', text: describeAddResult(totals) });
    } catch (error) {
      onDone({ type: 'error', text: `تعذر الاستيراد: ${(error as Error).message}` });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-emerald-200 p-5 space-y-4">
      <h3 className="font-semibold text-gray-900">استيراد مشتركين من ملف</h3>
      <p className="text-sm text-gray-600">
        ملف Excel (.xlsx) أو CSV يحتوي عموداً للبريد الإلكتروني (وعموداً للاسم اختيارياً). تُقرأ الورقة الأولى فقط،
        ويُتجاهل صف العناوين تلقائياً. من سبق أن ألغى اشتراكه لن تتم إعادة إضافته.
      </p>
      <label className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
        <Upload className="w-5 h-5 text-gray-600" />
        <span>{fileName || 'اختر ملفاً'}</span>
        <input type="file" accept=".xlsx,.csv,.txt" onChange={handleFile} className="hidden" />
      </label>

      {parsing && (
        <div className="flex items-center gap-2 text-gray-600 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> جاري قراءة الملف...
        </div>
      )}
      {parseError && <NoticeBox notice={{ type: 'error', text: parseError }} />}

      {result && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <div className="bg-emerald-50 text-emerald-800 rounded-lg p-3">
              عناوين صالحة: <b>{result.rows.length}</b>
            </div>
            <div className="bg-gray-100 text-gray-700 rounded-lg p-3">
              مكررة داخل الملف: <b>{result.duplicates}</b>
            </div>
            <div className="bg-red-50 text-red-800 rounded-lg p-3">
              غير صالحة: <b>{result.invalid.length}</b>
            </div>
          </div>
          {result.invalid.length > 0 && (
            <p className="text-xs text-red-700" dir="ltr" style={{ textAlign: 'right' }}>
              {result.invalid.slice(0, 5).join(' ، ')}
              {result.invalid.length > 5 ? ' …' : ''}
            </p>
          )}
          {result.rows.length > 0 && (
            <>
              <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg text-xs">
                {result.rows.slice(0, 20).map((r) => (
                  <div key={r.email} className="flex justify-between px-3 py-1.5 border-b border-gray-100 last:border-0">
                    <span dir="ltr">{r.email}</span>
                    <span className="text-gray-500">{r.full_name}</span>
                  </div>
                ))}
                {result.rows.length > 20 && (
                  <div className="px-3 py-1.5 text-gray-500">… و{result.rows.length - 20} عنواناً آخر</div>
                )}
              </div>
              <ConsentCheckbox checked={confirmed} onChange={setConfirmed} plural />
              <button
                onClick={doImport}
                disabled={importing}
                className="flex items-center gap-2 px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                استيراد {result.rows.length} عنوان
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ===========================================================================
// Template
// ===========================================================================
const SAMPLE_ARTICLE: NewsletterArticle = {
  id: '00000000-0000-0000-0000-000000000000',
  title_ar: 'عنوان خبر تجريبي من منتدى ريدان',
  excerpt_ar: 'هذا نص تجريبي يوضح شكل ملخص الخبر الذي يصل إلى المشتركين في بريدهم الإلكتروني عند نشر خبر جديد على الموقع.',
  featured_image: null,
  published_at: new Date().toISOString(),
};

function TemplateTab() {
  const [settings, setSettings] = useState<NewsletterSettings>(DEFAULT_NEWSLETTER_SETTINGS);
  const [article, setArticle] = useState<NewsletterArticle>(SAMPLE_ARTICLE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    (async () => {
      const [{ data: s, error }, { data: latest }] = await Promise.all([
        supabase.from('newsletter_settings').select('*').eq('id', 1).maybeSingle(),
        supabase
          .from('articles')
          .select('id,title_ar,excerpt_ar,content_ar,featured_image,published_at')
          .eq('is_published', true)
          .order('published_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (error) setNotice({ type: 'error', text: `تعذر تحميل الإعدادات: ${error.message}` });
      if (s) setSettings({ ...DEFAULT_NEWSLETTER_SETTINGS, ...s });
      if (latest) setArticle(latest);
      setLoading(false);
    })();
  }, []);

  const set = (key: keyof NewsletterSettings, value: string) => setSettings((prev) => ({ ...prev, [key]: value }));

  const preview = useMemo(
    () =>
      renderNewsletterEmail({
        settings,
        article,
        unsubscribeUrl: buildUnsubscribeUrl(settings.site_url, '00000000-0000-0000-0000-000000000000'),
      }),
    [settings, article]
  );

  const validate = (): string | null => {
    if (!settings.sender_name.trim()) return 'اسم المرسل مطلوب.';
    if (!EMAIL_RE.test(settings.sender_email.trim())) return 'بريد المرسل غير صحيح.';
    if (settings.reply_to.trim() && !EMAIL_RE.test(settings.reply_to.trim())) return 'بريد الرد غير صحيح.';
    for (const key of ['primary_color', 'accent_color', 'background_color'] as const) {
      if (!HEX_RE.test(settings[key])) return 'الألوان يجب أن تكون بصيغة #RRGGBB.';
    }
    if (!/^https?:\/\//.test(settings.site_url.trim())) return 'رابط الموقع يجب أن يبدأ بـ https://';
    if (settings.logo_url.trim() && !/^https?:\/\//.test(settings.logo_url.trim())) return 'رابط الشعار يجب أن يبدأ بـ https://';
    return null;
  };

  const save = async () => {
    const problem = validate();
    if (problem) {
      setNotice({ type: 'error', text: problem });
      return;
    }
    setSaving(true);
    const payload = {
      sender_name: settings.sender_name.trim(),
      sender_email: settings.sender_email.trim(),
      reply_to: settings.reply_to.trim(),
      logo_url: settings.logo_url.trim(),
      primary_color: settings.primary_color,
      accent_color: settings.accent_color,
      background_color: settings.background_color,
      subject_template: settings.subject_template,
      intro_text: settings.intro_text,
      button_text: settings.button_text,
      footer_text: settings.footer_text,
      site_url: settings.site_url.trim().replace(/\/+$/, ''),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('newsletter_settings').update(payload).eq('id', 1);
    setSaving(false);
    setNotice(error ? { type: 'error', text: `تعذر الحفظ: ${error.message}` } : { type: 'success', text: 'تم حفظ القالب.' });
  };

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'الشعار يجب أن يكون PNG أو JPG أو WEBP وبحجم أقل من 2 ميجابايت.' });
      return;
    }
    setUploading(true);
    const path = `newsletter-logo-${Date.now()}.${file.name.split('.').pop()?.toLowerCase() || 'png'}`;
    const { error } = await supabase.storage.from('post-images').upload(path, file);
    setUploading(false);
    if (error) {
      setNotice({ type: 'error', text: `تعذر رفع الشعار: ${error.message}` });
      return;
    }
    set('logo_url', supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl);
    setNotice({ type: 'success', text: 'تم رفع الشعار. اضغط "حفظ القالب" لاعتماده.' });
  };

  const sendTest = async () => {
    const problem = validate();
    if (problem) {
      setNotice({ type: 'error', text: problem });
      return;
    }
    if (!EMAIL_RE.test(testTo.trim())) {
      setNotice({ type: 'error', text: 'أدخل بريداً صحيحاً لاستلام الرسالة التجريبية.' });
      return;
    }
    setTesting(true);
    const { error } = await supabase.functions.invoke('newsletter-send', {
      body: { action: 'test', to: testTo.trim(), settings },
    });
    setTesting(false);
    setNotice(
      error
        ? { type: 'error', text: `تعذر إرسال الرسالة التجريبية: ${await functionErrorMessage(error)}` }
        : { type: 'success', text: `أُرسلت رسالة تجريبية إلى ${testTo.trim()}.` }
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent';

  return (
    <div className="space-y-4">
      <NoticeBox notice={notice} onClose={() => setNotice(null)} />
      <div className="grid xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 space-y-5">
          <section className="space-y-3">
            <h3 className="font-semibold text-gray-900">المرسل</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="اسم المرسل *">
                <input className={input} value={settings.sender_name} onChange={(e) => set('sender_name', e.target.value)} />
              </Field>
              <Field label="بريد المرسل *">
                <input className={input} dir="ltr" value={settings.sender_email} onChange={(e) => set('sender_email', e.target.value)} />
              </Field>
              <Field label="بريد الرد (اختياري)">
                <input className={input} dir="ltr" value={settings.reply_to} onChange={(e) => set('reply_to', e.target.value)} />
              </Field>
              <Field label="رابط الموقع في الرسائل">
                <input className={input} dir="ltr" value={settings.site_url} onChange={(e) => set('site_url', e.target.value)} />
              </Field>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              يجب أن يكون بريد المرسل على نطاق المنتدى (مثل news@raydanforum.org) ومعتمداً لدى مزوّد البريد مع ضبط سجلات
              SPF و DKIM و DMARC للنطاق، وإلا قد تذهب الرسائل إلى البريد المزعج.
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold text-gray-900">الشعار والألوان</h3>
            <Field label="رابط الشعار (يُستخدم شعار الموقع إن تُرك فارغاً)">
              <div className="flex gap-2">
                <input className={input} dir="ltr" value={settings.logo_url} onChange={(e) => set('logo_url', e.target.value)} />
                <label className="flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 whitespace-nowrap text-sm">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  رفع
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={uploadLogo} />
                </label>
              </div>
            </Field>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ['primary_color', 'اللون الرئيسي'],
                  ['accent_color', 'لون الزر'],
                  ['background_color', 'لون الخلفية'],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={HEX_RE.test(settings[key]) ? settings[key] : '#000000'}
                      onChange={(e) => set(key, e.target.value)}
                      className="h-10 w-12 border border-gray-300 rounded cursor-pointer"
                    />
                    <input className={`${input} font-mono text-xs`} dir="ltr" value={settings[key]} onChange={(e) => set(key, e.target.value)} />
                  </div>
                </Field>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold text-gray-900">نص الرسالة</h3>
            <Field label="عنوان الرسالة ({{title}} = عنوان الخبر)">
              <input className={input} value={settings.subject_template} onChange={(e) => set('subject_template', e.target.value)} />
            </Field>
            <Field label="المقدمة">
              <textarea className={input} rows={2} value={settings.intro_text} onChange={(e) => set('intro_text', e.target.value)} />
            </Field>
            <Field label="نص الزر">
              <input className={input} value={settings.button_text} onChange={(e) => set('button_text', e.target.value)} />
            </Field>
            <Field label="نص التذييل">
              <textarea className={input} rows={2} value={settings.footer_text} onChange={(e) => set('footer_text', e.target.value)} />
            </Field>
            <p className="text-xs text-gray-500">يُضاف رابط إلغاء الاشتراك تلقائياً في كل رسالة.</p>
          </section>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-gray-200">
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              حفظ القالب
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 bg-gray-50 rounded-lg p-3">
            <input
              className={input}
              dir="ltr"
              placeholder="بريد لاستلام رسالة تجريبية"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
            />
            <button
              onClick={sendTest}
              disabled={testing}
              className="flex items-center justify-center gap-2 px-4 py-2 border border-emerald-600 text-emerald-700 rounded-lg hover:bg-emerald-50 disabled:opacity-50 whitespace-nowrap"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              إرسال تجربة
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">معاينة مباشرة</h3>
            <span className="text-xs text-gray-500">بآخر خبر منشور</span>
          </div>
          <div className="text-sm bg-gray-50 rounded-lg p-3 space-y-1">
            <div>
              <span className="text-gray-500">من: </span>
              {settings.sender_name} &lt;<span dir="ltr">{settings.sender_email}</span>&gt;
            </div>
            <div>
              <span className="text-gray-500">الموضوع: </span>
              {preview.subject}
            </div>
          </div>
          <iframe
            title="معاينة رسالة النشرة"
            srcDoc={preview.html}
            sandbox=""
            className="w-full h-[720px] border border-gray-200 rounded-lg bg-white"
          />
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
}

// ===========================================================================
// Send log
// ===========================================================================
interface Campaign {
  id: string;
  article_id: string | null;
  article_title: string;
  status: 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled';
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  last_error: string | null;
  created_at: string;
  completed_at: string | null;
}

const CAMPAIGN_STATUS: Record<Campaign['status'], { label: string; cls: string }> = {
  queued: { label: 'في الانتظار', cls: 'bg-amber-50 text-amber-700' },
  sending: { label: 'جاري الإرسال', cls: 'bg-blue-50 text-blue-700' },
  sent: { label: 'تم الإرسال', cls: 'bg-emerald-50 text-emerald-700' },
  failed: { label: 'فشل', cls: 'bg-red-50 text-red-700' },
  cancelled: { label: 'أُلغي (الخبر غير منشور)', cls: 'bg-gray-100 text-gray-600' },
};

function LogTab() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('newsletter_campaigns')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    setError(error ? error.message : '');
    setCampaigns((data as Campaign[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const active = campaigns.some((c) => c.status === 'queued' || c.status === 'sending');
  useEffect(() => {
    if (!active) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [active, load]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600">
          كل خبر يُرسل مرة واحدة فقط. الإرسال يتم على دفعات خلال دقائق بعد النشر.
        </p>
        <button onClick={load} className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
          <RefreshCw className="w-4 h-4" /> تحديث
        </button>
      </div>
      {error && <NoticeBox notice={{ type: 'error', text: error }} />}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {campaigns.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <History className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            لم يُرسل أي خبر للمشتركين بعد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-right font-medium px-4 py-3">الخبر</th>
                  <th className="text-right font-medium px-4 py-3">الحالة</th>
                  <th className="text-right font-medium px-4 py-3">أُرسل</th>
                  <th className="text-right font-medium px-4 py-3">فشل</th>
                  <th className="text-right font-medium px-4 py-3">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 text-gray-900">{c.article_title || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${CAMPAIGN_STATUS[c.status].cls}`}>
                        {CAMPAIGN_STATUS[c.status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {c.sent_count} / {c.total_recipients}
                    </td>
                    <td className="px-4 py-3 text-gray-700" title={c.last_error || ''}>
                      {c.failed_count}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
