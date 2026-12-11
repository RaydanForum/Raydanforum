import { useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useBusinessInfo } from '../hooks/useBusinessInfo';
import { useSEOMetadata } from '../hooks/useSEOMetadata';
import { generateLocalBusinessSchema } from '../lib/seo';
import { absoluteUrl, canonicalUrl as buildCanonicalUrl } from '../lib/site';

const DEFAULT_OG_IMAGE = '/og-default.jpg';

interface SEOHeadProps {
  pagePath: string;
  title?: string;
  description?: string;
  keywords?: string[];
  ogImage?: string;
  image?: string;
  structuredData?: Record<string, unknown>[];
}

export default function SEOHead({
  pagePath,
  title,
  description,
  keywords,
  ogImage,
  image,
  structuredData = [],
}: SEOHeadProps) {
  const { language } = useLanguage();
  const { businessInfo } = useBusinessInfo();
  const { seoMetadata } = useSEOMetadata(pagePath);

  useEffect(() => {
    const isArabic = language === 'ar';

    const pageTitle = title || (seoMetadata ? (isArabic ? seoMetadata.title_ar : seoMetadata.title) : 'Raydan Forum');
    const pageDescription = description || (seoMetadata ? (isArabic ? seoMetadata.description_ar : seoMetadata.description) : '');
    const pageKeywords = keywords || seoMetadata?.keywords || [];
    // Social networks need an absolute image URL.
    const pageOGImage = absoluteUrl(ogImage || image || seoMetadata?.og_image || DEFAULT_OG_IMAGE);
    // Always the official domain, even when served from an old host.
    const canonicalUrl = seoMetadata?.canonical_url || buildCanonicalUrl(window.location.pathname);

    document.title = pageTitle;

    updateMetaTag('name', 'description', pageDescription);
    updateMetaTag('name', 'keywords', pageKeywords.join(', '));
    updateMetaTag('property', 'og:title', pageTitle);
    updateMetaTag('property', 'og:description', pageDescription);
    updateMetaTag('property', 'og:image', pageOGImage);
    updateMetaTag('property', 'og:url', canonicalUrl);
    updateMetaTag('property', 'og:type', pagePath.startsWith('/news/') ? 'article' : 'website');
    updateMetaTag('property', 'og:locale', isArabic ? 'ar_AR' : 'en_US');
    updateMetaTag('name', 'twitter:card', 'summary_large_image');
    updateMetaTag('name', 'twitter:title', pageTitle);
    updateMetaTag('name', 'twitter:description', pageDescription);
    updateMetaTag('name', 'twitter:image', pageOGImage);

    updateLinkTag('canonical', canonicalUrl);

    const schemas: Record<string, unknown>[] = [...structuredData];

    if (businessInfo) {
      schemas.push(generateLocalBusinessSchema(businessInfo, language));
    }

    if (seoMetadata?.additional_schema && Object.keys(seoMetadata.additional_schema).length > 0) {
      schemas.push(seoMetadata.additional_schema);
    }

    schemas.forEach((schema, index) => {
      updateStructuredData(`structured-data-${index}`, schema);
    });

    const existingSchemas = document.querySelectorAll('script[type="application/ld+json"]');
    existingSchemas.forEach((elem) => {
      const id = elem.getAttribute('id');
      if (id && id.startsWith('structured-data-') && parseInt(id.replace('structured-data-', '')) >= schemas.length) {
        elem.remove();
      }
    });
  }, [pagePath, title, description, keywords, ogImage, image, language, businessInfo, seoMetadata, structuredData]);

  return null;
}

function updateMetaTag(attribute: string, name: string, content: string) {
  if (!content) return;

  let element = document.querySelector(`meta[${attribute}="${name}"]`);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, name);
    document.head.appendChild(element);
  }

  element.setAttribute('content', content);
}

function updateLinkTag(rel: string, href: string) {
  let element = document.querySelector(`link[rel="${rel}"]`);

  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }

  element.setAttribute('href', href);
}

function updateStructuredData(id: string, data: Record<string, unknown>) {
  let script = document.getElementById(id) as HTMLScriptElement | null;

  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }

  script.textContent = JSON.stringify(data);
}
