import { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import ImageSlider from './ImageSlider';
import { supabase } from '../lib/supabase';

interface HeroContent {
  title_ar: string;
  title_en: string;
  subtitle_ar: string;
  subtitle_en: string;
  cta_text_ar: string;
  cta_text_en: string;
  cta_link: string;
}

const DEFAULT_HERO_CONTENT: HeroContent = {
  title_ar: 'منتدى ريدان',
  title_en: 'Raydan Forum',
  subtitle_ar: 'منصة بريطانية-يمنية مستقلة، مقرّها لندن، تعمل على تعزيز الحوار البنّاء وبناء علاقات سياسية وإعلامية ومجتمعية مع المؤسسات البريطانية والأوروبية في الشؤون اليمنية وقضايا منطقة الشرق الأوسط وشمال أفريقيا.',
  subtitle_en: 'An independent British-Yemeni platform based in London, focused on promoting constructive dialogue and building political, media, and community relations with British and European institutions on Yemeni and MENA region affairs.',
  cta_text_ar: 'استكشف موجزاتنا',
  cta_text_en: 'Explore Our Briefings',
  cta_link: '/briefings',
};

export default function Hero() {
  const { language } = useLanguage();
  const [content, setContent] = useState<HeroContent>(() => {
    try {
      const cached = localStorage.getItem('cached_hero_content');
      return cached ? JSON.parse(cached) : DEFAULT_HERO_CONTENT;
    } catch {
      return DEFAULT_HERO_CONTENT;
    }
  });

  useEffect(() => {
    loadContent();
  }, []);

  const loadContent = async () => {
    try {
      const { data } = await supabase
        .from('hero_content')
        .select('*')
        .eq('is_active', true)
        .maybeSingle();

      if (data) {
        setContent(data);
        try {
          localStorage.setItem('cached_hero_content', JSON.stringify(data));
        } catch {}
      }
    } catch (e) {
      console.error('Error loading hero content:', e);
    }
  };

  return (
    <ImageSlider
      title={language === 'ar' ? content.title_ar : content.title_en}
      introduction={language === 'ar' ? content.subtitle_ar : content.subtitle_en}
      actionLabel={language === 'ar' ? content.cta_text_ar : content.cta_text_en}
      actionLink={content.cta_link || '/briefings'}
    />
  );
}
