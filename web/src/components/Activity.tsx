// What History received and sent, above its list: a line for this month
// that leads to its payments, and a bar per month (per day for a chosen
// month) for the period in view. Received stands above the middle line and
// sent hangs below it, on one scale (util/activity.ts). From a tablet's
// width up the bars stand under the line. On a phone they are a strip at
// the end of a line: this month's, or the filter's for a chosen period.

import { UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

import { formatNau, NAU_PER_COIN, showNau } from '../app/AppContext';
import { useLayout } from '../app/layout';
import { activityBars, holding, PLOT_FROM, type ActivityBar } from '../util/activity';
import type { HistoryEntry } from '../util/history';
import { ANY_TIME, inPeriod, monthKey, periodLabel, totalsOf, type PeriodChoice } from '../util/historyPeriod';
import { Figure } from './Amount';

/** A window too low to give a chosen period's bars a row of their own. */
const LOW = '(max-height: 599.98px)';

const coinsOf = (nau: bigint) => Number(nau / (NAU_PER_COIN / 100_000_000n)) / 100_000_000;
const holds = (b: ActivityBar) => b.receivedNau > 0n || b.sentNau > 0n;
// For a label that is read aloud: "received 17.4 NPT, sent 20.1 NPT".
const spokenSums = (receivedNau: bigint, sentNau: bigint) => [receivedNau > 0n ? `received ${formatNau(receivedNau)} NPT` : '', sentNau > 0n ? `sent ${formatNau(sentNau)} NPT` : ''].filter(Boolean).join(', ') || 'no payments';

// One side's sum, as a payment's row writes it: a plus in green, or a minus.
function Sum({ nau, received }: { nau: bigint; received?: boolean }) {
  return (
    <span className="vault-activity-figure">
      <b className={received ? 'vault-amount-in' : undefined}>
        {received ? '+' : '−'}
        <Figure text={showNau(nau)} />
      </b>{' '}
      <span className="vault-unit">NPT</span>
    </span>
  );
}

/**
 * `within` is the period History is narrowed to, of `periods`. `compact` is
 * a phone, where the bars are a strip too narrow to press one by one: they
 * say their sums and no more. `onNarrow` narrows History to a month.
 */
export function Activity({ entries, within, periods, compact, onNarrow }: { entries: HistoryEntry[]; within: string; periods: PeriodChoice[]; compact: boolean; onNarrow: (period: string) => void }) {
  // The bar under the pointer, a finger or the focus.
  const [picked, setPicked] = useState<number | null>(null);
  // The bar the arrow keys were last on: the one Tab comes back to.
  const [last, setLast] = useState<number | null>(null);
  const colsEl = useRef<HTMLDivElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const low = useLayout(LOW);
  const thisMonth = monthKey(Date.now());
  const chosen = within !== ANY_TIME;
  const { bars, byMonth } = useMemo(() => activityBars(entries, within, Date.now()), [entries, within, thisMonth]);
  const month = useMemo(() => totalsOf(entries.filter((e) => inPeriod(e.record.timestampMs, thisMonth))), [entries, thisMonth]);
  useEffect(() => {
    setPicked(null);
    setLast(null);
  }, [within]);
  // Under the line, the box stays inside the plot, over its bar where there is room.
  useLayoutEffect(() => {
    const tip = tipEl.current;
    const cols = colsEl.current;
    if (!tip || !cols || picked === null || compact) return;
    const centre = ((picked + 0.5) / bars.length) * cols.clientWidth;
    tip.style.left = `${Math.max(0, Math.min(centre - tip.offsetWidth / 2, cols.clientWidth - tip.offsetWidth))}px`;
  });

  // A chosen period's bars under its line need the height to spare.
  const plot = holding(bars) >= PLOT_FROM && !(chosen && !compact && low);
  // A chosen period's sums are on the filter's own line: without bars there is nothing to add.
  if (chosen && !plot) return null;

  // Each side reaches its tallest bar, and the two share one scale.
  const topIn = Math.max(...bars.map((b) => coinsOf(b.receivedNau)));
  const topOut = Math.max(...bars.map((b) => coinsOf(b.sentNau)));
  const rows = { gridTemplateRows: `${topIn}fr ${topOut}fr` };
  const share = (nau: bigint, top: number) => `${Math.min(100, (coinsOf(nau) / top) * 100)}%`;
  // A month's bar leads to its payments, unless History is narrowed to it already.
  const leadsTo = (b: ActivityBar) => (!compact && b.month !== null && b.month !== within && holds(b) && periods.some((p) => p.key === b.month) ? b.month : null);
  const stops = bars.map((b, i) => (leadsTo(b) !== null ? i : -1)).filter((i) => i >= 0);
  const stop = last !== null && stops.includes(last) ? last : stops[stops.length - 1];
  const onKey = (e: KeyboardEvent, i: number) => {
    const at = stops.indexOf(i);
    const to = e.key === 'ArrowLeft' ? stops[at - 1] : e.key === 'ArrowRight' ? stops[at + 1] : e.key === 'Home' ? stops[0] : e.key === 'End' ? stops[stops.length - 1] : undefined;
    if (to === undefined) return;
    e.preventDefault();
    colsEl.current?.querySelector<HTMLElement>(`[data-bar="${to}"]`)?.focus();
  };
  // A finger that slides along the bars moves the sums with it: the bar it came down on lets go of it.
  const onDown = (e: PointerEvent, i: number) => {
    const held = e.target as Element;
    if (e.pointerType !== 'mouse' && held.hasPointerCapture(e.pointerId)) held.releasePointerCapture(e.pointerId);
    setPicked(i);
  };
  const bar = picked !== null ? bars[picked] : null;
  const canNarrow = periods.some((p) => p.key === thisMonth);
  const monthName = periodLabel(thisMonth);
  const drawn = byMonth ? (chosen ? `in each month of ${within}` : 'in each of the last 12 months') : `on each day of ${periodLabel(within)}`;

  return (
    <section className="vault-activity" data-strip={compact || undefined} data-months={byMonth || undefined} style={{ '--vault-bars': bars.length } as CSSProperties} aria-label="Received and sent">
      {!chosen && (
        <div className="vault-activity-line">
          {canNarrow ? (
            <UnstyledButton className="vault-tap-link vault-tap-link-start vault-activity-link" onClick={() => onNarrow(thisMonth)} aria-label={`${monthName}, show its payments`}>
              {monthName}
              <IconChevronRight size={14} aria-hidden />
            </UnstyledButton>
          ) : (
            <span className="vault-activity-title">{monthName}</span>
          )}
          <span className="vault-activity-figures vault-tabular" aria-hidden>
            {month.receivedNau === 0n && month.sentNau === 0n && <span className="vault-activity-figure">No payments yet</span>}
            {month.receivedNau > 0n && <Sum nau={month.receivedNau} received />}
            {month.sentNau > 0n && <Sum nau={month.sentNau} />}
          </span>
          <span className="sr-only">{month.receivedNau === 0n && month.sentNau === 0n ? 'No payments yet' : spokenSums(month.receivedNau, month.sentNau)}</span>
        </div>
      )}
      {plot && (
        <div
          className="vault-activity-plot"
          role={stops.length > 0 ? 'group' : 'img'}
          aria-label={stops.length > 0 ? (chosen ? `Each month of ${within}` : 'The last 12 months') : `Received and sent ${drawn}`}
          onPointerLeave={() => setPicked(null)}
          onPointerCancel={() => setPicked(null)}
        >
          {bar && (
            <div ref={tipEl} className="vault-activity-tip vault-tabular" aria-hidden>
              <b>{bar.name}</b>
              {bar.receivedNau > 0n && <Sum nau={bar.receivedNau} received />}
              {bar.sentNau > 0n && <Sum nau={bar.sentNau} />}
              {!holds(bar) && <span>No payments</span>}
            </div>
          )}
          <div ref={colsEl} className="vault-activity-cols" data-picking={picked !== null || undefined}>
            {bars.map((b, i) => {
              const to = leadsTo(b);
              const marks = (
                <>
                  <span className="vault-activity-up">{b.receivedNau > 0n && <i style={{ height: share(b.receivedNau, topIn) }} />}</span>
                  <span className="vault-activity-down">{b.sentNau > 0n && <i style={{ height: share(b.sentNau, topOut) }} />}</span>
                </>
              );
              const shared = { className: 'vault-activity-col', 'data-picked': picked === i || undefined, style: rows, onPointerEnter: () => setPicked(i), onPointerDown: (e: PointerEvent) => onDown(e, i) };
              return to !== null ? (
                <UnstyledButton
                  key={b.key}
                  {...shared}
                  data-bar={i}
                  tabIndex={i === stop ? 0 : -1}
                  aria-label={`${b.name}: ${spokenSums(b.receivedNau, b.sentNau)}. Show its payments`}
                  onFocus={() => {
                    setPicked(i);
                    setLast(i);
                  }}
                  onBlur={() => setPicked(null)}
                  onKeyDown={(e: KeyboardEvent) => onKey(e, i)}
                  onClick={() => onNarrow(to)}
                >
                  {marks}
                </UnstyledButton>
              ) : (
                <div key={b.key} {...shared} aria-hidden>
                  {marks}
                </div>
              );
            })}
          </div>
          {!compact && (
            <div className="vault-activity-axis" aria-hidden>
              {bars.map((b, i) =>
                b.tick ? (
                  <span key={b.key} data-now={(byMonth && b.month === thisMonth) || undefined} style={{ left: `${((i + 0.5) / bars.length) * 100}%` }}>
                    {b.tick}
                  </span>
                ) : null,
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
