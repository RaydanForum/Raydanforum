import { useState, useEffect } from 'react';
import { Newspaper, Calendar, ArrowRight, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import { parseNewsCategory } from '../lib/newsHelpers';
import { stripUrlsForPreview } from './LinkifiedText';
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

export default function NewsPreview() {
  const { language } = useLanguage();
  const [newsList, setNewsList] = useState<NewsItem[]>(() => {
    try {
      const cached = localStorage.getItem('cached_news_preview');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNews();
  }, []);

  const loadNews = async () => {
    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false })
        .limit(6);

      if (error) throw error;

      if (data) {
        setNewsList(data);
        try {
          localStorage.setItem('cached_news_preview', JSON.stringify(data));
        } catch {}
      }
    } catch (error) {
      console.error('Error loading news preview:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading && newsList.length === 0) {
    return null;
  }

  if (newsList.length === 0) {
    return null;
  }

  return (
    <section className="py-20 bg-gradient-to-br from-blue-50/60 via-white to-slate-50 border-t border-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <div className="flex items-center gap-3 mb-4 justify-center">
            <Newspaper className="w-10 h-10 text-blue-700" />
            <h2 className="text-4xl font-bold text-gray-900">
              {language === 'ar' ? 'آخر الأخبار واللقاءات' : 'Latest News & Media'}
            </h2>
          </div>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            {language === 'ar'
              ? 'متابعة لأحدث أخبار المنتدى واللقاءات الإعلامية والمقابلات والبيانات'
              : 'Follow the latest forum news, media appearances, interviews, and statements'}
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
          {newsList.map((item, index) => {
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
                className="group bg-white rounded-xl overflow-hidden shadow-md hover:shadow-2xl transition-all duration-500 border border-gray-100 hover:border-blue-300 hover:-translate-y-2 cursor-pointer flex flex-col"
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

        <div className="text-center">
          <Link
            to="/news"
            className={`inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-700 to-indigo-700 text-white text-lg font-semibold rounded-full hover:from-blue-800 hover:to-indigo-800 transition-all duration-300 shadow-lg hover:shadow-xl hover:scale-105 ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            <span>{language === 'ar' ? 'جميع الأخبار واللقاءات' : 'All News & Media'}</span>
            {language === 'ar' ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
          </Link>
        </div>
      </div>
    </section>
  );
}
