import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Calendar,
  MapPin,
  Loader2,
  Clock,
  Upload,
  X,
  Newspaper,
  Info,
} from 'lucide-react';
import PostImagesManager from '../../components/admin/PostImagesManager';
import {
  buildTimestampFromDateAndTime,
  extractDateAndTimeForInput,
  formatActivityDate,
  formatActivityTime,
  isActivityUpcoming,
} from '../../lib/dateUtils';
import { buildNewsSlug } from '../../lib/newsHelpers';
import { stripUrlsForPreview } from '../../components/LinkifiedText';

interface Activity {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  activity_type_ar: string;
  activity_type_en: string;
  location_ar: string;
  location_en: string;
  featured_image: string;
  start_date: string;
  end_date: string | null;
  is_upcoming: boolean;
  registration_link: string | null;
}

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  useEffect(() => {
    loadActivities();
  }, []);

  const loadActivities = async () => {
    try {
      const { data, error } = await supabase
        .from('activities')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) throw error;
      setActivities(data || []);
    } catch (error) {
      console.error('Error loading activities:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('هل أنت متأكد من حذف هذه الفعالية؟')) return;

    try {
      const { error } = await supabase.from('activities').delete().eq('id', id);

      if (error) throw error;

      setActivities(activities.filter((a) => a.id !== id));
    } catch (error) {
      console.error('Error deleting activity:', error);
      alert('حدث خطأ أثناء حذف الفعالية');
    }
  };

  const handleMoveToNews = async (activity: Activity) => {
    if (
      !confirm(
        `هل تريد نقل "${activity.title_ar}" من الفعاليات إلى قسم الأخبار؟\nسيتم نقل المحتوى والصور المرفقة تلقائياً.`
      )
    ) {
      return;
    }

    setMovingId(activity.id);
    try {
      const excerptAr = stripUrlsForPreview(activity.description_ar).slice(0, 220) || activity.title_ar;
      const excerptEn = stripUrlsForPreview(activity.description_en).slice(0, 220) || activity.title_en;
      const slug = buildNewsSlug(
        activity.activity_type_ar || 'أخبار',
        activity.activity_type_en || 'News'
      );

      const { data: insertedNews, error: insertError } = await supabase
        .from('articles')
        .insert([
          {
            title_ar: activity.title_ar,
            title_en: activity.title_en,
            content_ar: activity.description_ar,
            content_en: activity.description_en,
            excerpt_ar: excerptAr,
            excerpt_en: excerptEn,
            slug,
            featured_image: activity.featured_image,
            is_published: true,
            is_featured: false,
            published_at: activity.start_date,
          },
        ])
        .select('id')
        .single();

      if (insertError) throw insertError;

      if (insertedNews?.id) {
        await supabase
          .from('post_images')
          .update({ post_id: insertedNews.id, post_type: 'article' })
          .eq('post_id', activity.id)
          .eq('post_type', 'activity');
      }

      const { error: deleteError } = await supabase
        .from('activities')
        .delete()
        .eq('id', activity.id);

      if (deleteError) throw deleteError;

      setActivities(activities.filter((a) => a.id !== activity.id));
      alert('تم نقل المنشور إلى قسم الأخبار بنجاح.');
    } catch (error: any) {
      console.error('Error moving activity to news:', error);
      alert(`حدث خطأ أثناء النقل إلى الأخبار:\n${error?.message || 'خطأ غير معروف'}`);
    } finally {
      setMovingId(null);
    }
  };

  const handleEdit = (activity: Activity) => {
    setEditingActivity(activity);
    setShowForm(true);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingActivity(null);
    loadActivities();
  };

  const filteredActivities = activities.filter(
    (a) =>
      a.title_ar.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.title_en.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.activity_type_ar.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
    return <ActivityForm activity={editingActivity} onClose={handleFormClose} />;
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">إدارة الفعاليات</h1>
            <p className="text-gray-600 mt-1">
              إضافة وتعديل الفعاليات والمؤتمرات والندوات وورش العمل
            </p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
          >
            <Plus className="w-5 h-5" />
            <span>إضافة فعالية جديدة</span>
          </button>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="البحث في الفعاليات..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-10 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
            />
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              لا توجد فعاليات
            </h3>
            <p className="text-gray-600 mb-6">
              {searchQuery
                ? 'لم يتم العثور على نتائج مطابقة'
                : 'ابدأ بإضافة أول فعالية'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
              >
                <Plus className="w-5 h-5" />
                <span>إضافة فعالية جديدة</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-6">
            {filteredActivities.map((activity) => {
              const upcoming = isActivityUpcoming(activity.start_date, activity.end_date);
              const formattedTime = formatActivityTime(activity.start_date, 'ar');

              return (
                <div
                  key={activity.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition"
                >
                  <div className="flex flex-col sm:flex-row gap-6">
                    <img
                      src={activity.featured_image}
                      alt={activity.title_ar}
                      className="w-full sm:w-32 h-40 sm:h-32 object-cover rounded-lg flex-shrink-0 bg-gray-100"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <h3 className="text-lg font-semibold text-gray-900">
                              {activity.title_ar}
                            </h3>
                            {upcoming ? (
                              <span className="px-2.5 py-0.5 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                                قادم
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-full">
                                منتهي
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-500 mb-2">
                            {activity.title_en}
                          </p>
                          <p className="text-sm text-gray-700 line-clamp-2">
                            {activity.description_ar}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            onClick={() => handleMoveToNews(activity)}
                            disabled={movingId === activity.id}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition disabled:opacity-50"
                            title="نقل هذا المنشور إلى قسم الأخبار"
                          >
                            {movingId === activity.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Newspaper className="w-4 h-4" />
                            )}
                            <span className="hidden md:inline">نقل إلى الأخبار</span>
                          </button>
                          <button
                            onClick={() => handleEdit(activity)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="تعديل"
                          >
                            <Edit className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => handleDelete(activity.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="حذف"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          {formatActivityDate(activity.start_date, 'ar', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        {formattedTime && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4 text-gray-400" />
                            {formattedTime}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <MapPin className="w-4 h-4 text-gray-400" />
                          {activity.location_ar}
                        </span>
                        <span className="px-2 py-1 bg-purple-50 text-purple-700 rounded text-xs">
                          {activity.activity_type_ar}
                        </span>
                      </div>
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

function ActivityForm({
  activity,
  onClose,
}: {
  activity: Activity | null;
  onClose: () => void;
}) {
  const initialStart = extractDateAndTimeForInput(activity?.start_date);
  const initialEnd = extractDateAndTimeForInput(activity?.end_date);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>(activity?.featured_image || '');
  const [formData, setFormData] = useState({
    title_ar: activity?.title_ar || '',
    title_en: activity?.title_en || '',
    description_ar: activity?.description_ar || '',
    description_en: activity?.description_en || '',
    activity_type_ar: activity?.activity_type_ar || '',
    activity_type_en: activity?.activity_type_en || '',
    location_ar: activity?.location_ar || '',
    location_en: activity?.location_en || '',
    featured_image: activity?.featured_image || '',
    start_date: initialStart.date,
    start_time: initialStart.time,
    end_date: initialEnd.date,
    end_time: initialEnd.time,
    registration_link: activity?.registration_link || '',
  });

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const maxSize = 5 * 1024 * 1024;
      if (file.size > maxSize) {
        alert(
          `حجم الصورة كبير جداً (${(file.size / (1024 * 1024)).toFixed(2)} ميجابايت).\nالحد الأقصى المسموح به هو 5 ميجابايت.\nيرجى تقليل حجم الصورة (ضغطها) قبل رفعها.`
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
  };

  const uploadImage = async (): Promise<string> => {
    if (!imageFile) return formData.featured_image;

    const maxSize = 5 * 1024 * 1024;
    if (imageFile.size > maxSize) {
      throw new Error(`حجم الصورة (${(imageFile.size / (1024 * 1024)).toFixed(2)} ميجابايت) يتجاوز الحد الأقصى (5 ميجابايت).`);
    }

    setUploading(true);
    try {
      const fileExt = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('activity-images')
        .upload(filePath, imageFile);

      if (uploadError) {
        console.error('Supabase upload error details:', uploadError);
        const errMsg = uploadError.message || '';
        if (errMsg.includes('exceeded the maximum allowed size') || (uploadError as any).statusCode === '413') {
          throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).');
        }
        if (errMsg.includes('mime') || (uploadError as any).statusCode === '400') {
          throw new Error('صيغة الصورة غير مدعومة.');
        }
        if ((uploadError as any).statusCode === '401' || (uploadError as any).statusCode === '403' || errMsg.includes('policy')) {
          throw new Error('انتهت صلاحية الجلسة أو ليس لديك صلاحية المشرف. يرجى تسجيل الخروج والدخول مجدداً.');
        }
        throw new Error(errMsg || 'فشل رفع الصورة');
      }

      const { data } = supabase.storage
        .from('activity-images')
        .getPublicUrl(filePath);

      return data.publicUrl;
    } catch (error: any) {
      console.error('Error uploading image:', error);
      throw error instanceof Error ? error : new Error('فشل رفع الصورة');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (!formData.start_date) {
        throw new Error('يرجى تحديد تاريخ البدء.');
      }

      const startIso = buildTimestampFromDateAndTime(formData.start_date, formData.start_time);

      let endIso: string | null = null;
      if (formData.end_date) {
        endIso = buildTimestampFromDateAndTime(formData.end_date, formData.end_time);
      }

      const imageUrl = await uploadImage();
      const autoIsUpcoming = isActivityUpcoming(startIso, endIso);

      const data = {
        title_ar: formData.title_ar,
        title_en: formData.title_en,
        description_ar: formData.description_ar,
        description_en: formData.description_en,
        activity_type_ar: formData.activity_type_ar,
        activity_type_en: formData.activity_type_en,
        location_ar: formData.location_ar,
        location_en: formData.location_en,
        featured_image: imageUrl,
        start_date: startIso,
        end_date: endIso,
        is_upcoming: autoIsUpcoming,
        registration_link: formData.registration_link ? formData.registration_link.trim() : null,
      };

      if (activity) {
        const { error } = await supabase
          .from('activities')
          .update(data)
          .eq('id', activity.id);

        if (error) {
          if (error.code === '42501' || error.message?.includes('policy')) {
            throw new Error('انتهت صلاحية الجلسة أو ليس لديك إذن المشرف. يرجى إعادة تسجيل الدخول.');
          }
          throw error;
        }
      } else {
        const { error } = await supabase.from('activities').insert([data]);

        if (error) {
          if (error.code === '42501' || error.message?.includes('policy')) {
            throw new Error('انتهت صلاحية الجلسة أو ليس لديك إذن المشرف. يرجى إعادة تسجيل الدخول.');
          }
          throw error;
        }
      }

      onClose();
    } catch (error: any) {
      console.error('Error saving activity:', error);
      const msg = error?.message || 'حدث خطأ غير معروف أثناء حفظ الفعالية';
      alert(`تعذر حفظ الفعالية:\n${msg}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            {activity ? 'تعديل الفعالية' : 'إضافة فعالية جديدة'}
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-6">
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
                الوصف بالعربية *
              </label>
              <textarea
                required
                rows={5}
                value={formData.description_ar}
                onChange={(e) => setFormData({ ...formData, description_ar: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-500 mt-1">
                أي رابط تكتبه داخل النص (مثل يوتيوب أو مصادر خارجية) سيظهر تلقائياً كرابط قابل للنقر.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description in English *
              </label>
              <textarea
                required
                rows={5}
                value={formData.description_en}
                onChange={(e) => setFormData({ ...formData, description_en: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-500 mt-1">
                Any URL inside the text will automatically become a clickable link.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                نوع الفعالية بالعربية *
              </label>
              <input
                type="text"
                required
                value={formData.activity_type_ar}
                onChange={(e) => setFormData({ ...formData, activity_type_ar: e.target.value })}
                placeholder="مثال: ورشة عمل، مؤتمر، ندوة"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Event Type in English *
              </label>
              <input
                type="text"
                required
                value={formData.activity_type_en}
                onChange={(e) => setFormData({ ...formData, activity_type_en: e.target.value })}
                placeholder="Example: Workshop, Conference, Seminar"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                المكان بالعربية *
              </label>
              <input
                type="text"
                required
                value={formData.location_ar}
                onChange={(e) => setFormData({ ...formData, location_ar: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Location in English *
              </label>
              <input
                type="text"
                required
                value={formData.location_en}
                onChange={(e) => setFormData({ ...formData, location_en: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
          </div>

          {/* Separated Date (Required) and Time (Optional) */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  تاريخ البدء *
                </label>
                <input
                  type="date"
                  required
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    وقت البدء (اختياري)
                  </label>
                  {formData.start_time && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, start_time: '' })}
                      className="text-xs text-red-600 hover:underline"
                    >
                      مسح الوقت
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-500 mt-1">
                  إذا تُرك فارغاً فلن يظهر الوقت في صفحة الفعالية.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-gray-200">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    تاريخ الانتهاء (اختياري)
                  </label>
                  {formData.end_date && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, end_date: '', end_time: '' })}
                      className="text-xs text-red-600 hover:underline"
                    >
                      مسح التاريخ
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    وقت الانتهاء (اختياري)
                  </label>
                  {formData.end_time && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, end_time: '' })}
                      className="text-xs text-red-600 hover:underline"
                    >
                      مسح الوقت
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={formData.end_time}
                  disabled={!formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:bg-gray-100 disabled:text-gray-400"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
              <Info className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>
                تُحسب حالة «قادم / منتهي» تلقائياً بناءً على تاريخ الفعالية، وتعرض الصفحة الرئيسية أحدث 6 فعاليات تلقائياً.
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              الصورة المميزة *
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
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                    required={!activity}
                  />
                </label>
                <span className="text-sm text-gray-500">JPG, PNG, WEBP (حد أقصى 5MB)</span>
              </div>
            )}
          </div>

          {activity && (
            <PostImagesManager postId={activity.id} postType="activity" />
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              رابط التسجيل (اختياري)
            </label>
            <input
              type="url"
              value={formData.registration_link}
              onChange={(e) => setFormData({ ...formData, registration_link: e.target.value })}
              placeholder="https://example.com/register"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
            />
          </div>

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
                <span>{activity ? 'حفظ التعديلات' : 'إضافة الفعالية'}</span>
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
