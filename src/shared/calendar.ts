/** An event for somebody's own calendar: as a file (RFC 5545), and as a link that fills in Google's form. */

export interface CalendarEvent {
  title: string;
  /** YYYY-MM-DD and HH:MM on the clock in `timezone`. Without a time it lasts all day. */
  day: string;
  time: string | null;
  timezone: string;
  /** What the event says, and where it leads. */
  note: string;
  link: string;
}

/** Nobody knows how long it takes. Half an hour is what most offices give you. */
const MINUTES = 30;

/** 20261225T093000Z */
const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d+/g, "");
export const dayAfter = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** What a clock there shows at this moment, read as if it were UTC. */
function clock(at: number, timezone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, value]),
  );
  return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}Z`);
}

/** The moment a clock there shows this. A time the clocks jump over is an hour later. */
export function momentOf(day: string, time: string, timezone: string): Date {
  const shown = Date.parse(`${day}T${time}Z`);
  const guess = shown - (clock(shown, timezone) - shown);
  // On the day the clocks change, the first guess can be from the wrong side of it
  const again = guess - (clock(guess, timezone) - shown);
  return new Date(clock(again, timezone) === shown ? again : Math.max(guess, again));
}

function times({ day, time, timezone }: CalendarEvent): {
  allDay: boolean;
  from: string;
  to: string;
} {
  if (!time) {
    return { allDay: true, from: day.replaceAll("-", ""), to: dayAfter(day).replaceAll("-", "") };
  }
  const start = momentOf(day, time, timezone);
  return {
    allDay: false,
    from: stamp(start),
    to: stamp(new Date(start.getTime() + MINUTES * 60_000)),
  };
}

/** A real conversation. The link finds the sheet of its latest rehearsal. */
export const appointmentEvent = (
  { id, title, day, time }: { id: string; title: string; day: string; time: string | null },
  timezone: string,
  origin: string,
): CalendarEvent => ({
  title,
  day,
  time,
  timezone,
  note: "Your sentences for it:",
  link: `${origin}/app/appointment/${id}`,
});

/** "What happened next", when they want to go on. The link leads to where it's offered. */
export const nextEvent = (
  {
    talkId,
    title,
    teaser,
    day,
    time,
  }: { talkId: string; title: string; teaser: string; day: string; time: string | null },
  timezone: string,
  origin: string,
): CalendarEvent => ({
  title,
  day,
  time,
  timezone,
  note: teaser,
  link: `${origin}/app/talk/${talkId}`,
});

export function googleLink(event: CalendarEvent): string {
  const { from, to } = times(event);
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${from}/${to}`,
    details: `${event.note}\n${event.link}`,
  });
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

const escaped = (text: string) =>
  text
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n?|\n/g, "\\n")
    // eslint-disable-next-line no-control-regex -- not allowed in these files
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");

/** A line has 75 bytes at most. It goes on in the next one, after a space. */
function folded(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let length = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      out += "\r\n ";
      length = 1;
    }
    out += char;
    length += bytes;
  }
  return out;
}

export function calendarFile(
  event: CalendarEvent & {
    /** Stays the same when the date changes, so calendars that can replace the old one. */
    uid: string;
    /** Higher with every change. */
    sequence: number;
  },
  now = new Date(),
): string {
  const { allDay, from, to } = times(event);
  const date = allDay ? ";VALUE=DATE" : "";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OpenSprech//OpenSprech//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${stamp(now)}`,
    `SEQUENCE:${event.sequence}`,
    `DTSTART${date}:${from}`,
    `DTEND${date}:${to}`,
    `SUMMARY:${escaped(event.title)}`,
    `DESCRIPTION:${escaped(`${event.note}\n${event.link}`)}`,
    `URL:${event.link}`,
    // A day without a time doesn't mean they're busy all day
    `TRANSP:${allDay ? "TRANSPARENT" : "OPAQUE"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map((line) => `${folded(line)}\r\n`)
    .join("");
}
