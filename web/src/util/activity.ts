// What History received and sent over a period, as a bar per day or per
// month above its list (components/Activity.tsx). Days and months are the
// device's calendar, as History's periods are.

import type { HistoryEntry } from './history';
import { ANY_TIME, isYear, monthKey, periodLabel } from './historyPeriod';
import { dayKey, dayMonth, formatMonthShort } from './time';

export interface ActivityBar {
  key: string;
  /** In words: "3 Dec", "July 2026". */
  name: string;
  /** Under the plot, for each month and for some of the days: "Jul", "8 Dec". */
  tick: string | null;
  receivedNau: bigint;
  sentNau: bigint;
  /** A month's bar: the period it stands for. */
  month: string | null;
}

/** Bars say something once this many of them hold a payment. */
export const PLOT_FROM = 3;

/** The 12 months that end with a moment's own, oldest first. */
export function lastMonths(now: number): string[] {
  const d = new Date(now);
  return Array.from({ length: 12 }, (_, i) => monthKey(new Date(d.getFullYear(), d.getMonth() - 11 + i, 1).getTime()));
}

/** The months of a year. */
export function yearMonths(year: string): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
}

// A bar for each day of a month. Every seventh day is named under the plot.
function dayBars(month: string): ActivityBar[] {
  const [year, m] = month.split('-').map(Number);
  const days = new Date(year, m, 0).getDate();
  return Array.from({ length: days }, (_, i) => {
    const ms = new Date(year, m - 1, i + 1).getTime();
    return { key: dayKey(ms), name: dayMonth(ms), tick: i % 7 === 0 ? dayMonth(ms) : null, receivedNau: 0n, sentNau: 0n, month: null };
  });
}

// A bar for each month. Where they span two years, the first and each January say their year.
function monthBars(months: string[]): ActivityBar[] {
  const twoYears = months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
  return months.map((key, i) => {
    const [year, m] = key.split('-').map(Number);
    const ms = new Date(year, m - 1, 1).getTime();
    return { key, name: periodLabel(key), tick: formatMonthShort(ms, twoYears && (i === 0 || m === 1)), receivedNau: 0n, sentNau: 0n, month: key };
  });
}

/**
 * The bars for a view of History: the days of a chosen month, the months of
 * a chosen year, and the last 12 months while no period is chosen. Each
 * holds what its confirmed payments add up to by the figures their rows
 * show, as `totalsOf` counts them.
 */
export function activityBars(entries: HistoryEntry[], within: string, now: number): { bars: ActivityBar[]; byMonth: boolean } {
  const byMonth = within === ANY_TIME || isYear(within);
  const bars = byMonth ? monthBars(within === ANY_TIME ? lastMonths(now) : yearMonths(within)) : dayBars(within);
  const byKey = new Map(bars.map((b) => [b.key, b]));
  for (const e of entries) {
    if (e.record.status !== 'confirmed') continue;
    const bar = byKey.get(byMonth ? monthKey(e.record.timestampMs) : dayKey(e.record.timestampMs));
    if (!bar) continue;
    if (e.kind === 'received') bar.receivedNau += e.shownNau;
    else bar.sentNau += e.shownNau;
  }
  return { bars, byMonth };
}

/** How many of the bars hold a payment. */
export function holding(bars: ActivityBar[]): number {
  return bars.filter((b) => b.receivedNau > 0n || b.sentNau > 0n).length;
}
