export interface BriefingPdfs {
  ar: string;
  en: string;
  pdf_ar: string;
  pdf_en: string;
}

export function parseBriefingPdfs(
  rawPdfUrl?: string | null,
  rawPdfUrlEn?: string | null
): BriefingPdfs {
  const explicitEn = (rawPdfUrlEn || '').trim();
  const raw = (rawPdfUrl || '').trim();

  if (!raw) {
    return { ar: '', en: explicitEn, pdf_ar: '', pdf_en: explicitEn };
  }

  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const ar = typeof parsed.ar === 'string' ? parsed.ar.trim() : '';
      const en = explicitEn || (typeof parsed.en === 'string' ? parsed.en.trim() : '');
      return { ar, en, pdf_ar: ar, pdf_en: en };
    } catch {
      // Fallback to treating raw as plain URL
    }
  }

  return {
    ar: raw,
    en: explicitEn,
    pdf_ar: raw,
    pdf_en: explicitEn,
  };
}

export function serializeBriefingPdfs(
  pdfAr?: string | null,
  pdfEn?: string | null
): string | null {
  const ar = (pdfAr || '').trim();
  const en = (pdfEn || '').trim();

  if (!ar && !en) return null;
  if (ar && !en) return ar;

  return JSON.stringify({ ar, en });
}
