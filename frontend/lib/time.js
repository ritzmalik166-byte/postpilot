/**
 * Time-zone helpers built on Intl, so the app shows and schedules in the
 * workspace's time zone regardless of the viewer's computer clock.
 */

function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
  });
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
}

function offsetMs(date, tz) {
  const p = parts(date, tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Wall-clock date ("2027-01-31") + time ("18:30") in tz -> Date (UTC instant). */
export function zonedToUtc(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = offsetMs(new Date(guess), tz);
  let utc = guess - first;
  const second = offsetMs(new Date(utc), tz);
  if (second !== first) utc = guess - second;
  return new Date(utc);
}

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Date -> { dateStr, timeStr, weekday, hour } as seen in tz. */
export function inTz(date, tz) {
  const p = parts(new Date(date), tz);
  return { dateStr: `${p.year}-${p.month}-${p.day}`, timeStr: `${p.hour}:${p.minute}`, weekday: WEEKDAYS[p.weekday], hour: +p.hour };
}

export const fmt = (date, tz, opts) => (date ? new Intl.DateTimeFormat('en-IN', { timeZone: tz, ...opts }).format(new Date(date)) : '');
export const fmtDateTime = (date, tz) => fmt(date, tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const fmtTime = (date, tz) => fmt(date, tz, { hour: 'numeric', minute: '2-digit' });

/** Add whole days to a "YYYY-MM-DD" string. */
export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function relative(date, now = Date.now()) {
  const s = Math.round((new Date(date).getTime() - now) / 1000);
  const abs = Math.abs(s);
  const unit = abs < 60 ? ['second', s] : abs < 3600 ? ['minute', Math.round(s / 60)] : abs < 86400 ? ['hour', Math.round(s / 3600)] : ['day', Math.round(s / 86400)];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(unit[1], unit[0]);
}

/** "2d 04h 12m 09s" style countdown. */
export function countdown(ms) {
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (d) return `${d}d ${pad(h)}h ${pad(m)}m`;
  if (h) return `${h}h ${pad(m)}m ${pad(sec)}s`;
  return `${m}m ${pad(sec)}s`;
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
