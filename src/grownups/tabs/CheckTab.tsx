import { useCallback, useState } from 'react';
import { CONFIRMED_BY_PIN, useDataQuery, type DataStore } from '../../data';
import { ToCheckList } from '../../reads/ToCheckList';
import { useSignedInGrownUp } from '../../session/useSignedInGrownUp';
import { strings } from '../../strings';
import type { TabProps } from './types';

const t = strings.reads;

/** Grown-ups > Home > Reads to check: children's reads waiting for a grown-up, everyone's or one child's. */
export function CheckTab({ household }: TabProps) {
  const reader = useSignedInGrownUp();
  const [filter, setFilter] = useState<string | null>(null);
  const query = useCallback(async (s: DataStore) => {
    const [events, readers] = await Promise.all([s.listPendingReads(household.id), s.listReaders(household.id)]);
    return readers.map((r) => ({ reader: r, count: events.filter((e) => e.reader_id === r.id).length })).filter((row) => row.count > 0);
  }, [household.id]);
  const { data: waiting = [] } = useDataQuery(query, ['read_events', 'readers']);
  // A child whose last read was just checked: back to everyone's.
  const shown = waiting.some((row) => row.reader.id === filter) ? filter : null;
  return (
    <section className="stack" aria-label={t.toCheckHeading}>
      <p className="muted">{t.toCheckIntro}</p>
      {waiting.length > 1 && (
        <div className="chip-row chip-row--dense" role="group" aria-label={t.toCheckHeading}>
          <button type="button" className="chip" aria-pressed={shown === null} onClick={() => setFilter(null)}>
            {t.all}
          </button>
          {waiting.map(({ reader: r, count }) => (
            <button key={r.id} type="button" className="chip" aria-pressed={shown === r.id} onClick={() => setFilter(r.id)}>
              <span aria-hidden="true">{r.avatar}</span> {r.display_name} ({count})
            </button>
          ))}
        </div>
      )}
      <ToCheckList householdId={household.id} readerId={shown} confirmedBy={reader?.id ?? CONFIRMED_BY_PIN} />
    </section>
  );
}
