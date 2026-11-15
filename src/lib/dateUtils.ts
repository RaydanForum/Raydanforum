/**
 * Utilities for handling Activity/Event dates, optional times, and automatic upcoming status.
 *
 * Convention for optional time in `timestamptz` columns (`start_date` / `end_date`):
 * - When no time is provided by the admin, we store the timestamp at Noon UTC with
 *   1 millisecond (`YYYY-MM-DDT12:00:00.001Z`).
 * - Noon UTC guarantees the calendar date is identical across timezones (UTC-11 to UTC+11),
 *   and `.001Z` (1ms) acts as an explicit marker that no time was entered (since HTML
 *   `<input type="time">` only produces `HH:MM` with `.000` milliseconds).
 */

export function hasActivityTime(dateString?: string | null): boolean {
  if (!dateString) return false;
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return false;
  return d.getUTCMilliseconds() !== 1;
}

export function buildTimestampFromDateAndTime(dateStr: string, timeStr?: string | null): string {
  const trimmedDate = dateStr.trim();
  const trimmedTime = (timeStr || '').trim();

  if (!trimmedTime) {
    // Store at Noon UTC with .001ms sentinel indicating "date only, no time"
    return `${trimmedDate}T12:00:00.001Z`;
  }

  // Parse date + time in the user's local timezone and ensure milliseconds === 0
  const [year, month, day] = trimmedDate.split('-').map(Number);
  const [hours, minutes] = trimmedTime.split(':').map(Number);
  const localDate = new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0);
  return localDate.toISOString();
}

export function extractDateAndTimeForInput(dateString?: string | null): {
  date: string;
  time: string;
} {
  if (!dateString) {
    return { date: '', time: '' };
  }

  const d = new Date(dateString);
  if (isNaN(d.getTime())) {
    return { date: '', time: '' };
  }

  if (!hasActivityTime(dateString)) {
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return { date: `${year}-${month}-${day}`, time: '' };
  }

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');

  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
}

export function formatActivityDate(
  dateString: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }
): string {
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '';

  const formatOptions: Intl.DateTimeFormatOptions = {
    ...options,
    ...(hasActivityTime(dateString) ? {} : { timeZone: 'UTC' }),
  };

  return d.toLocaleDateString(locale, formatOptions);
}

export function formatActivityTime(dateString?: string | null, locale: string = 'ar-EG'): string | null {
  if (!dateString || !hasActivityTime(dateString)) return null;
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return null;

  return d.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isActivityUpcoming(startDate: string, endDate?: string | null): boolean {
  const refStr = endDate || startDate;
  if (!refStr) return false;

  const refDate = new Date(refStr);
  if (isNaN(refDate.getTime())) return false;

  const now = Date.now();

  if (!hasActivityTime(refStr)) {
    const endOfDay = new Date(
      refDate.getUTCFullYear(),
      refDate.getUTCMonth(),
      refDate.getUTCDate(),
      23,
      59,
      59,
      999
    ).getTime();
    return endOfDay >= now;
  }

  if (endDate) {
    return refDate.getTime() >= now;
  }

  const endOfStartDay = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate(),
    23,
    59,
    59,
    999
  ).getTime();

  return Math.max(refDate.getTime(), endOfStartDay) >= now;
}
