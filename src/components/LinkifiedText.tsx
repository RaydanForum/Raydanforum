import React from 'react';
import { ExternalLink, Youtube } from 'lucide-react';

const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
const TRAILING_PUNCT_REGEX = /[.,;:!?،؛»"'\])]+$/;

function splitTrailingPunctuation(rawUrl: string): { cleanUrl: string; trailing: string } {
  const match = rawUrl.match(TRAILING_PUNCT_REGEX);
  if (!match) {
    return { cleanUrl: rawUrl, trailing: '' };
  }

  let candidate = rawUrl;
  let trailing = '';

  while (candidate.length > 0 && TRAILING_PUNCT_REGEX.test(candidate)) {
    const lastChar = candidate[candidate.length - 1];
    // Keep closing parenthesis if balanced inside URL (e.g. Wikipedia URLs)
    if (lastChar === ')') {
      const openCount = (candidate.match(/\(/g) || []).length;
      const closeCount = (candidate.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = lastChar + trailing;
    candidate = candidate.slice(0, -1);
  }

  return { cleanUrl: candidate, trailing };
}

export function isYouTubeUrl(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)/i.test(url);
}

export function stripUrlsForPreview(text?: string | null): string {
  if (!text) return '';
  const cleaned = text
    .replace(URL_REGEX, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || text;
}

export function renderInlineLinks(text: string, accentColor: 'blue' | 'emerald' | 'amber' | 'teal' = 'blue'): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(URL_REGEX.source, 'gi');
  let match: RegExpExecArray | null;

  const colorClasses = {
    blue: 'text-blue-600 hover:text-blue-800 decoration-blue-400/60 hover:decoration-blue-700',
    emerald: 'text-emerald-600 hover:text-emerald-800 decoration-emerald-400/60 hover:decoration-emerald-700',
    amber: 'text-amber-600 hover:text-amber-800 decoration-amber-400/60 hover:decoration-amber-700',
    teal: 'text-teal-600 hover:text-teal-800 decoration-teal-400/60 hover:decoration-teal-700',
  }[accentColor];

  while ((match = regex.exec(text)) !== null) {
    const matchStart = match.index;
    const rawMatched = match[0];

    if (matchStart > lastIndex) {
      parts.push(text.slice(lastIndex, matchStart));
    }

    const { cleanUrl, trailing } = splitTrailingPunctuation(rawMatched);
    const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
    const isYT = isYouTubeUrl(cleanUrl);

    parts.push(
      <a
        key={`link-${matchStart}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        dir="ltr"
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 font-medium underline underline-offset-4 transition-colors break-all mx-0.5 ${
          isYT
            ? 'text-red-600 hover:text-red-700 decoration-red-400/60 hover:decoration-red-700'
            : colorClasses
        }`}
      >
        {isYT ? (
          <Youtube className="w-4 h-4 flex-shrink-0 inline" />
        ) : (
          <ExternalLink className="w-3.5 h-3.5 flex-shrink-0 inline" />
        )}
        <span>{cleanUrl}</span>
      </a>
    );

    if (trailing) {
      parts.push(trailing);
    }

    lastIndex = matchStart + rawMatched.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

interface LinkifiedTextProps {
  text: string;
  language?: 'ar' | 'en';
  accentColor?: 'blue' | 'emerald' | 'amber' | 'teal';
  paragraphClassName?: string;
}

export default function LinkifiedText({
  text,
  language = 'ar',
  accentColor = 'blue',
  paragraphClassName = 'mb-4 leading-relaxed text-gray-700',
}: LinkifiedTextProps) {
  if (!text) return null;

  const paragraphs = text.split('\n');

  return (
    <>
      {paragraphs.map((paragraph, index) => {
        const trimmed = paragraph.trim();
        if (!trimmed) return null;

        // Check if the entire line is a single URL (e.g. a standalone YouTube or external reference link)
        const singleUrlMatch = trimmed.match(/^(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)$/i);
        if (singleUrlMatch) {
          const { cleanUrl } = splitTrailingPunctuation(singleUrlMatch[0]);
          const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
          const isYT = isYouTubeUrl(cleanUrl);

          if (isYT) {
            return (
              <div key={index} className="my-5">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-3 px-5 py-3.5 rounded-xl bg-red-50 hover:bg-red-100/80 border border-red-200 text-red-700 font-semibold transition-all duration-200 shadow-sm hover:shadow group ${
                    language === 'ar' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <span className="w-9 h-9 rounded-lg bg-red-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <Youtube className="w-5 h-5" />
                  </span>
                  <div className={`flex flex-col ${language === 'ar' ? 'text-right' : 'text-left'}`}>
                    <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-red-700 transition-colors">
                      {language === 'ar' ? 'مشاهدة الفيديو عبر يوتيوب' : 'Watch Video on YouTube'}
                    </span>
                    <span dir="ltr" className="text-xs text-gray-500 truncate max-w-[260px] sm:max-w-md">
                      {cleanUrl}
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-red-500 flex-shrink-0 mr-1" />
                </a>
              </div>
            );
          }

          return (
            <div key={index} className="my-4">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gray-50 hover:bg-blue-50/60 border border-gray-200 hover:border-blue-300 text-blue-600 font-medium transition-all break-all ${
                  language === 'ar' ? 'flex-row-reverse' : ''
                }`}
              >
                <ExternalLink className="w-4 h-4 flex-shrink-0" />
                <span dir="ltr" className="text-sm underline underline-offset-4">
                  {cleanUrl}
                </span>
              </a>
            </div>
          );
        }

        return (
          <p key={index} className={paragraphClassName}>
            {renderInlineLinks(trimmed, accentColor)}
          </p>
        );
      })}
    </>
  );
}
