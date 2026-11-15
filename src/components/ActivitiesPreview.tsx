import { useState, useEffect } from 'react';
import { Calendar, ArrowRight, ArrowLeft, MapPin, Loader2, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import { formatActivityDate, formatActivityTime, isActivityUpcoming } from '../lib/dateUtils';
import { stripUrlsForPreview } from './LinkifiedText';

type Activity = {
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
};

export default function ActivitiesPreview() {
  const { language } = useLanguage();
  const [activities, setActivities] = useState<Activity[]>(() => {
    try {
      const cached = localStorage.getItem('cached_events_preview_v2');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadActivities();
  }, []);

  const loadActivities = async () => {
    try {
      const { data, error } = await supabase
        .from('activities')
        .select('*')
        .order('start_date', { ascending: false })
        .limit(6);

      if (error) throw error;
      if (data) {
        setActivities(data);
        try {
          localStorage.setItem('cached_events_preview_v2', JSON.stringify(data));
        } catch {}
      }
    } catch (error) {
      console.error('Error loading events:', error);
    } finally {
      setLoading(false);
    }
  };

  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';

  return (
    <section className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <div className="flex items-center gap-3 mb-4 justify-center">
            <Calendar className="w-10 h-10 text-blue-600" />
            <h2 className="text-4xl font-bold text-gray-900">
              {language === 'ar' ? 'الفعاليات' : 'Events'}
            </h2>
          </div>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            {language === 'ar'
              ? 'ننظم مجموعة متنوعة من الفعاليات والندوات والمؤتمرات لتعزيز الحوار والتفاهم الاستراتيجي'
              : 'We organize a variety of events, seminars, and conferences to promote dialogue and strategic understanding'}
          </p>
        </div>

        {loading && activities.length === 0 ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
          </div>
        ) : activities.length === 0 ? (
          <div className="text-center py-12 mb-12">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-600">
              {language === 'ar' ? 'لا توجد فعاليات منشورة حالياً' : 'No events available at the moment'}
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
            {activities.map((activity, index) => {
              const upcoming = isActivityUpcoming(activity.start_date, activity.end_date);
              const timeStr = formatActivityTime(activity.start_date, locale);

              return (
                <Link
                  key={activity.id}
                  to={`/activities/${activity.id}`}
                  className="group bg-white rounded-2xl shadow-md hover:shadow-2xl transition-all duration-500 overflow-hidden border border-gray-100 hover:border-blue-200 hover:-translate-y-2 cursor-pointer flex flex-col"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <div className="relative h-64 sm:h-72 overflow-hidden bg-slate-950 flex items-center justify-center">
                    <img
                      src={activity.featured_image}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover blur-xl opacity-40 scale-125"
                    />
                    <img
                      src={activity.featured_image}
                      alt={language === 'ar' ? activity.title_ar : activity.title_en}
                      className="relative max-h-full max-w-full w-auto h-auto object-contain z-10 transition-transform duration-500 group-hover:scale-105 p-1"
                    />
                    <div className={`absolute top-4 ${language === 'ar' ? 'right-4' : 'left-4'} z-20 flex flex-wrap gap-2`}>
                      <span className="px-3 py-1 bg-blue-600 text-white text-xs rounded-full font-medium shadow-lg backdrop-blur-sm">
                        {language === 'ar' ? activity.activity_type_ar : activity.activity_type_en}
                      </span>
                      {upcoming && (
                        <span className="px-3 py-1 bg-emerald-600 text-white text-xs rounded-full font-semibold shadow-lg backdrop-blur-sm">
                          {language === 'ar' ? 'قادم' : 'Upcoming'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className={`text-xl font-bold text-gray-900 mb-3 line-clamp-2 group-hover:text-blue-600 transition-colors ${language === 'ar' ? 'text-right' : 'text-left'}`}>
                        {language === 'ar' ? activity.title_ar : activity.title_en}
                      </h3>
                      <p className={`text-gray-600 leading-relaxed mb-4 line-clamp-3 ${language === 'ar' ? 'text-right' : 'text-left'}`}>
                        {stripUrlsForPreview(language === 'ar' ? activity.description_ar : activity.description_en)}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-gray-100 space-y-2">
                      <div className={`flex flex-wrap items-center gap-3 text-sm text-gray-500 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                        <span className={`inline-flex items-center gap-1.5 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                          <Calendar className="w-4 h-4 text-blue-600 flex-shrink-0" />
                          <span>
                            {formatActivityDate(activity.start_date, locale, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </span>
                        {timeStr && (
                          <span className={`inline-flex items-center gap-1 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                            <Clock className="w-4 h-4 text-blue-600 flex-shrink-0" />
                            <span>{timeStr}</span>
                          </span>
                        )}
                      </div>
                      <div className={`flex items-center gap-2 text-sm text-gray-500 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                        <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        <span className="line-clamp-1">
                          {language === 'ar' ? activity.location_ar : activity.location_en}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <div className="text-center">
          <Link
            to="/activities"
            className={`inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-lg font-semibold rounded-full hover:from-blue-700 hover:to-blue-800 transition-all duration-300 shadow-lg hover:shadow-xl hover:scale-105 ${
              language === 'ar' ? 'flex-row-reverse' : ''
            }`}
          >
            <span>{language === 'ar' ? 'استكشف جميع الفعاليات' : 'Explore All Events'}</span>
            {language === 'ar' ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
          </Link>
        </div>
      </div>
    </section>
  );
}
