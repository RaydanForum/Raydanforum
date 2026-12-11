/**
 * The official public address of the site. Used for canonical links, share
 * (Open Graph) links and the redirect away from the old Bolt domain.
 * Override with VITE_SITE_URL (e.g. for a staging copy).
 */
export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://raydanforum.org').replace(/\/+$/, '');

/** Old hosts that must send visitors to SITE_URL (e.g. *.bolt.host). */
const OLD_HOST_PATTERNS = [/\.bolt\.host$/i];

/**
 * If the page is served from an old host, return the same page on the
 * official domain; otherwise null.
 */
export function oldHostRedirectTarget(location: Pick<Location, 'hostname' | 'pathname' | 'search' | 'hash'>): string | null {
  if (!OLD_HOST_PATTERNS.some((re) => re.test(location.hostname))) return null;
  return `${SITE_URL}${location.pathname}${location.search}${location.hash}`;
}

/** Make a site-relative URL ("/raydan-logo.png") absolute on SITE_URL. */
export function absoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Canonical URL for a path on the official domain (no query string). */
export function canonicalUrl(pathname: string): string {
  return `${SITE_URL}${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}`;
}
