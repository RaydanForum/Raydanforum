import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Tag, Newspaper, Loader2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import SEOHead from '../components/SEOHead';
import { parseNewsCategory } from '../lib/newsHelpers';
import { stripUrlsForPreview } from '../components/LinkifiedText';
import { formatActivityDate } from '../lib/dateUtils';

type NewsItem = {
  id: string;
  title_ar: string;
  title_en: string;
  content_ar: string;
  content_en: string;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  slug: string;
  featured_image: string | null;
  published_at: string | null;
  created_at: string;
};

export default function NewsPage() {
  const { language } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [categories, setCategories] = useState<Array<{ id: string; title_ar: string; title_en: string }>>([
    { id: 'all', title_ar: 'الكل', title_en: 'All' },
  ]);

  useEffect(() => {
    loadNews();
  }, []);

  const loadNews = async () => {
    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false });

      if (error) throw error;

      const items = data || [];
      setNewsList(items);

      const categoryMap = new Map<string, { id: string; title_ar: string; title_en: string }>();
      for (const item of items) {
        const parsed = parseNewsCategory(item.slug);
        const catId = parsed.category_ar.toLowerCase().replace(/\s+/g, '-');
        if (!categoryMap.has(catId)) {
          categoryMap.set(catId, {
            id: catId,
            title_ar: parsed.category_ar,
            title_en: parsed.category_en,
          });
        }
      }

      setCategories([
        { id: 'all', title_ar: 'الكل', title_en: 'All' },
        ...Array.from(categoryMap.values()),
      ]);
    } catch (error) {
      // Do not show "no published news" when the request itself failed.
      console.error('Error loading news:', error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const filteredNews =
    selectedCategory === 'all'
      ? newsList
      : newsList.filter((item) => {
          const parsed = parseNewsCategory(item.slug);
          const catId = parsed.category_ar.toLowerCase().replace(/\s+/g, '-');
          return catId === selectedCategory;
        });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-blue-700" />
      </div>
    );
  }

  return (
    <>
      <SEOHead
        pagePath="/news"
        title={language === 'ar' ? 'الأخبار واللقاءات | منتدى ريدان' : 'News & Media | Raydan Forum'}
        description={
          language === 'ar'
            ? 'آخر الأخبار واللقاءات الإعلامية والمقابلات والبيانات الصادرة عن منتدى ريدان للعلاقات الاستراتيجية'
            : 'Latest news, media interviews, meetings, and statements by Raydan Forum for Strategic Relations'
        }
      />
      <div className="min-h-screen bg-gray-50">
        <div
          className="relative h-96 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 overflow-hidden"
          style={{
            backgroundImage:
              'url(https://images.pexels.com/photos/3183197/pexels-photo-3183197.jpeg?auto=compress&cs=tinysrgb&w=1600)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-blue-950/95 to-slate-900/90"></div>
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex flex-col justify-center">
            <div className={`${language === 'ar' ? 'text-right' : 'text-left'} animate-fadeIn`}>
              <div className="flex items-center gap-3 mb-4">
                <Newspaper className="w-12 h-12 text-blue-300" />
                <h1 className="text-5xl font-bold text-white">
                  {language === 'ar' ? 'الأخبار واللقاءات' : 'News & Media'}
                </h1>
              </div>
              <p className="text-xl text-blue-100 max-w-2xl leading-relaxed">
                {language === 'ar'
                  ? 'متابعة لأحدث أخبار منتدى ريدان واللقاءات الإعلامية والمقابلات والبيانات'
                  : 'Follow the latest Raydan Forum news, media interviews, meetings, and statements'}
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          {categories.length > 1 && (
            <div className={`flex items-center gap-4 mb-8 flex-wrap ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
              <Tag className="w-5 h-5 text-gray-600" />
              <span className="text-gray-700 font-medium">
                {language === 'ar' ? 'التصنيف:' : 'Category:'}
              </span>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 rounded-lg font-medium transition-all ${
                    selectedCategory === cat.id
                      ? 'bg-blue-700 text-white shadow-md'
                      : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                  }`}
                >
                  {language === 'ar' ? cat.title_ar : cat.title_en}
                </button>
              ))}
            </div>
          )}

          {loadFailed ? (
            <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-16 text-center">
              <Newspaper className="w-16 h-16 text-red-200 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                {language === 'ar' ? 'تعذر تحميل الأخبار' : 'Could not load the news'}
              </h3>
              <p className="text-gray-600 mb-6">
                {language === 'ar'
                  ? 'حدث خطأ أثناء تحميل الأخبار. يرجى تحديث الصفحة أو المحاولة لاحقاً.'
                  : 'Something went wrong while loading the news. Please refresh or try again later.'}
              </p>
              <button
                onClick={() => {
                  setLoadFailed(false);
                  setLoading(true);
                  loadNews();
                }}
                className="px-6 py-2 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors"
              >
                {language === 'ar' ? 'إعادة المحاولة' : 'Try again'}
              </button>
            </div>
          ) : filteredNews.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-16 text-center">
              <Newspaper className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                {language === 'ar' ? 'لا توجد أخبار منشورة حالياً' : 'No published news yet'}
              </h3>
              <p className="text-gray-600">
                {language === 'ar'
                  ? 'سيتم نشر أحدث الأخبار واللقاءات والمقابلات هنا قريباً.'
                  : 'Latest news, meetings, and interviews will be published here soon.'}
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredNews.map((item, index) => {
                const category = parseNewsCategory(item.slug);
                const displayDate = item.published_at || item.created_at;
                const excerpt =
                  language === 'ar'
                    ? stripUrlsForPreview(item.excerpt_ar || item.content_ar)
                    : stripUrlsForPreview(item.excerpt_en || item.content_en);

                return (
                  <Link
                    key={item.id}
                    to={`/news/${item.id}`}
                    className="group bg-white rounded-xl overflow-hidden shadow-md hover:shadow-2xl transition-all duration-500 border border-gray-100 hover:border-blue-300 hover:-translate-y-2 animate-slideUp flex flex-col cursor-pointer"
                    style={{ animationDelay: `${index * 100}ms` }}
                  >
                    {item.featured_image && (
                      <div className="relative h-64 overflow-hidden bg-slate-900 flex items-center justify-center">
                        <img
                          src={item.featured_image}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover blur-xl opacity-50 scale-110"
                        />
                        <img
                          src={item.featured_image}
                          alt={language === 'ar' ? item.title_ar : item.title_en}
                          className="relative w-full h-full object-contain z-10 p-2 group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className={`absolute top-4 z-20 ${language === 'ar' ? 'right-4' : 'left-4'}`}>
                          <span className="px-3 py-1 bg-blue-700 text-white text-xs rounded-full font-semibold shadow-lg">
                            {language === 'ar' ? category.category_ar : category.category_en}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className={`p-6 flex-1 flex flex-col ${language === 'ar' ? 'text-right' : 'text-left'}`}>
                      <div className={`flex items-center gap-2 text-xs text-gray-500 mb-3 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                        <Calendar className="w-4 h-4 text-blue-600" />
                        <span>
                          {formatActivityDate(displayDate, language, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      <h3 className="text-xl font-bold text-gray-900 mb-3 group-hover:text-blue-700 transition-colors leading-snug line-clamp-2">
                        {language === 'ar' ? item.title_ar : item.title_en}
                      </h3>

                      <p className="text-gray-600 text-base leading-relaxed line-clamp-3 flex-1">
                        {excerpt}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
