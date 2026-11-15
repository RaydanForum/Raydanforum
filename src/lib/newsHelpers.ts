export interface NewsCategoryMeta {
  category_ar: string;
  category_en: string;
}

export function buildNewsSlug(
  categoryAr: string,
  categoryEn: string,
  existingIdPrefix?: string
): string {
  const prefix =
    existingIdPrefix ||
    `news-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const cleanAr = encodeURIComponent((categoryAr || 'أخبار').trim());
  const cleanEn = encodeURIComponent((categoryEn || 'News').trim());
  return `${prefix}__${cleanAr}__${cleanEn}`;
}

export function parseNewsCategory(slug?: string | null): NewsCategoryMeta {
  if (!slug || !slug.includes('__')) {
    return { category_ar: 'أخبار', category_en: 'News' };
  }

  const parts = slug.split('__');
  if (parts.length >= 3) {
    try {
      return {
        category_ar: decodeURIComponent(parts[1]) || 'أخبار',
        category_en: decodeURIComponent(parts[2]) || 'News',
      };
    } catch {
      return { category_ar: 'أخبار', category_en: 'News' };
    }
  }

  return { category_ar: 'أخبار', category_en: 'News' };
}

export function extractNewsSlugPrefix(slug?: string | null): string | undefined {
  if (!slug) return undefined;
  return slug.split('__')[0] || undefined;
}
