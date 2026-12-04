import { zonedToUtc } from './time.js';

/**
 * Reads the go-live date the team wrote on a Google Drive video file.
 *
 * Looked for, in order:
 *   1. a "Publish: …" / "Go live: …" / "Release: …" line in the Drive description
 *   2. the file name                  e.g. "2027-01-15 18-00 Launch teaser.mp4"
 *   3. anywhere else in the description
 *
 * Dates:  2027-01-15 · 15-01-2027 · 15/01/2027 · 15.01.2027 (day first, Indian style)
 *         15 Jan 2027 · Jan 15, 2027 · 15th January 2027
 * Times (optional, right after the date): 18:00 · 18.00 · 18-00 · 6pm · 6:30 pm · at 6.30pm
 * No time -> defaultTime. All in the workspace time zone.
 */

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';

const DATE_PATTERNS = [
  { re: /(?<!\d)(\d{4})[-_./](\d{1,2})[-_./](\d{1,2})(?!\d)/, pick: (m) => [m[1], m[2], m[3]] },
  { re: /(?<!\d)(\d{1,2})[-_./](\d{1,2})[-_./](\d{4})(?!\d)/, pick: (m) => [m[3], m[2], m[1]] },
  { re: new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s_-]*${MON}[\\s_,-]*(\\d{4})(?!\\d)`, 'i'), pick: (m) => [m[3], MONTHS[m[2].toLowerCase()], m[1]] },
  { re: new RegExp(`\\b${MON}[\\s_-]*(\\d{1,2})(?:st|nd|rd|th)?,?[\\s_-]*(\\d{4})(?!\\d)`, 'i'), pick: (m) => [m[3], MONTHS[m[1].toLowerCase()], m[2]] },
];

// A time directly after the date. Needs minutes or am/pm, so "Part 2" is never read as 2 o'clock.
const TIME_AFTER = /^[\s_,T@-]*(?:at\s*)?(\d{1,2})(?:[:.h-](\d{2}))?\s*(am|pm)?(?![\d])/i;

function findDate(text) {
  for (const { re, pick } of DATE_PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    const [y, mo, d] = pick(m).map(Number);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) continue;
    const check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCMonth() !== mo - 1) continue; // e.g. 31-02-2027

    let time = null;
    let raw = m[0];
    const t = text.slice(m.index + m[0].length).match(TIME_AFTER);
    if (t && (t[2] || t[3])) {
      let h = Number(t[1]);
      const min = Number(t[2] || 0);
      if (t[3]) h = (h % 12) + (t[3].toLowerCase() === 'pm' ? 12 : 0);
      if (h <= 23 && min <= 59) {
        time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
        raw += t[0];
      }
    }
    return { date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, time, raw: raw.trim() };
  }
  return null;
}

const stripExt = (name = '') => name.replace(/\.[a-z0-9]{2,4}$/i, '');
const PUBLISH_LINE = /^\s*(?:publish(?:\s*(?:on|at|date))?|go[\s-]?live|release(?:\s*date)?|schedule(?:d)?(?:\s*for)?)\s*[:=-]\s*(.+)$/im;

export function parsePublishDate({ name = '', description = '', tz, defaultTime = '18:00' }) {
  const line = description.match(PUBLISH_LINE);
  const candidates = [
    line && { text: line[1], from: 'description' },
    { text: stripExt(name), from: 'file name' },
    description && { text: description, from: 'description' },
  ].filter(Boolean);

  for (const c of candidates) {
    const found = findDate(c.text);
    if (found) {
      const time = found.time || defaultTime;
      return { at: zonedToUtc(found.date, time, tz), date: found.date, time, timeFromFile: Boolean(found.time), from: c.from, raw: found.raw };
    }
  }
  return null;
}

/** Video title from the file name: drop the extension and the date/time part. */
export function titleFromFileName(name, raw) {
  let t = stripExt(name);
  if (raw) t = t.replace(raw, ' ');
  t = t.replace(/[_]+/g, ' ').replace(/^[\s\-–|:.,]+|[\s\-–|:.,]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  return t.slice(0, 100) || stripExt(name).slice(0, 100);
}

/** Description without the "Publish: …" instruction line. */
export const cleanDescription = (d = '') => d.replace(PUBLISH_LINE, '').trim().slice(0, 5000);
