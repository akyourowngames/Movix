export const DEFAULT_SPORTS_TIME_ZONE = 'Asia/Kolkata';

const formatters = new Map();

function formatterFor(timeZone) {
  const cached = formatters.get(timeZone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  });
  formatters.set(timeZone, formatter);
  return formatter;
}

export function resolveTimeZone(value) {
  const candidate = String(value || '').trim();
  if (!candidate) return DEFAULT_SPORTS_TIME_ZONE;

  try {
    formatterFor(candidate).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_SPORTS_TIME_ZONE;
  }
}

export function formatInstant(iso, timeZone = DEFAULT_SPORTS_TIME_ZONE) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return formatterFor(resolveTimeZone(timeZone)).format(date);
}

export function formatEventTimes(event, timeZone = DEFAULT_SPORTS_TIME_ZONE) {
  return {
    start: formatInstant(event.start_utc, timeZone),
    end: formatInstant(event.end_utc, timeZone),
  };
}

const dayKeyFormatters = new Map();
const dayHeadingFormatters = new Map();

function dayKeyFormatterFor(timeZone) {
  const cached = dayKeyFormatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  });
  dayKeyFormatters.set(timeZone, formatter);
  return formatter;
}

function dayHeadingFormatterFor(timeZone) {
  const cached = dayHeadingFormatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone,
  });
  dayHeadingFormatters.set(timeZone, formatter);
  return formatter;
}

export function formatDayKey(iso, timeZone = DEFAULT_SPORTS_TIME_ZONE) {
  if (!iso) return 'tba';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'tba';
  return dayKeyFormatterFor(resolveTimeZone(timeZone)).format(date);
}

export function formatDayHeading(iso, timeZone = DEFAULT_SPORTS_TIME_ZONE) {
  if (!iso) return 'Date to be announced';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Date to be announced';
  return dayHeadingFormatterFor(resolveTimeZone(timeZone)).format(date);
}

export function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms) / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}
