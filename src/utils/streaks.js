const DAY = 86400000;

function dayKey(value, formatter) {
  const parts = Object.fromEntries(formatter.formatToParts(new Date(value)).map(p => [p.type, p.value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
}
function shift(key, days) {
  return new Date(Date.parse(key + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
}

export function calculateStreaks(activity, { now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const today = dayKey(now, formatter);
  const counts = new Map();
  for (const row of activity) {
    if (!["assessment", "interview"].includes(row.kind) || !row.completed_at || !Number.isFinite(Date.parse(row.completed_at)) || Date.parse(row.completed_at) > +new Date(now)) continue;
    const key = dayKey(row.completed_at, formatter);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const dates = [...counts.keys()].sort();
  let longest = 0, run = 0, previous = null;
  for (const date of dates) {
    run = previous && shift(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  let current = 0;
  let cursor = counts.has(today) ? today : shift(today, -1);
  while (counts.has(cursor)) { current++; cursor = shift(cursor, -1); }
  const days = Array.from({ length: 365 }, (_, i) => {
    const date = shift(today, i - 364);
    return { date, count: counts.get(date) || 0 };
  });
  return { today, current, longest, activeDays: dates.length, days, week: days.slice(-7) };
}
