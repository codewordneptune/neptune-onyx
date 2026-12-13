import { describe, expect, it } from 'vitest';

import { activityBars, holding, lastMonths, yearMonths } from './activity';
import type { HistoryEntry } from './history';
import { ANY_TIME, inPeriod, totalsOf } from './historyPeriod';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).getTime();
const entry = (kind: HistoryEntry['kind'], shownNau: bigint, timestampMs: number, status: 'confirmed' | 'pending' | 'failed' = 'confirmed') => ({ kind, shownNau, record: { status, timestampMs } }) as unknown as HistoryEntry;

describe('lastMonths and yearMonths', () => {
  it('end with the moment\'s own month and reach back 12, across a year', () => {
    expect(lastMonths(at(2026, 1, 14))).toEqual(['2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('skip no month from the last day of a long one', () => {
    const months = lastMonths(at(2026, 2, 31, 23, 59));
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2025-04');
    expect(months.slice(-2)).toEqual(['2026-02', '2026-03']);
  });

  it('list a year from January to December', () => {
    expect(yearMonths('2025')).toHaveLength(12);
    expect(yearMonths('2025')[0]).toBe('2025-01');
    expect(yearMonths('2025')[11]).toBe('2025-12');
  });
});

describe('activityBars', () => {
  it('draws the last 12 months while no period is chosen, each pointing at its month', () => {
    const { bars, byMonth } = activityBars([entry('received', 700n, at(2026, 10, 3)), entry('sent', 530n, at(2026, 10, 28)), entry('received', 40n, at(2026, 0, 1, 0, 0)), entry('received', 9n, at(2025, 11, 31, 23, 59))], ANY_TIME, at(2026, 11, 13));
    expect(byMonth).toBe(true);
    expect(bars.map((b) => b.month)).toEqual(yearMonths('2026'));
    expect(bars[10]).toMatchObject({ name: 'November 2026', receivedNau: 700n, sentNau: 530n });
    // The minute a year starts is in, the minute before is not among these months.
    expect(bars[0]).toMatchObject({ receivedNau: 40n, sentNau: 0n });
    expect(holding(bars)).toBe(2);
  });

  it('counts what a block confirmed, a move to yourself with the sends', () => {
    const when = at(2026, 6, 10);
    const { bars } = activityBars([entry('received', 700n, when), entry('received', 90n, when, 'pending'), entry('sent', 530n, when), entry('sent', 40n, when, 'failed'), entry('self', 30n, when)], '2026', at(2026, 11, 13));
    expect(bars[6]).toMatchObject({ receivedNau: 700n, sentNau: 560n });
  });

  it('draws a chosen month by day, to the minute, and names every seventh day', () => {
    const { bars, byMonth } = activityBars([entry('received', 5n, at(2026, 10, 30, 23, 59)), entry('received', 7n, at(2026, 11, 1, 0, 0)), entry('sent', 3n, at(2026, 10, 1, 0, 0))], '2026-11', at(2026, 11, 13));
    expect(byMonth).toBe(false);
    expect(bars).toHaveLength(30);
    expect(bars[29]).toMatchObject({ name: '30 Nov', receivedNau: 5n, month: null });
    expect(bars[0]).toMatchObject({ sentNau: 3n });
    expect(bars.filter((b) => b.tick).map((b) => b.tick)).toEqual(['1 Nov', '8 Nov', '15 Nov', '22 Nov', '29 Nov']);
  });

  it('gives a month its own number of days', () => {
    expect(activityBars([], '2024-02', 0).bars).toHaveLength(29);
    expect(activityBars([], '2026-02', 0).bars).toHaveLength(28);
    expect(activityBars([], '2026-12', 0).bars).toHaveLength(31);
    expect(activityBars([], '2026-02', 0).bars.filter((b) => b.tick)).toHaveLength(4);
  });

  it('draws a chosen year by month', () => {
    const { bars, byMonth } = activityBars([entry('received', 5n, at(2025, 2, 9)), entry('received', 7n, at(2026, 2, 9))], '2025', at(2026, 11, 13));
    expect(byMonth).toBe(true);
    expect(bars.map((b) => b.tick)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']);
    expect(bars[2].receivedNau).toBe(5n);
  });

  it('says the year on the first month and on January where the months span two years', () => {
    const ticks = activityBars([], ANY_TIME, at(2026, 5, 10)).bars.map((b) => b.tick);
    expect(ticks).toEqual(['Jul 2025', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec', 'Jan 2026', 'Feb', 'Mar', 'Apr', 'May', 'Jun']);
  });

  it('adds up to what the period\'s line says', () => {
    const entries = [entry('received', 700n, at(2026, 10, 3)), entry('sent', 530n, at(2026, 10, 3)), entry('self', 30n, at(2026, 10, 17)), entry('received', 11n, at(2026, 10, 30, 23, 59)), entry('received', 90n, at(2026, 10, 9), 'pending'), entry('received', 1000n, at(2026, 9, 31, 23, 59))];
    const { bars } = activityBars(entries, '2026-11', at(2026, 11, 13));
    const line = totalsOf(entries.filter((e) => inPeriod(e.record.timestampMs, '2026-11')));
    expect(bars.reduce((sum, b) => sum + b.receivedNau, 0n)).toBe(line.receivedNau);
    expect(bars.reduce((sum, b) => sum + b.sentNau, 0n)).toBe(line.sentNau);
  });
});
