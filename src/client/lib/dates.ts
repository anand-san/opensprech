/** Dates as people say them. Days are YYYY-MM-DD and belong to no time zone. Moments do. */
const at = (day: string) => new Date(day.length > 10 ? day : `${day}T12:00:00`);
const DAY = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return Math.round((at(to).getTime() - at(from).getTime()) / DAY);
}

export function shortDay(day: string): string {
  return at(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function longDay(day: string): string {
  return at(day).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** "Mittwoch, 23. Dezember": the date is a reading exercise too. */
export function germanDay(day: string): string {
  return at(day).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
}

export function germanMonth(day: string): string {
  return at(day).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
}

export function germanWeekday(day: string): string {
  return at(day).toLocaleDateString("de-DE", { weekday: "short" }).slice(0, 2);
}

export function inDays(from: string, to: string): string {
  const days = daysBetween(from, to);
  if (days < -1) return `${-days} days ago`;
  if (days === -1) return "yesterday";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** Today in the browser's time zone. */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA").format(now);
}

export function weekday(day: string): string {
  return at(day).toLocaleDateString("en-GB", { weekday: "long" });
}

/** "Tomorrow", "Thursday" or "12 January". */
export function dayName(from: string, day: string): string {
  const days = daysBetween(from, day);
  if (days === 0 || days === 1) return days ? "Tomorrow" : "Today";
  return days > 1 && days < 7
    ? weekday(day)
    : at(day).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

/** "Tomorrow, 10:30", "Friday, 9:15" or "Tuesday 12 January". */
export function whenText(
  from: string,
  { day, time }: { day: string; time: string | null },
): string {
  const days = daysBetween(from, day);
  const name =
    Math.abs(days) < 2
      ? inDays(from, day).replace(/^./, (c) => c.toUpperCase())
      : days > 0 && days < 7
        ? weekday(day)
        : at(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return time ? `${name}, ${time.replace(/^0/, "")}` : name;
}

export function nextCards(dueAt: string, now = new Date()): string {
  const due = new Date(dueAt);
  if (due <= now) return "More are due now";
  const day = today(due);
  const days = daysBetween(today(now), day);
  if (days > 6) return `Next ones on ${shortDay(day)}`;
  if (days > 1) return `Next ones on ${weekday(day)}`;
  if (days === 1) return "Next ones tomorrow";
  const time = due
    .toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hourCycle: "h23" })
    .replace(/^0/, "");
  return `Next ones today at ${time}`;
}

/** "10 min", "3 days": how long until a card comes back. */
export function interval(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h`;
  const days = Math.round(minutes / 1440);
  if (days < 31) return days === 1 ? "1 day" : `${days} days`;
  const months = Math.round(days / 30.4);
  return months < 12 ? `${months} mo` : `${(days / 365).toFixed(1)} y`;
}
