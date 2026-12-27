import { concertTimes, nextDay } from './calendar';
import type { Event } from './content';

// iCalendar (RFC 5545) file for one event, so visitors can add it to any calendar app.

const pad = (n: number) => String(n).padStart(2, '0');
const utc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const encoder = new TextEncoder();

/** At most 75 octets per line; continuation lines start with a space (which counts too). */
const fold = (line: string) => {
  const lines: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > (lines.length ? 74 : 75)) {
      lines.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  lines.push(current);
  return lines.join('\r\n ');
};

export const buildIcs = (e: Event, url: string, now: Date) => {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WeTheGods//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.slug}@wethegods`,
    `DTSTAMP:${utc(now)}`,
  ];
  if (e.time) {
    const { start, end } = concertTimes(e.date, e.time, e.end, 2);
    lines.push(`DTSTART:${utc(start)}`, `DTEND:${utc(end)}`);
  } else {
    lines.push(
      `DTSTART;VALUE=DATE:${e.date.replaceAll('-', '')}`,
      `DTEND;VALUE=DATE:${nextDay(e.date).replaceAll('-', '')}`,
    );
  }
  const place = [e.venue, e.address, e.city, e.country === 'CZ' ? '' : e.country]
    .filter(Boolean)
    .join(', ');
  const description = [
    e.info_cs ?? e.info_en,
    e.lineup?.length ? `Line-up: ${e.lineup.join(', ')}` : '',
    e.tickets ?? '',
    url,
  ]
    .filter(Boolean)
    .join('\n\n');
  lines.push(`SUMMARY:${escape(`WeTheGods — ${e.name}`)}`);
  if (place) lines.push(`LOCATION:${escape(place)}`);
  lines.push(`DESCRIPTION:${escape(description)}`, `URL:${url}`);
  if (e.status === 'cancelled') lines.push('STATUS:CANCELLED');
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
};
