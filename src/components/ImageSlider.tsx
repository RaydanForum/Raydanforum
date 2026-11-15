import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Newspaper, Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import { parseNewsCategory } from '../lib/newsHelpers';
import { formatActivityDate } from '../lib/dateUtils';
import { stripUrlsForPreview } from './LinkifiedText';
import './ImageSlider.css';

interface HeroStory {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  image_url: string | null;
  category_ar: string;
  category_en: string;
  date: string | null;
  href: string | null;
  external: boolean;
}

interface ImageSliderProps {
  title: string;
  introduction: string;
  actionLabel: string;
  actionLink: string;
}

const STORY_LIMIT = 4;
const ROTATION_INTERVAL = 5000;

function HeroLink({ href, external = false, className, children }: {
  href: string;
  external?: boolean;
  className: string;
  children: ReactNode;
}) {
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
  ) : (
    <Link to={href} className={className}>{children}</Link>
  );
}

function StoryImage({ src, className }: {
  src: string | null;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={className} aria-hidden="true">
      {src && !failed ? (
        <img
          className="hero-news__image"
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="hero-news__image-fallback"><Newspaper strokeWidth={1} /></div>
      )}
    </div>
  );
}

export default function ImageSlider({ title, introduction, actionLabel, actionLink }: ImageSliderProps) {
  const { language } = useLanguage();
  const isArabic = language === 'ar';
  const Arrow = isArabic ? ArrowLeft : ArrowRight;
  const Previous = isArabic ? ChevronRight : ChevronLeft;
  const Next = isArabic ? ChevronLeft : ChevronRight;
  const [stories, setStories] = useState<HeroStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [isPlaying, setIsPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadStories() {
      try {
        const { data: news, error: newsError } = await supabase
          .from('articles')
          .select('id,title_ar,title_en,excerpt_ar,excerpt_en,content_ar,content_en,featured_image,slug,published_at,created_at')
          .eq('is_published', true)
          .order('published_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(STORY_LIMIT);

        if (cancelled) return;

        if (!newsError && news?.length) {
          setStories(news.map(item => ({
            id: item.id,
            title_ar: item.title_ar || item.title_en,
            title_en: item.title_en || item.title_ar,
            description_ar: stripUrlsForPreview(item.excerpt_ar || item.content_ar || item.excerpt_en || item.content_en),
            description_en: stripUrlsForPreview(item.excerpt_en || item.content_en || item.excerpt_ar || item.content_ar),
            image_url: item.featured_image,
            ...parseNewsCategory(item.slug),
            date: item.published_at || item.created_at,
            href: '/news/' + item.id,
            external: false,
          })));
          return;
        }

        // Keep the existing, admin-managed hero available until news is published.
        if (newsError) console.error('Error loading hero news:', newsError);
        const { data: slides, error: slidesError } = await supabase
          .from('hero_slides')
          .select('id,title_ar,title_en,description_ar,description_en,image_url,link_type,link_id,external_link')
          .eq('is_active', true)
          .order('display_order')
          .limit(STORY_LIMIT);

        if (slidesError) throw slidesError;
        if (cancelled) return;

        setStories((slides || []).map(slide => {
          let href: string | null = null;
          if (slide.link_type === 'briefing' && slide.link_id) href = '/briefings/' + slide.link_id;
          if (slide.link_type === 'activity' && slide.link_id) href = '/activities/' + slide.link_id;
          if (slide.link_type === 'news' && slide.link_id) href = '/news/' + slide.link_id;
          if (slide.link_type === 'external' && /^https?:\/\//i.test(slide.external_link || '')) href = slide.external_link;

          return {
            id: slide.id,
            title_ar: slide.title_ar || slide.title_en,
            title_en: slide.title_en || slide.title_ar,
            description_ar: stripUrlsForPreview(slide.description_ar || slide.description_en),
            description_en: stripUrlsForPreview(slide.description_en || slide.description_ar),
            image_url: slide.image_url,
            category_ar: 'من أخبار المنتدى',
            category_en: 'From the Forum',
            date: null,
            href,
            external: slide.link_type === 'external',
          };
        }));
      } catch (error) {
        console.error('Error loading hero stories:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadStories();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = () => {
      setReducedMotion(motionQuery.matches);
      if (motionQuery.matches) setIsPlaying(false);
    };
    const handleVisibilityChange = () => setPageVisible(!document.hidden);
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const activeIndex = Math.min(currentIndex, Math.max(stories.length - 1, 0));
  const activeStory = stories[activeIndex];
  const rotating = isPlaying && pageVisible && stories.length > 1;

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      setCurrentIndex(index => (index + 1) % stories.length);
    }, ROTATION_INTERVAL);
    return () => window.clearTimeout(timer);
  }, [rotating, currentIndex, stories.length]);

  useEffect(() => {
    const track = trackRef.current;
    const card = cardRefs.current[activeIndex];
    if (!track || !card || track.scrollWidth <= track.clientWidth) return;
    const trackBounds = track.getBoundingClientRect();
    const cardBounds = card.getBoundingClientRect();
    const offset = cardBounds.left < trackBounds.left
      ? cardBounds.left - trackBounds.left
      : Math.max(0, cardBounds.right - trackBounds.right);
    // Scroll only the thumbnail strip; never move the visitor's page position.
    track.scrollBy({ left: offset, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [activeIndex, stories.length, reducedMotion]);

  const selectStory = (index: number) => {
    setCurrentIndex(index);
    setIsPlaying(false);
  };

  const handleCardKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let target = index;
    if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = stories.length - 1;
    else if (event.key === 'ArrowRight') target = (index + (isArabic ? -1 : 1) + stories.length) % stories.length;
    else if (event.key === 'ArrowLeft') target = (index + (isArabic ? 1 : -1) + stories.length) % stories.length;
    else return;
    event.preventDefault();
    selectStory(target);
    cardRefs.current[target]?.focus({ preventScroll: true });
  };

  const activeTitle = activeStory ? (isArabic ? activeStory.title_ar : activeStory.title_en) : title;
  const activeDescription = activeStory ? (isArabic ? activeStory.description_ar : activeStory.description_en) : '';

  return (
    <section
      className="hero-news"
      aria-label={isArabic ? 'أبرز أخبار منتدى ريدان' : 'Raydan Forum highlights'}
      aria-roledescription={isArabic ? 'عارض أخبار' : 'carousel'}
      onFocusCapture={event => {
        const playbackControl = event.target instanceof HTMLElement && event.target.closest('[data-playback-control]');
        if (!playbackControl && !event.currentTarget.contains(event.relatedTarget as Node | null)) setIsPlaying(false);
      }}
    >
      <div className="hero-news__background" aria-hidden="true">
        <img
          src="/hero-yemen-london.png"
          alt=""
          width={1672}
          height={941}
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </div>
      <div className="hero-news__shade" aria-hidden="true" />

      <div className="hero-news__container">
        <div className="hero-news__headline" id="hero-story" aria-live={rotating ? 'off' : 'polite'} aria-atomic="true" aria-busy={loading}>
          <div className="hero-news__eyebrow">
            <span className="hero-news__status-dot" aria-hidden="true" />
            {activeStory
              ? (isArabic ? activeStory.category_ar : activeStory.category_en)
              : (isArabic ? 'منصة يمنية مستقلة' : 'Independent Yemeni Platform')}
            {activeStory?.date && (
              <>
                <span className="hero-news__eyebrow-divider" aria-hidden="true" />
                <CalendarDays size={14} aria-hidden="true" />
                <time dateTime={activeStory.date}>{formatActivityDate(activeStory.date, language)}</time>
              </>
            )}
          </div>
          <h1 className="hero-news__title">{activeTitle}</h1>
          {activeDescription && <p className="hero-news__description">{activeDescription}</p>}
          {activeStory?.href && (
            <HeroLink href={activeStory.href} external={activeStory.external} className="hero-news__read-link">
              {isArabic ? 'اقرأ التفاصيل' : 'Read the story'}
              <span><Arrow size={18} aria-hidden="true" /></span>
            </HeroLink>
          )}
        </div>

        <div className={'hero-news__bottom' + (!loading && stories.length === 0 ? ' hero-news__bottom--empty' : '')}>
          <div className="hero-news__intro">
            <span className="hero-news__intro-label">{isArabic ? 'حوار بنّاء · علاقات استراتيجية' : 'Dialogue · Strategic Relations'}</span>
            <h2>{title}</h2>
            <p>{introduction}</p>
            <div className="hero-news__intro-actions">
              <HeroLink href={actionLink} external={/^https?:\/\//i.test(actionLink)} className="hero-news__intro-cta">
                {actionLabel}<Arrow size={16} aria-hidden="true" />
              </HeroLink>
              <Link to="/about" className="hero-news__about-link">{isArabic ? 'من نحن' : 'About us'}</Link>
            </div>
          </div>

          {(loading || stories.length > 0) && (
            <div className="hero-news__stories">
              <div className="hero-news__stories-heading">
                <span><Newspaper size={17} aria-hidden="true" />{isArabic ? 'من أخبار ريدان' : 'Raydan in focus'}</span>
                <Link to="/news">{isArabic ? 'جميع الأخبار' : 'All news'}<Arrow size={15} aria-hidden="true" /></Link>
              </div>

              <div ref={trackRef} className="hero-news__track" role="group" aria-label={isArabic ? 'اختر خبرًا لعرضه' : 'Choose a story'} aria-busy={loading}>
                {loading ? (
                  <div className="hero-news__loading" role="status">{isArabic ? 'جارٍ تحميل الأخبار…' : 'Loading stories…'}</div>
                ) : stories.map((story, index) => {
                  const selected = index === activeIndex;
                  const storyTitle = isArabic ? story.title_ar : story.title_en;
                  return (
                    <button
                      type="button"
                      key={story.id}
                      ref={element => { cardRefs.current[index] = element; }}
                      className={'hero-news__card' + (selected ? ' is-active' : '')}
                      aria-label={(isArabic ? 'عرض الخبر: ' : 'Show story: ') + storyTitle}
                      aria-pressed={selected}
                      aria-controls="hero-story"
                      onClick={() => selectStory(index)}
                      onKeyDown={event => handleCardKeyDown(event, index)}
                    >
                      <StoryImage key={story.image_url} src={story.image_url} className="hero-news__card-image" />
                      <span className="hero-news__card-shade" aria-hidden="true" />
                      <span className="hero-news__card-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <span className="hero-news__card-caption">
                        <span className="hero-news__card-category">{isArabic ? story.category_ar : story.category_en}</span>
                        <span className="hero-news__card-title">{storyTitle}</span>
                      </span>
                      {selected && <span className="hero-news__selected-mark" aria-hidden="true"><Arrow size={16} /></span>}
                    </button>
                  );
                })}
              </div>

              {stories.length > 1 && (
                <div className="hero-news__navigation">
                  <div className="hero-news__position" aria-hidden="true">
                    <span>{String(activeIndex + 1).padStart(2, '0')}</span>
                    <span className="hero-news__position-line"><span style={{ width: ((activeIndex + 1) / stories.length) * 100 + '%' }} /></span>
                    <span>{String(stories.length).padStart(2, '0')}</span>
                  </div>
                  <div className="hero-news__controls">
                    <button type="button" onClick={() => selectStory((activeIndex - 1 + stories.length) % stories.length)} aria-label={isArabic ? 'الخبر السابق' : 'Previous story'}><Previous size={18} /></button>
                    <button type="button" data-playback-control onClick={() => setIsPlaying(playing => !playing)} aria-label={isPlaying ? (isArabic ? 'إيقاف العرض التلقائي' : 'Pause slideshow') : (isArabic ? 'تشغيل العرض التلقائي' : 'Play slideshow')}>
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                    <button type="button" onClick={() => selectStory((activeIndex + 1) % stories.length)} aria-label={isArabic ? 'الخبر التالي' : 'Next story'}><Next size={18} /></button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
