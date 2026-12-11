import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Newspaper,
  Calendar,
  Loader2,
  Upload,
  X,
  Clock,
  Send,
  Ban,
  Mail,
  AlertCircle,
} from 'lucide-react';
import { kickNewsletterQueue, type ArticleCampaign } from '../../lib/newsletter';
import PostImagesManager from '../../components/admin/PostImagesManager';
import {
  buildNewsSlug,
  parseNewsCategory,
  extractNewsSlugPrefix,
} from '../../lib/newsHelpers';
import {
  buildTimestampFromDateAndTime,
  extractDateAndTimeForInput,
  formatActivityDate,
} from '../../lib/dateUtils';
import { stripUrlsForPreview } from '../../components/LinkifiedText';

interface NewsRecord {
  id: string;
  title_ar: string;
  title_en: string;
  content_ar: string;
  content_en: string;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  slug: string;
  featured_image: string | null;
  is_published: boolean;
  is_featured: boolean;
  published_at: string | null;
  scheduled_for: string | null;
  notify_subscribers: boolean;
  created_at: string;
}

type NewsStatus = 'published' | 'scheduled' | 'draft';

function getNewsStatus(item: Pick<NewsRecord, 'is_published' | 'scheduled_for'>): NewsStatus {
  if (item.is_published) return 'published';
  return item.scheduled_for ? 'scheduled' : 'draft';
}

const STATUS_BADGE: Record<NewsStatus, { label: string; cls: string }> = {
  published: { label: 'منشور', cls: 'bg-emerald-50 text-emerald-700' },
  scheduled: { label: 'مجدول', cls: 'bg-amber-50 text-amber-700' },
  draft: { label: 'مسودة', cls: 'bg-gray-100 text-gray-600' },
};

const CAMPAIGN_BADGE: Record<ArticleCampaign['status'], string> = {
  queued: 'في انتظار الإرسال للمشتركين',
  sending: 'جاري الإرسال للمشتركين',
  sent: 'أُرسل للمشتركين',
  failed: 'فشل الإرسال للمشتركين',
  cancelled: 'أُلغي الإرسال',
};

const LOCAL_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "YYYY-MM-DDTHH:MM" in the browser's time zone, for <input type="datetime-local">. */
function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const PRESET_CATEGORIES = [
  { ar: 'أخبار', en: 'News' },
  { ar: 'لقاءات', en: 'Meetings' },
  { ar: 'مقابلات', en: 'Interviews' },
  { ar: 'بيانات', en: 'Statements' },
  { ar: 'زيارات', en: 'Visits' },
];

export default function NewsAdminPage() {
  const [newsList, setNewsList] = useState<NewsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<NewsRecord | null>(null);
  const [campaigns, setCampaigns] = useState<Record<string, ArticleCampaign>>({});
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    loadNews();
  }, []);

  const loadNews = async () => {
    try {
      const [{ data, error }, { data: campaignRows }] = await Promise.all([
        supabase.from('articles').select('*').order('published_at', { ascending: false, nullsFirst: false }),
        supabase
          .from('newsletter_campaigns')
          .select('article_id,status,sent_count,total_recipients,completed_at,created_at'),
      ]);

      if (error) throw error;

      // Scheduled first (soonest on top), then the rest by date.
      const items = ((data as NewsRecord[]) || []).slice().sort((a, b) => {
        const sa = getNewsStatus(a) === 'scheduled';
        const sb = getNewsStatus(b) === 'scheduled';
        if (sa !== sb) return sa ? -1 : 1;
        if (sa && sb) return (a.scheduled_for || '').localeCompare(b.scheduled_for || '');
        return 0;
      });
      setNewsList(items);
      setCampaigns(
        Object.fromEntries(((campaignRows as ArticleCampaign[]) || []).map((c) => [c.article_id, c]))
      );
      setLoadError('');
    } catch (error) {
      console.error('Error loading news:', error);
      setLoadError((error as { message?: string })?.message || 'خطأ غير معروف');
    } finally {
      setLoading(false);
    }
  };

  const publishNow = async (item: NewsRecord) => {
    const note = item.notify_subscribers ? '\nسيُرسل الخبر إلى المشتركين.' : '';
    if (!confirm(`نشر "${item.title_ar}" الآن؟${note}`)) return;
    setBusyId(item.id);
    const { error } = await supabase
      .from('articles')
      .update({ is_published: true, scheduled_for: null, published_at: new Date().toISOString() })
      .eq('id', item.id);
    setBusyId(null);
    if (error) {
      alert(`تعذر نشر الخبر:\n${error.message}`);
      return;
    }
    if (item.notify_subscribers) kickNewsletterQueue();
    loadNews();
  };

  const cancelSchedule = async (item: NewsRecord) => {
    if (!confirm(`إلغاء جدولة "${item.title_ar}"؟\nسيبقى الخبر محفوظاً كمسودة غير منشورة، ويمكنك نشره أو جدولته لاحقاً.`)) return;
    setBusyId(item.id);
    const { error } = await supabase.from('articles').update({ scheduled_for: null }).eq('id', item.id);
    setBusyId(null);
    if (error) {
      alert(`تعذر إلغاء الجدولة:\n${error.message}`);
      return;
    }
    loadNews();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('هل أنت متأكد من حذف هذا الخبر؟')) return;

    try {
      const { error } = await supabase.from('articles').delete().eq('id', id);

      if (error) throw error;

      setNewsList(newsList.filter((item) => item.id !== id));
    } catch (error) {
      console.error('Error deleting news:', error);
      alert('حدث خطأ أثناء حذف الخبر');
    }
  };

  const handleEdit = (item: NewsRecord) => {
    setEditingItem(item);
    setShowForm(true);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingItem(null);
    loadNews();
  };

  const filteredNews = newsList.filter((item) => {
    const category = parseNewsCategory(item.slug);
    const q = searchQuery.toLowerCase();
    return (
      item.title_ar.toLowerCase().includes(q) ||
      item.title_en.toLowerCase().includes(q) ||
      category.category_ar.toLowerCase().includes(q) ||
      category.category_en.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-12 h-12 animate-spin text-emerald-600" />
        </div>
      </AdminLayout>
    );
  }

  if (showForm) {
    return (
      <NewsForm
        item={editingItem}
        campaign={editingItem ? campaigns[editingItem.id] : undefined}
        onClose={handleFormClose}
      />
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">إدارة الأخبار واللقاءات</h1>
            <p className="text-gray-600 mt-1">
              إضافة وتعديل الأخبار واللقاءات الإعلامية والمقابلات والبيانات
            </p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
          >
            <Plus className="w-5 h-5" />
            <span>إضافة خبر جديد</span>
          </button>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="البحث في الأخبار واللقاءات..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-10 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
            />
          </div>
        </div>

        {loadError && (
          <div className="flex items-start gap-2 bg-red-50 text-red-800 rounded-lg px-4 py-3 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>تعذر تحميل الأخبار: {loadError}</span>
          </div>
        )}

        {filteredNews.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <Newspaper className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              لا توجد أخبار مضافة
            </h3>
            <p className="text-gray-600 mb-6">
              {searchQuery
                ? 'لم يتم العثور على نتائج مطابقة'
                : 'ابدأ بإضافة أول خبر أو لقاء إعلامي، أو انقل الأخبار السابقة من قسم الفعاليات بضغطة زر'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
              >
                <Plus className="w-5 h-5" />
                <span>إضافة خبر جديد</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-6">
            {filteredNews.map((item) => {
              const category = parseNewsCategory(item.slug);
              const displayDate = item.published_at || item.created_at;
              const status = getNewsStatus(item);
              const campaign = campaigns[item.id];
              const busy = busyId === item.id;

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-lg shadow-sm border p-6 hover:shadow-md transition ${
                    status === 'scheduled' ? 'border-amber-300' : 'border-gray-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row gap-6">
                    {item.featured_image && (
                      <img
                        src={item.featured_image}
                        alt={item.title_ar}
                        className="w-full sm:w-32 h-40 sm:h-32 object-cover rounded-lg flex-shrink-0 bg-gray-100"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h3 className="text-lg font-semibold text-gray-900">
                              {item.title_ar}
                            </h3>
                          </div>
                          <p className="text-sm text-gray-500 mb-2">
                            {item.title_en}
                          </p>
                          <p className="text-sm text-gray-700 line-clamp-2">
                            {item.content_ar}
                          </p>
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            onClick={() => handleEdit(item)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="تعديل"
                          >
                            <Edit className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="حذف"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                        <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${STATUS_BADGE[status].cls}`}>
                          {STATUS_BADGE[status].label}
                        </span>
                        {status === 'scheduled' && item.scheduled_for ? (
                          <span className="flex items-center gap-1 text-amber-700 font-medium">
                            <Clock className="w-4 h-4" />
                            يُنشر تلقائياً: {formatDateTime(item.scheduled_for)}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-4 h-4 text-gray-400" />
                            {formatActivityDate(displayDate, 'ar', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        )}
                        <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                          {category.category_ar} / {category.category_en}
                        </span>
                        {campaign ? (
                          <span className="flex items-center gap-1 text-xs text-gray-600">
                            <Mail className="w-3.5 h-3.5" />
                            {CAMPAIGN_BADGE[campaign.status]} ({campaign.sent_count}/{campaign.total_recipients})
                          </span>
                        ) : (
                          item.notify_subscribers &&
                          status !== 'published' && (
                            <span className="flex items-center gap-1 text-xs text-gray-600">
                              <Mail className="w-3.5 h-3.5" />
                              سيُرسل للمشتركين عند النشر
                            </span>
                          )
                        )}
                      </div>
                      {status !== 'published' && (
                        <div className="flex flex-wrap gap-2 mt-4">
                          <button
                            onClick={() => publishNow(item)}
                            disabled={busy}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            نشر الآن
                          </button>
                          {status === 'scheduled' && (
                            <>
                              <button
                                onClick={() => handleEdit(item)}
                                disabled={busy}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-amber-400 text-amber-800 rounded-lg hover:bg-amber-50 disabled:opacity-50"
                              >
                                <Clock className="w-4 h-4" />
                                تعديل الموعد
                              </button>
                              <button
                                onClick={() => cancelSchedule(item)}
                                disabled={busy}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                              >
                                <Ban className="w-4 h-4" />
                                إلغاء الجدولة
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

type PublishMode = 'now' | 'schedule' | 'draft';

function NewsForm({
  item,
  campaign,
  onClose,
}: {
  item: NewsRecord | null;
  campaign?: ArticleCampaign;
  onClose: () => void;
}) {
  const initialCategory = parseNewsCategory(item?.slug);
  const initialDateParts = extractDateAndTimeForInput(
    item?.published_at || new Date().toISOString().slice(0, 10) + 'T12:00:00.001Z'
  );
  const initialStatus: NewsStatus = item ? getNewsStatus(item) : 'published';

  const [publishMode, setPublishMode] = useState<PublishMode>(
    initialStatus === 'scheduled' ? 'schedule' : initialStatus === 'draft' ? 'draft' : 'now'
  );
  const [scheduledAt, setScheduledAt] = useState<string>(toLocalInputValue(item?.scheduled_for));
  // New news is sent to subscribers by default; the editor can untick it.
  const [notifySubscribers, setNotifySubscribers] = useState<boolean>(item ? item.notify_subscribers : true);
  const [activeSubscribers, setActiveSubscribers] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const alreadySent = Boolean(campaign && campaign.status !== 'cancelled');

  useEffect(() => {
    supabase.rpc('newsletter_active_count').then(({ data }) => {
      if (typeof data === 'number') setActiveSubscribers(data);
    });
  }, []);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>(item?.featured_image || '');
  const [formData, setFormData] = useState({
    title_ar: item?.title_ar || '',
    title_en: item?.title_en || '',
    content_ar: item?.content_ar || '',
    content_en: item?.content_en || '',
    category_ar: initialCategory.category_ar,
    category_en: initialCategory.category_en,
    featured_image: item?.featured_image || '',
    published_date: initialDateParts.date || new Date().toISOString().split('T')[0],
    published_time: initialDateParts.time || '',
  });

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const maxSize = 5 * 1024 * 1024;
      if (file.size > maxSize) {
        alert(
          `حجم الصورة كبير جداً (${(file.size / (1024 * 1024)).toFixed(2)} ميجابايت).\nالحد الأقصى المسموح به هو 5 ميجابايت.\nيرجى تقليل حجم الصورة قبل رفعها.`
        );
        e.target.value = '';
        return;
      }

      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type.toLowerCase())) {
        alert('صيغة الصورة غير مدعومة. الصيغ المسموحة هي: JPG, PNG, WEBP.');
        e.target.value = '';
        return;
      }

      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview('');
    setFormData((prev) => ({ ...prev, featured_image: '' }));
  };

  const uploadImage = async (): Promise<string> => {
    if (!imageFile) return formData.featured_image;

    const maxSize = 5 * 1024 * 1024;
    if (imageFile.size > maxSize) {
      throw new Error(
        `حجم الصورة (${(imageFile.size / (1024 * 1024)).toFixed(2)} ميجابايت) يتجاوز الحد الأقصى (5 ميجابايت).`
      );
    }

    setUploading(true);
    try {
      const fileExt = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `news-${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(fileName, imageFile);

      if (uploadError) {
        console.error('Supabase upload error details:', uploadError);
        throw new Error(uploadError.message || 'فشل رفع الصورة');
      }

      const { data } = supabase.storage.from('post-images').getPublicUrl(fileName);

      return data.publicUrl;
    } catch (error: any) {
      console.error('Error uploading image:', error);
      throw error instanceof Error ? error : new Error('فشل رفع الصورة');
    } finally {
      setUploading(false);
    }
  };

  /** Returns an error message, or null when the form can be saved. */
  const validate = (): string | null => {
    if (!imageFile && !formData.featured_image) {
      return 'يرجى اختيار الصورة الرئيسية للخبر.';
    }
    if (publishMode === 'now') {
      if (!formData.published_date) return 'يرجى تحديد تاريخ النشر.';
      const today = toLocalInputValue(new Date().toISOString()).slice(0, 10);
      const isFuture = formData.published_time
        ? new Date(buildTimestampFromDateAndTime(formData.published_date, formData.published_time)).getTime() >
          Date.now() + 5 * 60 * 1000
        : formData.published_date > today;
      if (isFuture) {
        return 'تاريخ النشر في المستقبل. لنشر الخبر لاحقاً اختر "جدولة النشر" بدلاً من "نشر الآن".';
      }
    }
    if (publishMode === 'schedule') {
      if (!scheduledAt) return 'يرجى تحديد تاريخ ووقت النشر المجدول.';
      const when = new Date(scheduledAt);
      if (isNaN(when.getTime())) return 'موعد النشر غير صالح.';
      if (when.getTime() <= Date.now() + 60 * 1000) {
        return 'موعد النشر المجدول يجب أن يكون في المستقبل (بعد دقيقة على الأقل).';
      }
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const problem = validate();
    if (problem) {
      setFormError(problem);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setLoading(true);

    try {
      const scheduledIso = publishMode === 'schedule' ? new Date(scheduledAt).toISOString() : null;
      const publishedIso =
        publishMode === 'now'
          ? buildTimestampFromDateAndTime(formData.published_date, formData.published_time)
          : publishMode === 'schedule'
            ? scheduledIso
            : item?.published_at ?? null;

      const imageUrl = await uploadImage();
      const existingPrefix = extractNewsSlugPrefix(item?.slug);
      const slug = buildNewsSlug(
        formData.category_ar,
        formData.category_en,
        existingPrefix || undefined
      );

      const excerptAr =
        stripUrlsForPreview(formData.content_ar).slice(0, 220) || formData.title_ar;
      const excerptEn =
        stripUrlsForPreview(formData.content_en).slice(0, 220) || formData.title_en;

      const data = {
        title_ar: formData.title_ar,
        title_en: formData.title_en,
        content_ar: formData.content_ar,
        content_en: formData.content_en,
        excerpt_ar: excerptAr,
        excerpt_en: excerptEn,
        slug,
        featured_image: imageUrl || null,
        is_published: publishMode === 'now',
        is_featured: false,
        published_at: publishedIso,
        scheduled_for: scheduledIso,
        notify_subscribers: alreadySent ? true : notifySubscribers,
      };

      if (item) {
        const { error } = await supabase
          .from('articles')
          .update(data)
          .eq('id', item.id);

        if (error) throw error;
      } else {
        const { error } = await supabase.from('articles').insert([data]);

        if (error) throw error;
      }

      // Published now and meant for subscribers: start sending right away
      // instead of waiting for the next scheduler tick.
      if (data.is_published && data.notify_subscribers && !alreadySent) kickNewsletterQueue();

      onClose();
    } catch (error: any) {
      console.error('Error saving news item:', error);
      const msg = error?.message || 'حدث خطأ غير معروف أثناء حفظ الخبر';
      setFormError(`تعذر حفظ الخبر: ${msg}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setLoading(false);
    }
  };

  const submitLabel =
    publishMode === 'schedule' ? 'جدولة الخبر' : publishMode === 'draft' ? 'حفظ كمسودة' : item?.is_published ? 'حفظ التعديلات' : 'نشر الخبر';

  return (
    <AdminLayout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            {item ? 'تعديل الخبر / اللقاء' : 'إضافة خبر أو لقاء جديد'}
          </h1>
        </div>

        {formError && (
          <div role="alert" className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 mb-4 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                العنوان بالعربية *
              </label>
              <input
                type="text"
                required
                value={formData.title_ar}
                onChange={(e) => setFormData({ ...formData, title_ar: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Title in English *
              </label>
              <input
                type="text"
                required
                value={formData.title_en}
                onChange={(e) => setFormData({ ...formData, title_en: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                التفاصيل / الخبر بالعربية *
              </label>
              <textarea
                required
                rows={7}
                value={formData.content_ar}
                onChange={(e) => setFormData({ ...formData, content_ar: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-500 mt-1">
                أي رابط يوتيوب أو مصدر خارجي داخل النص سيظهر تلقائياً كرابط قابل للنقر في نافذة جديدة.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Content in English *
              </label>
              <textarea
                required
                rows={7}
                value={formData.content_en}
                onChange={(e) => setFormData({ ...formData, content_en: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-500 mt-1">
                Any YouTube or external URL inside the text will automatically become a clickable link.
              </p>
            </div>
          </div>

          {/* Category Quick Selector & Custom Input */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-gray-600">اختيار سريع للتصنيف:</span>
              {PRESET_CATEGORIES.map((preset) => (
                <button
                  key={preset.ar}
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      category_ar: preset.ar,
                      category_en: preset.en,
                    })
                  }
                  className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                    formData.category_ar === preset.ar
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {preset.ar} / {preset.en}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  التصنيف بالعربية *
                </label>
                <input
                  type="text"
                  required
                  value={formData.category_ar}
                  onChange={(e) => setFormData({ ...formData, category_ar: e.target.value })}
                  placeholder="مثال: أخبار، لقاءات، مقابلات"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category in English *
                </label>
                <input
                  type="text"
                  required
                  value={formData.category_en}
                  onChange={(e) => setFormData({ ...formData, category_en: e.target.value })}
                  placeholder="Example: News, Meetings, Interviews"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Publishing: now / scheduled / draft */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-4">
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-2">موعد النشر *</span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['now', item?.is_published ? 'منشور' : 'نشر الآن', Send],
                    ['schedule', 'جدولة النشر لوقت لاحق', Clock],
                    ['draft', 'حفظ كمسودة (غير منشور)', Edit],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <label
                    key={mode}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer text-sm transition ${
                      publishMode === mode
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <input
                      type="radio"
                      name="publish-mode"
                      value={mode}
                      checked={publishMode === mode}
                      onChange={() => setPublishMode(mode)}
                      className="sr-only"
                    />
                    <Icon className="w-4 h-4" />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {publishMode === 'now' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    تاريخ الخبر *
                  </label>
                  <input
                    type="date"
                    value={formData.published_date}
                    onChange={(e) => setFormData({ ...formData, published_date: e.target.value })}
                    className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      الوقت (اختياري)
                    </label>
                    {formData.published_time && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, published_time: '' })}
                        className="text-xs text-red-600 hover:underline"
                      >
                        مسح الوقت
                      </button>
                    )}
                  </div>
                  <input
                    type="time"
                    value={formData.published_time}
                    onChange={(e) => setFormData({ ...formData, published_time: e.target.value })}
                    className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>
              </div>
            )}

            {publishMode === 'schedule' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  تاريخ ووقت النشر التلقائي *
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  min={toLocalInputValue(new Date(Date.now() + 2 * 60 * 1000).toISOString())}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full md:w-80 px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  dir="ltr"
                />
                <p className="text-xs text-gray-500 mt-2 leading-relaxed">
                  بتوقيت جهازك ({LOCAL_TIMEZONE}). لن يظهر الخبر في الموقع قبل هذا الموعد، ثم يُنشر تلقائياً خلال
                  دقيقة من الموعد{notifySubscribers && !alreadySent ? ' ويُرسل للمشتركين' : ''}.
                  {scheduledAt && !isNaN(new Date(scheduledAt).getTime()) && (
                    <span className="block font-medium text-amber-700 mt-1">
                      سيُنشر: {formatDateTime(new Date(scheduledAt).toISOString())}
                    </span>
                  )}
                </p>
              </div>
            )}

            {publishMode === 'draft' && (
              <p className="text-sm text-gray-600">
                لن يظهر الخبر في الموقع ولن يُرسل لأحد. يمكنك نشره أو جدولته لاحقاً من قائمة الأخبار.
              </p>
            )}
          </div>

          {/* Newsletter */}
          <div className="bg-teal-50 p-4 rounded-xl border border-teal-200">
            {alreadySent && campaign ? (
              <p className="flex items-center gap-2 text-sm text-teal-900">
                <Mail className="w-4 h-4 flex-shrink-0" />
                {CAMPAIGN_BADGE[campaign.status]} ({campaign.sent_count}/{campaign.total_recipients})
                {campaign.completed_at ? ` بتاريخ ${formatDateTime(campaign.completed_at)}` : ''}. لا يُرسل الخبر
                الواحد أكثر من مرة.
              </p>
            ) : (
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifySubscribers}
                  onChange={(e) => setNotifySubscribers(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <span className="text-sm text-teal-900">
                  <span className="font-medium">إرسال هذا الخبر إلى المشتركين في النشرة البريدية</span>
                  <span className="block text-teal-700 mt-0.5">
                    {activeSubscribers === null ? '' : `عدد المشتركين النشطين: ${activeSubscribers}. `}
                    {publishMode === 'now'
                      ? item?.is_published
                        ? 'يُرسل فور الحفظ.'
                        : 'يُرسل فور النشر.'
                      : publishMode === 'schedule'
                        ? 'يُرسل تلقائياً في موعد النشر المجدول.'
                        : 'يُرسل عند نشر المسودة لاحقاً.'}
                  </span>
                </span>
              </label>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              الصورة الرئيسية *
            </label>
            {imagePreview ? (
              <div className="relative inline-block">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-full max-w-md h-48 object-cover rounded-lg border-2 border-gray-200"
                />
                <button
                  type="button"
                  onClick={removeImage}
                  className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <label className="flex items-center justify-center gap-2 px-6 py-3 bg-gray-100 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition">
                  <Upload className="w-5 h-5 text-gray-600" />
                  <span className="text-gray-700">اختر صورة</span>
                  {/* No `required` here: a hidden required input makes the browser
                      silently block the submit. The image is checked in validate(). */}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
                <span className="text-sm text-gray-500">JPG, PNG, WEBP (حد أقصى 5MB)</span>
              </div>
            )}
          </div>

          {item && <PostImagesManager postId={item.id} postType="article" />}

          <div className="flex items-center gap-4 pt-6 border-t border-gray-200">
            <button
              type="submit"
              disabled={loading || uploading}
              className="flex-1 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading || uploading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{uploading ? 'جاري رفع الصورة...' : 'جاري الحفظ...'}</span>
                </>
              ) : (
                <span>{submitLabel}</span>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={loading || uploading}
              className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition disabled:opacity-50"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
