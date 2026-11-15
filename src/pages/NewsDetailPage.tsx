import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, Clock, Newspaper, ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import ImageGallery from '../components/ImageGallery';
import LinkifiedText from '../components/LinkifiedText';
import SEOHead from '../components/SEOHead';
import { parseNewsCategory } from '../lib/newsHelpers';
import { formatActivityDate, formatActivityTime } from '../lib/dateUtils';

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

export default function NewsDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { language } = useLanguage();
  const [newsItem, setNewsItem] = useState<NewsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (id) {
      loadNewsItem(id);
    }
  }, [id]);

  const loadNewsItem = async (newsId: string) => {
    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('id', newsId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setNewsItem(data);
      } else {
        setError(true);
      }
    } catch (error) {
      console.error('Error loading news item:', error);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-blue-700" />
      </div>
    );
  }

  if (error || !newsItem) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Newspaper className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            {language === 'ar' ? 'الخبر غير موجود' : 'News item not found'}
          </h2>
          <p className="text-gray-600 mb-6">
            {language === 'ar'
              ? 'عذراً، لم نتمكن من العثور على الخبر المطلوب'
              : 'Sorry, we could not find the requested news item'}
          </p>
          <Link
            to="/news"
            className={`inline-flex items-center gap-2 px-6 py-3 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            {language === 'ar' ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            <span>{language === 'ar' ? 'العودة إلى الأخبار' : 'Back to News'}</span>
          </Link>
        </div>
      </div>
    );
  }

  const category = parseNewsCategory(newsItem.slug);
  const displayDate = newsItem.published_at || newsItem.created_at;
  const formattedTime = formatActivityTime(displayDate, language);

  return (
    <div className="min-h-screen bg-gray-50">
      <SEOHead
        pagePath={`/news/${newsItem.id}`}
        title={language === 'ar' ? newsItem.title_ar : newsItem.title_en}
        description={
          language === 'ar'
            ? newsItem.excerpt_ar || newsItem.content_ar.slice(0, 160)
            : newsItem.excerpt_en || newsItem.content_en.slice(0, 160)
        }
        image={newsItem.featured_image || undefined}
      />

      {/* Top Header Section */}
      <div className="bg-white border-b border-gray-200/80 pt-8 pb-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link
            to="/news"
            className={`inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 transition-colors mb-6 group ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            {language === 'ar' ? (
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            ) : (
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            )}
            <span>{language === 'ar' ? 'العودة إلى الأخبار' : 'Back to News'}</span>
          </Link>

          <div className="mb-4">
            <span className="px-3.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-semibold">
              {language === 'ar' ? category.category_ar : category.category_en}
            </span>
          </div>

          <h1
            className={`text-2xl sm:text-3xl lg:text-4xl font-extrabold text-gray-900 leading-snug mb-6 ${
              language === 'ar' ? 'text-right' : 'text-left'
            }`}
          >
            {language === 'ar' ? newsItem.title_ar : newsItem.title_en}
          </h1>

          <div
            className={`flex flex-wrap items-center gap-4 text-sm text-gray-600 ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            <span className="inline-flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">
              <Calendar className="w-4 h-4 text-blue-700" />
              <span>
                {formatActivityDate(displayDate, language, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </span>
            {formattedTime && (
              <span className="inline-flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">
                <Clock className="w-4 h-4 text-blue-700" />
                <span>{formattedTime}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Featured Image Showcase Container */}
      {newsItem.featured_image && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
          <div className="relative w-full rounded-2xl overflow-hidden bg-slate-950 shadow-xl border border-gray-200/80 flex items-center justify-center min-h-[320px] max-h-[550px] lg:max-h-[620px]">
            <img
              src={newsItem.featured_image}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-40 scale-125 pointer-events-none"
            />
            <img
              src={newsItem.featured_image}
              alt={language === 'ar' ? newsItem.title_ar : newsItem.title_en}
              className="relative max-h-[500px] lg:max-h-[580px] w-auto max-w-full object-contain z-10 p-2 sm:p-4 rounded-xl"
            />
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <article
          className={`bg-white rounded-2xl shadow-lg p-8 lg:p-12 ${
            language === 'ar' ? 'text-right' : 'text-left'
          }`}
        >
          <div
            className="prose prose-lg max-w-none prose-headings:font-bold"
            style={{ direction: language === 'ar' ? 'rtl' : 'ltr' }}
          >
            <LinkifiedText
              text={language === 'ar' ? newsItem.content_ar : newsItem.content_en}
              accentColor="blue"
            />
          </div>

          <ImageGallery postId={newsItem.id} postType="article" />
        </article>

        <div className="mt-8 text-center">
          <Link
            to="/news"
            className={`inline-flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            {language === 'ar' ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            <span>{language === 'ar' ? 'عرض جميع الأخبار' : 'View All News'}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
